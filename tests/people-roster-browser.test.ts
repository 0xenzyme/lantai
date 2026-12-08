import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';

test('从名录展开的传记点击人名，返回时保留这一条的展开状态与原文位置', async (t) => {
  const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  t.after(() => server.close());
  await server.listen();
  const [origin] = server.resolvedUrls!.local;
  const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ?? (process.platform === 'darwin' && existsSync(chrome) ? chrome : undefined),
    headless: true,
  });
  t.after(() => browser.close());

  for (const width of [1440, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      isMobile: width === 390,
      hasTouch: width === 390,
    });
    await page.goto(new URL('/people?category=general', origin).href);
    const text = page.locator('details[data-disclosure="roster-xiang-yu"]');
    const summary = text.locator('summary');
    await summary.waitFor();
    assert.equal(await page.locator('.lt-roster-more[open]').count(), 0);
    if (width === 390) await summary.tap();
    else {
      await summary.focus();
      await page.keyboard.press('Enter');
    }
    const selector = '[data-disclosure="roster-xiang-yu"] a[href="/people/xiang-liang"]';
    const link = page.locator(selector);
    await link.evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const top = await link.evaluate((element) => element.getBoundingClientRect().top);
    if (width === 390) await link.tap();
    else await link.click();
    await page.getByRole('heading', { level: 1, name: '项梁' }).waitFor();
    await page.locator('[data-return-fallback]').click();
    await page.waitForFunction(
      ({ selector, top }) => {
        const link = document.querySelector(selector);
        return !!link && Math.abs(link.getBoundingClientRect().top - top) < 2;
      },
      { selector, top },
    );
    assert.equal(await page.locator('.lt-roster-more[open]').count(), 1);
    assert.equal(await text.getAttribute('open'), '');
    assert.ok(await link.evaluate((element) => element === document.activeElement));
    await page.close();
  }
});
