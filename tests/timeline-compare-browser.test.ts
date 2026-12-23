import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { chromium, type Browser, type Page } from 'playwright';

const origin = process.env.TIMELINE_COMPARE_TEST_ORIGIN ?? 'http://127.0.0.1:5205';

function launchOptions(): { executablePath?: string; headless: boolean; args: string[] } {
  return {
    executablePath:
      process.env.CHROME_PATH ??
      (process.platform === 'darwin' && existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
        ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
        : undefined),
    headless: true,
    args: ['--no-sandbox'],
  };
}

function devServer(): ChildProcess | undefined {
  if (process.env.TIMELINE_COMPARE_TEST_ORIGIN) return undefined;
  return spawn(
    process.execPath,
    [
      join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js'),
      '--host',
      '127.0.0.1',
      '--port',
      '5205',
      '--strictPort',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
}

async function waitForServer(): Promise<void> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      if ((await fetch(origin)).ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Vite 开发服务器不可用：${origin}`);
}

async function openTimeline(page: Page): Promise<void> {
  await page.goto(`${origin}/timeline`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.body.dataset.timelineReady === 'true');
}

test('年表同屏对比：卡片引导、对比拾取态、跨专题互点不退对比与搜索框多人直达', async () => {
  const server = devServer();
  let browser: Browser | undefined;
  try {
    await waitForServer();
    browser = await chromium.launch(launchOptions());
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    await openTimeline(page);

    // 1. 搜汉献帝并选中，确认卡片出现「+ 对比人物」且搜索框 placeholder 给出对比提示
    const search = page.locator('#search');
    await search.fill('汉献帝');
    await page.locator('#search-results [data-action="select"][data-id="liu-xie-xiandi"]').click();
    await page.waitForSelector('#card.show');
    assert.match(await page.locator('#card .card-title').innerText(), /汉献帝/);
    const startCompareBtn = page.locator('#card-actions [data-action="start-compare"]');
    assert.equal(await startCompareBtn.innerText(), '+ 对比人物');
    assert.match((await search.getAttribute('placeholder')) ?? '', /汉献帝/);

    // 2. 点击「+ 对比人物」进入对比拾取态，引导横幅出现，搜诸葛亮按回车直接加入对比
    await startCompareBtn.click();
    assert.ok(await page.locator('#timeline-search-box.is-compare-pick').isVisible());
    assert.match(await page.locator('#search-results .search-compare-banner').innerText(), /汉献帝/);
    await search.fill('诸葛亮');
    await page.waitForSelector('#search-results [data-action="toggle-compare"][data-id="zhuge-liang"]');
    await search.press('Enter');

    await page.waitForSelector('#focus-pill:not([hidden])');
    const pillText = await page.locator('#focus-pill-text').innerText();
    assert.match(pillText, /汉献帝/);
    assert.match(pillText, /诸葛亮/);
    assert.ok(await page.locator('#btn-add-compare').isVisible());

    // 2.1 对比条停靠在画布上方，不遮挡画布刻度尺，且右侧详情卡自动收起留出宽画布
    const pillBox = await page.locator('#focus-pill').boundingBox();
    const stageBox = await page.locator('#stage').boundingBox();
    assert.ok(pillBox && stageBox && pillBox.y + pillBox.height <= stageBox.y + 1, '对比条不应覆盖画布');
    assert.equal(await page.locator('#card.show').count(), 0);

    // 3. 在对比态点击聚焦条「+ 添加对比」，继续加入曹操
    await page.locator('#btn-add-compare').click();
    assert.ok(await page.locator('#timeline-search-box.is-compare-pick').isVisible());
    await search.fill('曹操');
    await page.locator('#search-results .search-hit-main[data-action="toggle-compare"][data-id="cao-cao"]').click();
    const tripleText = await page.locator('#focus-pill-text').innerText();
    assert.match(tripleText, /汉献帝/);
    assert.match(tripleText, /诸葛亮/);
    assert.match(tripleText, /曹操/);

    // 4. 在跨专题对比态下点击顶部对比条中的诸葛亮（三国专题），切看诸葛亮详情卡且不退出对比
    await page.locator('#focus-pill [data-inspect-id="zhuge-liang"]').click();
    await page.waitForSelector('#card.show');
    assert.match(await page.locator('#card .card-title').innerText(), /诸葛亮/);
    assert.ok(await page.locator('#focus-pill:not([hidden])').isVisible());
    const swappedPill = await page.locator('#focus-pill-text').innerText();
    assert.match(swappedPill, /诸葛亮/);
    assert.match(swappedPill, /汉献帝/);

    // 4.1 关闭右侧详情卡时仅隐藏面板，不退出同屏对比
    await page.locator('#card-close').click();
    assert.equal(await page.locator('#card.show').count(), 0);
    assert.ok(await page.locator('#focus-pill:not([hidden])').isVisible());
    assert.match(await page.locator('#focus-pill-text').innerText(), /诸葛亮/);
    assert.match(await page.locator('#focus-pill-text').innerText(), /汉献帝/);

    // 5. 退出聚焦后，直接在搜索框输入「汉献帝 诸葛亮」一步进入同屏对比
    await page.locator('#btn-exit-focus').click();
    await page.waitForSelector('#focus-pill', { state: 'hidden' });
    await search.fill('汉献帝 诸葛亮');
    const multiOption = page.locator('#search-results [data-action="compare-multi"]');
    await multiOption.waitFor({ state: 'visible' });
    assert.match(await multiOption.innerText(), /同屏对比：汉献帝 × 诸葛亮/);
    await search.press('Enter');

    await page.waitForSelector('#focus-pill:not([hidden])');
    const directPill = await page.locator('#focus-pill-text').innerText();
    assert.match(directPill, /汉献帝/);
    assert.match(directPill, /诸葛亮/);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server?.kill();
  }
});
