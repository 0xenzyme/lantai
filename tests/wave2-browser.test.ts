import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright';

const origin = process.env.WAVE2_TEST_ORIGIN ?? 'http://127.0.0.1:5201';
let sharedServer: ChildProcess | undefined;

before(async () => {
  if (process.env.WAVE2_TEST_ORIGIN) return;
  sharedServer = spawn(
    process.execPath,
    [
      join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js'),
      '--host',
      '127.0.0.1',
      '--port',
      '5201',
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
  throw new Error(`Wave 2 测试服务器未就绪：${origin}`);
});

after(() => sharedServer?.kill('SIGTERM'));

async function ready(page: Page, selector = '#site-page[aria-busy="false"]'): Promise<void> {
  await page.waitForSelector(selector, { state: 'visible' });
}

async function noOverflow(page: Page): Promise<void> {
  const size = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth,
  }));
  assert.ok(size.scrollWidth <= size.innerWidth, JSON.stringify(size));
}

function launchChrome(): Promise<Browser> {
  return chromium.launch({
    executablePath:
      process.env.CHROME_PATH ??
      (process.platform === 'darwin' && existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
        ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
        : undefined),
    headless: true,
    args: ['--no-sandbox'],
  });
}

test(
  'Wave 2 共时显微镜端到端浏览器回归（那一年、自由对比台、检索轻入口与响应式零错误）',
  { timeout: 120_000 },
  async () => {
    let browser: Browser | undefined;
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];

    try {
      for (let attempt = 0; attempt < 50; attempt += 1) {
        try {
          if ((await fetch(origin)).ok) break;
        } catch {}
        await new Promise((resolve) => setTimeout(resolve, 200));
      }

      browser = await launchChrome();
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await page.route('https://vibefriends.com/**', (route) =>
        route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }),
      );
      await page.route('https://umami.geolyze.org/**', (route) =>
        route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }),
      );
      page.on('pageerror', (error) => pageErrors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') {
          consoleErrors.push(message.text());
        }
      });

      // 1. 「那一年」页（/year/755 与 /year/-221、前一年/后一年、年号跳转、0 年引导与分类过滤）
      await page.goto(`${origin}/year/755`);
      await ready(page, '.lt-year-snapshot-page');
      assert.match(await page.locator('h1').innerText(), /755 年 · 那一年/);
      const reigns755 = await page.locator('.lt-year-reigns-section').innerText();
      assert.match(reigns755, /天宝十四载/);
      assert.match(reigns755, /天宝三年改年为载/);
      const events755 = await page.locator('.lt-year-events-section').innerText();
      assert.match(events755, /安史之乱/);
      const people755 = await page.locator('.lt-year-people-section').innerText();
      assert.match(people755, /杜甫/);
      assert.match(people755, /约 47 岁（虚岁 48）/);
      assert.match(people755, /李白/);
      assert.match(people755, /约 54 岁（虚岁 55）/);

      const total755Count = await page.locator('.lt-year-person-card').count();
      assert.ok(total755Count > 4);

      // 分类芯片过滤在世人物
      await page.locator('.lt-year-category-chips a[href="/year/755?category=poetry#year-people-title"]').click();
      await page.waitForURL((url) => url.pathname === '/year/755' && url.searchParams.get('category') === 'poetry');
      await ready(page, '.lt-year-snapshot-page');
      const poetryCount = await page.locator('.lt-year-person-card').count();
      assert.equal(poetryCount, 4);
      assert.equal(
        await page
          .locator('.lt-year-category-chips a[href="/year/755?category=poetry#year-people-title"]')
          .getAttribute('aria-current'),
        'page',
      );
      const poetryText = await page.locator('.lt-year-people-grid').innerText();
      assert.match(poetryText, /杜甫/);
      assert.match(poetryText, /李白/);

      await page.getByRole('link', { name: '名将（13）' }).click();
      await page.getByRole('heading', { name: '当年在世人物 13' }).waitFor();
      assert.equal(await page.locator('.lt-year-person-card').count(), 13);
      assert.equal(await page.locator('.lt-year-people-grid a[href="/people/gao-shi"]').count(), 1);
      assert.deepEqual(await page.locator('.lt-year-events-section').innerText(), events755);

      await page.getByRole('link', { name: '文臣（6）' }).click();
      await page.getByRole('heading', { name: '当年在世人物 6' }).waitFor();
      assert.equal(await page.locator('.lt-year-people-grid a[href="/people/gao-shi"]').count(), 1);

      await page.locator('.lt-year-category-chips a[href="/year/755#year-people-title"]').click();
      await page.waitForURL((url) => url.pathname === '/year/755' && !url.searchParams.has('category'));
      await ready(page, '.lt-year-snapshot-page');
      assert.equal(await page.locator('.lt-year-person-card').count(), total755Count);

      // 前一年 / 后一年导航
      const steps = page.locator('.lt-year-nav-steps');
      assert.equal(await steps.locator('[href="/year/756"]').count(), 1);
      assert.match(await steps.locator('[href="/year/756"]').innerText(), /后一年（756 年） · 有大事/);
      assert.equal(await steps.locator('[href="/year/753"]').innerText(), '上一大事年（753 年）');
      await page
        .locator('.lt-year-nav-steps')
        .getByRole('link', { name: /前一年（754 年）/ })
        .click();
      await page.waitForURL((url) => url.pathname === '/year/754');
      await ready(page, '.lt-year-snapshot-page');
      assert.match(await page.locator('h1').innerText(), /754 年 · 那一年/);

      await page
        .locator('.lt-year-nav-steps')
        .getByRole('link', { name: /后一年（755 年）/ })
        .click();
      await page.waitForURL((url) => url.pathname === '/year/755');
      await ready(page, '.lt-year-snapshot-page');
      await page
        .locator('.lt-year-nav-steps')
        .getByRole('link', { name: /后一年（756 年）/ })
        .click();
      await page.waitForURL((url) => url.pathname === '/year/756');
      await ready(page, '.lt-year-snapshot-page');
      assert.match(await page.locator('h1').innerText(), /756 年 · 那一年/);

      // 跳转表单输入年号「贞观十七年」直达 /year/643
      const jumpForm = page.locator('[data-year-jump-form]').first();
      await jumpForm.locator('input[name="q"]').fill('贞观十七年');
      await jumpForm.locator('button[type="submit"]').click();
      await page.waitForURL((url) => url.pathname === '/year/643');
      await ready(page, '.lt-year-snapshot-page');
      assert.match(await page.locator('h1').innerText(), /643 年 · 那一年/);
      assert.match(await page.locator('.lt-year-reigns-section').innerText(), /贞观十七年/);

      // 公元前年份 /year/-221 与 -1 -> 1 跨公元零年、/year/0 友好引导
      await page.goto(`${origin}/year/-221`);
      await ready(page, '.lt-year-snapshot-page');
      assert.match(await page.locator('h1').innerText(), /前 221 年 · 那一年/);
      assert.match(await page.locator('.lt-year-events-section').innerText(), /秦统一六国/);

      await page.goto(`${origin}/year/-1`);
      await ready(page, '.lt-year-snapshot-page');
      assert.match(await page.locator('h1').innerText(), /前 1 年 · 那一年/);
      await page
        .locator('.lt-year-nav-steps')
        .getByRole('link', { name: /后一年（1 年）/ })
        .click();
      await page.waitForURL((url) => url.pathname === '/year/1');
      await ready(page, '.lt-year-snapshot-page');
      assert.match(await page.locator('h1').innerText(), /^1 年 · 那一年/);

      await page.goto(`${origin}/year/0`);
      await ready(page, '.lt-year-invalid');
      assert.match(await page.locator('h1').innerText(), /不存在公元 0 年/);
      assert.equal(await page.locator('.lt-year-invalid-guide a[href="/year"]').count(), 1);

      // 2. 「自由对比台」页（/compare?people=su-shi,wang-anshi，交互添加与移除 ou-yangxiu）
      await page.goto(`${origin}/compare?people=su-shi,wang-anshi`);
      await ready(page, '.lt-compare-page');
      assert.equal(await page.locator('.lt-compare-chip').count(), 2);
      assert.equal(await page.locator('.lt-compare-lifeline-bar').count(), 2);

      const band = await page.locator('.lt-compare-overlap-band').boundingBox();
      const bars = await page
        .locator('.lt-compare-lifeline-bar')
        .evaluateAll((elements) =>
          elements.map((el) => ({ left: el.getBoundingClientRect().left, right: el.getBoundingClientRect().right })),
        );
      assert.ok(band && Math.abs(band.x - Math.max(...bars.map((bar) => bar.left))) < 1);
      assert.ok(Math.abs(band.x + band.width - Math.min(...bars.map((bar) => bar.right))) < 1);

      const overlapText = await page.locator('.lt-compare-overlap-summary').innerText();
      assert.match(overlapText, /全体共同在世区间：1037 年 — 1086 年/);

      const milestoneRows = await page.locator('.lt-compare-milestones tbody tr th[scope="row"]').allInnerTexts();
      assert.deepEqual(milestoneRows, ['20 岁', '30 岁', '40 岁', '50 岁', '60 岁']);

      const sharedEventsText = await page.locator('.lt-compare-events').innerText();
      assert.match(sharedEventsText, /共同直接参与/);
      assert.match(sharedEventsText, /共同在世期间大事件/);

      const relationsText = await page.locator('.lt-compare-relations').innerText();
      assert.match(relationsText, /苏轼/);
      assert.match(relationsText, /王安石/);
      assert.ok((await page.locator('.lt-compare-relation-card.is-connected').count()) >= 1);

      // 交互添加欧阳修（ou-yangxiu）
      await page.locator('[data-compare-input]').fill('ouyangxiu');
      const ouyangOption = page.locator('[data-compare-suggestions] [data-compare-add="ou-yangxiu"]');
      await ouyangOption.waitFor({ state: 'visible' });
      await ouyangOption.click();
      await page.waitForURL((url) => {
        const people = url.searchParams.get('people') ?? '';
        return people.includes('su-shi') && people.includes('wang-anshi') && people.includes('ou-yangxiu');
      });
      await ready(page, '.lt-compare-page');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'compare-person-input');
      assert.equal(await page.locator('.lt-compare-chip').count(), 3);
      assert.equal(await page.locator('.lt-compare-lifeline-bar').count(), 3);
      assert.match(await page.locator('#compare-picker-title').innerText(), /对比人物（3 \/ 8）/);
      assert.match(await page.locator('.lt-compare-overlap-summary').innerText(), /1037 年 — 1072 年/);

      // 点击移除欧阳修恢复两人
      await page.locator('[data-compare-remove="ou-yangxiu"]').click();
      await page.waitForURL((url) => {
        const people = url.searchParams.get('people') ?? '';
        return people.includes('su-shi') && people.includes('wang-anshi') && !people.includes('ou-yangxiu');
      });
      await ready(page, '.lt-compare-page');
      assert.equal(await page.locator('.lt-compare-chip').count(), 2);
      assert.match(await page.locator('#compare-picker-title').innerText(), /对比人物（2 \/ 8）/);

      // 3. 自然意图检索与轻入口
      await page.goto(`${origin}/search?q=755`);
      await ready(page, '.lt-search-time-jump');
      assert.match(await page.locator('.lt-search-time-jump').innerText(), /直达那一年/);
      await page.locator('.lt-search-time-jump a[href="/year/755"]').first().click();
      await page.waitForURL((url) => url.pathname === '/year/755');
      await ready(page, '.lt-year-snapshot-page');
      assert.match(await page.locator('h1').innerText(), /755 年 · 那一年/);

      await page.goto(`${origin}/search?q=${encodeURIComponent('贞观十七年')}`);
      await ready(page, '.lt-search-time-jump');
      assert.match(await page.locator('.lt-search-time-jump').innerText(), /直达那一年/);
      await page.locator('.lt-search-time-jump a[href="/year/643"]').first().click();
      await page.waitForURL((url) => url.pathname === '/year/643');
      await ready(page, '.lt-year-snapshot-page');
      assert.match(await page.locator('h1').innerText(), /643 年 · 那一年/);

      await page.goto(`${origin}/people/su-shi`);
      await ready(page, '.lt-person-page');
      const personCompareLink = page.locator('.lt-person-compare-button[href="/compare?people=su-shi"]');
      await personCompareLink.waitFor({ state: 'visible' });
      assert.match(await personCompareLink.innerText(), /以此人开始对比/);
      await personCompareLink.click();
      await page.waitForURL((url) => url.pathname === '/compare' && url.searchParams.get('people') === 'su-shi');
      await ready(page, '.lt-compare-page');
      assert.equal(await page.locator('[data-compare-id="su-shi"]').count(), 1);

      await page.goto(`${origin}/`);
      await ready(page, '.lt-home');
      const homeBar = page.locator('.lt-home-synchronicity-bar');
      await homeBar.waitFor({ state: 'visible' });
      assert.equal(await homeBar.locator('a[href="/year"][data-site-link]').count(), 1);
      assert.equal(await homeBar.locator('a[href="/compare"][data-site-link]').count(), 1);

      // 4. 桌面端（1440×900）与移动端（375×667）横向溢出检查
      for (const viewport of [
        { width: 1440, height: 900 },
        { width: 375, height: 667 },
      ]) {
        await page.setViewportSize(viewport);
        for (const path of ['/year/755', '/compare?people=su-shi,wang-anshi']) {
          await page.goto(`${origin}${path}`);
          await ready(page);
          await noOverflow(page);
        }
      }

      assert.deepEqual(pageErrors, []);
      assert.deepEqual(consoleErrors, []);
    } finally {
      await browser?.close();
    }
  },
);

test('753 年切片：首屏可读事件正文，并能打开事件、换年和纠正年份输入', async (t) => {
  const browser = await launchChrome();
  t.after(() => browser.close());
  for (const mobile of [false, true]) {
    const viewport = mobile ? { width: 390, height: 844 } : { width: 1366, height: 768 };
    const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile });
    const activate = (locator: ReturnType<Page['locator']>) => (mobile ? locator.tap() : locator.click());
    await page.goto(`${origin}/year/753`);
    const events = page.getByRole('region', { name: '当年事件' });
    const event = events.getByRole('link', { name: '鉴真东渡', exact: true });
    await event.waitFor();
    await page.evaluate(() => document.fonts.ready);
    const excerpt = events.locator('article').filter({ hasText: '鉴真东渡' }).locator('p').first();
    assert.match(await excerpt.innerText(), /鉴真第六次东渡成功/);
    assert.ok(
      await excerpt.evaluate(
        (p) => p.getBoundingClientRect().top + parseFloat(getComputedStyle(p).lineHeight) * 2 <= innerHeight,
      ),
      '不滚动即可读到鉴真东渡的前两行正文',
    );
    const form = page.locator('[data-year-jump-form]');
    const input = form.getByRole('searchbox');
    const next = page.locator('.lt-year-nav-steps a[href="/year/755"]');
    if (!mobile) {
      const step = (await next.boundingBox())!;
      const field = (await input.boundingBox())!;
      assert.ok(
        Math.max(step.y, field.y) < Math.min(step.y + step.height, field.y + field.height),
        '年份步进与输入框同排',
      );
    }
    await noOverflow(page);

    await activate(event);
    await page.waitForURL((url) => url.pathname === '/events/jianzhen-dongdu');
    await page.getByRole('heading', { level: 1, name: '鉴真东渡' }).waitFor();
    await page.goBack();
    await next.waitFor();
    await activate(next);
    await page.waitForURL((url) => url.pathname === '/year/755');

    await input.fill('0');
    await activate(form.getByRole('button'));
    await form.getByRole('status').filter({ hasText: '不存在公元 0 年' }).waitFor();
    await noOverflow(page);
    // 超出收录范围的年份就地提示，停在当前这一页，不进空白切片。
    const stayingAt = new URL(page.url()).pathname;
    await input.fill('99999');
    await activate(form.getByRole('button'));
    await form.getByRole('status').filter({ hasText: '超出本站事件收录范围' }).waitFor();
    assert.equal(new URL(page.url()).pathname, stayingAt);
    await noOverflow(page);
    await input.fill('贞观十七年');
    await activate(form.getByRole('button'));
    await page.waitForURL((url) => url.pathname === '/year/643');
    await page.locator('.lt-year-reigns-section').getByText('贞观十七年', { exact: true }).waitFor();
    await page.close();
  }
});

test('手机八人对比：横向滑到第八人仍能读年龄，两组事件能独立展开和收起', async (t) => {
  const browser = await launchChrome();
  t.after(() => browser.close());
  const people = 'cao-cao,liu-bei,sun-quan,zhou-yu,lu-su,lu-xun,cao-ren,zhuge-liang';
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  await page.goto(`${origin}/compare?people=${people}`);
  await page.getByRole('link', { name: '同龄对照', exact: true }).tap();
  const wrap = page.getByRole('group', { name: '横向查看同龄对照表' });
  const age = wrap.getByRole('rowheader', { name: '20 岁' });
  const ageLeft = (await age.boundingBox())!.x;
  const cdp = await page.context().newCDPSession(page);
  const top = (await wrap.boundingBox())!.y + 50;
  for (let swipe = 0; swipe < 5; swipe++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 330, y: top }] });
    for (const x of [270, 210, 150, 90, 40]) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: top }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await cdp.detach();
  await page.waitForFunction(() => {
    const el = document.querySelector('.lt-compare-table-wrap')!;
    return el.scrollLeft > 0 && el.scrollWidth - el.scrollLeft - el.clientWidth < 2;
  });
  assert.equal((await age.boundingBox())!.x, ageLeft);
  const last = wrap.getByRole('columnheader').last();
  assert.equal(await last.innerText(), '诸葛亮');
  const lastBounds = (await last.boundingBox())!;
  assert.ok(lastBounds.x > ageLeft && lastBounds.x + lastBounds.width <= 390);
  assert.equal(
    await wrap.locator('tbody tr').first().locator('td:last-child .lt-compare-milestone-year').innerText(),
    '201 年',
  );
  await noOverflow(page);

  const groups = page.locator('.lt-compare-events-block');
  const ids = new Set<string>();
  for (const group of await groups.all()) {
    const count = Number(await group.locator('h3 > span').first().innerText());
    const visible = group.locator('.lt-compare-event-list > li:visible');
    assert.equal(await visible.count(), 3);
    const toggle = group.locator('summary');
    assert.equal(await toggle.innerText(), `展开其余 ${count - 3} 项`);
    await toggle.tap();
    assert.equal(await visible.count(), count);
    for (const href of await visible
      .locator('h4 a')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href')!))) {
      assert.ok(!ids.has(href), href);
      ids.add(href);
    }
    assert.equal(await toggle.innerText(), `收起 ${count - 3} 项`);
    await toggle.tap();
    assert.equal(await visible.count(), 3);
  }
});

test('「那一年」索引：精选与大事年逐条成行，世纪分组宽屏展开、窄屏点开', async (t) => {
  const browser = await launchChrome();
  t.after(() => browser.close());
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 768 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    const activate = (locator: ReturnType<Page['locator']>) => (mobile ? locator.tap() : locator.click());
    await page.goto(`${origin}/year`);
    await ready(page, '.lt-year-directory-page');
    const slices = page.locator('.lt-year-slice-list');
    assert.match(await slices.innerText(), /755 年\s*天宝十四载\s+安史之乱/);
    assert.equal(await slices.locator('a[href="/year/755"]').count(), 1);
    assert.match(await slices.innerText(), /3 条事件 · 45 位在世人物/);
    assert.doesNotMatch(await slices.innerText(), /共时显微镜|历史横截面/);
    assert.equal(await page.locator('.lt-year-slice-list .lt-tag').count(), 0, '年号不再包胶囊');

    const centuries = page.locator('[data-year-index] > details');
    const total = await centuries.count();
    assert.ok(total > 20);
    assert.equal(
      await page.locator('[data-year-index] > details[open]').count(),
      mobile ? 0 : total,
      mobile ? '窄屏默认全部收起' : '宽屏展开成一页长卷',
    );
    const tang = centuries.filter({ hasText: '公元 8 世纪' });
    if (mobile) await activate(tang.locator('summary'));
    await tang.locator('a[href="/year/755"]').waitFor();
    assert.match(await tang.innerText(), /755 年\s*天宝十四载\s*安史之乱/);
    await noOverflow(page);
    await page.close();
  }
});
