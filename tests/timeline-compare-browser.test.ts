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
    // 顶栏操作说明引用的按钮名，就是此刻卡片上这个按钮的文字
    await page.locator('[data-help-open]:visible').first().click();
    await page.waitForSelector('[data-help-dialog][open]');
    const helpTip = await page.locator('[data-help-dialog] li', { hasText: '选中人物后可点' }).innerText();
    assert.ok(helpTip.includes(`「${await startCompareBtn.innerText()}」`), helpTip);
    await page.locator('[aria-label="关闭操作说明"]').click();
    await page.waitForSelector('[data-help-dialog][open]', { state: 'detached' });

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

test('年表同屏对比随地址恢复：?compare= 直达对比态，名单写回地址，刷新、后退与退出都以地址为准', async () => {
  const server = devServer();
  let browser: Browser | undefined;
  try {
    await waitForServer();
    browser = await chromium.launch(launchOptions());
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const ready = () => page.waitForFunction(() => document.body.dataset.timelineReady === 'true');
    const compareParam = () => page.evaluate(() => new URL(location.href).searchParams.get('compare'));
    const pill = async () => {
      await page.waitForSelector('#focus-pill:not([hidden])');
      return page.locator('#focus-pill-text').innerText();
    };

    const noCompare = () => page.waitForFunction(() => !new URL(location.href).searchParams.has('compare'));
    const pillHidden = () => page.waitForSelector('#focus-pill', { state: 'hidden' });

    // 1. 分享链接冷启动直接进入同屏对比，不必先选中谁；名单按「主人物在先」写回地址
    await page.goto(`${origin}/timeline?compare=liu-xie-xiandi,zhuge-liang`, { waitUntil: 'domcontentloaded' });
    await ready();
    const shared = await pill();
    assert.match(shared, /对比：/);
    assert.match(shared, /汉献帝/);
    assert.match(shared, /诸葛亮/);
    assert.equal(await compareParam(), 'liu-xie-xiandi,zhuge-liang');

    // 2. 继续加入曹操，地址跟着名单走；刷新后按地址原样找回三人对比
    await page.locator('#btn-add-compare').click();
    await page.locator('#search').fill('曹操');
    await page.locator('#search-results .search-hit-main[data-action="toggle-compare"][data-id="cao-cao"]').click();
    await page.waitForFunction(
      () => new URL(location.href).searchParams.get('compare') === 'liu-xie-xiandi,zhuge-liang,cao-cao',
    );
    await page.reload({ waitUntil: 'domcontentloaded' });
    await ready();
    const restored = await pill();
    for (const name of ['汉献帝', '诸葛亮', '曹操']) assert.match(restored, new RegExp(name));
    assert.equal(await compareParam(), 'liu-xie-xiandi,zhuge-liang,cao-cao');

    // 3. 在对比条上恢复全览：地址立即撤掉 compare
    await page.locator('#btn-exit-focus').click();
    await noCompare();
    await pillHidden();

    // 4. 自由对比台的名单带进年表：入口链接进入同屏对比态
    await page.goto(`${origin}/compare?people=su-shi,wang-anshi`, { waitUntil: 'domcontentloaded' });
    await page.locator('a[data-timeline-link][href="/timeline?compare=su-shi,wang-anshi"]').click();
    await ready();
    assert.equal(new URL(page.url()).pathname, '/timeline');
    assert.equal(await compareParam(), 'su-shi,wang-anshi');
    const fromCompare = await pill();
    assert.match(fromCompare, /苏轼/);
    assert.match(fromCompare, /王安石/);

    // 5. 同一文档内的历史：点底部朝代带压入新地址并退出对比，后退回到对比地址时在运行中的年表里恢复
    await page.locator('#dynasty-track [data-dynasty="tang"]').click();
    await noCompare();
    await pillHidden();
    await page.goBack();
    const viaPopstate = await pill();
    for (const name of ['苏轼', '王安石']) assert.match(viaPopstate, new RegExp(name));
    assert.equal(await compareParam(), 'su-shi,wang-anshi');

    // 6. 地址是对比态的唯一依据：同一专题下前进到一条不带 compare 的地址就退出对比，
    //    不留「页面还在对比、地址却没有」的错位
    await page.evaluate(() => {
      const url = new URL(location.href);
      url.searchParams.delete('compare');
      history.pushState(history.state, '', url.href);
    });
    await page.goBack();
    assert.equal(await compareParam(), 'su-shi,wang-anshi');
    await pill();
    await page.goForward();
    await noCompare();
    await pillHidden();
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server?.kill();
  }
});
