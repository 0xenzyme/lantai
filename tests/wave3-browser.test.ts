import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { chromium, type Browser, type Locator, type Page } from 'playwright';

const origin = process.env.WAVE3_TEST_ORIGIN ?? 'http://127.0.0.1:5202';
let sharedServer: ChildProcess | undefined;

before(async () => {
  if (process.env.WAVE3_TEST_ORIGIN) return;
  sharedServer = spawn(
    process.execPath,
    [
      join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js'),
      '--host',
      '127.0.0.1',
      '--port',
      '5202',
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
  throw new Error(`Wave 3 测试服务器未就绪：${origin}`);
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

for (const mobile of [false, true]) {
  const device = mobile ? '手机' : '桌面';
  test(`地名与制度详情：${device}返回链接说清来源，面包屑留在栏目`, async (t) => {
    const browser = await launchChrome();
    t.after(() => browser.close());
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    const activate = (button: Locator) => (mobile ? button.tap() : button.click());
    for (const [term, detail, directory, label] of [
      ['长安', '/places/changan', '/places', '地名目录'],
      ['郡县制', '/concepts/junxian-zhi', '/concepts', '制度与概念目录'],
    ]) {
      for (const [entry, name] of [
        [`/search?q=${encodeURIComponent(term)}`, '搜索结果'],
        [`${directory}?q=${encodeURIComponent(term)}`, label],
      ]) {
        await page.goto(origin + entry);
        await ready(page);
        const card = page.locator(`main a[href="${detail}"]:visible`).first();
        await card.scrollIntoViewIfNeeded();
        const top = await page.evaluate(() => window.scrollY);
        await activate(card);
        await page.locator('.lt-detail-breadcrumb').waitFor();
        const back = page.getByRole('link', { name: `← 返回${name}`, exact: true });
        assert.equal(new URL(await back.evaluate((a) => (a as HTMLAnchorElement).href)).href, origin + entry);
        assert.ok(await page.locator(`nav[aria-label="面包屑"] a[href="${directory}"]`).isVisible());
        await page.reload();
        await activate(back);
        await page.waitForURL(origin + entry);
        await ready(page);
        assert.ok(Math.abs((await page.evaluate(() => window.scrollY)) - top) < 2);
      }
      await page.goto(origin + detail);
      await activate(page.getByRole('link', { name: `← 返回${label}`, exact: true }));
      await page.waitForURL(origin + directory);
    }
  });

  test(`地名纪事：${device}展开后读牛李党争，返回仍停在原条目`, async (t) => {
    const browser = await launchChrome();
    t.after(() => browser.close());
    const page = await browser.newPage({
      viewport: mobile ? { width: 393, height: 684 } : { width: 1440, height: 900 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    const activate = (control: Locator) => (mobile ? control.tap() : control.click());
    const source = origin + '/places/changan?era=tang#place-events-title';
    await page.goto(source);
    const more = page.locator('details.lt-place-events-more');
    await activate(more.locator(':scope > summary'));
    const event = more.getByRole('link', { name: '牛李党争', exact: true }).first();
    await event.evaluate(async (a) => {
      await document.fonts.ready;
      a.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
    const scroll = await page.evaluate(() => window.scrollY);
    await activate(event);
    await ready(page, '.lt-event-page');
    if (mobile) await page.goBack();
    else await activate(page.locator('[data-return-fallback]').first());
    await page.waitForURL(source);
    await ready(page, '.lt-place-events-more[open]');
    assert.equal(await page.evaluate(() => document.activeElement?.textContent), '牛李党争');
    assert.ok(Math.abs((await page.evaluate(() => window.scrollY)) - scroll) < 2);
  });

  test(`地名人物名录：${device}按姓名和别名查找，清空后回到原人物`, async (t) => {
    const browser = await launchChrome();
    t.after(() => browser.close());
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    await page.route(/^https:\/\/(?:vibefriends\.com|umami\.geolyze\.org)\//, (route) =>
      route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }),
    );
    const activate = (control: Locator) => (mobile ? control.tap() : control.click());
    const screenshot = async (state: string) => {
      const dir = process.env.WAVE3_SCREENSHOT_DIR;
      if (!dir) return;
      mkdirSync(dir, { recursive: true });
      await page.screenshot({ path: join(dir, `roster-${mobile ? 'mobile' : 'desktop'}-${state}.png`) });
    };
    await page.goto(`${origin}/places/changan`);
    await ready(page, '.lt-place-detail-page');
    const visible = page.locator('.lt-place-person-card:visible');
    const total = await visible.count();
    assert.equal(total, JSON.parse(readFileSync('public/data/places/changan.json', 'utf8')).personCount);
    const eras = page.getByRole('navigation', { name: '按时期筛选事件与人物' });
    const tang = eras.getByRole('link', { name: /^唐\s/ });
    await activate(tang);
    await tang.and(eras.locator('[aria-current="page"]')).waitFor();
    assert.equal(new URL(page.url()).hash, '#place-events-title');
    const jump = page.getByRole('link', { name: '查看同期人物' });
    await activate(jump);
    await page.waitForURL((url) => url.hash === '#place-people-title' && url.searchParams.get('era') === 'tang');
    const roster = await visible.locator('h3 a').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
    assert.ok(roster.length > 20 && roster.length < total);
    assert.ok(!roster.includes('/people/liu-bang'));
    const reference = visible.nth(Math.floor(roster.length / 2));
    await reference.evaluate(async (card) => {
      await document.fonts.ready;
      card.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
    const readingName = await reference.locator('h3').innerText();
    const readingTop = () => reference.evaluate((card) => card.getBoundingClientRect().top);
    const top = await readingTop();
    const input = page.getByRole('searchbox', { name: '查找名录中的人物' });
    assert.ok(
      await input.evaluate((field) => {
        const rect = field.getBoundingClientRect();
        return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === field;
      }),
      '在名录中段就能直接使用查找框',
    );
    await activate(input);
    await page.keyboard.insertText('武曌');
    assert.deepEqual(await visible.locator('h3').allTextContents(), ['武则天']);
    const resultBox = await visible.boundingBox();
    assert.ok(resultBox && resultBox.y >= 0 && resultBox.y < page.viewportSize()!.height, '唯一结果应在眼前');
    await input.fill('武媚娘');
    assert.deepEqual(await visible.locator('h3').allTextContents(), ['武则天']);
    await input.fill('此名录无此人');
    assert.equal(await visible.count(), 0);
    assert.ok(await page.getByText(/没有匹配的人物/).isVisible());
    await input.fill('青莲居士');
    assert.deepEqual(await visible.locator('h3').allTextContents(), ['李白']);
    await noOverflow(page);
    await screenshot('match');

    await activate(visible.getByRole('link', { name: '李白', exact: true }));
    await ready(page, '.lt-person-page');
    assert.equal(new URL(page.url()).pathname, '/people/li-bai');
    await page.goBack();
    await ready(page, '.lt-place-detail-page');
    assert.equal(await input.inputValue(), '青莲居士');
    assert.deepEqual(await visible.locator('h3').allTextContents(), ['李白']);
    if (mobile) await activate(page.getByRole('button', { name: '清空查找' }));
    else await input.press('Escape');
    assert.equal(await input.inputValue(), '');
    assert.equal(new URL(page.url()).searchParams.get('era'), 'tang');
    assert.equal(new URL(page.url()).hash, '#place-people-title');
    assert.equal(await tang.getAttribute('aria-current'), 'page');
    assert.deepEqual(
      await visible.locator('h3 a').evaluateAll((links) => links.map((link) => link.getAttribute('href'))),
      roster,
    );
    const restored = await readingTop();
    assert.ok(Math.abs(restored - top) <= 2, `${readingName} 清空后应回原处：${top} → ${restored}`);
    await screenshot('restored');
    t.diagnostic(`${device}：${total} 人，唐时 ${roster.length} 人；${readingName} 距视口顶 ${top} → ${restored}px`);
  });
}

test(
  'Wave 3 空间与地缘脉络端到端浏览器回归（一城千年、古今地名检索、历史路线与响应式零错误）',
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

      // 1. 「一城千年」目录（/places）：名城卡片展示、古今别名搜索、区域筛选
      await page.goto(`${origin}/places`);
      await ready(page, '.lt-places-directory-page');
      assert.match(await page.locator('h1').innerText(), /一城千年/);
      const initialPlaceCards = await page.locator('.lt-place-card').count();
      assert.ok(initialPlaceCards >= 10);
      assert.ok((await page.locator('.lt-place-card a[href="/places/changan"]').count()) >= 1);
      assert.ok((await page.locator('.lt-place-card a[href="/places/kaifeng"]').count()) >= 1);

      for (const query of ['汴京', '开封']) {
        await page.locator('.lt-directory-search input[name="q"]').fill(query);
        await page.locator('.lt-directory-search button[type="submit"]').click();
        await page.waitForURL((url) => url.pathname === '/places' && url.searchParams.get('q') === query);
        await ready(page, '.lt-places-directory-page');
        const firstCardLink = page.locator('.lt-place-card h3 a').first();
        assert.equal(await firstCardLink.getAttribute('href'), '/places/kaifeng');
        assert.match(await page.locator('.lt-place-card').first().innerText(), /汴京/);
        assert.match(await page.locator('.lt-place-card').first().innerText(), /今河南开封/);
      }

      // 清除搜索并按区域筛选（关中）
      await page.getByRole('link', { name: '清除条件', exact: true }).click();
      await page.waitForURL((url) => url.pathname === '/places' && !url.searchParams.has('q'));
      await ready(page, '.lt-places-directory-page');
      assert.equal(await page.locator('.lt-place-card').count(), initialPlaceCards);

      const guanzhongChip = page.locator('[role="group"][aria-label="地理区域"] a', { hasText: '关中' });
      await guanzhongChip.click();
      await page.waitForURL((url) => url.pathname === '/places' && url.searchParams.get('region') === '关中');
      await ready(page, '.lt-places-directory-page');
      assert.equal(await guanzhongChip.getAttribute('aria-current'), 'true');
      const guanzhongCards = await page.locator('.lt-place-card').count();
      assert.ok(guanzhongCards > 0 && guanzhongCards < initialPlaceCards);
      assert.ok((await page.locator('.lt-place-card a[href="/places/changan"]').count()) >= 1);
      assert.equal(await page.locator('.lt-place-card a[href="/places/kaifeng"]').count(), 0);

      // 2. 「一城千年」详情（/places/changan 与 /places/kaifeng）
      await page.goto(`${origin}/places/changan`);
      await ready(page, '.lt-place-detail-page');
      assert.match(await page.locator('h1').innerText(), /长安/);
      assert.match(await page.locator('.lt-place-hero').innerText(), /今陕西西安/);
      assert.match(await page.locator('.lt-place-hero-aliases').innerText(), /西安、大兴城/);
      const changanRoles = await page.locator('.lt-place-roles-section').innerText();
      assert.match(changanRoles, /西汉京师长安/);
      assert.match(changanRoles, /唐长安城/);

      const totalChanganEvents = await page.locator('.lt-place-events-section .lt-place-event-item').count();
      assert.ok(totalChanganEvents > 7);
      assert.ok((await page.locator('.lt-place-people-section .lt-place-person-card').count()) >= 1);

      // 朝代芯片过滤（?era=tang）
      const eras = page.getByRole('navigation', { name: '按时期筛选事件与人物' });
      const tang = eras.getByRole('link', { name: /^唐\s/ });
      await tang.click();
      await page.waitForURL((url) => url.pathname === '/places/changan' && url.searchParams.get('era') === 'tang');
      await ready(page, '.lt-place-detail-page');
      assert.equal(await tang.getAttribute('aria-current'), 'page');
      const changanData = JSON.parse(readFileSync('public/data/places/changan.json', 'utf8')) as {
        eraBreakdown?: Array<{ eraId: string; eventCount: number }>;
      };
      const expectedTangEvents = changanData.eraBreakdown?.find((item) => item.eraId === 'tang')?.eventCount ?? 0;
      assert.ok(expectedTangEvents >= 7 && expectedTangEvents < totalChanganEvents);
      const tangChanganEvents = await page.locator('.lt-place-events-section .lt-place-event-item').count();
      assert.equal(tangChanganEvents, expectedTangEvents);

      // 恢复全部时期
      await eras.getByRole('link', { name: /^全部时期/ }).click();
      await page.waitForURL((url) => url.pathname === '/places/changan' && !url.searchParams.has('era'));
      await ready(page, '.lt-place-detail-page');
      assert.equal(await page.locator('.lt-place-events-section .lt-place-event-item').count(), totalChanganEvents);

      // 从事件年份链接跳至 /year/...
      const firstYearLink = page.locator('.lt-place-events-section .lt-place-year-link').first();
      const firstYearHref = await firstYearLink.getAttribute('href');
      assert.ok(firstYearHref && /^\/year\/-?\d+$/.test(firstYearHref));
      await firstYearLink.click();
      await page.waitForURL((url) => url.pathname === firstYearHref);
      await ready(page, '.lt-year-snapshot-page');

      // 访问 /places/kaifeng，验证古今地名、别名、历代角色、事件与人物，并从事件链接跳至 /events/...
      await page.goto(`${origin}/places/kaifeng`);
      await ready(page, '.lt-place-detail-page');
      assert.match(await page.locator('h1').innerText(), /汴京/);
      assert.match(await page.locator('.lt-place-hero').innerText(), /今河南开封/);
      assert.match(await page.locator('.lt-place-hero-aliases').innerText(), /开封/);
      assert.match(await page.locator('.lt-place-roles-section').innerText(), /北宋东京开封府/);
      assert.ok((await page.locator('.lt-place-events-section .lt-place-event-item').count()) >= 1);
      assert.ok((await page.locator('.lt-place-people-section .lt-place-person-card').count()) >= 1);

      const firstEventLink = page.locator('.lt-place-events-section .lt-place-event-title').first();
      const firstEventHref = await firstEventLink.getAttribute('href');
      assert.ok(firstEventHref && firstEventHref.startsWith('/events/'));
      await firstEventLink.click();
      await page.waitForURL((url) => url.pathname === firstEventHref);
      await ready(page, '.lt-event-page');
      assert.ok((await page.locator('.lt-event-place-link[href="/places/kaifeng"]').count()) >= 1);

      // 3. 全站古今地名检索与首页入口
      for (const query of ['汴京', '开封']) {
        await page.goto(`${origin}/search?q=${encodeURIComponent(query)}`);
        await ready(page, '.lt-search-place-jump');
        assert.match(await page.locator('.lt-search-place-jump').innerText(), /一城千年直达/);
        const jumpLink = page.locator('.lt-search-place-jump a[href="/places/kaifeng"]').first();
        await jumpLink.waitFor({ state: 'visible' });
        await jumpLink.click();
        await page.waitForURL((url) => url.pathname === '/places/kaifeng');
        await ready(page, '.lt-place-detail-page');
        assert.match(await page.locator('h1').innerText(), /汴京/);
      }

      await page.goto(`${origin}/`);
      await ready(page, '.lt-home');
      const homePlaceLink = page.locator('.lt-home-synchronicity-bar a[href="/places"][data-site-link]');
      await homePlaceLink.waitFor({ state: 'visible' });
      assert.match(await homePlaceLink.innerText(), /一城千年/);
      await homePlaceLink.click();
      await page.waitForURL((url) => url.pathname === '/places');
      await ready(page, '.lt-places-directory-page');

      // 4. 群像「历史路线」视图（song-mo-san-jie 与 xi-han-ming-jiang）
      await page.goto(`${origin}/collections/song-mo-san-jie?tab=route`);
      await ready(page, '.lt-collection-route-section');
      assert.equal(await page.locator('.lt-route-map').getAttribute('data-route-layout'), 'geo');
      assert.equal(await page.locator('.lt-route-map svg .lt-route-node').count(), 5);
      assert.equal(await page.locator('.lt-route-map svg .lt-route-edge').count(), 4);
      assert.equal(await page.locator('.lt-route-list .lt-route-step').count(), 5);
      assert.match(await page.locator('.lt-route-list').innerText(), /临安（皋亭山）/);

      await page.goto(`${origin}/collections/xi-han-ming-jiang?tab=route`);
      await ready(page, '.lt-collection-route-section');
      assert.equal(await page.locator('.lt-route-map').getAttribute('data-route-layout'), 'geo');
      assert.equal(await page.locator('.lt-route-map svg .lt-route-node').count(), 5);
      assert.equal(await page.locator('.lt-route-map svg .lt-route-edge').count(), 4);
      assert.equal(await page.locator('.lt-route-list .lt-route-step').count(), 5);
      assert.match(await page.locator('.lt-route-list').innerText(), /绝幕会战与封狼居胥/);

      // 点击路线节点中的「查看一城千年 →」跳入对应 /places/:id
      const routePlaceLink = page.locator('.lt-route-list .lt-route-place-link[href="/places/changan"]').first();
      assert.match(await routePlaceLink.innerText(), /查看一城千年/);
      await routePlaceLink.click();
      await page.waitForURL((url) => url.pathname === '/places/changan');
      await ready(page, '.lt-place-detail-page');
      assert.match(await page.locator('h1').innerText(), /长安/);

      // 5. 桌面端（1440×900）与移动端（375×667）横向溢出检查
      for (const viewport of [
        { width: 1440, height: 900 },
        { width: 375, height: 667 },
      ]) {
        await page.setViewportSize(viewport);
        for (const path of ['/places', '/places/changan', '/collections/song-mo-san-jie?tab=route']) {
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
