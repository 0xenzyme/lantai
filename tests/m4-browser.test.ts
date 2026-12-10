import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test, { after, before, type TestContext } from 'node:test';
import { chromium, type Browser, type Locator } from 'playwright';
import type { RelationGraphIndex } from '../src/types';

const origin = process.env.M4_TEST_ORIGIN ?? 'http://127.0.0.1:5194';
const screenshotDir = join(process.cwd(), '.impeccable', 'review');

async function ready(page: import('playwright').Page, selector = '#site-page[aria-busy="false"]'): Promise<void> {
  await page.waitForSelector(selector, { state: 'visible' });
}

async function noOverflow(page: import('playwright').Page): Promise<void> {
  const dimensions = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    viewport: innerWidth,
  }));
  assert.ok(dimensions.scroll <= dimensions.viewport, JSON.stringify(dimensions));
}

let server: ChildProcess | undefined;
before(async () => {
  if (process.env.M4_TEST_ORIGIN) return;
  server = spawn(
    process.execPath,
    [
      join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js'),
      '--host',
      '127.0.0.1',
      '--port',
      '5194',
      '--strictPort',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      if ((await fetch(origin)).ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`M4 测试服务未就绪：${origin}`);
});
after(() => {
  server?.kill('SIGTERM');
});

async function openBrowser(context: TestContext): Promise<Browser> {
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ??
      (process.platform === 'darwin' && existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
        ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
        : undefined),
    headless: true,
    args: ['--no-sandbox'],
  });
  context.after(() => browser.close());
  return browser;
}

test('首页精选不裁切可点标题，短屏同时展示带成员的群像和带年份的纪事', async (t) => {
  const browser = await openBrowser(t);
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 393, height: 684 },
  ]) {
    const page = await browser.newPage({ viewport, isMobile: viewport.width < 500, hasTouch: viewport.width < 500 });
    await page.goto(origin);
    await ready(page);
    const collection = page.locator('.lt-home-collection-list li').first();
    const event = page.locator('.lt-home-event-list li').first();
    assert.match(await collection.innerText(), /萧何、张良、韩信/);
    assert.match(await event.innerText(), /前 221 年/);
    for (const item of [collection, event]) {
      const rect = await item.boundingBox();
      assert.ok(rect && rect.y >= 0 && rect.y + rect.height <= viewport.height);
    }
    const links = page.locator('.lt-home-records h4 a, .lt-home-era-link');
    assert.equal(await links.count(), 11);
    for (const link of await links.all()) {
      // 只滚动文档；scrollIntoView 还会滚动 overflow:hidden 的祖先，掩盖被裁切的标题。
      const clickable = await link.evaluate((a) => {
        const top = a.getBoundingClientRect().top + scrollY;
        window.scrollTo({ top: top - innerHeight / 2, behavior: 'instant' });
        const r = a.getBoundingClientRect();
        return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('a') === a;
      });
      assert.ok(clickable, `精选标题无法点击：${await link.innerText()}`);
    }
    await page.close();
  }
});

test('M4 Chrome 内容发现、返回、四档视口、异常与年表回归', { timeout: 150_000 }, async (context) => {
  mkdirSync(screenshotDir, { recursive: true });
  const browser = await openBrowser(context);
  const errors: string[] = [];
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto(`${origin}/`);
  await ready(page, '.lt-home');
  assert.match(await page.locator('.lt-home-hero').innerText(), /纵横千年，人物相望/);
  assert.equal(await page.locator('.lt-home-era-list a[data-era-id]').count(), 4);
  assert.equal(await page.locator('main').count(), 1);
  const headerSearch = page.getByRole('search', { name: '顶栏搜索' });
  await headerSearch.getByRole('searchbox').fill('李白');
  await headerSearch.getByRole('searchbox').press('Enter');
  await ready(page, '.lt-search-group [data-entity-id="li-bai"]');
  assert.equal(new URL(page.url()).searchParams.get('q'), '李白');
  await page.locator('.lt-main-nav a[href="/"]').click();
  await ready(page, '.lt-home');
  await page.locator('.lt-skip-link').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'main-content');
  assert.equal(await page.locator('.lt-home').count(), 1);
  await page.route('**/data/timeline-people.json', (route) => route.fulfill({ status: 503, body: 'unavailable' }));
  await page.keyboard.press('Control+k');
  const quickSearch = page.getByRole('dialog', { name: '快速查找' });
  await quickSearch.waitFor({ state: 'visible' });
  await quickSearch.getByRole('combobox').fill('李白');
  await quickSearch.getByRole('status').filter({ hasText: '部分条目' }).waitFor();
  await page.keyboard.press('Escape');
  await quickSearch.waitFor({ state: 'hidden' });
  await page.unroute('**/data/timeline-people.json');
  await page.getByRole('button', { name: '打开快速查找' }).click();
  const quickInput = quickSearch.getByRole('combobox');
  await quickInput.fill('李白');
  await quickSearch.getByRole('option', { name: /^李白/ }).first().waitFor();
  await quickInput.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
  assert.ok(await quickSearch.isVisible(), '确认输入法候选字不应打开搜索结果');
  await page.keyboard.press('Escape');
  await quickSearch.waitFor({ state: 'hidden' });
  assert.equal(await page.locator('.lt-home-path a').count(), 3);
  assert.match(
    (await page.locator('.lt-home-path a').nth(2).getAttribute('href')) ?? '',
    /topic=.+&person=.+&from=-?\d+&to=-?\d+/,
  );
  const homeSearch = page.getByRole('search', { name: '首页搜索' });
  await homeSearch.getByRole('searchbox').fill('儒家传承');
  await homeSearch.getByRole('button', { name: '搜索' }).click();
  await ready(page, '.lt-search-group');
  assert.match(await page.locator('.lt-search-group').filter({ hasText: '群像' }).innerText(), /儒家传承/);
  await page.goto(`${origin}/search?q=%E5%94%90&type=dynasty`);
  await ready(page, '[data-era-id="tang"]');
  await page.locator('[data-era-id="tang"]').click();
  await ready(page, '.lt-era-page');
  assert.match(await page.locator('.lt-era-hero').innerText(), /618—907/);
  assert.match(await page.locator('.lt-era-overview').innerText(), /李渊/);
  await page.locator('.lt-era-tabs a').filter({ hasText: '重要事件' }).click();
  await ready(page, '.lt-era-page');
  assert.match(page.url(), /tab=events/);
  await page.locator('a[data-entity-id="anshi-zhiluan"]').first().click();
  await ready(page, '.lt-event-page');
  assert.match(await page.locator('.lt-event-page').innerText(), /民变/);
  await page.locator('.lt-anchor-nav a[href="#event-sources"]').click();
  await page.waitForURL((url) => url.hash === '#event-sources');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'event-sources');
  await page.locator('[data-return-fallback]').click();
  await ready(page, '.lt-era-page');
  assert.match(page.url(), /eras\/tang\?tab=events/);
  await page.locator('.lt-era-tabs a').filter({ hasText: '关键人物' }).click();
  await page.locator('a[data-entity-id="li-bai"]').first().click();
  await ready(page, '.lt-person-page');
  // 关系面板默认显示关系图；列表视图才用「与 / ← / →」表述方向。
  assert.match(await page.locator('.lt-person-relations-panel').innerText(), /杜甫/);
  const expandGraph = page.locator('[data-graph-action="expand-modal"]');
  await expandGraph.click();
  await page.getByRole('dialog', { name: '人物关系大图' }).waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.lt-person-graph-dialog').waitFor({ state: 'detached' });
  assert.equal(await expandGraph.evaluate((button) => button === document.activeElement), true);
  await page.locator('.lt-local-graph-node[data-node-id="du-fu"] circle').first().click();
  await page.waitForURL('**/people/du-fu');
  await ready(page, '.lt-person-page');
  await page.locator('[data-return-fallback]').click();
  await page.waitForURL('**/people/li-bai');
  await ready(page, '.lt-person-page');
  await page.locator('[data-person-relation-mode="list"]').click();
  assert.match(await page.locator('.lt-person-relation-list-container').innerText(), /与 杜甫|← 杜甫|→ 杜甫/);
  await page.locator('[data-return-fallback]').click();
  await ready(page, '.lt-era-page');
  await page.locator('.lt-era-hero a[data-timeline-link]').click();
  await page.locator('body[data-timeline-ready="true"]').waitFor();
  assert.match(page.url(), /topic=tang/);
  assert.match(page.url(), /dynasty=tang/);
  assert.match(page.url(), /from=618&to=907/);

  await page.goto(`${origin}/people?dynasty=tang&category=poetry&sort=birth&view=grid`);
  await ready(page, '.lt-person-card');
  assert.ok((await page.locator('.lt-person-card').count()) >= 17);
  await page.evaluate(() => scrollTo(0, 500));
  const sourceScroll = await page.evaluate(() => scrollY);
  await page
    .locator('.lt-person-card h3 a[data-entity-kind="person"]')
    .nth(4)
    .evaluate((link: HTMLAnchorElement) => link.click());
  await ready(page, '.lt-person-page');
  await page.locator('[data-return-fallback]').click();
  await ready(page, '.lt-person-card');
  assert.match(page.url(), /category=poetry/);
  await page.waitForFunction((scroll) => scrollY === scroll, sourceScroll);
  await page.selectOption('[data-directory-param="sort"]', 'birth-desc');
  await ready(page, '.lt-person-card');
  assert.match(page.url(), /sort=birth-desc/);
  assert.doesNotMatch(page.url(), /page=/);

  await page.goto(`${origin}/people?dynasty=zhanguo&sort=birth&view=grid`);
  await ready(page, '.lt-person-card');
  assert.match((await page.locator('#people-results-summary').textContent()) ?? '', /162 位人物/);
  await page.locator('.lt-person-card h3 a[data-entity-kind="person"]').first().click();
  await ready(page, '.lt-person-page');
  await page.goto(`${origin}/people?dynasty=tang&category=poetry&view=grid`);
  await ready(page, '.lt-person-card');
  await page.locator('.lt-person-card h3 a[data-entity-id="li-bai"]').click();
  await ready(page, '.lt-person-page');
  // 关系面板默认显示关系图；切到列表后沿关系链接跳到杜甫。
  await page.locator('[data-person-relation-mode="list"]').click();
  await page.locator('.lt-relation-list a[data-entity-id="du-fu"]').first().click();
  await ready(page, '.lt-person-page');
  assert.equal(new URL(page.url()).pathname, '/people/du-fu');
  await page.goBack();
  await ready(page, '.lt-person-page');
  assert.equal(new URL(page.url()).pathname, '/people/li-bai');
  await page.locator('[data-return-fallback]').click();
  await ready(page, '.lt-directory-page');
  assert.equal(new URL(page.url()).pathname, '/people');
  assert.match(page.url(), /dynasty=tang&category=poetry/);
  await page.locator('.lt-person-card h3 a[data-entity-kind="person"]').first().click();
  await ready(page, '.lt-person-page');
  await page.goBack();
  await ready(page, '.lt-person-card');
  assert.equal(new URL(page.url()).pathname, '/people');

  await page.goto(`${origin}/people?q=%E8%AF%97%E8%AF%8D&sort=birth&view=grid`);
  await ready(page, '.lt-person-card');
  assert.ok((await page.locator('.lt-person-card').count()) > 0);
  await page.locator('.lt-person-card-monogram').first().click();
  await ready(page, '.lt-person-page');

  await page.goto(`${origin}/people?dynasty=invalid&page=999&sort=bad`);
  await ready(page, '.lt-directory-page');
  assert.match(await page.locator('.lt-notice').innerText(), /已忽略/);
  assert.match(await page.locator('.lt-empty-results').innerText(), /这一页没有结果/);
  await page.goto(`${origin}/events?dynasty=tang&type=rebellion&catalog=history&sort=year&view=list`);
  await ready(page, '.lt-event-directory-card');
  assert.equal(await page.locator('[data-entity-id="anshi-zhiluan"]').count(), 1);
  assert.match(await page.locator('.lt-event-directory-card').first().innerText(), /民变/);
  await page.goto(`${origin}/events?person=li-bai&sort=year&view=list`);
  await ready(page, '.lt-empty-results');
  assert.match(await page.locator('.lt-empty-results').innerText(), /没有符合当前条件的纪事/);

  await page.goto(`${origin}/collections/rujia-chuancheng?tab=members`);
  await ready(page, '.lt-collection-member-list');
  assert.equal(await page.locator('.lt-collection-member-list li').count(), 5);
  assert.match(await page.locator('.lt-collection-member-list').innerText(), /朱熹/);
  assert.doesNotMatch(await page.locator('.lt-collection-member-list').innerText(), /连续师承谱系。孔子→/);
  await page.goto(`${origin}/search?q=%E5%84%92%E5%AE%B6%E4%BC%A0%E6%89%BF&type=collection`);
  await ready(page, '.lt-search-group');
  assert.equal(await page.locator('.lt-search-group').count(), 1);

  await page.goto(`${origin}/eras/tang?tab=events`);
  await ready(page, '.lt-era-page');
  assert.match(await page.locator('.lt-event-directory-card').first().innerText(), /朝代\s*唐/);
  assert.doesNotMatch(await page.locator('.lt-event-directory-card').first().innerText(), /朝代\s*tang/);
  await page.goto(`${origin}/eras?q=%E5%94%90`);
  await ready(page, '[data-era-id="tang"]');
  await page.locator('[data-era-id="tang"]').click();
  await ready(page, '.lt-era-page');
  await page.locator('[data-return-fallback]').click();
  await ready(page, '.lt-directory-page');
  assert.match(page.url(), /eras\?q=/);
  assert.equal(await page.locator('main a[data-era-id]').count(), 1);
  await page.goto(`${origin}/collections?category=thought`);
  await ready(page, '.lt-collection-card');
  await page
    .locator('.lt-collection-card .lt-card-primary[href="/collections/rujia-chuancheng"]')
    .click({ position: { x: 8, y: 8 } });
  await ready(page, '.lt-collection-page');
  await page.locator('[data-return-fallback]').click();
  await ready(page, '.lt-collection-card');
  assert.match(page.url(), /category=thought/);
  await page.goto(`${origin}/collections/rujia-chuancheng?tab=timeline`);
  await ready(page, '.lt-member-timeline');
  assert.match(page.url(), /tab=timeline/);
  await page.goto(`${origin}/eras/xia?tab=collections`);
  await ready(page, '.lt-era-page');
  assert.doesNotMatch(page.url(), /tab=collections/);

  await page.goto(`${origin}/`);
  await ready(page, '.lt-home');
  await page.locator('.lt-main-nav a[href="/collections"]').click();
  await ready(page, '.lt-collection-card');
  await page.locator('.lt-collection-card .lt-card-primary').first().click();
  await ready(page, '.lt-collection-page');
  const collectionScroll = await page.evaluate(() => history.state.lantaiSource.scrollY);
  await page.goBack();
  await ready(page, '.lt-collection-card');
  await page.waitForFunction((scroll) => scrollY === scroll, collectionScroll);
  await page.locator('.lt-collection-card .lt-card-primary').first().click();
  await ready(page, '.lt-collection-page');
  await page.locator('.lt-era-tabs a[href*="tab=members"]').click();
  await ready(page, '.lt-collection-member-list');
  await page.locator('.lt-collection-member-list a[data-entity-kind="person"]').first().click();
  await ready(page, '.lt-person-page');
  await page.goBack();
  await ready(page, '.lt-collection-page');
  await page.locator('[data-return-fallback]').click();
  await ready(page, '.lt-collection-card');
  assert.equal(new URL(page.url()).pathname, '/collections');

  await page.goto(`${origin}/`);
  await ready(page, '.lt-home');
  await page.locator('.lt-main-nav a[href="/eras"]').click();
  await ready(page, 'main a[data-era-id]');
  await page.locator('[data-era-id="tang"]').click();
  await ready(page, '.lt-era-page');
  const eraScroll = await page.evaluate(() => history.state.lantaiSource.scrollY);
  await page.goBack();
  await ready(page, 'main a[data-era-id]');
  await page.waitForFunction((scroll) => scrollY === scroll, eraScroll);

  await page.route('**/data/people.json', (route) => route.fulfill({ status: 500, body: 'failed' }));
  await page.goto(`${origin}/`);
  await ready(page, '.lt-home');
  assert.equal(await page.locator('.lt-home-search').count(), 1);
  await page.unroute('**/data/people.json');

  await page.route('**/data/eras.json', (route) => route.fulfill({ status: 500, body: 'failed' }));
  await page.goto(`${origin}/people?dynasty=tang&view=grid`);
  await ready(page, '.lt-person-card');
  assert.ok((await page.locator('.lt-person-card').count()) > 0);
  await page.unroute('**/data/eras.json');
  await page.route('**/data/eras.json', (route) => route.fulfill({ status: 500, body: 'failed' }));
  await page.goto(`${origin}/`);
  await ready(page, '.lt-home');
  assert.match(await page.locator('.lt-home-recommendations').first().innerText(), /暂时无法加载/);
  await page.locator('[data-retry="eras"]').click();
  await page.unroute('**/data/eras.json');
  await page.locator('[data-retry="eras"]').click();
  await ready(page, '.lt-home-era-list a[data-era-id]');
  await page.route('**/data/people.json', (route) => route.fulfill({ status: 500, body: 'failed' }));
  await page.goto(`${origin}/people`);
  await page.waitForFunction(() => document.querySelector('.lt-state-page')?.textContent?.includes('暂时无法加载页面'));
  assert.match(await page.locator('.lt-state-page').innerText(), /暂时无法加载页面/);
  await page.unroute('**/data/people.json');
  await page.locator('[data-retry]').click();
  await ready(page, '.lt-person-card');

  for (const [width, height] of [
    [1440, 900],
    [768, 1024],
    [390, 844],
    [320, 568],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const [name, path] of [
      ['home', '/'],
      ['people', '/people?dynasty=tang&view=grid'],
      ['events', '/events?dynasty=tang&view=list'],
      ['era', '/eras/tang'],
      ['collections', '/collections'],
    ] as const) {
      await page.goto(`${origin}${path}`);
      await ready(page);
      await noOverflow(page);
      await page.screenshot({
        path: join(screenshotDir, `m4-${name}-${width}.png`),
        fullPage: name === 'home' || name === 'era',
      });
    }
  }
  await page.goto(`${origin}/people?dynasty=tang&view=grid`);
  await ready(page, '[data-facet-roles-trigger]');
  const rolesTrigger = page.locator('[data-facet-roles-trigger]');
  await rolesTrigger.click();
  assert.equal(await page.locator('.lt-pf-more').getAttribute('open'), '');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.lt-pf-more').getAttribute('open'), null);
  assert.equal(await rolesTrigger.evaluate((button) => button === document.activeElement), true);
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
  await noOverflow(page);
  assert.equal(await rolesTrigger.isVisible(), true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true);

  await page.goto(`${origin}/#history/event/anshi-zhiluan`);
  await page.waitForSelector('.timeline-app #card.show');
  assert.match(await page.locator('#card-body').innerText(), /安史之乱/);
  assert.deepEqual(errors, []);
});

for (const mobile of [false, true]) {
  test(`人物关系查找：${mobile ? '手机' : '桌面'}定位同一人的节点和关系，清空回原阅读位置`, async (t) => {
    const browser = await openBrowser(t);
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      hasTouch: mobile,
      isMobile: mobile,
      reducedMotion: 'reduce',
    });
    await page.route(/^https:\/\/(?:vibefriends\.com|umami\.geolyze\.org)\//, (route) => route.abort());
    await page.goto(`${origin}/people/li-long-ji#person-relations`);
    await ready(page);
    await page.evaluate(() => document.fonts.ready);
    const panel = page.locator('.lt-person-relations-panel');
    const box = panel.getByRole('combobox', { name: '查找关系人物' });
    const clear = panel.getByRole('button', { name: '清空查找' });
    const graph = panel.getByRole('button', { name: '关系图', exact: true });
    const list = panel.getByRole('button', { name: '列表', exact: true });
    const family = panel.locator('[data-graph-filter="kin"]');
    const all = panel.locator('[data-graph-filter="all"]');
    const node = panel.locator('[data-node-id].is-located');
    const rows = panel.locator('li[data-relation-person].is-located');
    const edges = panel.locator('.lt-local-graph-edge.is-located');
    const overview = panel.locator('svg.lt-local-graph-svg');
    const activate = (locator: Locator) => (mobile ? locator.tap() : locator.click());
    const screenshot = async (state: string) => {
      const dir = process.env.M4_SCREENSHOT_DIR;
      if (!dir) return;
      mkdirSync(dir, { recursive: true });
      const path = join(dir, `relations-${mobile ? 'mobile' : 'desktop'}-${state}.png`);
      if (state === 'graph') {
        await panel.evaluate((section) => {
          const finder = section.querySelector<HTMLElement>('[data-relation-finder]')!;
          const figure = section.querySelector('.lt-local-graph-svg-box')!;
          const belowFinder = parseFloat(getComputedStyle(finder).top) + finder.offsetHeight + 8;
          window.scrollBy({ top: figure.getBoundingClientRect().top - belowFinder, behavior: 'instant' });
        });
      }
      await page.screenshot({ path });
    };
    async function choose(query: string, display: string) {
      await box.fill(query);
      const option = panel.getByRole('option', { name: new RegExp(display) });
      await option.waitFor();
      if (mobile) await option.tap();
      else {
        await box.press('ArrowDown');
        await box.press('Enter');
      }
    }
    async function tapWire(wire: Locator) {
      const hit = await wire.evaluate((edge) => {
        const path = edge.querySelector<SVGGeometryElement>('path, line')!;
        const matrix = path.getScreenCTM()!;
        // 沿图上实际连线命中，不借助对应的文字、列表或 DOM 事件。
        for (const fraction of [0.35, 0.65, 0.25, 0.75, 0.5]) {
          const point = path.getPointAtLength(path.getTotalLength() * fraction).matrixTransform(matrix);
          if (edge.contains(document.elementFromPoint(point.x, point.y))) return { x: point.x, y: point.y };
        }
        return null;
      });
      assert.ok(hit, '当前视窗内必须能直接点中人物之间的连线');
      if (mobile) await page.touchscreen.tap(hit.x, hit.y);
      else await page.mouse.click(hit.x, hit.y);
    }
    async function located(id: string, types: string[]) {
      assert.deepEqual(await node.evaluateAll((items) => items.map((item) => item.getAttribute('data-node-id'))), [id]);
      assert.deepEqual(
        await rows.evaluateAll((items) => items.map((item) => item.getAttribute('data-relation-person'))),
        types.map(() => id),
      );
      assert.deepEqual(
        await rows.evaluateAll((items) => items.map((item) => item.getAttribute('data-relation-type')).sort()),
        types,
      );
      assert.deepEqual(
        await edges.evaluateAll(
          (items, id) =>
            items
              .map((edge) => {
                if ([edge.getAttribute('data-source'), edge.getAttribute('data-target')].includes(id))
                  return edge.getAttribute('data-edge-type');
                return '端点错误';
              })
              .sort(),
          id,
        ),
        types,
      );
      assert.equal(new URL(page.url()).pathname, '/people/li-long-ji', '定位不应跳到列传');
    }

    // 姓名和别名都能显示同一个规范名。键盘确认输入法候选字不能选中人物。
    await box.fill('李');
    assert.ok((await panel.getByRole('option').count()) > 1);
    await box.fill('本图没有这个人');
    assert.equal(await panel.getByRole('option').count(), 0);
    assert.match(await panel.locator('[data-relation-status]').innerText(), /没|未|0/);
    await box.fill('杨玉环');
    await box.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
    assert.equal(await node.count(), 0);
    await choose('杨玉环', '杨贵妃');
    await located('yang-yu-huan', ['kin', 'ruler-subject']);
    assert.equal(await rows.filter({ visible: true }).count(), 2);
    await activate(family);
    await located('yang-yu-huan', ['kin']);
    assert.equal(await box.inputValue(), '杨玉环');
    await activate(list);
    assert.equal(await panel.locator('li[data-relation-person]:visible').count(), 1);
    await activate(graph);
    await activate(panel.locator('[data-graph-filter="peer"]'));
    assert.equal(await box.inputValue(), '杨玉环');
    assert.match(await panel.locator('[data-relation-status]').innerText(), /杨贵妃没有「同僚」关系/);
    assert.equal(await rows.count(), 0);
    await activate(all);
    await located('yang-yu-huan', ['kin', 'ruler-subject']);
    await noOverflow(page);
    await screenshot('graph');
    await activate(clear);

    // 从长列表中段的一个真实人物开始读，无须滚回查找框。李白不属于原来的亲族筛选。
    await activate(family);
    await activate(list);
    const reference = panel.locator('li[data-relation-person="wu-hui-fei"]');
    await reference.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const rowTop = () => reference.evaluate((el) => el.getBoundingClientRect().top);
    const before = await rowTop();
    assert.ok(
      await box.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === el;
      }),
      '在武惠妃的关系条目处，查找框必须实际可点',
    );
    await activate(box);
    await choose('李太白', '李白');
    await located('li-bai', ['ruler-subject']);
    assert.equal(await panel.locator('li[data-relation-person]:visible').count(), 38, '全部分类的列表保留周围关系条目');
    const rect = await rows.boundingBox();
    assert.ok(rect && rect.y >= 0 && rect.y < page.viewportSize()!.height, '列表应滚到李白');
    await screenshot('list');
    await activate(panel.locator('[data-relation-switch]'));
    assert.equal(await graph.getAttribute('aria-pressed'), 'true');
    assert.equal(await all.getAttribute('aria-pressed'), 'true');
    assert.ok(await node.isVisible());
    assert.equal(await rows.count(), 1);
    if (mobile) await clear.tap();
    else await clear.press('Enter');
    assert.equal(await list.getAttribute('aria-pressed'), 'true');
    assert.equal(await family.getAttribute('aria-pressed'), 'true');
    assert.equal(await node.count(), 0);
    assert.equal(await rows.count(), 0);
    assert.equal(await edges.count(), 0);
    const after = await rowTop();
    assert.ok(Math.abs(after - before) <= 2, `武惠妃条目：${before} → ${after}px`);
    await screenshot('restored');

    // 即使小图只看亲族，大图也先打开完整人物网络。
    await activate(graph);
    const expand = panel.locator('[data-graph-action="expand-modal"]');
    const originalBox = await overview.getAttribute('viewBox');
    assert.equal(await overview.locator('[data-edge-type]').count(), 38);
    await expand.scrollIntoViewIfNeeded();
    const chapterY = await page.evaluate(() => window.scrollY);
    await activate(expand);
    const dialog = page.getByRole('dialog', { name: '人物关系大图' });
    await dialog.getByRole('combobox', { name: '查找关系人物' }).waitFor();
    const adoption = /(?=.*安禄山)(?=.*杨贵妃)(?=.*亲族)/;
    const adoptionNote = '禄山拜贵妃为义母，极尽谄媚进出禁中无阻';
    const scopes = dialog.getByRole('group', { name: '关系网范围' });
    const everyone = scopes.getByRole('button', { name: /全部人物/ });
    const court = scopes.getByRole('button', { name: '宫廷与边镇' });
    const poetry = scopes.getByRole('button', { name: '诗人交游' });
    async function expectFullNetwork() {
      await everyone.waitFor();
      assert.deepEqual(await scopes.getByRole('button').allInnerTexts(), ['全部人物 37', '宫廷与边镇', '诗人交游']);
      assert.equal(await everyone.getAttribute('aria-pressed'), 'true');
      assert.equal(await all.getAttribute('aria-pressed'), 'true');
      assert.equal(await box.inputValue(), '');
      assert.ok(await overview.isVisible());
      await overview.getByRole('button', { name: adoption }).waitFor();
      assert.equal(await overview.locator('[data-node-id]:not(.is-center):not(.is-hidden)').count(), 37);
    }
    async function closeDialog() {
      if (mobile) await activate(dialog.getByRole('button', { name: '关闭大图' }));
      else await page.keyboard.press('Escape');
      await page.locator('dialog.lt-person-graph-dialog').waitFor({ state: 'detached' });
    }
    await expectFullNetwork();
    await screenshot('opening');
    await activate(court);
    const openingEdge = dialog.getByRole('button', { name: adoption });
    await openingEdge.waitFor();
    assert.equal(await overview.isVisible(), false);
    for (const type of ['亲族', '君臣']) {
      assert.ok(
        await dialog.getByRole('button', { name: new RegExp(`(?=.*李隆基)(?=.*杨贵妃)(?=.*${type})`) }).isVisible(),
      );
    }
    await tapWire(openingEdge);
    await dialog.getByText(adoptionNote, { exact: true }).waitFor();
    await screenshot('court-note');
    await closeDialog();
    assert.equal(await family.getAttribute('aria-pressed'), 'true', '关闭后恢复小图原来的亲族筛选');
    await activate(expand);
    await expectFullNetwork();
    await activate(poetry);
    const poets = dialog.getByRole('button', { name: /(?=.*李白)(?=.*杜甫)(?=.*同僚)/ });
    await poets.waitFor();
    await tapWire(poets);
    const poetryNote = dialog.getByText('杜甫少与李白齐名，时号李杜，尝从白及高适过汴州登吹台', { exact: true });
    await poetryNote.waitFor();
    const poetryTop = await dialog.evaluate((element) => element.scrollTop);
    await activate(box);
    await choose('杨太真', '杨贵妃');
    await located('yang-yu-huan', ['kin', 'ruler-subject']);
    await activate(clear);
    await poetryNote.waitFor();
    assert.ok(await poets.isVisible());
    assert.equal(await dialog.evaluate((element) => element.scrollTop), poetryTop, '回到搜索前的诗人交游图和阅读位置');
    await noOverflow(page);

    // 从任一专题退出再打开，都回到全部人物；大图自己的筛选、缩放则在清空搜索时保留。
    await closeDialog();
    await activate(expand);
    await expectFullNetwork();
    await activate(family);
    await activate(dialog.getByRole('button', { name: '放大关系图', exact: true }));
    const zoomedBox = await overview.getAttribute('viewBox');
    assert.notEqual(zoomedBox, originalBox, '先在大图调整取景，再从当前视图查找');
    const readListInDialog = mobile || (await dialog.evaluate((el) => el.scrollHeight <= el.clientHeight));
    if (readListInDialog) await activate(list);
    const dialogTop = await dialog.evaluate((el) => {
      el.scrollTop = Math.min(160, el.scrollHeight - el.clientHeight);
      return el.scrollTop;
    });
    assert.ok(dialogTop > 0, '在大图内实际滚动后查找');
    await activate(box);
    await choose('杨太真', '杨贵妃');
    await located('yang-yu-huan', ['kin']);
    assert.equal(await family.getAttribute('aria-pressed'), 'true');
    if (readListInDialog) await activate(panel.locator('[data-relation-switch]'));
    await activate(all);
    await located('yang-yu-huan', ['kin', 'ruler-subject']);
    await activate(family);
    await located('yang-yu-huan', ['kin']);
    assert.equal(await box.inputValue(), '杨太真');
    assert.deepEqual(
      await dialog
        .locator('[data-explorer-edge]')
        .evaluateAll((edges) => [...new Set(edges.map((edge) => edge.getAttribute('data-type')))]),
      ['kin'],
    );
    await activate(all);
    const explorer = dialog.locator('[data-relation-explorer]');
    const empress = explorer.locator('[data-explorer-person="yang-yu-huan"][aria-current="true"]');
    await empress.waitFor();
    assert.equal(await empress.count(), 1, '两条直接关系共用一个杨贵妃节点');
    assert.equal(await rows.filter({ visible: true }).count(), 2);
    assert.match((await rows.allInnerTexts()).join('；'), /册贵妃，马嵬赐死/);
    const emperorEdges = explorer.locator('[data-explorer-edge][data-source="li-long-ji"][data-target="yang-yu-huan"]');
    assert.deepEqual(
      await emperorEdges.evaluateAll((items) => items.map((item) => item.getAttribute('data-type')).sort()),
      ['kin', 'ruler-subject'],
    );
    for (const title of ['亲族', '君臣']) {
      assert.equal(await emperorEdges.getByText(title, { exact: true }).isVisible(), true, '图上直接显示关系名称');
    }
    const kinship = explorer.getByRole('button', { name: adoption });
    await kinship.waitFor();
    const coveredLabels = await explorer.locator('svg text').evaluateAll((items) =>
      items.flatMap((item, i) => {
        const a = item.getBoundingClientRect();
        return items
          .slice(i + 1)
          .filter((other) => {
            const b = other.getBoundingClientRect();
            return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
          })
          .map((other) => [item.textContent, other.textContent]);
      }),
    );
    assert.deepEqual(coveredLabels, [], '聚焦关系图中的姓名与关系文字不应相互遮挡');
    await kinship.scrollIntoViewIfNeeded();
    await tapWire(kinship);
    const note = explorer.locator('[data-explorer-note]');
    await note.getByText(adoptionNote, { exact: true }).waitFor();
    assert.equal(await kinship.getAttribute('aria-pressed'), 'true');
    assert.equal(await empress.isVisible(), true, '点线不应导航离开或改选杨贵妃');
    await noOverflow(page);
    await screenshot('detail');
    await activate(clear);
    assert.ok(await dialog.isVisible());
    assert.equal(await family.getAttribute('aria-pressed'), 'true');
    assert.equal(await overview.getAttribute('viewBox'), zoomedBox, '清空应保留大图原取景');
    assert.equal(await kinship.isVisible(), false);
    const restoredDialogTop = await dialog.evaluate((el) => el.scrollTop);
    assert.ok(Math.abs(restoredDialogTop - dialogTop) <= 2, `大图滚动：${dialogTop} → ${restoredDialogTop}`);
    if (readListInDialog) {
      assert.equal(await list.getAttribute('aria-pressed'), 'true');
      await activate(graph);
    }
    await closeDialog();
    assert.equal(await overview.getAttribute('viewBox'), originalBox, '大图取景不能传到小图');
    assert.equal(await overview.locator('[data-edge-type]').count(), 38, '小图仍只画直接关系');
    assert.equal(await panel.locator('[data-explorer-edge]').count(), 0);
    assert.ok(await expand.evaluate((el) => el === document.activeElement));
    assert.ok(Math.abs((await page.evaluate(() => window.scrollY)) - chapterY) <= 2);
    await choose('杨太真', '杨贵妃');
    await activate(expand);
    await expectFullNetwork();
    await closeDialog();
    assert.equal(await box.inputValue(), '杨太真');
    await located('yang-yu-huan', ['kin']);
    t.diagnostic(
      `杨贵妃：亲族、君臣；已点选与安禄山的义母注记；武惠妃距视口顶 ${before} → ${after}px；大图滚动 ${dialogTop} → ${restoredDialogTop}px`,
    );
  });
}

test('跨朝代人物大图：多重关系、单一关系和稠密网在桌面与触屏都可读', async (t) => {
  const { edges } = JSON.parse(readFileSync('public/data/relations-graph.json', 'utf8')) as RelationGraphIndex;
  const direct = edges.filter((edge) => edge.source === 'cao-cao' || edge.target === 'cao-cao');
  const neighbors = new Set(direct.map((edge) => (edge.source === 'cao-cao' ? edge.target : edge.source)));
  const neighborEdges = edges.filter((edge) => neighbors.has(edge.source) && neighbors.has(edge.target));
  assert.ok(neighbors.size >= 80 && neighborEdges.length >= 200, '曹操应覆盖八十位以上关联人物和至少两百条邻人关系');
  const browser = await openBrowser(t);
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      hasTouch: mobile,
      isMobile: mobile,
      reducedMotion: 'reduce',
    });
    const activate = (item: Locator) => (mobile ? item.tap() : item.click());
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const dialog = page.getByRole('dialog', { name: '人物关系大图' });
    const net = dialog.locator('[data-relation-viewport]');
    const expand = page.getByRole('button', { name: '展开大图' });
    async function open(id: string, name: string, count: number) {
      await page.goto(`${origin}/people/${id}#person-relations`);
      await activate(expand);
      await net.waitFor();
      assert.equal(await dialog.locator('#person-relations span').textContent(), `${name}的人物关系网`);
      const scopes = dialog.getByRole('group', { name: '关系网范围' }).getByRole('button');
      assert.deepEqual(await scopes.allInnerTexts(), [`全部人物 ${count}`]);
      assert.equal(await scopes.getAttribute('aria-pressed'), 'true');
      return dialog.getByRole('combobox', { name: '查找关系人物' });
    }
    const search = await open('guan-yu', '关羽', 17);
    await net.locator('.lt-network-cross').first().waitFor();
    await activate(dialog.getByRole('button', { name: '放大关系图', exact: true }));
    const zoom = await net.getAttribute('viewBox');
    await activate(search);
    await search.fill('刘玄德');
    await activate(dialog.getByRole('option', { name: /刘备/ }));
    const focus = dialog.locator('[data-relation-explorer]');
    await focus.locator('[data-explorer-person="liu-bei"][aria-current="true"]').waitFor();
    assert.equal(await dialog.locator('li[data-relation-person="liu-bei"][aria-current="true"]:visible').count(), 2);
    assert.match(await dialog.locator('.lt-explore-list-heading').innerText(), /与关羽的关系/);
    for (const type of ['亲族', '君臣']) {
      const edge = focus.getByRole('button', { name: new RegExp(`(?=.*关羽)(?=.*刘备)(?=.*${type})`) });
      assert.ok(await edge.isVisible());
    }
    const cross = focus.getByRole('button', { name: /(?=.*刘备)(?=.*张飞)(?=.*君臣)/ });
    await activate(cross.locator('text'));
    assert.match(await focus.locator('[data-explorer-note]').innerText(), /少与关羽俱事，任至车骑/);
    await activate(dialog.getByRole('button', { name: '清空查找' }));
    assert.equal(await net.getAttribute('viewBox'), zoom);
    await activate(dialog.getByRole('button', { name: '关闭大图' }));
    await activate(expand);
    await net.waitFor();
    assert.equal(await dialog.locator('output[aria-label="缩放比例"]').textContent(), '100%');

    await open('a-nige', '阿尼哥', 1);
    assert.equal(await dialog.locator('.lt-graph-filters').count(), 0);
    assert.equal(await net.locator('[data-network-wire]').count(), 1);
    await net.scrollIntoViewIfNeeded();
    const point = await net.locator('.lt-network-wire-hit').evaluate((el) => {
      const line = el as unknown as SVGLineElement;
      const p = line.getPointAtLength(line.getTotalLength() / 2).matrixTransform(line.getScreenCTM()!);
      return { x: p.x, y: p.y };
    });
    if (mobile) await page.touchscreen.tap(point.x, point.y);
    else await page.mouse.click(point.x, point.y);
    assert.match(await dialog.locator('.lt-network-reading').innerText(), /监建大都白塔/);

    await page.goto(`${origin}/people/an-qing-xu#person-relations`);
    await activate(expand);
    await net.waitFor();
    await search.fill('大燕皇帝');
    for (const [id, display] of [
      ['an-lu-shan', '安禄山'],
      ['shi-si-ming', '史思明'],
    ]) {
      await activate(dialog.getByRole('option', { name: new RegExp(display) }));
      await dialog.locator(`[data-explorer-person="${id}"][aria-current="true"]`).waitFor();
      assert.ok(await dialog.locator(`li[data-relation-person="${id}"][aria-current="true"]`).count());
      await activate(dialog.getByRole('button', { name: '清空查找' }));
      await search.fill('大燕皇帝');
    }

    await open('cao-cao', '曹操', neighbors.size);
    await dialog
      .getByText(`${neighbors.size} 位关联人物 · ${direct.length} 条直接关系 · ${neighborEdges.length} 条人物间关系`)
      .waitFor();
    assert.equal(await net.locator('[data-node-id]').count(), neighbors.size + 1);
    await noOverflow(page);
    await page.goto(`${origin}/people/bi-sheng`);
    await ready(page);
    assert.equal(await expand.count(), 0);
    assert.deepEqual(errors, []);
    await page.close();
  }
});

test('大图总览：鼠标停在直接线、横向线和交叠处，始终命中同一条线', async (t) => {
  const browser = await openBrowser(t);
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  await page.goto(`${origin}/people/li-long-ji#person-relations`);
  await page.getByRole('button', { name: '展开大图' }).click();
  const graph = page.locator('dialog svg[data-relation-viewport]');
  const adopted = /(?=.*安禄山)(?=.*杨贵妃)(?=.*亲族)/;
  await graph.getByRole('button', { name: adopted }).waitFor();
  for (const subject of ['直接线', '横向线', '交叠处']) {
    await page.mouse.move(0, 0);
    const point = await graph.evaluate((svg, subject) => {
      const wires = [...svg.querySelectorAll<SVGGElement>('[data-network-wire]')];
      for (const wire of wires) {
        const name = wire.getAttribute('aria-label')!;
        if (subject === '直接线' && !name.includes('李隆基与宋璟')) continue;
        if (subject === '横向线' && !name.includes('安禄山与杨贵妃')) continue;
        const line = wire.querySelector<SVGLineElement>('.lt-network-wire-hit')!;
        const ctm = line.getScreenCTM()!;
        const width = parseFloat(getComputedStyle(line).strokeWidth);
        const start = line.getPointAtLength(0).matrixTransform(ctm);
        const end = line.getPointAtLength(line.getTotalLength()).matrixTransform(ctm);
        const dx = end.x - start.x,
          dy = end.y - start.y,
          length = Math.hypot(dx, dy);
        for (const fraction of [0.5, 0.3, 0.7, 0.2, 0.8]) {
          for (const side of [-1, 1]) {
            const offset = subject === '交叠处' ? 0 : side * 0.38 * width * Math.hypot(ctm.a, ctm.b);
            const x = Math.round(start.x + fraction * dx - (offset * dy) / length);
            const y = Math.round(start.y + fraction * dy + (offset * dx) / length);
            if (!wire.contains(document.elementFromPoint(x, y))) continue;
            if (subject === '交叠处') {
              const ends = [wire.dataset.source, wire.dataset.target];
              const otherWire = document.elementsFromPoint(x, y).some((el) => {
                const other = el.closest<SVGGElement>('[data-network-wire]');
                return other && !ends.includes(other.dataset.source) && !ends.includes(other.dataset.target);
              });
              if (!otherWire) continue;
            }
            return { name, x, y, width };
          }
        }
      }
      return null;
    }, subject);
    assert.ok(point, `找到${subject}的实际命中坐标`);
    const wire = graph.getByRole('button', { name: point.name, exact: true });
    await page.mouse.move(point.x, point.y);
    const stable = await wire.evaluate(async (el, point) => {
      const hit = el.querySelector('.lt-network-wire-hit')!;
      // 覆盖旧版 200ms 的描边过渡；指针保持不动。
      const start = performance.now();
      do {
        await new Promise(requestAnimationFrame);
        if (
          !el.matches(':hover') ||
          !el.contains(document.elementFromPoint(point.x, point.y)) ||
          parseFloat(getComputedStyle(hit).strokeWidth) !== point.width
        )
          return false;
      } while (performance.now() - start < 260);
      return true;
    }, point);
    assert.ok(stable, `${subject}：${point.name} 的 hover 与透明命中宽度应保持稳定`);
    await page.mouse.click(point.x, point.y);
    assert.equal(await wire.getAttribute('aria-pressed'), 'true');
    const note = page.locator('dialog .lt-network-reading');
    assert.equal(await note.locator('strong').innerText(), point.name);
    if (subject === '横向线') assert.match(await note.innerText(), /禄山拜贵妃为义母/);
  }
});

test('纪事人物筛选按别名即时选择与清除，取消输入保留原人物', async (t) => {
  const browser = await openBrowser(t);
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      hasTouch: mobile,
      isMobile: mobile,
    });
    const activate = (item: Locator) => (mobile ? item.tap() : item.click());
    const form = page.locator('.lt-ev-tools');
    const open = async () => {
      await activate(form.locator('summary'));
    };
    await page.goto(`${origin}/events?sort=year-desc`);
    await ready(page);
    await open();
    const field = form.getByRole('combobox', { name: '相关人物' });
    assert.equal(await form.locator('select[name="person"]').count(), 0);
    await field.fill('武媚娘');
    const wu = form.getByRole('option', { name: /武则天.*别名：武媚娘/ });
    await wu.waitFor();
    if (mobile) await activate(wu);
    else {
      await field.dispatchEvent('compositionstart');
      await field.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
      assert.equal(new URL(page.url()).searchParams.get('person'), null);
      await field.dispatchEvent('compositionend');
      await field.press('ArrowDown');
      assert.equal(await field.getAttribute('aria-activedescendant'), await wu.getAttribute('id'));
      await field.press('Enter');
    }
    await page.waitForURL((url) => url.searchParams.get('person') === 'wu-zetian');
    await page.getByRole('heading', { name: /条纪事.*武则天/ }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('sort'), 'year-desc');
    assert.equal(await form.locator('summary').evaluate((el) => el === document.activeElement), true);
    await open();
    assert.equal(await field.inputValue(), '武则天');
    await field.fill('刘邦');
    await form.getByRole('option', { name: /汉高祖.*刘邦/ }).waitFor();
    if (mobile) await activate(form.getByRole('button', { name: '取消' }));
    else await field.press('Escape');
    assert.equal(await field.inputValue(), '武则天');
    assert.equal(new URL(page.url()).searchParams.get('person'), 'wu-zetian');
    assert.equal(await field.getAttribute('aria-expanded'), 'false');
    await activate(form.getByRole('button', { name: '清除' }));
    await page.waitForURL((url) => !url.searchParams.get('person'));
    await ready(page, '.lt-ev-record');
    await open();
    assert.equal(await field.inputValue(), '');
    await page.goto(`${origin}/events?dynasty=tang&type=rebellion&person=liu-bang&sort=year-desc&view=grid`);
    await activate(page.getByRole('link', { name: '移除人物' }));
    await page.getByRole('heading', { name: /4 条纪事.*唐.*民变/ }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('sort'), 'year-desc');
    assert.equal(new URL(page.url()).searchParams.get('view'), 'grid');
    await open();
    await field.fill('刘邦');
    await form.getByText('当前纪事中没有匹配的人物').waitFor();
    assert.equal(await form.getByRole('option').count(), 0);
    await field.fill('杨太真');
    await activate(form.getByRole('option', { name: /杨贵妃/ }));
    await page.getByRole('heading', { name: /1 条纪事.*杨贵妃/ }).waitFor();
    await page.locator('.lt-index-results').getByRole('link', { name: '安史之乱', exact: true }).first().waitFor();
    await page.close();
  }
});

test('人物简介内链：从刘启读西汉窦太后，再回到原年表', async (t) => {
  const browser = await openBrowser(t);
  const source =
    '/timeline?topic=han&view=overview&line=people&person=liu-qi&from=-219&to=-74&layers=people%2Cwar%2Chistory&scroll=0';
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1684, height: 993 },
      hasTouch: mobile,
      isMobile: mobile,
    });
    const activate = async (link: Locator) => {
      if (mobile) await link.tap();
      else {
        await link.focus();
        await page.keyboard.press('Enter');
      }
    };

    await page.goto(origin + source);
    const bio = page.locator('#card.show [data-person-bio="liu-qi"]');
    if (mobile) await activate(page.getByRole('button', { name: '展开资料' }));
    const mother = bio.getByRole('link', { name: '窦太后', exact: true });
    await mother.waitFor();
    const snippet = await bio.innerText();
    assert.equal(snippet.split('窦太后').length - 1, 2);
    assert.equal(await mother.count(), 1);
    assert.equal(await mother.getAttribute('href'), '/people/dou-yifang');
    assert.equal(
      await mother.evaluate((link) => {
        const before = document.createRange();
        before.selectNodeContents(link.closest('[data-person-bio]')!);
        before.setEndBefore(link);
        return before.toString();
      }),
      snippet.slice(0, snippet.indexOf('窦太后')),
    );
    assert.match(snippet, /与匈奴约和亲/);
    assert.equal(await bio.getByRole('link').filter({ hasText: '匈奴' }).count(), 0);
    const timelineUrl = page.url();
    await mother.evaluate((link) => link.scrollIntoView({ block: 'center', behavior: 'instant' }));
    if (!mobile) await mother.focus();
    const cardTop = await page.locator('#card-body').evaluate((card) => card.scrollTop);
    assert.ok(cardTop > 0, '从卡片中段进入列传');
    await activate(mother);
    await ready(page, '.lt-person-page');
    assert.equal(new URL(page.url()).pathname, '/people/dou-yifang');
    assert.equal(await page.locator('h1').innerText(), '窦太后');
    assert.match(await page.locator('.lt-person-page').innerText(), /景帝之母/);

    await activate(page.locator('[data-return-fallback]'));
    await mother.waitFor();
    await page.waitForFunction(() => !document.body.dataset.timelineRestoring);
    assert.equal(page.url(), timelineUrl);
    assert.equal(await bio.innerText(), snippet);
    await page.waitForFunction(
      (top) => Math.abs((document.querySelector('#card-body')?.scrollTop ?? -2) - top) <= 1,
      cardTop,
    );
    if (!mobile) assert.equal(await mother.evaluate((link) => link === document.activeElement), true);
    t.diagnostic(
      `${mobile ? '手机' : '桌面'}：返回刘启，年表 ${new URL(page.url()).searchParams.get('from')}—${new URL(page.url()).searchParams.get('to')}，卡内滚动 ${cardTop}px`,
    );

    await activate(page.locator('#card [data-open-detail]'));
    await ready(page, '.lt-person-bio');
    const fullBio = page.locator('.lt-person-bio');
    assert.equal(await fullBio.locator('p').first().innerText(), snippet);
    assert.equal(
      await fullBio.getByRole('link', { name: '窦太后', exact: true }).getAttribute('href'),
      '/people/dou-yifang',
    );
    await noOverflow(page);
    await page.close();
  }
});

test('人物经历和作品注记：列传、群像、作品搜索都能读到同一位杜甫', async (t) => {
  const browser = await openBrowser(t);
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      hasTouch: mobile,
      isMobile: mobile,
    });
    for (const [route, selector, fragment] of [
      ['/people/li-bai#person-experiences', '.lt-person-experience-note', '杜甫、高适相会'],
      ['/people/li-bai#person-works', '.lt-person-work-list article', '戏赠杜甫'],
      ['/collections/shengtang-shiren?tab=works', '.lt-collection-work', '戏赠杜甫'],
      ['/search?q=' + encodeURIComponent('戏赠杜甫'), '.lt-search-work-card', '戏赠杜甫'],
    ]) {
      await page.goto(origin + route);
      const section = page.locator(selector).filter({ hasText: fragment }).first();
      const link = section.getByRole('link', { name: '杜甫', exact: true });
      await link.waitFor();
      assert.equal(await link.getAttribute('href'), '/people/du-fu');
      assert.equal(await section.locator('h3 a.lt-bio-link, details a.lt-bio-link').count(), 0);
      if (mobile) await link.tap();
      else await link.click();
      await page.waitForURL((url) => url.pathname === '/people/du-fu');
      await ready(page, '.lt-person-page');
      assert.match(await page.locator('h1').innerText(), /杜甫/);
    }
    await page.close();
  }
});

test('列传按时期和身份即时交叉筛选，手机与桌面使用同一组结果', async (t) => {
  const browser = await openBrowser(t);
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      hasTouch: mobile,
      isMobile: mobile,
    });
    const activate = (item: Locator) => (mobile ? item.tap() : item.click());
    const summary = page.locator('#people-results-summary');
    const roles = page.locator('[data-facet-roles-trigger]');
    const field = page.getByRole('searchbox', { name: '查找身份' });
    const period = page.getByRole('combobox', { name: '所属时期' });
    const pickPeriod = async (id: string, label: string) => {
      if (mobile) await period.selectOption({ label });
      else await activate(page.locator(`[data-facet-key="period:${id}"]`));
    };
    await page.goto(`${origin}/people?category=general&page=2&sort=birth-desc&view=list`);
    await ready(page, '#people-results-summary');
    if (mobile) assert.equal(await period.locator('option', { hasText: '西周（2）' }).count(), 1);
    else assert.equal(await page.locator('[data-facet-key="period:xizhou"] small').textContent(), '2');
    await pickPeriod('xizhou', '西周（2）');
    await page.waitForFunction(() => document.querySelector('#people-results-summary strong')?.textContent === '2');
    const params = new URL(page.url()).searchParams;
    assert.equal(params.get('dynasty'), 'xizhou');
    assert.equal(params.get('category'), 'general');
    assert.equal(params.get('view'), 'list');
    assert.equal(params.get('sort'), 'birth-desc');
    assert.equal(params.has('page'), false);
    assert.match((await summary.textContent())!, /西周 · 名将/);
    const names = await page.locator('.lt-roster-name').allTextContents();
    assert.deepEqual(names.sort(), ['伯士', '南仲']);
    assert.equal(
      await page.evaluate(() =>
        document.activeElement?.matches('[data-facet-period], [data-facet-key="period:xizhou"]'),
      ),
      true,
    );
    await activate(page.locator('.lt-roster-name').first());
    await ready(page, '.lt-person-page');
    await activate(page.locator('[data-return-fallback]'));
    await ready(page, '#people-results-summary');
    assert.equal(new URL(page.url()).searchParams.toString(), params.toString());
    await activate(roles);
    assert.equal(
      await page.locator('.lt-pf-all [data-facet-label]').nth(1).getAttribute('data-facet-key'),
      'all:general',
    );
    await field.fill('卿');
    assert.equal(await page.locator('.lt-pf-all [data-facet-label="卿士"]').getAttribute('aria-disabled'), 'true');
    await field.fill('没有这个身份');
    assert.equal(await page.locator('[data-facet-empty]').isVisible(), true);
    await field.press('Escape');
    assert.equal(await roles.evaluate((button) => button === document.activeElement), true);
    await noOverflow(page);

    // 连续添加、取消身份。第二个身份的数字就是添加后的交集人数。
    await page.goto(`${origin}/people?category=general&sort=birth-desc&view=list`);
    await ready(page, '#people-results-summary');
    await activate(roles);
    await field.fill('兵家');
    const theory = page.locator('[data-facet-key="all:military-theory"]');
    const count = await theory.locator('small').textContent();
    await activate(theory);
    await page.waitForFunction(
      (n) => document.querySelector('#people-results-summary strong')?.textContent === n,
      count,
    );
    assert.match((await summary.textContent())!, /名将 · 兵家/);
    assert.equal(new URL(page.url()).searchParams.get('category'), 'general,military-theory');
    assert.equal(await roles.evaluate((button) => button === document.activeElement), true);
    await activate(roles);
    await field.fill('名将');
    await activate(page.locator('[data-facet-key="all:general"]'));
    await ready(page, '#people-results-summary');
    assert.equal(new URL(page.url()).searchParams.get('category'), 'military-theory');

    // 吕不韦同见于战国和秦：别名检索只返回一人，两个时期入口均可继续筛选。
    await page.goto(`${origin}/people?q=文信侯&sort=birth-desc&view=list`);
    await ready(page, '#people-results-summary');
    assert.equal(await summary.locator('strong').textContent(), '1');
    if (mobile) {
      assert.equal(await period.locator('option', { hasText: '战国（1）' }).count(), 1);
    } else {
      assert.equal(await page.locator('[data-facet-key="period:zhanguo"] small').textContent(), '1');
    }
    await pickPeriod('qin', '秦 · 帝国与楚汉（1）');
    await page.waitForFunction(() =>
      document.querySelector('#people-results-summary')?.textContent?.includes('秦 · 帝国与楚汉'),
    );
    assert.equal(new URL(page.url()).searchParams.get('q'), '文信侯');
    assert.equal(await page.locator('.lt-roster-name').getAttribute('data-entity-id'), 'lv-buwei');
    await page.close();
  }
});

test('纪事与群像：按唐代组合筛选，详情返回同一结果和阅读位置', async (t) => {
  const browser = await openBrowser(t);
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: { width: mobile ? 393 : 1440, height: 684 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    for (const [kind, key, id, name, count] of [
      ['events', 'type', 'rebellion', '安史之乱', '4'],
      ['collections', 'category', 'literature', '盛唐诗人', '6'],
    ]) {
      await page.goto(`${origin}/${kind}`);
      for (const [facet, value] of [
        ['dynasty', 'tang'],
        [key, id],
      ]) {
        const group = page.locator(`[data-index-facet="${facet}"]`);
        await group.waitFor();
        const select = group.locator('select');
        if (mobile && (await select.isVisible())) {
          const option = select.locator(`option[value*="${facet}=${value}"]`);
          await select.selectOption((await option.getAttribute('value'))!);
        } else {
          const link = group.locator(`a[data-index-focus="${facet}:${value}"]`);
          if (mobile) await link.tap();
          else await link.click();
        }
        await page.waitForURL((url) => url.searchParams.get(facet) === value);
      }
      const summary = page.locator(`#${kind}-results-summary strong`);
      await summary.waitFor();
      assert.equal(await summary.innerText(), count);
      const entries = page.locator('.lt-index-results article h3');
      if (kind === 'events') assert.equal(await entries.first().innerText(), name);
      const title = entries.getByRole('link', { name, exact: true });
      await title.evaluate((a) => a.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const before = await title.evaluate((a) => ({
        top: a.getBoundingClientRect().top,
        y: scrollY,
        url: location.href,
      }));
      assert.ok(before.y > 0);
      if (mobile) await title.tap();
      else await title.click();
      await page.getByRole('heading', { level: 1, name, exact: true }).waitFor();
      if (mobile) await page.locator('[data-return-fallback]').first().tap();
      else await page.goBack();
      await page.waitForURL(before.url);
      await page.waitForFunction(
        (y) => Math.abs(scrollY - y) < 1 && !!document.querySelector('.lt-index-results'),
        before.y,
      );
      assert.equal(await summary.innerText(), count);
      assert.ok(
        await title.evaluate(
          (a, top) => a === document.activeElement && Math.abs(a.getBoundingClientRect().top - top) < 1,
          before.top,
        ),
      );
    }
    await page.close();
  }
});

test('断代目录：按分期、别名及公元年份查找，读完原位返回', async (t) => {
  const browser = await openBrowser(t);
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: { width: mobile ? 393 : 1440, height: 684 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    const entries = page.locator('main a[data-era-id]');
    const ids = () => entries.evaluateAll((links) => links.map((a) => a.getAttribute('data-era-id')));
    const activate = (link: Locator) => (mobile ? link.tap() : link.click());
    const search = async (keyword: string) => {
      const field = page.locator('form[action="/eras"] input[name="q"]');
      await field.fill(keyword);
      await field.press('Enter');
      await page.waitForURL((url) => url.searchParams.get('q') === keyword);
      await ready(page);
    };
    const chooseGroup = async (group: string) => {
      if (mobile) {
        const select = page.locator('select[data-index-focus="group"]');
        const option = select.locator(`option[value*="group=${group}"]`);
        await select.selectOption((await option.getAttribute('value'))!);
      } else {
        await activate(page.locator(`a[data-index-focus="group:${group}"]`));
      }
      await page.waitForURL((url) => url.searchParams.get('group') === group);
      await ready(page);
    };

    await page.goto(`${origin}/eras`);
    await entries.first().waitFor();
    assert.equal(await entries.count(), 26);
    assert.equal(await page.getByText('进入断代', { exact: true }).count(), 0);
    await noOverflow(page);
    await search('先秦');
    const preQin = ['xia', 'shang', 'western-zhou', 'spring-autumn', 'warring-states'];
    assert.deepEqual(await ids(), preQin);
    await search('1100');
    assert.deepEqual(await ids(), ['liao', 'song', 'xixia']);
    await page.goto(`${origin}/eras`);
    await chooseGroup('pre-qin');
    assert.deepEqual(await ids(), preQin);
    await chooseGroup('song-liao-jin-yuan');
    const parallel = ['liao', 'song', 'xixia', 'jin-chao', 'mongol', 'yuan'];
    assert.deepEqual(await ids(), parallel);

    const liao = page.locator('main a[data-era-id="liao"]');
    assert.match(await liao.innerText(), /辽[\s\S]*916[\s\S]*1125/);
    await page.evaluate(() => window.scrollTo(0, 70));
    const source = await liao.evaluate((el) => ({ url: location.href, top: el.getBoundingClientRect().top }));
    await activate(liao);
    await page.getByRole('heading', { name: '辽', exact: true, level: 1 }).waitFor();
    if (mobile) await activate(page.locator('[data-return-fallback]').first());
    else await page.goBack();
    await page.waitForURL(source.url);
    await ready(page);
    assert.deepEqual(await ids(), parallel);
    assert.ok(
      await liao.evaluate(
        (el, top) => el === document.activeElement && Math.abs(el.getBoundingClientRect().top - top) < 2,
        source.top,
      ),
    );

    await search('契丹');
    assert.deepEqual(await ids(), ['liao']);
    await search('无此朝代');
    const empty = page.locator('.lt-empty-results');
    await empty.waitFor();
    await activate(empty.getByRole('link'));
    await page.waitForURL((url) => !url.searchParams.has('q'));
    await ready(page);
    assert.equal(new URL(page.url()).searchParams.get('group'), 'song-liao-jin-yuan');
    assert.deepEqual(await ids(), parallel);
    await search('殷商');
    await activate(empty.getByRole('link', { name: '在全部分期查找「殷商」' }));
    await page.waitForURL((url) => url.searchParams.get('q') === '殷商' && !url.searchParams.has('group'));
    await ready(page);
    assert.deepEqual(await ids(), ['shang']);
    await page.close();
  }
});
