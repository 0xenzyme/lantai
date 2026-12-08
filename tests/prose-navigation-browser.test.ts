import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';

test('从传记正文读纪事、再读地名，两次返回都回到刚才点的原文', async (t) => {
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
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const eventLink = '.lt-person-bio a[href="/events/anshi-zhiluan"]';
  const placeLink = '#event-background .lt-prose a[href="/places/changan"]';

  await page.goto(new URL('/people/li-bai', origin).href);
  async function follow(selector: string, label: string, path: string) {
    const link = page.locator(selector);
    assert.equal(await link.textContent(), label);
    await link.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const top = await link.evaluate((el) => el.getBoundingClientRect().top);
    await link.tap();
    await page.waitForURL(new URL(path, origin).href);
    await page.getByRole('heading', { level: 1, name: label }).waitFor();
    return top;
  }
  const bioTop = await follow(eventLink, '安史之乱', '/events/anshi-zhiluan');
  const eventTop = await follow(placeLink, '长安', '/places/changan');

  for (const [selector, top] of [
    [placeLink, eventTop],
    [eventLink, bioTop],
  ] as const) {
    await page.locator('[data-return-fallback]').tap();
    await page.waitForFunction(
      ({ selector, top }) => {
        const source = document.querySelector(selector);
        return !!source && Math.abs(source.getBoundingClientRect().top - top) < 2;
      },
      { selector, top },
    );
  }
  await page.goto(new URL('/people/deng-mengnv', origin).href);
  const biography = page.locator('.lt-person-bio');
  assert.match(await biography.innerText(), /封母宣为长安君/);
  assert.equal(await biography.locator('a[href="/places/changan"]').count(), 0);
});
