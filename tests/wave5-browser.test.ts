import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { chromium, type Browser, type BrowserContext, type Download, type Page } from 'playwright';

const origin = process.env.WAVE5_TEST_ORIGIN ?? 'http://127.0.0.1:5204';
const screenshotDir = process.env.WAVE5_SCREENSHOT_DIR?.trim() || '';
let sharedServer: ChildProcess | undefined;

before(async () => {
  if (process.env.WAVE5_TEST_ORIGIN) return;
  sharedServer = spawn(
    process.execPath,
    [
      join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js'),
      '--host',
      '127.0.0.1',
      '--port',
      '5204',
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
  throw new Error(`Wave 5 测试服务器未就绪：${origin}`);
});

after(() => sharedServer?.kill('SIGTERM'));

async function ready(page: Page, selector = '#site-page[aria-busy="false"]'): Promise<void> {
  await page.waitForSelector(selector, { state: 'visible' });
}

async function noOverflow(page: Page): Promise<void> {
  const size = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  assert.ok(size.scrollWidth <= size.innerWidth, `横向溢出：${JSON.stringify(size)}`);
}

async function assertHeaderHeight(page: Page, expectedHeight: number): Promise<void> {
  const box = await page.locator('.lt-site-header').boundingBox();
  assert.ok(box, '缺少 .lt-site-header 元素');
  assert.equal(Math.round(box.height), expectedHeight, `顶栏高度应为 ${expectedHeight}px，实际 ${box.height}px`);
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

async function setupContextRoutesAndErrors(
  context: BrowserContext,
  pageErrors: string[],
  consoleErrors: string[],
): Promise<Page> {
  await context.route('https://vibefriends.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }),
  );
  await context.route('https://umami.geolyze.org/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }),
  );
  const page = await context.newPage();
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(message.text());
    }
  });
  return page;
}

async function readDownloadBuffer(download: Download): Promise<Buffer> {
  const filePath = await download.path();
  assert.ok(filePath, '下载文件缺少本地临时路径');
  return readFileSync(filePath);
}

async function maybeCaptureScreenshot(page: Page, filename: string): Promise<void> {
  if (!screenshotDir) return;
  mkdirSync(screenshotDir, { recursive: true });
  await page.screenshot({ path: join(screenshotDir, filename) });
}

async function verifyShareCardDialog(
  page: Page,
  triggerSelector: string,
  options: { screenshotName?: string } = {},
): Promise<void> {
  const trigger = page.locator(triggerSelector).first();
  await trigger.waitFor({ state: 'visible' });
  await trigger.click();

  const dialog = page.locator('dialog.lt-share-dialog[open]');
  await dialog.waitFor({ state: 'visible' });

  await page.waitForFunction(() => {
    const img = document.querySelector<HTMLImageElement>('dialog.lt-share-dialog[open] img.lt-share-dialog-preview');
    return Boolean(img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
  });

  if (options.screenshotName) {
    await maybeCaptureScreenshot(page, options.screenshotName);
  }

  const [svgDownload] = await Promise.all([
    page.waitForEvent('download'),
    dialog.locator('[data-share-download-svg]').click(),
  ]);
  assert.match(svgDownload.suggestedFilename(), /\.svg$/i);
  const svgBuffer = await readDownloadBuffer(svgDownload);
  assert.match(svgBuffer.toString('utf8', 0, 200), /<svg/);

  const [pngDownload] = await Promise.all([
    page.waitForEvent('download'),
    dialog.locator('[data-share-download-png]').click(),
  ]);
  assert.match(pngDownload.suggestedFilename(), /\.png$/i);
  const pngBuffer = await readDownloadBuffer(pngDownload);
  assert.ok(pngBuffer.length > 0, 'PNG 导出字节数应大于 0');
  assert.equal(pngBuffer.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');

  await dialog.locator('[data-share-close]').last().click();
  await page.waitForFunction(() => document.querySelector('dialog.lt-share-dialog[open]') === null);
}

test('Wave 5 我的书房、本地持久化、降级处理与 4 类分享卡端到端回归', { timeout: 120_000 }, async () => {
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
    const mainContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await setupContextRoutesAndErrors(mainContext, pageErrors, consoleErrors);

    // 1. 收藏持久化与探索足迹自动累计
    for (const target of [
      { path: '/people/su-shi', readySelector: '.lt-person-page' },
      { path: '/places/changan', readySelector: '.lt-place-detail-page' },
      { path: '/concepts/qingmiao-yifa', readySelector: '.lt-concept-detail-page' },
    ]) {
      await page.goto(`${origin}${target.path}`);
      await ready(page, target.readySelector);
      const bookmarkBtn = page.locator('[data-study-bookmark]').first();
      await bookmarkBtn.waitFor({ state: 'visible' });
      await bookmarkBtn.click();
      assert.equal(await bookmarkBtn.getAttribute('aria-pressed'), 'true');
      assert.equal((await bookmarkBtn.innerText()).trim(), '已收藏');
    }

    await page.goto(`${origin}/eras/tang`);
    await ready(page, '.lt-era-page');
    await page.goto(`${origin}/paths/yifa-zhizheng`);
    await ready(page, '.lt-path-detail-page');

    await page.goto(`${origin}/study`);
    await ready(page, '[data-study-page]');
    assert.equal((await page.locator('[data-study-bookmark-count]').innerText()).trim(), '3 条');

    const bookmarkList = page.locator('[data-study-bookmark-list]');
    for (const title of ['苏轼', '长安', '青苗法与役法']) {
      assert.match(await bookmarkList.innerText(), new RegExp(title));
    }

    // 刷新页面后收藏依然存在
    await page.reload();
    await ready(page, '[data-study-page]');
    assert.equal((await page.locator('[data-study-bookmark-count]').innerText()).trim(), '3 条');
    for (const title of ['苏轼', '长安', '青苗法与役法']) {
      assert.match(await bookmarkList.innerText(), new RegExp(title));
    }

    // 验证探索足迹自动累计
    for (const bucket of ['eras', 'places', 'concepts', 'paths']) {
      const countText = (await page.locator(`[data-footprint-count="${bucket}"]`).innerText()).trim();
      const visited = Number.parseInt(countText.split('/')[0]?.trim() ?? '0', 10);
      assert.ok(visited >= 1, `${bucket} 探索足迹应 >= 1，实际为 ${countText}`);
    }

    // 验证分类筛选按钮
    await page.locator('[data-study-filter="person"]').click();
    assert.equal(await page.locator('[data-study-filter="person"]').getAttribute('aria-pressed'), 'true');
    assert.match(await bookmarkList.innerText(), /苏轼/);
    assert.doesNotMatch(await bookmarkList.innerText(), /长安/);
    assert.equal(await page.locator('[data-study-bookmark-count]').innerText(), '当前 1 条，共 3 条');
    await bookmarkList.getByRole('link', { name: '苏轼' }).click();
    await ready(page, '.lt-person-page');
    await page.goBack();
    await ready(page, '[data-study-page]');
    assert.equal(await page.locator('[data-study-filter="person"]').getAttribute('aria-pressed'), 'true');
    assert.equal(
      await bookmarkList.getByRole('link', { name: '苏轼' }).evaluate((el) => el === document.activeElement),
      true,
    );

    await page.locator('[data-study-filter="place"]').click();
    assert.match(await bookmarkList.innerText(), /长安/);
    assert.doesNotMatch(await bookmarkList.innerText(), /苏轼/);

    await page.locator('[data-study-filter="concept"]').click();
    assert.match(await bookmarkList.innerText(), /青苗法与役法/);
    assert.doesNotMatch(await bookmarkList.innerText(), /苏轼/);

    await page.locator('[data-study-filter="all"]').click();
    assert.equal(await page.locator('[data-study-filter="all"]').getAttribute('aria-pressed'), 'true');
    assert.match(await bookmarkList.innerText(), /苏轼/);
    assert.match(await bookmarkList.innerText(), /长安/);

    // 测试「取消收藏」
    await page.locator('[data-study-remove-bookmark][data-bookmark-id="qingmiao-yifa"]').click();
    assert.equal((await page.locator('[data-study-bookmark-count]').innerText()).trim(), '2 条');
    assert.doesNotMatch(await bookmarkList.innerText(), /青苗法与役法/);
    assert.match(await bookmarkList.innerText(), /苏轼/);
    assert.match(await bookmarkList.innerText(), /长安/);

    // 2. 自定义对比组合保存到书房与复现
    await page.goto(`${origin}/compare?people=su-shi,wang-anshi`);
    await ready(page, '.lt-compare-toolbar');
    const saveCompareBtn = page.locator('[data-study-save-compare]');
    await saveCompareBtn.waitFor({ state: 'visible' });
    await saveCompareBtn.click();
    assert.equal((await saveCompareBtn.innerText()).trim(), '已保存到书房');

    await page.goto(`${origin}/study`);
    await ready(page, '[data-study-page]');
    const comparisonList = page.locator('[data-study-comparison-list]');
    assert.match(await comparisonList.innerText(), /苏轼/);
    assert.match(await comparisonList.innerText(), /王安石/);

    // 截图 1：/study 填有收藏与对比组合的「我的书房」桌面全窗截图
    await maybeCaptureScreenshot(page, 'wave5-study.png');

    // 对比组合一行一条：标题就是打开对比的链接。
    const openCompareLink = comparisonList.locator('a[href^="/compare?people="]').first();
    await openCompareLink.click();
    await page.waitForURL(
      (url) => url.pathname === '/compare' && url.searchParams.get('people') === 'su-shi,wang-anshi',
    );
    await ready(page, '.lt-compare-toolbar');
    assert.match(await page.locator('.lt-compare-chips').innerText(), /苏轼/);
    assert.match(await page.locator('.lt-compare-chips').innerText(), /王安石/);

    // 3. JSON 备份导出与导入恢复
    await page.goto(`${origin}/study`);
    await ready(page, '[data-study-page]');

    const [backupDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-study-export]').click(),
    ]);
    assert.match(backupDownload.suggestedFilename(), /^lantai-study-backup-.*\.json$/);
    const backupText = (await readDownloadBuffer(backupDownload)).toString('utf8');
    const parsedBackup = JSON.parse(backupText) as {
      format?: string;
      version?: number;
      state?: { bookmarks?: unknown[]; comparisons?: unknown[] };
    };
    assert.equal(parsedBackup.format, 'lantai-study-backup');
    assert.equal(parsedBackup.version, 1);
    assert.equal(parsedBackup.state?.bookmarks?.length, 2);
    assert.equal(parsedBackup.state?.comparisons?.length, 1);

    // 两步确认清空本地书房
    const clearBtn = page.locator('[data-study-clear]');
    await clearBtn.click();
    assert.equal(await clearBtn.getAttribute('data-confirm-armed'), 'true');
    assert.match(await clearBtn.innerText(), /再次点击确认清空/);
    await clearBtn.click();
    assert.equal(await clearBtn.getAttribute('data-confirm-armed'), 'false');
    assert.equal((await page.locator('[data-study-bookmark-count]').innerText()).trim(), '0 条');
    assert.match(await comparisonList.innerText(), /尚未保存对比组合/);
    assert.match(await bookmarkList.innerText(), /书房暂未收藏条目/);

    // 导入刚导出的备份 JSON
    await page.locator('input[data-study-import-file]').setInputFiles({
      name: backupDownload.suggestedFilename(),
      mimeType: 'application/json',
      buffer: Buffer.from(backupText, 'utf8'),
    });
    await page.waitForFunction(() => {
      const el = document.querySelector('[data-study-feedback]');
      return Boolean(el?.textContent?.includes('已合并导入备份'));
    });
    assert.equal((await page.locator('[data-study-bookmark-count]').innerText()).trim(), '2 条');
    assert.match(await bookmarkList.innerText(), /苏轼/);
    assert.match(await bookmarkList.innerText(), /长安/);
    assert.match(await comparisonList.innerText(), /苏轼/);
    assert.match(await comparisonList.innerText(), /王安石/);

    // 4. 无痕 / 禁用 localStorage 优雅降级
    const blockedContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      await blockedContext.addInitScript(`
        (() => {
          const block = () => {
            throw new DOMException('blocked', 'SecurityError');
          };
          Storage.prototype.getItem = block;
          Storage.prototype.setItem = block;
          Storage.prototype.removeItem = block;
        })();
      `);
      const blockedPage = await setupContextRoutesAndErrors(blockedContext, pageErrors, consoleErrors);

      await blockedPage.goto(`${origin}/study`);
      await ready(blockedPage, '[data-study-page]');
      await blockedPage.locator('[data-study-storage-notice]').waitFor({ state: 'visible' });
      await blockedPage.locator('.lt-study-footprints-section').waitFor({ state: 'visible' });

      await blockedPage.goto(`${origin}/year/755`);
      await ready(blockedPage, '.lt-year-snapshot-page');
      assert.match(await blockedPage.locator('h1').innerText(), /755 年/);

      await blockedPage.goto(`${origin}/compare?people=su-shi,wang-anshi`);
      await ready(blockedPage, '.lt-compare-toolbar');

      await blockedPage.goto(`${origin}/people/su-shi`);
      await ready(blockedPage, '.lt-person-page');
      const blockedBookmarkBtn = blockedPage.locator('[data-study-bookmark]').first();
      await blockedBookmarkBtn.click();
      assert.equal(await blockedBookmarkBtn.getAttribute('aria-pressed'), 'true');
    } finally {
      await blockedContext.close();
    }

    // 5. 4 类分享卡预览与导出（SVG & PNG）
    await page.goto(`${origin}/year/755`);
    await ready(page, '.lt-year-snapshot-page');
    // 截图 2：打开分享卡 <dialog> 的预览全窗截图
    await verifyShareCardDialog(page, '[data-share-card="year"]', {
      screenshotName: 'wave5-share-dialog.png',
    });

    await page.goto(`${origin}/compare?people=su-shi,wang-anshi`);
    await ready(page, '.lt-compare-toolbar');
    await verifyShareCardDialog(page, '[data-share-card="compare"]');

    await page.goto(`${origin}/collections/han-chu-san-jie`);
    await ready(page, '.lt-collection-page');
    await verifyShareCardDialog(page, '[data-share-card="collection"]');
    await verifyShareCardDialog(page, '[data-share-card="comparison"]');

    // 6. 桌面与移动端响应式零横向溢出
    for (const { width, height, headerHeight } of [
      { width: 1440, height: 900, headerHeight: 68 },
      { width: 375, height: 667, headerHeight: 56 },
    ]) {
      await page.setViewportSize({ width, height });

      await page.goto(`${origin}/study`);
      await ready(page, '[data-study-page]');
      await noOverflow(page);
      await assertHeaderHeight(page, headerHeight);

      await page.goto(`${origin}/year/755`);
      await ready(page, '.lt-year-snapshot-page');
      await page.locator('[data-share-card="year"]').first().click();
      const dialog = page.locator('dialog.lt-share-dialog[open]');
      await dialog.waitFor({ state: 'visible' });
      await page.waitForFunction(() => {
        const img = document.querySelector<HTMLImageElement>(
          'dialog.lt-share-dialog[open] img.lt-share-dialog-preview',
        );
        return Boolean(img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
      });
      await noOverflow(page);
      await assertHeaderHeight(page, headerHeight);
      await dialog.locator('[data-share-close]').last().click();
      await page.waitForFunction(() => document.querySelector('dialog.lt-share-dialog[open]') === null);
    }

    await mainContext.close();

    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
  } finally {
    await browser?.close();
  }
});
