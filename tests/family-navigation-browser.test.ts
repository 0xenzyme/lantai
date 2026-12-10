import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { FAMILY_COLLECTION_TAG, type CollectionSummary } from '../src/types';

test('从群像筛选世家并返回原处，从谢道韫列传按本族或姻亲继续阅读', async (t) => {
  const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  t.after(() => server.close());
  await server.listen();
  const [origin] = server.resolvedUrls!.local;
  const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ?? (process.platform === 'darwin' && existsSync(chrome) ? chrome : undefined),
  });
  t.after(() => browser.close());
  const index: CollectionSummary[] = JSON.parse(readFileSync('public/data/collections.json', 'utf8'));
  const publishedFamilies = index.filter((group) => group.tags?.includes(FAMILY_COLLECTION_TAG));

  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: { width: mobile ? 390 : 1440, height: 700 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    const detailsRequested: string[] = [];
    page.on('request', (request) => {
      if (/\/data\/collections\/.+\.json$/.test(new URL(request.url()).pathname)) detailsRequested.push(request.url());
    });
    await page.goto(new URL('/people/xie-daoyun', origin).href);
    const families = page.getByRole('list', { name: '世家大族' });
    await families.getByRole('link', { name: /陈郡谢氏.*本族成员/ }).waitFor();
    const marriage = families.getByRole('link', { name: /琅琊王氏.*姻亲：王凝之之妻/ });
    assert.deepEqual(detailsRequested, []);
    assert.equal(await marriage.count(), 1);
    assert.equal(await page.locator('#person-collections ~ ul a[href="/collections/langya-wangshi"]').count(), 0);

    await page.goto(new URL('/collections', origin).href);
    const entries = page.locator('.lt-collection-entry-title a');
    const familyFilter = page.locator('[data-index-focus="tag:family"]');
    await familyFilter.click();
    await page.waitForURL((url) => url.searchParams.get('tag') === 'family');
    await page.locator('#collections-results-summary').filter({ hasText: '世家大族' }).waitFor();
    const count = page.locator('#collections-results-summary strong');
    assert.equal(await count.textContent(), String(publishedFamilies.length));

    const period = page.locator('[data-index-facet="dynasty"]');
    if (mobile) {
      const west = period.locator('option[value*="dynasty=western-jin"]');
      await period.getByRole('combobox').selectOption((await west.getAttribute('value'))!);
    } else await period.locator('[data-index-focus="dynasty:western-jin"]').click();
    await page.locator('#collections-results-summary').filter({ hasText: '西晋' }).waitFor();
    assert.equal(
      await count.textContent(),
      String(publishedFamilies.filter((c) => c.dynasties?.includes('western-jin')).length),
    );
    const allTags = page.locator('[data-index-focus="tag:"]');
    const clearTagHref = new URL((await allTags.getAttribute('href'))!, origin);
    assert.equal(clearTagHref.searchParams.get('dynasty'), 'western-jin');
    assert.equal(clearTagHref.searchParams.has('tag'), false);

    const search = page.getByRole('search', { name: '搜索群像' }).getByRole('searchbox');
    await search.fill('王羲之');
    await search.press('Enter');
    await page.locator('#collections-results-summary').filter({ hasText: '王羲之' }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('tag'), 'family');
    assert.equal(new URL(page.url()).searchParams.get('dynasty'), 'western-jin');
    const wang = entries.filter({ hasText: '琅琊王氏' });
    await wang.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const before = await page.evaluate(() => ({ url: location.href, y: scrollY }));
    await wang.click();
    await page.getByRole('heading', { level: 1, name: '琅琊王氏' }).waitFor();
    await page.locator('[data-return-fallback]').first().click();
    await page.waitForURL(before.url);
    await page.waitForFunction((y) => Math.abs(scrollY - y) < 2, before.y);
    assert.equal(await familyFilter.getAttribute('aria-current'), 'true');

    await page.goto(new URL('/collections?tag=family&q=谢道韫', origin).href);
    const xie = page.locator('.lt-collection-entry-title').getByRole('link', { name: '陈郡谢氏' });
    await xie.waitFor();
    assert.ok((await entries.allTextContents()).includes('琅琊王氏'), '关联人物也能找到对应世家');
    await xie.click();
    await page.getByRole('tab', { name: '系列人物' }).click();
    await page.locator('#collection-member-xie-daoyun').getByRole('link', { name: '谢道韫', exact: true }).click();
    await marriage.click();
    await page.getByRole('heading', { level: 1, name: '琅琊王氏' }).waitFor();
    await page.close();
  }
});
