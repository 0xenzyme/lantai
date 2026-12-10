import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { chromium, type Browser, type Locator, type Page } from 'playwright';

import type { Catalog, TimelineEventIndex, TimelinePeopleIndex, Topic } from '../src/types';

const origin = process.env.N11_TEST_ORIGIN ?? 'http://127.0.0.1:5195';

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
  if (process.env.N11_TEST_ORIGIN) return undefined;
  return spawn(
    process.execPath,
    [
      join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js'),
      '--host',
      '127.0.0.1',
      '--port',
      '5195',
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

async function waitForTopic(page: Page, title: string, topicId: string): Promise<void> {
  await page.waitForFunction(
    ({ expectedTitle, expectedTopic }) =>
      document.querySelector('#topic-head .lt-topic-name')?.textContent === expectedTitle &&
      new URL(location.href).searchParams.get('topic') === expectedTopic,
    { expectedTitle: title, expectedTopic: topicId },
  );
}

test('N11 朝代/专题只有一个可见切换入口', { timeout: 120_000 }, async (context) => {
  const server = devServer();
  let browser: Browser | undefined;
  context.after(async () => {
    await browser?.close();
    server?.kill('SIGTERM');
  });
  await waitForServer();
  browser = await chromium.launch(launchOptions());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto(`${origin}/timeline?topic=han`);
  await waitForTopic(page, '汉代', 'han');

  // 旧的筛选栏下拉和标题两侧箭头必须从 DOM 中移除。
  assert.equal(await page.locator('#topic-select, #topic-prev, #topic-next').count(), 0);
  assert.equal(await page.locator('select:visible').count(), 0);
  assert.equal(await page.locator('#topic-head button, #topic-head a, #topic-head select').count(), 0);

  // 底部朝代带是唯一可见的专题切换入口，nav 有可访问名称。
  const band = page.getByRole('navigation', { name: '朝代导航' });
  assert.equal(await band.count(), 1);
  const dynastyItems = page.locator('#dynasty-track .lt-dynasty-item');
  assert.ok((await dynastyItems.count()) > 0, '朝代带应有按钮');
  assert.equal(
    await dynastyItems.evaluateAll((items) =>
      items.every((item) => {
        const rect = item.getBoundingClientRect();
        return (item as HTMLElement).offsetParent !== null && rect.width > 0 && rect.height > 0;
      }),
    ),
    true,
    '朝代带按钮应全部可见',
  );
  assert.equal(await page.locator('#ribbon-canvas').isVisible(), false, '隐藏的 canvas ribbon 不应作为入口显示');

  // 键盘可以从页面起点 Tab 到朝代按钮。
  await page.goto(`${origin}/timeline?topic=han`);
  await waitForTopic(page, '汉代', 'han');
  let reachedDynasty = false;
  for (let step = 0; step < 400; step += 1) {
    await page.keyboard.press('Tab');
    reachedDynasty = await page.evaluate(() => document.activeElement?.classList.contains('lt-dynasty-item') ?? false);
    if (reachedDynasty) break;
  }
  assert.equal(reachedDynasty, true, 'Tab 应能把焦点移到 .lt-dynasty-item');
  assert.ok(
    await page.evaluate(() => {
      const active = document.activeElement as HTMLElement | null;
      return Boolean(active?.dataset.dynasty);
    }),
    '聚焦的朝代按钮应带有 data-dynasty',
  );

  // 点击朝代按钮切换专题，标题和地址同步改变。
  await page.locator('.lt-dynasty-item[data-dynasty="tang"]').click();
  await waitForTopic(page, '唐', 'tang');
  assert.equal(await page.locator('#topic-head .lt-topic-name').innerText(), '唐');

  // 深链在切换过专题后仍按地址打开目标专题。
  await page.goto(`${origin}/timeline?topic=han`);
  await waitForTopic(page, '汉代', 'han');

  // 章节只改当前专题内的 view 和时间窗，不切朝代。
  await page.goto(`${origin}/timeline?topic=tang&view=overview`);
  await waitForTopic(page, '唐', 'tang');
  const chapter = page.locator('#lane-chapters [data-view="tianbao"]');
  await page.locator('#lane-chapters > summary').click();
  await chapter.waitFor({ state: 'visible' });
  const before = new URL(page.url());
  await chapter.click();
  await page.waitForFunction(() => new URL(location.href).searchParams.get('view') === 'tianbao');
  const after = new URL(page.url());
  assert.equal(after.searchParams.get('topic'), 'tang', '点击章节不得切换专题');
  assert.equal(after.searchParams.get('view'), 'tianbao');
  assert.notEqual(after.searchParams.get('from'), before.searchParams.get('from'), '章节应改变时间窗起点');
  assert.notEqual(after.searchParams.get('to'), before.searchParams.get('to'), '章节应改变时间窗终点');
  assert.equal(await page.locator('#topic-head .lt-topic-name').innerText(), '唐');

  // 两种重置的边界不同：只重置筛选保留选中、章节和年代；全部重置才回全览。
  await page.goto(`${origin}/timeline?topic=tang&view=wen&person=li-bai&from=680&to=780`);
  await page.locator('#card.show').waitFor();
  await page.locator('[data-group="war"]').uncheck();
  await page.locator('#lane-list input').first().uncheck();
  await page.locator('#btn-reset-filters').click();
  const preserved = new URL(page.url()).searchParams;
  for (const [key, value] of Object.entries({ view: 'wen', person: 'li-bai', from: '680', to: '780' })) {
    assert.equal(preserved.get(key), value);
  }
  assert.equal(await page.locator('[data-group="war"]').isChecked(), true);
  assert.equal(preserved.has('hide'), false);
  await page.locator('[data-group="war"]').uncheck();
  await page.locator('#btn-reset').click();
  assert.equal(await page.locator('[data-group="war"]').isChecked(), true);
  assert.equal(new URL(page.url()).searchParams.get('view'), 'overview');
  assert.equal(await page.locator('#card').isVisible(), false);

  // 失败的切换不得污染当前专题；恢复网络后从原处重试。
  await page.route('**/data/song.json', (route) => route.abort());
  await page.locator('[data-dynasty="song"]').click();
  const retry = page.locator('#timeline-load-notice button');
  await retry.waitFor();
  await waitForTopic(page, '唐', 'tang');
  await page.unroute('**/data/song.json');
  await retry.click();
  await waitForTopic(page, '宋', 'song');
  assert.deepEqual(pageErrors, []);
});

async function drawnLabels(page: Page): Promise<string[][]> {
  // SVG 与屏幕画布走同一个 renderScene。比较实际文字、刻度和纵向位移，可捕捉 URL 看似相同的取整误差。
  const svgExport = page.getByRole('button', { name: '导出 SVG', exact: true });
  if (!(await svgExport.isVisible())) await page.locator('.lt-timeline-actions > summary').click();
  const [download] = await Promise.all([page.waitForEvent('download'), svgExport.click()]);
  const path = await download.path();
  assert.ok(path);
  return page.evaluate(
    (svg) => {
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
      return Array.from(doc.querySelectorAll('text'), (node) => [
        node.textContent ?? '',
        node.getAttribute('x')!,
        node.getAttribute('y')!,
        node.getAttribute('transform') ?? '',
      ]);
    },
    readFileSync(path, 'utf8'),
  );
}

async function dragTimeline(page: Page, touch: boolean): Promise<void> {
  const chart = page.locator('#chart');
  await chart.scrollIntoViewIfNeeded();
  const bounds = await chart.boundingBox();
  assert.ok(bounds);
  const x = Math.round(bounds.x + bounds.width / 2);
  const y = Math.round(bounds.y + bounds.height / 2);
  if (touch) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 13, y: y - 54 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 13, y - 54, { steps: 4 });
    await page.mouse.up();
  }
}

for (const touch of [false, true]) {
  const device = touch ? '手机触屏' : '桌面';
  test(`年表分享 · ${device}复制链接，在独立窗口恢复图层、章节和视窗`, { timeout: 75_000 }, async (t) => {
    const server = devServer();
    t.after(() => server?.kill('SIGTERM'));
    await waitForServer();
    const browser = await chromium.launch(launchOptions());
    t.after(() => browser.close());
    const options = {
      // 天宝章节在高屏已能整章显示；用笔记本高度验证非零的纵向阅读位置。
      viewport: touch ? { width: 390, height: 844 } : { width: 1440, height: 720 },
      isMobile: touch,
      hasTouch: touch,
      permissions: ['clipboard-read', 'clipboard-write'],
    };
    const activate = (locator: Locator) => (touch ? locator.tap() : locator.click());
    const entities = (p: Page) =>
      p
        .locator('#timeline-entity-list button')
        .evaluateAll((nodes) =>
          nodes.map((node) => `${node.getAttribute('data-kind')}:${node.getAttribute('data-id')}`),
        );
    const layers = (p: Page) =>
      p
        .locator('input[data-group]:checked')
        .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-group')));
    const war = '#timeline-entity-list [data-id="anshi-zhiluan"]';
    const literaryEvent = '#timeline-entity-list [data-id="jianzhen-dongdu"]';
    const chapter = '#lane-chapters [data-view="tianbao"]';
    const open = async (page: Page, url: string) => {
      page.setDefaultTimeout(10_000);
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.locator('body[data-timeline-ready="true"]').waitFor();
      await waitForTopic(page, '唐', 'tang');
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
    };
    const copy = async (page: Page, expectedLayers: string) => {
      // 剪贴板需要前台文档；按钮文案只停留两秒，成功通告保留到下一次操作。
      await page.bringToFront();
      await activate(page.locator('.lt-timeline-actions > summary'));
      await activate(page.getByRole('button', { name: '复制链接', exact: true }));
      await page.locator('#status').filter({ hasText: '年表链接已复制' }).waitFor({ state: 'attached' });
      const shared = new URL(await page.evaluate(() => navigator.clipboard.readText()));
      assert.equal(shared.origin, new URL(origin).origin);
      assert.equal(shared.pathname, '/timeline');
      assert.equal(shared.searchParams.get('layers'), expectedLayers);
      return shared;
    };

    const sender = await browser.newPage(options);
    await open(sender, `${origin}/timeline?topic=tang&view=overview`);
    await activate(sender.locator('#lane-chapters > summary'));
    await activate(sender.locator(chapter));
    await activate(sender.locator('#card-close'));
    assert.equal(await sender.locator(chapter).getAttribute('aria-current'), 'true');
    const chapterZoom = await sender.locator('#zoom-level').textContent();
    await activate(sender.locator('#zoom-in'));
    const zoom = await sender.locator('#zoom-level').textContent();
    assert.notEqual(zoom, chapterZoom);
    await sender.locator(war).waitFor({ state: 'attached' });
    if (touch) await activate(sender.locator('#btn-filter-toggle'));
    await activate(sender.locator('[data-group="war"]'));
    if (touch) await activate(sender.locator('#btn-filter-close'));
    await sender.locator(war).waitFor({ state: 'detached' });
    const beforeDrag = new URL(sender.url()).searchParams;
    await dragTimeline(sender, touch);
    const shared = await copy(sender, 'people,history');
    assert.notEqual(shared.searchParams.get('from'), beforeDrag.get('from'));
    assert.ok(Number(shared.searchParams.get('scroll')) > 0, '分享包含实际的纵向滚动');
    assert.equal(shared.searchParams.get('view'), 'tianbao');
    await sender.locator(literaryEvent).waitFor({ state: 'attached' });
    const visible = await entities(sender);
    assert.ok(visible.includes('person:li-bai'));
    const drawing = await drawnLabels(sender);
    assert.ok(
      drawing.some(([label]) => /^7\d\d$/.test(label)),
      '实际绘制了年代刻度',
    );
    assert.ok(
      drawing.some(([, , , transform]) => transform),
      '实际绘制了泳道',
    );

    // browser.newPage 新建独立 BrowserContext；接收者没有发送者的历史或本地偏好。
    const receiver = await browser.newPage(options);
    await open(receiver, shared.href);
    await receiver.locator(literaryEvent).waitFor({ state: 'attached' });
    assert.deepEqual(await layers(receiver), ['people', 'history']);
    assert.equal(await receiver.locator(chapter).getAttribute('aria-current'), 'true');
    assert.equal(await receiver.locator('#zoom-level').textContent(), zoom);
    assert.deepEqual(await entities(receiver), visible);
    const screenshotDir = process.env.N11_SCREENSHOT_DIR;
    if (screenshotDir) {
      mkdirSync(screenshotDir, { recursive: true });
      if (touch) {
        await receiver.screenshot({ path: join(screenshotDir, 'mobile-chart.png'), animations: 'disabled' });
        await activate(receiver.locator('#lane-chapters > summary'));
      }
      await receiver.screenshot({
        path: join(screenshotDir, touch ? 'mobile.png' : 'desktop.png'),
        animations: 'disabled',
      });
      if (touch) await activate(receiver.locator('#lane-chapters > summary'));
    }
    assert.deepEqual(await drawnLabels(receiver), drawing);
    t.diagnostic(
      `${device} ${options.viewport.width}×${options.viewport.height}：${shared.href}；${zoom}，${visible.length} 个实体`,
    );

    // 旧链接没有图层快照；恢复原有的事件条偏好，同时保持三个总开关默认全开。
    await activate(receiver.locator('#btn-strip'));
    const legacy = new URL(shared.href);
    legacy.searchParams.delete('layers');
    legacy.searchParams.set('from', '700');
    legacy.searchParams.set('to', '790');
    legacy.searchParams.set('scroll', '37');
    await open(receiver, legacy.href);
    assert.equal(await receiver.locator('#btn-strip').getAttribute('aria-pressed'), 'true');
    await receiver.locator(war).waitFor({ state: 'attached' });
    assert.deepEqual(await layers(receiver), ['people', 'war', 'history']);
    assert.equal(await receiver.locator(chapter).getAttribute('aria-current'), 'true');
    assert.equal(await receiver.locator('#zoom-level').textContent(), '视窗 90 年');
    for (const key of ['from', 'to', 'scroll']) {
      assert.equal(new URL(receiver.url()).searchParams.get(key), legacy.searchParams.get(key));
    }

    if (!touch) {
      await activate(receiver.locator('[data-dynasty="song"]'));
      await waitForTopic(receiver, '宋', 'song');
      for (const group of ['people', 'war', 'history']) await receiver.locator(`[data-group="${group}"]`).uncheck();
      const none = await copy(receiver, 'none');
      const empty = await browser.newPage(options);
      empty.setDefaultTimeout(10_000);
      await empty.goto(none.href, { waitUntil: 'domcontentloaded' });
      await empty.locator('#timeline-entity-list').getByText('没有符合当前条件的实体。').waitFor({ state: 'attached' });
      assert.deepEqual(await layers(empty), []);
      await empty.locator('#btn-reset-filters').click();
      assert.deepEqual(await layers(empty), ['people', 'war', 'history']);
      await copy(empty, 'people,war,history');
      await receiver.goBack();
      await waitForTopic(receiver, '唐', 'tang');
      await receiver.locator(war).waitFor({ state: 'attached' });
      assert.deepEqual(await layers(receiver), ['people', 'war', 'history']);
      assert.equal(await receiver.locator(chapter).getAttribute('aria-current'), 'true');
    }
  });
}

test('朝政高亮保留选中的戴圣或战事，取消选择后恢复原高亮', { timeout: 60_000 }, async (t) => {
  const server = devServer();
  t.after(() => server?.kill('SIGTERM'));
  await waitForServer();
  const browser = await chromium.launch(launchOptions());
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1446, height: 993 } });
  await page.addInitScript(() => {
    // 记录实际 Canvas 的绘制：每条生命线或事件节点先填色，随后绘制姓名或标题。
    const context = CanvasRenderingContext2D.prototype;
    const { fill, fillText } = context;
    const marks: Record<string, { bar: number; text: number }> = {};
    let bar = 1;
    context.fill = function (...args: [CanvasFillRule?] | [Path2D, CanvasFillRule?]) {
      if (this.canvas.id === 'chart') bar = this.globalAlpha;
      return Reflect.apply(fill, this, args);
    };
    context.fillText = function (text, x, y, ...rest) {
      if (this.canvas.id === 'chart' && ['戴圣（小戴）', '东方朔', '张骞通西域', '七国之乱'].includes(text)) {
        marks[text] = { bar, text: this.globalAlpha };
        this.canvas.dataset.paint = JSON.stringify(marks);
      }
      return fillText.call(this, text, x, y, ...rest);
    };
  });
  const query = new URLSearchParams({
    topic: 'han',
    view: 'overview',
    line: 'people',
    person: 'dai-sheng',
    from: '-161',
    to: '19',
    chip: 'political',
    hide: 'lane:general,lane:xiongnu,lane:opposite,lane:xinmang,lane:emperor,lane:consort,lane:kin,lane:chancellor',
    layers: 'people,war,history',
    scroll: '0',
  });
  await page.goto(`${origin}/timeline?${query}`, { waitUntil: 'domcontentloaded' });
  await page.locator('#card.show').getByRole('heading', { name: '戴圣（小戴）' }).waitFor();
  const readMarks = async (): Promise<Record<string, { bar: number; text: number }>> =>
    JSON.parse((await page.locator('#chart').getAttribute('data-paint'))!);

  const selected = await readMarks();
  assert.deepEqual(selected['戴圣（小戴）'], { bar: 1, text: 1 }, '选中人物的色条与姓名不能被朝政高亮淡化');
  assert.ok(selected['东方朔'].bar < 1, '未选人物的色条仍服从朝政高亮');
  assert.equal(selected['张骞通西域'].bar, 1);
  assert.match(await page.locator('#highlight-result').innerText(), /18 条朝政纪事/);

  await page.locator('#card-close').click();
  const cleared = await readMarks();
  assert.ok(cleared['戴圣（小戴）'].bar < 1);
  assert.equal(cleared['戴圣（小戴）'].text, 1, '取消选择后仍可读到人名，供读者继续挑选');
  assert.equal(cleared['张骞通西域'].bar, 1);
  assert.equal(await page.locator('#chips [data-filter="political"]').getAttribute('aria-pressed'), 'true');

  await page.locator('#search').fill('七国之乱');
  await page.locator('#search-results [data-action="select"][data-id="qiguo-zhi-luan"]').click();
  await page.locator('#card.show').getByRole('heading', { name: '七国之乱' }).waitFor();
  assert.deepEqual((await readMarks())['七国之乱'], { bar: 1, text: 1 }, '不属于朝政的选中事件也应清晰');
});

for (const touch of [false, true]) {
  const device = touch ? '手机触屏' : '桌面';
  test(`年表高亮与断代入口 · ${device}`, { timeout: 75_000 }, async (t) => {
    const server = devServer();
    t.after(() => server?.kill('SIGTERM'));
    await waitForServer();
    const browser = await chromium.launch(launchOptions());
    t.after(() => browser.close());
    const viewport = touch ? { width: 390, height: 844 } : { width: 1440, height: 900 };
    const page = await browser.newPage({ viewport, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
    const activate = (locator: Locator) => (touch ? locator.tap() : locator.click());
    const openTimeline = async (query: string) => {
      await page.goto(`${origin}/timeline?${query}`);
      await page.locator('body[data-timeline-ready="true"]').waitFor();
      if (touch) await activate(page.locator('#btn-filter-toggle'));
    };
    const chip = (id: string) => page.locator(`#chips [data-filter="${id}"]`);
    const result = page.locator('#highlight-result');
    // 此窗包含七国之乱和窦太后可考的卒年，不依赖推测的生年。
    await openTimeline('topic=han&view=hanchu&from=-175&to=-135&strip=1');
    await activate(chip('military'));
    assert.equal(await chip('military').getAttribute('aria-pressed'), 'true');
    assert.equal(await result.innerText(), '当前视窗高亮 1 条战事。');
    await page.locator('#timeline-entity-list [data-id="qiguo-zhi-luan"]').waitFor({ state: 'attached' });
    await activate(chip('female'));
    assert.equal(await result.innerText(), '当前视窗高亮 1 位女性。');
    await page.locator('#timeline-entity-list [data-id="dou-yifang"]').waitFor({ state: 'attached' });
    await activate(page.locator('[data-lane="consort"]'));
    assert.equal(await result.innerText(), '当前视窗没有可高亮的女性人物。');
    for (const layer of ['people', 'war', 'history']) await activate(page.locator(`[data-group="${layer}"]`));
    await activate(chip('cultural'));
    assert.equal(await result.innerText(), '图层均已关闭，请先打开一个图层。');
    await activate(page.locator('[data-group="history"]'));
    await activate(chip('military'));
    assert.match(await result.innerText(), /打开「战事」图层/);

    await openTimeline('line=history&from=753&to=756');
    await page.locator('#timeline-entity-list [data-id="anshi-zhiluan"]').waitFor({ state: 'attached' });
    await activate(chip('military'));
    assert.equal(await result.innerText(), '当前视窗高亮 2 条战事。');
    await activate(page.locator('[data-lane="military"]'));
    assert.equal(await result.innerText(), '当前视窗高亮 1 条战事。');

    for (const [id, from, to, topic] of [
      ['xia', '-2070', '-1600', null],
      ['liao', '916', '1125', null],
      ['song', '960', '1279', 'song'],
    ] as const) {
      await page.goto(`${origin}/eras/${id}`);
      const link = page.locator('.lt-era-hero a[data-timeline-link]');
      assert.match(await link.innerText(), topic ? /打开人物专题/ : /定位年代/);
      await activate(link);
      await page.locator(`#dynasty-track [data-dynasty="${id}"][aria-current="true"]`).waitFor();
      const params = new URL(page.url()).searchParams;
      assert.deepEqual(
        [params.get('dynasty'), params.get('from'), params.get('to'), params.get('topic')],
        [id, from, to, topic],
      );
      assert.match(
        await page.locator('#topic-head .lt-topic-range').innerText(),
        topic ? /人物专题/ : /同期人物与事件，不限政权/,
      );
    }
  });

  test(`朝代导航 · ${device}区分定位年代和打开专题`, { timeout: 90_000 }, async (t) => {
    const server = devServer();
    t.after(() => server?.kill('SIGTERM'));
    await waitForServer();
    const browser = await chromium.launch(launchOptions());
    t.after(() => browser.close());
    const viewport = touch ? { width: 390, height: 844 } : { width: 1440, height: 900 };
    const page = await browser.newPage({ viewport, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
    page.setDefaultTimeout(10_000);
    const activate = (item: Locator) => (touch ? item.tap() : item.click());
    const catalog: Catalog = JSON.parse(readFileSync('public/data/index.json', 'utf8'));
    const eventIndex: TimelineEventIndex = JSON.parse(readFileSync('public/data/timeline-events.json', 'utf8'));
    const peopleIndex: TimelinePeopleIndex = JSON.parse(readFileSync('public/data/timeline-people.json', 'utf8'));
    const topicFiles = new Set(catalog.topics.map((entry) => '/data/' + entry.file));
    const requestedTopics: string[] = [];
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (topicFiles.has(path)) requestedTopics.push(path);
    });
    await page.goto(`${origin}/timeline?topic=han`);
    await waitForTopic(page, '汉代', 'han');
    const cases = [
      { id: 'xia', event: 'gan-zhizhan' },
      { id: 'shang', topic: 'shang-zhou', event: 'pangeng-qiandu', person: 'pan-geng' },
      { id: 'liao', event: 'qidan-jianguo', person: 'yelv-abaoji' },
      { id: 'xixia', event: 'haoshuichuan-zhizhan', person: 'li-yuanhao' },
      { id: 'jin-chao', event: 'jingkang-zhibian', person: 'wanyan-aguda' },
      { id: 'song', topic: 'song', event: 'beijiu-shibingquan', person: 'zhao-kuangyin' },
      { id: 'western-jin', topic: 'liangjin', event: 'taikang-zhizhi', person: 'sima-yan' },
      { id: 'eastern-jin', topic: 'liangjin', event: 'shile-jian-houzhao', person: 'wang-xizhi' },
      { id: 'shiliuguo', topic: 'liangjin', event: 'yongjia-zhiluan', person: 'shi-le' },
    ];
    const head = page.locator('#topic-head');
    const list = page.locator('#timeline-entity-list');
    for (const item of cases) {
      const dynasty = catalog.dynasties!.find((entry) => entry.id === item.id)!;
      const button = page.locator(`#dynasty-track [data-dynasty="${item.id}"]`);
      assert.ok((await button.innerText()).includes(item.topic ? '打开专题' : '定位年代'));
      requestedTopics.length = 0;
      await activate(button);
      await page.waitForFunction((id) => new URL(location.href).searchParams.get('dynasty') === id, item.id);
      const expectedEvents = eventIndex.events
        .filter((e) => e.year <= dynasty.to && (e.endYear ?? e.year) >= dynasty.from)
        .map((e) => e.id)
        .sort();
      // 人物与事件列表合并下一帧更新；相邻朝代可有相同事件，不能只等其中一行。
      await page.waitForFunction(
        (count) => document.querySelectorAll('#timeline-entity-list [data-kind="event"]').length === count,
        expectedEvents.length,
      );
      assert.equal(await list.locator(`[data-kind="event"][data-id="${item.event}"]`).count(), 1);
      const params = new URL(page.url()).searchParams;
      assert.equal(params.get('topic'), item.topic ?? null);
      assert.equal(params.get('from'), String(dynasty.from));
      assert.equal(params.get('to'), String(dynasty.to));
      assert.equal(await head.locator('.lt-topic-name').innerText(), dynasty.name);
      const years = [dynasty.from, dynasty.to].map((y) => (y < 0 ? '前' + -y : String(y)));
      const displayedYears = (await head.locator('.lt-topic-years').innerText()).replaceAll(/\s/g, '');
      for (const year of years) assert.ok(displayedYears.includes(year), `${dynasty.name}：${displayedYears}`);
      assert.equal(await page.locator('#dynasty-track [aria-current="true"]').getAttribute('data-dynasty'), item.id);
      const scope = await head.locator('.lt-topic-range').innerText();
      let sourcePeople: {
        id: string;
        birth?: number;
        death?: number;
        activityYears?: number[];
        activityPoints?: { year: number }[];
      }[] = peopleIndex.people;
      if (item.topic) {
        const entry = catalog.topics.find((t) => t.id === item.topic)!;
        const topic: Topic = JSON.parse(readFileSync(join('public/data', entry.file), 'utf8'));
        sourcePeople = topic.people;
        assert.match(scope, /专题/);
        if (topic.meta.title !== dynasty.name) assert.ok(scope.includes(topic.meta.title), scope);
        assert.ok(
          topic.meta.range.every((y) => scope.includes(y < 0 ? '前' + -y : String(y))),
          scope,
        );
        assert.equal(await page.locator('#lane-chapters [data-view="overview"]').count(), 1);
      } else {
        assert.match(scope, /年代定位/);
        assert.equal(await page.locator('#lane-chapters [data-view]').count(), 0);
        assert.equal(await page.locator('#lane-chapters').isVisible(), false);
        assert.deepEqual(requestedTopics, [], '只定位年代时不得另取相近人物专题');
      }
      const peopleIds = await list
        .locator('[data-kind="person"]')
        .evaluateAll((rows) => rows.map((row) => row.getAttribute('data-id')).sort());
      const expectedPeople = sourcePeople.flatMap((p) => {
        const from = p.birth ?? p.death;
        const to = p.death ?? p.birth;
        const marks = from !== undefined && to !== undefined && from <= dynasty.to && to >= dynasty.from ? [p.id] : [];
        for (const year of p.activityYears ?? p.activityPoints?.map((point) => point.year) ?? []) {
          if (year >= dynasty.from && year <= dynasty.to) marks.push(p.id);
        }
        return marks;
      });
      assert.deepEqual(peopleIds, expectedPeople.sort(), '可考生卒与窗口内每项本人活动均可独立定位');
      if (item.person) assert.ok(peopleIds.includes(item.person));
      // 辽、宋并存。年代定位应能读到同期的王安石，不表示他归属于辽。
      if (item.id === 'liao') assert.equal(await list.locator('[data-kind="person"][data-id="wang-anshi"]').count(), 1);
      const eventIds = await list
        .locator('[data-kind="event"]')
        .evaluateAll((buttons) => buttons.map((button) => button.getAttribute('data-id')).sort());
      assert.deepEqual(eventIds, expectedEvents);
      const people = new Set(peopleIds).size;
      assert.equal(
        await page.locator('[data-group-count="people"]').textContent(),
        `（${people}）`,
        '当前画布的人数与替代列表一致',
      );
      t.diagnostic(`${device} ${dynasty.name}：${displayedYears}；${scope}；人物 ${people}，事件 ${eventIds.length}`);
      const dir = process.env.N11_SCREENSHOT_DIR;
      if (dir && ['xia', 'shang', 'liao', 'shiliuguo'].includes(item.id)) {
        mkdirSync(dir, { recursive: true });
        if (touch) await head.locator('.lt-topic-name').tap();
        await page.screenshot({
          path: join(dir, (touch ? 'mobile-' : 'desktop-') + item.id + '.png'),
          animations: 'disabled',
        });
      }
      if (item.id === 'liao') {
        const url = page.url();
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.locator('body[data-timeline-ready="true"]').waitFor();
        await list.locator('[data-id="qidan-jianguo"]').waitFor({ state: 'attached' });
        assert.equal(page.url(), url);
        assert.equal(await head.locator('.lt-topic-name').innerText(), '辽');
        assert.deepEqual(requestedTopics, [], '重开年代链接也不加载相近专题');
      }
    }
    // 从合编专题的十六国返回东晋、再返回西晋，不能只恢复成同一个专题标题。
    for (const [id, name] of [
      ['eastern-jin', '东晋'],
      ['western-jin', '西晋'],
    ]) {
      await page.goBack();
      await page.waitForFunction(
        (id) => document.querySelector('#dynasty-track [aria-current="true"]')?.getAttribute('data-dynasty') === id,
        id,
      );
      assert.equal(await head.locator('.lt-topic-name').innerText(), name);
    }
  });
}
