import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { chromium, type Browser, type Page } from 'playwright';
import { assertNoHorizontalOverflow } from './browser-overflow';

const origin = process.env.M6_TEST_ORIGIN ?? 'http://127.0.0.1:5196';
const screenshotDir = join(process.cwd(), '.impeccable', 'review');
const axePath = process.env.M6_AXE_PATH;

async function ready(page: Page, selector = '#site-page[aria-busy="false"]'): Promise<void> {
  if (!selector.includes('aria-busy') && !selector.includes('timeline') && !selector.startsWith('#card')) {
    await page.waitForSelector('#site-page[aria-busy="false"]', { state: 'visible' });
  }
  await page.waitForSelector(selector, { state: 'visible' });
}

async function noOverflow(page: Page): Promise<void> {
  await assertNoHorizontalOverflow(page);
}

async function captureHeader(page: Page): Promise<Record<string, unknown>> {
  return page.evaluate(() => {
    const definitions: Array<{ name: string; selector: string; properties: string[] }> = [
      {
        name: 'header',
        selector: '.lt-site-header',
        properties: [
          'height',
          'min-height',
          'padding',
          'gap',
          'font-size',
          'line-height',
          'background-image',
          'border-bottom',
        ],
      },
      { name: 'brand', selector: '.lt-brand', properties: ['font-size', 'line-height', 'font-family', 'color'] },
      { name: 'tagline', selector: '.lt-brand-tagline', properties: ['display', 'font-size', 'line-height'] },
      { name: 'nav', selector: '.lt-main-nav', properties: ['display', 'gap', 'font-size', 'line-height'] },
      {
        name: 'search',
        selector: '#lt-global-query',
        properties: [
          'display',
          'min-height',
          'padding',
          'border',
          'border-radius',
          'background-color',
          'color',
          'font-size',
          'line-height',
        ],
      },
      {
        name: 'searchBox',
        selector: '.lt-global-search-box',
        properties: ['min-height', 'background-color', 'border', 'border-radius'],
      },
      {
        name: 'menu',
        selector: '.lt-menu-toggle',
        properties: ['display', 'min-width', 'min-height', 'font-size', 'line-height'],
      },
      { name: 'tools', selector: '.lt-header-tools', properties: ['display'] },
    ];
    const shared: Record<string, unknown> = {};
    for (const definition of definitions) {
      const values: Record<string, string> = {};
      const element = document.querySelector(definition.selector);
      if (element) {
        const computed = getComputedStyle(element);
        for (const property of definition.properties) values[property] = computed.getPropertyValue(property);
      }
      shared[definition.name] = values;
    }
    for (const [name, selector] of [
      ['headerBox', '.lt-site-header'],
      ['brandBox', '.lt-brand'],
      ['navBox', '.lt-main-nav'],
      ['searchBox', '.lt-global-search'],
    ]) {
      const rect = document.querySelector(selector)?.getBoundingClientRect();
      shared[name] = rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height, right: rect.right } : {};
    }
    const placeholder = document.querySelector('#lt-global-query');
    shared.placeholder = placeholder ? { color: getComputedStyle(placeholder, '::placeholder').color } : {};
    return shared;
  });
}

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

function previewServer(): ChildProcess | undefined {
  if (process.env.M6_TEST_ORIGIN) return undefined;
  return spawn(
    process.execPath,
    [
      join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js'),
      'preview',
      '--host',
      '127.0.0.1',
      '--port',
      '5196',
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
  throw new Error(`production preview 不可用：${origin}`);
}

test('production sitemap 指向可直接读取正文的静态页面', async (context) => {
  const server = previewServer();
  context.after(() => {
    server?.kill('SIGTERM');
  });
  await waitForServer();

  const sitemapResponse = await fetch(`${origin}/sitemap.xml`);
  assert.equal(sitemapResponse.status, 200);
  const sitemap = await sitemapResponse.text();
  const urls = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), ([, url]) => url);
  const publicOrigin = 'https://lantai.0xenzyme.dev';
  for (const path of [
    '/',
    '/people',
    '/events',
    '/eras',
    '/collections',
    '/people/li-bai',
    '/events/anshi-zhiluan',
    '/eras/tang',
    '/collections/rujia-chuancheng',
    '/collections/han-chu-san-jie',
    '/collections/kai-guo-huang-di',
    '/collections/tang-song-ba-da-jia',
    '/collections/xi-han-ming-jiang',
    '/collections/zhen-guan-ming-chen',
    '/collections/song-mo-san-jie',
  ]) {
    assert.ok(urls.includes(`${publicOrigin}${path}`), `sitemap 缺少 ${path}`);
  }

  const titles = new Set<string>();
  for (const url of urls) {
    const published = new URL(url);
    assert.equal(published.origin, publicOrigin);
    assert.equal(published.search + published.hash, '');
    const response = await fetch(`${origin}${published.pathname}`, { redirect: 'manual' });
    assert.equal(response.status, 200, url);
    const html = await response.text();
    assert.ok(html.includes(`<link rel="canonical" href="${url}"`), url);
    assert.doesNotMatch(html, /content="noindex"/);
    assert.match(html, /<main\b[^>]*>[\s\S]*?<h1\b[^>]*>[^<]+<\/h1>[\s\S]*?<\/main>/);
    assert.match(html, /<meta name="description" content="[^"]+"/);
    const title = /<title>([^<]+)<\/title>/.exec(html)?.[1];
    assert.ok(title && !titles.has(title), url);
    titles.add(title);
  }

  for (const path of ['/timeline', '/search']) {
    assert.ok(!urls.includes(`${publicOrigin}${path}`), path);
    const response = await fetch(`${origin}${path}`, { redirect: 'manual' });
    assert.equal(response.status, 200, path);
    assert.match(await response.text(), /<meta name="robots" content="noindex"/);
  }
});

test('M6 production 全站四视口、语义与自动化无障碍', { timeout: 180_000 }, async (context) => {
  mkdirSync(screenshotDir, { recursive: true });
  const server = previewServer();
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
  const errors: string[] = [];
  const failedResources: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 400 && !response.url().includes('/media/people/'))
      failedResources.push(`${response.status()} ${response.url()}`);
  });
  const routes = [
    ['home', '/'],
    ['people', '/people?dynasty=tang&category=poetry&sort=birth&page=1&view=grid'],
    ['person', '/people/li-bai'],
    ['collections', '/collections'],
    ['collection', '/collections/rujia-chuancheng'],
    ['collection-timeline', '/collections/rujia-chuancheng?tab=timeline'],
    ['collection-relations', '/collections/rujia-chuancheng?tab=relations'],
    ['events', '/events?dynasty=tang&type=rebellion&sort=year&page=1'],
    ['event', '/events/anshi-zhiluan'],
    ['eras', '/eras'],
    ['era', '/eras/tang?tab=events'],
    ['search', '/search?q=%E6%9D%8E%E7%99%BD&type=all'],
  ] as const;
  const axeSource = axePath ? readFileSync(axePath, 'utf8') : undefined;
  const violations: Array<{ route: string; width: number; id: string; impact: string; nodes: string[] }> = [];
  const performanceRows: Array<{
    route: string;
    domContentLoadedMs: number;
    resources: number;
    transferBytes: number;
  }> = [];
  for (const [width, height] of [
    [1440, 900],
    [768, 1024],
    [390, 844],
    [320, 568],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const [name, route] of routes) {
      await page.goto(`${origin}${route}`);
      await ready(page, '#site-page[aria-busy="false"] main h1');
      assert.equal(await page.locator('main#main-content').count(), 1, `${name} 应有唯一 main`);
      assert.equal(await page.locator('h1').count(), 1, `${name} 应有唯一 h1`);
      assert.equal(await page.locator('main#main-content h1').count(), 1, `${name} h1 应在 main 内`);
      await noOverflow(page);
      if (width === 1440) {
        const metrics = await page.evaluate(() => {
          const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
          const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
          return {
            domContentLoadedMs: Math.round(navigation.domContentLoadedEventEnd),
            resources: resources.length,
            transferBytes: resources.reduce((sum, resource) => sum + resource.transferSize, 0),
          };
        });
        performanceRows.push({ route: name, ...metrics });
      }
      if (
        axeSource &&
        (width === 1440 || (width === 390 && ['home', 'person', 'collection-relations', 'event'].includes(name)))
      ) {
        await page.addScriptTag({ content: axeSource });
        const result = await page.evaluate(async () => {
          const axe = (
            globalThis as typeof globalThis & {
              axe: {
                run: (options: unknown) => Promise<{
                  violations: Array<{ id: string; impact: string; nodes: Array<{ target: string[] }> }>;
                }>;
              };
            }
          ).axe;
          return axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } });
        });
        for (const violation of result.violations)
          violations.push({
            route: name,
            width,
            id: violation.id,
            impact: violation.impact,
            nodes: violation.nodes.flatMap((node) => node.target),
          });
      }
      if (['home', 'people', 'collection-relations', 'event', 'era'].includes(name))
        await page.screenshot({
          path: join(screenshotDir, `m6-${name}-${width}.png`),
          fullPage: name !== 'collection-relations',
        });
    }
    await page.goto(`${origin}/timeline?topic=tang&view=tianbao&person=li-bai&from=710&to=770`);
    await ready(page, '.timeline-app #card.show');
    await noOverflow(page);
    assert.equal(await page.locator('#timeline-accessible-entities').count(), 1);
    await page.screenshot({ path: join(screenshotDir, `m6-timeline-${width}.png`) });
  }
  console.log(
    JSON.stringify(
      {
        layer: 'production-preview',
        browser: await browser.version(),
        performanceRows,
        axe: axeSource ? violations : 'not configured',
        failedResources,
      },
      null,
      2,
    ),
  );
  assert.deepEqual(violations, [], '自动化 WCAG 扫描不应有未处置违规');
  assert.deepEqual(failedResources, []);
  assert.deepEqual(errors, []);
});

test('M6 production 共享页头四视口一致且年表章节生效', { timeout: 120_000 }, async (context) => {
  const server = previewServer();
  let browser: Browser | undefined;
  context.after(async () => {
    await browser?.close();
    server?.kill('SIGTERM');
  });
  await waitForServer();
  browser = await chromium.launch(launchOptions());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const timeline = '/timeline?topic=tang&view=tianbao&person=li-bai&from=710&to=770';
  for (const [width, height] of [
    [1440, 900],
    [768, 1024],
    [390, 844],
    [320, 568],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(`${origin}${timeline}`);
    await ready(page, '.timeline-app #card.show');
    const timelineHeader = await captureHeader(page);
    await noOverflow(page);
    await page.locator('#timeline-entity-list button[data-id="li-bai"]').waitFor({ state: 'attached' });
    assert.equal(await page.locator('#timeline-entity-list button[data-id="li-bai"]').count(), 1);
    assert.equal(
      await page.locator('#timeline-entity-list button[data-id="li-chongmao"]').count(),
      0,
      '章节外但在时间窗内的人物不应混入当前章节',
    );
    assert.equal(await page.locator('.lt-menu-toggle').isVisible(), width < 1200);
    assert.equal(await page.locator('.lt-main-nav').isVisible(), width >= 1200);
    if (width < 1200) {
      if (width < 768) await page.locator('#card-close').click();
      await page.locator('.lt-menu-toggle').click();
      const menuTop = await page.locator('#lt-site-menu').evaluate((element) => element.getBoundingClientRect().top);
      const headerBottom = await page
        .locator('.lt-site-header')
        .evaluate((element) => element.getBoundingClientRect().bottom);
      assert.equal(menuTop, headerBottom);
      await page.keyboard.press('Escape');
    }
    await page.goto(`${origin}/people`);
    await ready(page, '.lt-person-directory');
    const peopleHeader = await captureHeader(page);
    await noOverflow(page);
    assert.deepEqual(peopleHeader, timelineHeader, `${width}px 年表与列传页头应共用同一计算样式`);
    await page.goto(`${origin}/`);
    await ready(page, '.lt-home');
    await noOverflow(page);
    assert.deepEqual(await captureHeader(page), timelineHeader, `${width}px 首页与年表页头应共用同一布局`);
    const headerBox = timelineHeader.headerBox as Record<string, number>;
    assert.equal(headerBox.height, width < 768 ? 56 : 68);
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${origin}${timeline}`);
  await ready(page, '.timeline-app #card.show');
  const actionVisible = await page.evaluate(() => {
    const action = document.querySelector('[data-open-detail]')?.getBoundingClientRect();
    const panel = document.querySelector('#card')?.getBoundingClientRect();
    return Boolean(action && panel && action.top >= panel.top && action.bottom <= panel.bottom);
  });
  assert.equal(actionVisible, true, '桌面详情主操作必须固定在预览栏内');
  const beforeDialog = page.url();
  await page.locator('.lt-header-tools [data-help-open]').click();
  await page.keyboard.press('Escape');
  assert.equal(
    await page.locator('[data-help-dialog]').evaluate((dialog) => (dialog as HTMLDialogElement).open),
    false,
  );
  assert.equal(await page.locator('#card').getAttribute('class'), 'card lt-timeline-detail show');
  assert.equal(page.url(), beforeDialog, '关闭设置不得清除年表选中状态');
  await page.close();
});

test('M6 production Canvas 在 149% 缩放保持像素比', { timeout: 90_000 }, async (context) => {
  const server = previewServer();
  let browser: Browser | undefined;
  context.after(async () => {
    await browser?.close();
    server?.kill('SIGTERM');
  });
  await waitForServer();
  browser = await chromium.launch(launchOptions());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(`${origin}/timeline?topic=tang&view=overview&person=li-chun&from=630&to=870`);
  await ready(page, '.timeline-app #card.show');
  const client = await page.context().newCDPSession(page);
  await client.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1.49 });
  await client.send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1.49,
    mobile: false,
  });
  await page.waitForFunction(() => {
    const canvas = document.querySelector('#chart') as HTMLCanvasElement;
    const context = canvas.getContext('2d') as CanvasRenderingContext2D;
    const ribbonCanvas = document.querySelector('#ribbon-canvas') as HTMLCanvasElement;
    const ribbon = ribbonCanvas.getContext('2d') as CanvasRenderingContext2D;
    return (
      Math.abs(devicePixelRatio - 1.49) < 0.01 &&
      Math.abs(canvas.width / canvas.clientWidth - devicePixelRatio) < 0.02 &&
      Math.abs(context.getTransform().a - devicePixelRatio) < 0.01 &&
      (ribbonCanvas.parentElement!.clientWidth === 0 || Math.abs(ribbon.getTransform().a - devicePixelRatio) < 0.01)
    );
  });
  const metrics = await page.evaluate(() => {
    const canvas = document.querySelector('#chart') as HTMLCanvasElement;
    const context = canvas.getContext('2d') as CanvasRenderingContext2D;
    return {
      dpr: devicePixelRatio,
      cssWidth: canvas.clientWidth,
      cssHeight: canvas.clientHeight,
      backingWidth: canvas.width,
      backingHeight: canvas.height,
      transform: context.getTransform().a,
      transformD: context.getTransform().d,
      ribbonWidth: (document.querySelector('#ribbon-canvas') as HTMLCanvasElement).width,
      expectedRibbonWidth: Math.round(
        (document.querySelector('#ribbon-canvas') as HTMLCanvasElement).parentElement!.clientWidth * devicePixelRatio,
      ),
      ribbonTransformD: (document.querySelector('#ribbon-canvas') as HTMLCanvasElement).getContext('2d')?.getTransform()
        .d,
    };
  });
  assert.ok(Math.abs(metrics.dpr - 1.49) < 0.01, JSON.stringify(metrics));
  assert.ok(Math.abs(metrics.backingWidth / metrics.cssWidth - metrics.dpr) < 0.02, JSON.stringify(metrics));
  assert.ok(Math.abs(metrics.transform - metrics.dpr) < 0.01, JSON.stringify(metrics));
  assert.ok(Math.abs(metrics.backingHeight / metrics.cssHeight - metrics.dpr) < 0.02, JSON.stringify(metrics));
  assert.ok(Math.abs((metrics.transformD as number) - metrics.dpr) < 0.01, JSON.stringify(metrics));
  assert.equal(metrics.ribbonWidth, metrics.expectedRibbonWidth);
  if (metrics.expectedRibbonWidth > 0) assert.equal(metrics.ribbonTransformD, metrics.dpr);
  await page.screenshot({ path: join(screenshotDir, 'm6-timeline-zoom-149.png') });

  await client.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
  await client.send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await page.waitForFunction(() => {
    const canvas = document.querySelector('#chart') as HTMLCanvasElement;
    const context = canvas.getContext('2d') as CanvasRenderingContext2D;
    return Math.abs(canvas.width / canvas.clientWidth - 1) < 0.01 && context.getTransform().a === 1;
  });
  assert.deepEqual(pageErrors, []);
  await page.close();
});

test('M6 production 年表移动焦点闭环与筛选抽屉', { timeout: 90_000 }, async (context) => {
  const server = previewServer();
  let browser: Browser | undefined;
  context.after(async () => {
    await browser?.close();
    server?.kill('SIGTERM');
  });
  await waitForServer();
  browser = await chromium.launch(launchOptions());
  const page = await browser.newPage({ viewport: { width: 393, height: 684 } });
  await page.goto(`${origin}/timeline?topic=tang&view=tianbao&person=li-bai&from=710&to=770`);
  await ready(page, '.timeline-app #card.show');
  assert.equal(await page.locator('#card').getAttribute('aria-modal'), null);
  assert.equal(await page.locator('#chart').evaluate((canvas) => !canvas.closest('[inert]')), true);
  const chart = await page.locator('#chart').boundingBox();
  const summary = await page.locator('#card').boundingBox();
  assert.ok(chart && summary && chart.height >= 140 && chart.y + chart.height <= summary.y, '短屏摘要与可读的年表同屏');
  await page.getByRole('link', { name: '查看李白列传' }).waitFor();
  await page.getByRole('button', { name: '展开资料' }).click();
  assert.equal(await page.locator('#card').getAttribute('aria-modal'), 'true');
  for (let index = 0; index < 4; index += 1) {
    await page.keyboard.press('Tab');
    assert.equal(
      await page.evaluate(() => document.querySelector('#card')?.contains(document.activeElement)),
      true,
      '移动预览的 Tab 不得进入背景',
    );
  }
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#card').getAttribute('aria-modal'), null);
  assert.equal(await page.locator('#lane-panel').evaluate((panel) => (panel as HTMLElement).inert), true);
  assert.equal(await page.locator('#lane-panel').getAttribute('aria-hidden'), 'true');
  assert.equal(await page.locator('#btn-filter-toggle').getAttribute('aria-expanded'), 'false');
  await page.locator('#btn-filter-toggle').click();
  assert.equal(await page.locator('#lane-panel').evaluate((panel) => (panel as HTMLElement).inert), false);
  assert.equal(await page.locator('#btn-filter-toggle').getAttribute('aria-expanded'), 'true');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'btn-filter-close');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#lane-panel').getAttribute('aria-hidden'), 'true');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'btn-filter-toggle');

  await page.goto(`${origin}/people`);
  await ready(page, '.lt-person-directory');
  await page.locator('[data-site-menu]').click();
  await page.locator('#lt-site-menu [data-help-open]').click();
  await page.keyboard.press('Escape');
  assert.equal(
    await page.locator('[data-help-dialog]').evaluate((dialog) => (dialog as HTMLDialogElement).open),
    false,
  );
  assert.equal(await page.locator('#lt-site-menu').isVisible(), true);
  assert.equal(await page.evaluate(() => document.activeElement?.hasAttribute('data-help-open')), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#lt-site-menu').isHidden(), true);
  assert.equal(await page.evaluate(() => document.activeElement?.hasAttribute('data-site-menu')), true);
  await page.close();
});

test('移动年表在搜索键盘收起后显示选中行，尊重手动拖动和分享位置', { timeout: 60_000 }, async (context) => {
  const server = previewServer();
  let browser: Browser | undefined;
  context.after(async () => {
    await browser?.close();
    server?.kill('SIGTERM');
  });
  await waitForServer();
  browser = await chromium.launch(launchOptions());
  const full = { width: 393, height: 684 };
  const typing = { width: 393, height: 500 };
  const page = await browser.newPage({ viewport: full, isMobile: true, hasTouch: true });
  await page.addInitScript(() => {
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
      if (this.canvas.id === 'chart' && text === '李白') {
        const transform = this.getTransform();
        this.canvas.dataset.labelY = String(
          ((transform.d * y + transform.f) * this.canvas.clientHeight) / this.canvas.height,
        );
      }
      return fillText.call(this, text, x, y, ...rest);
    };
  });
  const chart = page.locator('#chart');
  const searchWhileShort = async () => {
    await page.goto(`${origin}/timeline?topic=han`);
    await page.locator('body[data-timeline-ready="true"]').waitFor({ state: 'attached' });
    await page.locator('#search').tap();
    await page.setViewportSize(typing);
    await page.locator('#search').fill('李白');
    await page.locator('#search-results [data-action="select"][data-id="li-bai"]').tap();
    await page.getByRole('link', { name: '查看李白列传' }).waitFor();
  };
  const restoreHeight = async () => {
    await page.setViewportSize(full);
    await page.waitForFunction(() => (document.querySelector('#chart')?.clientHeight ?? 0) >= 160);
    await page.evaluate(
      () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
  };
  const scroll = () => Number(new URL(page.url()).searchParams.get('scroll'));
  await searchWhileShort();
  await restoreHeight();
  const onCanvas = await chart.evaluate(
    (c: HTMLCanvasElement) => Number(c.dataset.labelY) > 55 && Number(c.dataset.labelY) < c.clientHeight - 8,
  );
  assert.ok(onCanvas, '李白的名字要画在刻度下方、摘要上方');

  await searchWhileShort();
  const box = await chart.boundingBox();
  assert.ok(box && box.height > 15);
  const beforeDrag = scroll();
  await page.mouse.move(box.x + 80, box.y + box.height - 3);
  await page.mouse.down();
  await page.mouse.move(box.x + 80, box.y + 3, { steps: 5 });
  await page.mouse.up();
  await page.waitForFunction(
    (before) => Number(new URL(location.href).searchParams.get('scroll')) !== before,
    beforeDrag,
  );
  const afterDrag = scroll();
  await restoreHeight();
  assert.equal(scroll(), afterDrag, '后续拖动优先于搜索定位');

  const shared = page.url();
  await page.setViewportSize(typing);
  await page.goto(shared);
  await page.getByRole('link', { name: '查看李白列传' }).waitFor();
  await restoreHeight();
  assert.equal(scroll(), afterDrag, '分享视窗恢复原来的阅读位置');
});

test('M6 production 年表实体焦点与选中行定位', { timeout: 90_000 }, async (context) => {
  const server = previewServer();
  let browser: Browser | undefined;
  context.after(async () => {
    await browser?.close();
    server?.kill('SIGTERM');
  });
  await waitForServer();
  browser = await chromium.launch(launchOptions());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`${origin}/timeline?topic=tang&view=overview&from=566&to=907`);
  await ready(page, '.timeline-app #chart');
  await page.locator('#timeline-accessible-entities summary').click();
  const first = page.locator('#timeline-entity-list button[data-id="li-yuan"]');
  await first.waitFor({ state: 'visible' });
  await first.focus();
  await page.keyboard.press('+');
  await page.waitForTimeout(180);
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-id')), 'li-yuan');

  await page.setViewportSize({ width: 1000, height: 650 });
  await page.goto(`${origin}/timeline?topic=han&view=hanchu`);
  await ready(page, '.timeline-app #chart');
  await page.locator('#timeline-accessible-entities summary').click();
  const target = page.locator('#timeline-entity-list button[data-id="liu-qi"]');
  await target.waitFor({ state: 'visible' });
  await target.click();
  await ready(page, '.timeline-app #card.show');
  const scroll = Number(new URL(page.url()).searchParams.get('scroll') ?? '0');
  assert.ok(scroll > 0, '合并人物区中靠后的选中行必须滚动到可见范围');
  await page.close();
});

test('搜索暂时显示被筛选隐藏的选中人物', { timeout: 90_000 }, async (context) => {
  const server = previewServer();
  let browser: Browser | undefined;
  context.after(async () => {
    await browser?.close();
    server?.kill('SIGTERM');
  });
  await waitForServer();
  browser = await chromium.launch(launchOptions());
  const page = await browser.newPage({ viewport: { width: 1446, height: 993 } });
  const hidden = 'lane:emperor,lane:kin,lane:chancellor,lane:literati,lane:end';
  const query = new URLSearchParams({ topic: 'tang', from: '642', to: '822', hide: hidden, strip: '1' });
  await page.goto(`${origin}/timeline?${query}`);
  await page.waitForSelector('body[data-timeline-ready="true"]', { state: 'attached' });

  const search = page.locator('#search');
  await search.fill('杨国忠');
  await search.press('Enter');
  assert.equal(await page.locator('#card .card-title').innerText(), '杨国忠');
  await search.fill('李白');
  await search.press('Enter');

  const personItems = page.locator('#timeline-entity-list button[data-kind="person"]');
  const liBai = personItems.and(page.locator('[data-id="li-bai"]'));
  const duFu = personItems.and(page.locator('[data-id="du-fu"]'));
  const literati = page.locator('input[data-lane="literati"]');
  await liBai.and(page.locator('[aria-pressed="true"]')).waitFor({ state: 'attached' });
  assert.equal(await page.locator('#card .card-title').innerText(), '李白');
  assert.equal(await literati.isChecked(), false);
  assert.equal(await duFu.count(), 0);
  assert.equal(new URL(page.url()).searchParams.get('hide'), hidden);

  await page.reload();
  await liBai.and(page.locator('[aria-pressed="true"]')).waitFor({ state: 'attached' });
  assert.equal(await literati.isChecked(), false);
  await page.locator('#card-close').click();
  await liBai.waitFor({ state: 'detached' });
  assert.equal(new URL(page.url()).searchParams.has('person'), false);

  const peopleGroup = page.locator('input[data-group="people"]');
  await peopleGroup.uncheck();
  await search.fill('李白');
  await page.locator('#search-results button[data-action="select"][data-id="li-bai"]').click();
  await liBai.and(page.locator('[aria-pressed="true"]')).waitFor({ state: 'attached' });
  assert.equal(await peopleGroup.isChecked(), false);
  assert.equal(await personItems.count(), 1);
  await page.keyboard.press('Escape');
  await liBai.waitFor({ state: 'detached' });
  await page.close();
});

test('M6 production 移动导航、键盘、缩放和快速导航', { timeout: 90_000 }, async (context) => {
  const server = previewServer();
  let browser: Browser | undefined;
  context.after(async () => {
    await browser?.close();
    server?.kill('SIGTERM');
  });
  await waitForServer();
  browser = await chromium.launch(launchOptions());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(`${origin}/`);
  await ready(page, '.lt-home');
  await page.locator('[data-site-menu]').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#lt-site-menu').isVisible(), true);
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), '首页');
  for (let index = 0; index < 5; index += 1) await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), '断代');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), '那一年');
  for (let index = 0; index < 5; index += 1) await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), '我的书房');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), '操作说明');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'GitHub');
  await page.keyboard.press('Tab');
  assert.equal(
    await page.evaluate(() => document.activeElement?.hasAttribute('data-site-menu')),
    true,
    '菜单焦点不得进入背景',
  );
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), '首页');
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.hasAttribute('data-site-menu')), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#lt-site-menu').isHidden(), true);
  assert.equal(await page.evaluate(() => document.activeElement?.hasAttribute('data-site-menu')), true);
  await page.locator('[data-site-menu]').click();
  await page.locator('#lt-site-menu a[href="/people"]').click();
  await ready(page, '.lt-directory-page');
  assert.equal(new URL(page.url()).pathname, '/people');
  const period = page.getByRole('combobox', { name: '所属时期' });
  const tang = await period.locator('option[value*="dynasty=tang"]').getAttribute('value');
  await period.selectOption(tang!);
  await page.waitForURL((url) => url.searchParams.get('dynasty') === 'tang');
  await ready(page, '#people-results-summary');
  // 重新打开这个筛选链接时，读者可能在数据到达前用键盘跳到正文。
  let resumePeople!: () => void;
  const pendingPeople = new Promise<void>((resolve) => (resumePeople = resolve));
  await page.route(
    '**/data/people.json',
    async (route) => {
      await pendingPeople;
      await route.continue();
    },
    { times: 1 },
  );
  await page.reload({ waitUntil: 'domcontentloaded' });
  await ready(page, '#site-page[aria-busy="true"] .lt-state-page');
  assert.match(page.url(), /dynasty=tang/);
  await page.locator('.lt-skip-link').focus();
  await page.keyboard.press('Enter');
  resumePeople();
  await ready(page, '#site-page[aria-busy="false"] .lt-directory-page');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'main-content');

  for (const route of ['/people/li-bai', '/events/anshi-zhiluan', '/collections/rujia-chuancheng?tab=relations']) {
    await page.goto(`${origin}${route}`);
    await ready(page);
    await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
    await noOverflow(page);
    await page.evaluate(() => document.querySelector('style')?.remove());
  }
  const zoom = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await zoom.goto(`${origin}/people/li-bai`);
  await ready(zoom, '.lt-person-page');
  const client = await zoom.context().newCDPSession(zoom);
  await client.send('Emulation.setPageScaleFactor', { pageScaleFactor: 4 });
  await zoom.getByRole('link', { name: '在年表中查看' }).focus();
  assert.equal(await zoom.evaluate(() => document.activeElement?.getAttribute('data-timeline-link') !== null), true);
  await zoom.keyboard.press('Enter');
  await ready(zoom, '.timeline-app #card.show');
  assert.match(zoom.url(), /person=li-bai/);
  await client.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
  await zoom.close();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${origin}/people?q=%E6%9D%8E%E7%99%BD`);
  await ready(page, '.lt-person-directory');
  await page.route('**/data/people/li-bai.json', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  });
  await page.locator('a[data-entity-id="li-bai"]').first().click();
  await page.locator('.lt-main-nav a[href="/eras"]').click();
  await ready(page, '.lt-era-group');
  await page.waitForTimeout(800);
  assert.equal(new URL(page.url()).pathname, '/eras', '慢请求不得覆盖后续导航');
  assert.equal(await page.locator('h1').innerText(), '断代');
});

test('M6 production 深链、异常恢复、并行请求与兼容', { timeout: 100_000 }, async (context) => {
  const server = previewServer();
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
  for (const route of [
    '/people?dynasty=invalid&page=999&sort=nope&view=bad',
    '/events?type=nope&catalog=nope&person=nope',
    '/collections/rujia-chuancheng?tab=nope&member=nope&relation=nope',
    '/eras/tang?tab=nope',
    '/search?q=%E6%9D%8E%E7%99%BD&type=nope',
  ]) {
    await page.goto(`${origin}${route}`);
    await ready(page, '#site-page[aria-busy="false"] main h1');
    assert.equal(await page.locator('.lt-state-page').count(), 0, route);
    assert.match(await page.locator('.lt-notice').innerText(), /无效|忽略|无法识别|恢复/);
  }
  await page.goto(`${origin}/not-a-route`);
  await page.waitForFunction(() => document.querySelector('h1')?.textContent?.includes('未找到该页面'));
  assert.match(await page.locator('h1').innerText(), /未找到该页面/);
  await page.goto(`${origin}/?path=/people/li-bai`);
  await ready(page, '.lt-person-page');
  assert.equal(new URL(page.url()).pathname, '/people/li-bai');
  await page.reload();
  await ready(page, '.lt-person-page');
  await page.locator('[data-return-fallback]').click();
  await ready(page, '.timeline-app #card.show');
  assert.match(page.url(), /person=li-bai/);

  await page.route('**/data/index.json', (route) => route.fulfill({ status: 500, body: 'failed' }));
  await page.goto(`${origin}/people`);
  await page.waitForFunction(() => document.querySelector('h1')?.textContent?.includes('暂时无法加载'));
  assert.match(await page.locator('h1').innerText(), /暂时无法加载/);
  await page.unroute('**/data/index.json');
  await page.locator('[data-retry]').click();
  await ready(page, '.lt-person-directory');

  const parallelPage = await browser.newPage();
  await parallelPage.goto(`${origin}/search?q=%E5%94%90&type=all`);
  await ready(parallelPage, '.lt-search-tabs');
  const requestStarts = await parallelPage.evaluate(() =>
    (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
      .filter((entry) => new URL(entry.name).pathname.startsWith('/data/'))
      .map((entry) => ({ path: new URL(entry.name).pathname, startTime: entry.startTime })),
  );
  assert.ok(requestStarts.length >= 6, JSON.stringify(requestStarts));
  const contentRequests = requestStarts.filter((request) => request.path !== '/data/index.json');
  assert.ok(contentRequests.length >= 5, JSON.stringify(requestStarts));
  const starts = contentRequests.map((request) => request.startTime);
  assert.ok(Math.max(...starts) - Math.min(...starts) < 150, JSON.stringify(contentRequests));
  await parallelPage.close();

  let failEra = true;
  await page.route('**/data/eras/tang.json', (route) =>
    failEra ? route.fulfill({ status: 500, body: 'failed' }) : route.continue(),
  );
  await page.goto(`${origin}/eras/tang`);
  await page.waitForFunction(() => document.querySelector('h1')?.textContent?.includes('暂时无法加载该朝代'));
  assert.match(await page.locator('h1').innerText(), /暂时无法加载该朝代/);
  failEra = false;
  await page.locator('[data-retry]').click();
  await ready(page, '.lt-era-page');
  await page.unroute('**/data/eras/tang.json');

  let failCollection = true;
  await page.route('**/data/collections/rujia-chuancheng.json', (route) =>
    failCollection ? route.fulfill({ status: 500, body: 'failed' }) : route.continue(),
  );
  await page.goto(`${origin}/collections/rujia-chuancheng`);
  await page.waitForFunction(() => document.querySelector('h1')?.textContent?.includes('暂时无法加载'));
  assert.match(await page.locator('h1').innerText(), /暂时无法加载/);
  failCollection = false;
  await page.locator('[data-retry-collection]').click();
  await ready(page, '.lt-collection-page');
  await page.unroute('**/data/collections/rujia-chuancheng.json');

  await page.goto(`${origin}/#history/event/anshi-zhiluan`);
  await ready(page, '.timeline-app #card.show');
  assert.match(await page.locator('#card-body').innerText(), /安史之乱/);
  await page.locator('[data-open-detail]').click();
  await ready(page, '.lt-event-page');
  await page.reload();
  await ready(page, '.lt-event-page');
  await page.locator('[data-return-fallback]').click();
  await ready(page, '.timeline-app #card.show');
  assert.match(page.url(), /#history\/event\/anshi-zhiluan/);
  assert.match(await page.locator('#card-body').innerText(), /安史之乱/);
  assert.deepEqual(pageErrors, []);
});
