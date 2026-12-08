import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright';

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
      await page.locator('.lt-directory-toolbar a[href="/places"]').click();
      await page.waitForURL((url) => url.pathname === '/places' && !url.searchParams.has('q'));
      await ready(page, '.lt-places-directory-page');
      assert.equal(await page.locator('.lt-place-card').count(), initialPlaceCards);

      const guanzhongChip = page.locator('nav[aria-label="地理区域"] a', { hasText: '关中' });
      await guanzhongChip.click();
      await page.waitForURL((url) => url.pathname === '/places' && url.searchParams.get('region') === '关中');
      await ready(page, '.lt-places-directory-page');
      assert.equal(await guanzhongChip.getAttribute('aria-current'), 'page');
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
      await page.locator('.lt-place-era-chips a[href="/places/changan?era=tang"]').click();
      await page.waitForURL((url) => url.pathname === '/places/changan' && url.searchParams.get('era') === 'tang');
      await ready(page, '.lt-place-detail-page');
      assert.equal(
        await page.locator('.lt-place-era-chips a[href="/places/changan?era=tang"]').getAttribute('aria-current'),
        'page',
      );
      const changanData = JSON.parse(readFileSync('public/data/places/changan.json', 'utf8')) as {
        eraBreakdown?: Array<{ eraId: string; eventCount: number }>;
      };
      const expectedTangEvents = changanData.eraBreakdown?.find((item) => item.eraId === 'tang')?.eventCount ?? 0;
      assert.ok(expectedTangEvents >= 7 && expectedTangEvents < totalChanganEvents);
      const tangChanganEvents = await page.locator('.lt-place-events-section .lt-place-event-item').count();
      assert.equal(tangChanganEvents, expectedTangEvents);

      // 恢复全部时期
      await page.locator('.lt-place-era-chips a[href="/places/changan"]').click();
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
