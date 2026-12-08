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
      assert.match(reigns755, /天宝 第 14 年/);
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
      await page.locator('.lt-year-category-chips a[href="/year/755?category=poetry"]').click();
      await page.waitForURL((url) => url.pathname === '/year/755' && url.searchParams.get('category') === 'poetry');
      await ready(page, '.lt-year-snapshot-page');
      const poetryCount = await page.locator('.lt-year-person-card').count();
      assert.equal(poetryCount, 4);
      assert.equal(
        await page.locator('.lt-year-category-chips a[href="/year/755?category=poetry"]').getAttribute('aria-current'),
        'page',
      );
      const poetryText = await page.locator('.lt-year-people-grid').innerText();
      assert.match(poetryText, /杜甫/);
      assert.match(poetryText, /李白/);

      await page.locator('.lt-year-category-chips a[href="/year/755"]').click();
      await page.waitForURL((url) => url.pathname === '/year/755' && !url.searchParams.has('category'));
      await ready(page, '.lt-year-snapshot-page');
      assert.equal(await page.locator('.lt-year-person-card').count(), total755Count);

      // 前一年 / 后一年导航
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
      assert.match(await page.locator('.lt-year-reigns-section').innerText(), /贞观 第 17 年/);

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
      await page.locator('[data-compare-input]').fill('欧阳修');
      const ouyangOption = page.locator('[data-compare-suggestions] [data-compare-add="ou-yangxiu"]');
      await ouyangOption.waitFor({ state: 'visible' });
      await ouyangOption.click();
      await page.waitForURL((url) => {
        const people = url.searchParams.get('people') ?? '';
        return people.includes('su-shi') && people.includes('wang-anshi') && people.includes('ou-yangxiu');
      });
      await ready(page, '.lt-compare-page');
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
      assert.match(await personCompareLink.innerText(), /加入对比台/);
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
