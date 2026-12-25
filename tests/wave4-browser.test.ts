import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright';

const origin = process.env.WAVE4_TEST_ORIGIN ?? 'http://127.0.0.1:5203';
let sharedServer: ChildProcess | undefined;

before(async () => {
  if (process.env.WAVE4_TEST_ORIGIN) return;
  sharedServer = spawn(
    process.execPath,
    [
      join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js'),
      '--host',
      '127.0.0.1',
      '--port',
      '5203',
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
  throw new Error(`Wave 4 测试服务器未就绪：${origin}`);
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

test('Wave 4 作品、制度与问题导读切片端到端浏览器回归', { timeout: 120_000 }, async () => {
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

    // 1. 首页 / 策展与首包零多余请求
    const homeRequestPaths = new Set<string>();
    const recordHomeRequest = (request: { url: () => string }) => {
      try {
        const url = new URL(request.url());
        if (url.origin === origin) {
          homeRequestPaths.add(url.pathname);
        }
      } catch {}
    };
    page.on('request', recordHomeRequest);
    await page.goto(`${origin}/`);
    await ready(page, '.lt-home');
    await page.waitForLoadState('networkidle');
    page.off('request', recordHomeRequest);

    for (const forbidden of [
      '/data/military.json',
      '/data/history.json',
      '/data/concepts.json',
      '/data/works.json',
      '/data/places.json',
      '/data/paths.json',
    ]) {
      assert.equal(homeRequestPaths.has(forbidden), false, `首页不应请求 ${forbidden}`);
    }

    await page.locator('.lt-home-paths').waitFor({ state: 'visible' });
    // 首页的问题切片与目录页同一种行式条目。
    assert.equal(await page.locator('.lt-home-paths .lt-path-entry').count(), 8);
    const homeConceptsLink = page.locator('.lt-home-synchronicity-bar a[href="/concepts"][data-site-link]');
    const homePathsLink = page.locator('.lt-home-synchronicity-bar a[href="/paths"][data-site-link]');
    await homeConceptsLink.waitFor({ state: 'visible' });
    await homePathsLink.waitFor({ state: 'visible' });
    assert.match(await homeConceptsLink.innerText(), /制度与概念/);
    assert.match(await homePathsLink.innerText(), /问题切片/);

    const firstHomePathLink = page.locator('.lt-home-paths .lt-path-entry h3 a').first();
    const firstHomePathHref = await firstHomePathLink.getAttribute('href');
    assert.ok(firstHomePathHref && firstHomePathHref.startsWith('/paths/'));
    await firstHomePathLink.click();
    await page.waitForURL((url) => url.pathname === firstHomePathHref);
    await ready(page, '.lt-path-detail-page');

    // 2. 问题导读切片页（/paths 与 /paths/yifa-zhizheng）
    await page.goto(`${origin}/paths`);
    await ready(page, '.lt-paths-directory-page');
    assert.match(await page.locator('h1').innerText(), /问题切片导读/);
    const pathsData = JSON.parse(readFileSync(join(process.cwd(), 'public/data/paths.json'), 'utf8')) as {
      paths: unknown[];
    };
    assert.ok(pathsData.paths.length >= 10);
    assert.equal(await page.locator('.lt-path-entry').count(), Math.min(pathsData.paths.length, 24));

    await page.goto(`${origin}/paths/yifa-zhizheng`);
    await ready(page, '.lt-path-detail-page');
    assert.match(await page.locator('h1').innerText(), /曾布与免役法之争/);
    await page.locator('.lt-path-toc').waitFor({ state: 'visible' });
    assert.equal(await page.locator('.lt-path-toc-list li').count(), 5);
    assert.equal(await page.locator('.lt-path-steps .lt-path-step-card').count(), 5);
    const quoteCount = await page.locator('.lt-path-quote').count();
    assert.ok(quoteCount >= 1);
    assert.match(await page.locator('.lt-path-steps').innerText(), /免役一事，法令纤悉皆出己手/);

    await page.locator('#path-step-2 a.lt-path-step-target[href="/people/zeng-bu"]').click();
    await page.waitForURL((url) => url.pathname === '/people/zeng-bu');
    await ready(page, '.lt-person-page');
    assert.match(await page.locator('h1').innerText(), /曾布/);

    await page.goto(`${origin}/paths/yifa-zhizheng`);
    await ready(page, '.lt-path-detail-page');
    await page.locator('#path-step-4 a.lt-path-step-target[href="/concepts/qingmiao-yifa"]').click();
    await page.waitForURL((url) => url.pathname === '/concepts/qingmiao-yifa');
    await ready(page, '.lt-concept-detail-page');
    assert.match(await page.locator('h1').innerText(), /青苗法与役法/);

    // 3. 制度与概念页（/concepts 与 /concepts/qingmiao-yifa）
    await page.goto(`${origin}/concepts`);
    await ready(page, '.lt-concepts-directory-page');
    assert.match(await page.locator('h1').innerText(), /制度与概念/);
    const conceptsData = JSON.parse(readFileSync(join(process.cwd(), 'public/data/concepts.json'), 'utf8')) as {
      concepts: unknown[];
    };
    assert.ok(conceptsData.concepts.length >= 16);
    const initialConceptCards = await page.locator('.lt-concept-card').count();
    assert.equal(initialConceptCards, Math.min(24, conceptsData.concepts.length));

    const economyChip = page.locator('[role="group"][aria-label="制度类别"] a', { hasText: '经济赋役' });
    await economyChip.click();
    await page.waitForURL((url) => url.pathname === '/concepts' && url.searchParams.get('category') === 'economy');
    await ready(page, '.lt-concepts-directory-page');
    assert.equal(await economyChip.getAttribute('aria-current'), 'true');
    const economyCards = await page.locator('.lt-concept-card').count();
    assert.ok(economyCards > 0 && economyCards < initialConceptCards);
    assert.ok((await page.locator('.lt-concept-card a[href="/concepts/qingmiao-yifa"]').count()) >= 1);
    assert.equal(await page.locator('.lt-concept-card a[href="/concepts/junxian-zhi"]').count(), 0);

    await page.goto(`${origin}/concepts/qingmiao-yifa`);
    await ready(page, '.lt-concept-detail-page');
    assert.match(await page.locator('h1').innerText(), /青苗法与役法/);
    const proponentText = await page.locator('.lt-concept-stance-col.is-proponent').innerText();
    const opponentText = await page.locator('.lt-concept-stance-col.is-opponent').innerText();
    assert.match(proponentText, /王安石/);
    assert.match(proponentText, /曾布/);
    assert.match(opponentText, /司马光/);
    assert.match(opponentText, /苏轼/);
    assert.match(opponentText, /苏辙/);

    assert.ok((await page.locator('.lt-concept-evolution-list .lt-concept-evolution-item').count()) >= 2);
    const evolutionText = await page.locator('.lt-concept-evolution-section').innerText();
    assert.match(evolutionText, /北宋熙宁二年/);
    assert.match(evolutionText, /北宋元祐元年/);
    assert.ok((await page.locator('.lt-concept-events-section a[href="/events/xining-bianfa"]').count()) >= 1);
    assert.ok(
      (await page.locator('.lt-concept-collections-section a[href="/collections/tang-song-ba-da-jia"]').count()) >= 1,
    );

    // 4. 群像 works 视图（/collections/tang-song-ba-da-jia?tab=works 与 /collections/san-cao?tab=works）
    await page.goto(`${origin}/collections/tang-song-ba-da-jia?tab=works`);
    await ready(page, '.lt-collection-work-group');
    assert.equal(await page.locator('.lt-collection-work-group').count(), 8);
    assert.equal(await page.locator('.lt-collection-work-unlisted').count(), 0);
    const wangGroupText = await page.locator('#collection-member-wang-anshi').innerText();
    assert.match(wangGroupText, /上仁宗皇帝言事书/);
    assert.match(wangGroupText, /三经新义/);

    await page.goto(`${origin}/collections/san-cao?tab=works`);
    await ready(page, '.lt-collection-work-group');
    assert.equal(await page.locator('.lt-collection-work-group').count(), 3);
    for (const memberId of ['cao-cao', 'cao-pi', 'cao-zhi']) {
      const group = page.locator(`#collection-member-${memberId}`);
      await group.waitFor({ state: 'visible' });
      assert.ok((await group.locator('.lt-collection-work').count()) >= 1);
    }

    // 5. 自然意图搜索（/search?q=青苗法 与 /search?q=前赤壁赋）
    await page.goto(`${origin}/search?q=${encodeURIComponent('青苗法')}`);
    await ready(page, '.lt-search-concept-jump');
    assert.match(await page.locator('.lt-search-concept-jump').innerText(), /制度切片直达/);
    const conceptJumpLink = page.locator('.lt-search-concept-jump a[href="/concepts/qingmiao-yifa"]').first();
    await conceptJumpLink.waitFor({ state: 'visible' });
    await conceptJumpLink.click();
    await page.waitForURL((url) => url.pathname === '/concepts/qingmiao-yifa');
    await ready(page, '.lt-concept-detail-page');
    assert.match(await page.locator('h1').innerText(), /青苗法与役法/);

    await page.goto(`${origin}/search?q=${encodeURIComponent('前赤壁赋')}`);
    await ready(page, '.lt-search-work-card');
    const workSection = page.locator('section.lt-search-group', { hasText: '作品' }).first();
    await workSection.waitFor({ state: 'visible' });
    const workCard = workSection.locator('.lt-search-work-card').first();
    assert.match(await workCard.innerText(), /前赤壁赋/);
    assert.match(await workCard.locator('a[href="/people/su-shi"]').innerText(), /苏轼/);
    assert.ok((await workCard.locator('a[href="/collections/tang-song-ba-da-jia?tab=works"]').count()) >= 1);

    // 6. 视口（1440×900 与 375×667）横向溢出与控制台零错误检查
    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 375, height: 667 },
    ]) {
      await page.setViewportSize(viewport);
      for (const path of [
        '/paths/yifa-zhizheng',
        '/concepts/qingmiao-yifa',
        '/collections/tang-song-ba-da-jia?tab=works',
      ]) {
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
});
