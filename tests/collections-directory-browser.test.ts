import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { chromium, type Locator, type Page } from 'playwright';
import { createServer } from 'vite';
import { collectionSearchScore } from '../src/site/discovery-state';
import { FAMILY_COLLECTION_TAG, type Catalog, type CollectionSummary } from '../src/types';

const isFamily = (collection: CollectionSummary) => Boolean(collection.tags?.includes(FAMILY_COLLECTION_TAG));
const matches = (collection: CollectionSummary, query: string) =>
  collectionSearchScore(query, [collection.name, ...(collection.aliases ?? [])], collection.memberSearchTerms ?? [], [
    collection.summary,
    ...(collection.tags ?? []),
  ]) >= 0;
/** 结果区当前页的群像 id，按渲染顺序。 */
const entryIds = (page: Page) =>
  page
    .locator('.lt-collection-entry-title a')
    .evaluateAll((links) => links.map((link) => new URL((link as HTMLAnchorElement).href).pathname.split('/').pop()!));
const params = (page: Page) => new URL(page.url()).searchParams;

test('群像目录一级切换「专题｜世家大族」：专题不混入世家，世家切换与直达一致，窄屏不收进下拉', async (t) => {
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
  const catalog = JSON.parse(readFileSync('public/data/index.json', 'utf8')) as Catalog;
  const families = index.filter(isFamily);
  const topics = index.filter((collection) => !isFamily(collection));
  const eraTopics = topics.filter((collection) => collection.category === 'era');
  const regions = catalog.collectionTags?.find((group) => group.id === 'region')?.tags ?? [];
  const regionHits = families.filter((collection) =>
    collection.tags?.some((tag) => regions.some((term) => term.name === tag)),
  );
  const sortIds = (collections: CollectionSummary[]) => collections.map((collection) => collection.id).sort();

  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: { width: mobile ? 390 : 1440, height: 700 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    const activate = (locator: Locator) => (mobile ? locator.tap() : locator.click());
    const summary = page.locator('#collections-results-summary');
    /** 等摘要带上指定文字且数字落定，避免拿到上一次渲染的结果。 */
    const settle = async (expected: string, text: string) => {
      await summary.filter({ hasText: text }).waitFor();
      await page.waitForFunction(
        (value) => document.querySelector('#collections-results-summary strong')?.textContent === value,
        expected,
      );
    };
    const pickFacet = async (key: string, id: string) => {
      const group = page.locator(`[data-index-facet="${key}"]`);
      const select = group.locator('select');
      if (mobile && (await select.isVisible())) {
        const option = select.locator(`option[value*="${key}=${id}"]`);
        await select.selectOption((await option.getAttribute('value'))!);
      } else await activate(group.locator(`a[data-index-focus="${key}:${id}"]`));
      await page.waitForURL((url) => url.searchParams.get(key) === id);
    };

    // 专题视图：不混入世家，时代群像恢复为非世家专题的真实数量。
    await page.goto(new URL('/collections', origin).href);
    const tier = page.getByRole('group', { name: '专题或世家大族' });
    await tier.waitFor();
    await settle(String(topics.length), '组群像');
    assert.equal((await tier.innerText()).replace(/\s+/g, ' '), `专题 ${topics.length} 世家大族 ${families.length}`);
    assert.equal(await tier.locator('[data-index-focus="tag:"]').getAttribute('aria-current'), 'true');
    const firstPage = await entryIds(page);
    assert.ok(firstPage.length > 0);
    assert.ok(
      firstPage.every((id) => topics.some((collection) => collection.id === id)),
      firstPage.join(' '),
    );
    assert.equal(params(page).has('tag'), false);

    await pickFacet('category', 'era');
    await settle(String(eraTopics.length), '时代群像');
    assert.deepEqual(sortIds(eraTopics), (await entryIds(page)).sort());

    // 标签行只列有命中的词条，点进去的数字与结果同它一致。
    await page.goto(new URL('/collections', origin).href);
    await settle(String(topics.length), '组群像');
    const identity = page.locator('[data-index-facet="identity"]');
    await identity.waitFor();
    const gongchen = topics.filter((collection) => collection.tags?.includes('功臣'));
    assert.ok(gongchen.length > 0, '存量数据里「功臣」有命中，才列出这个词条');
    await pickFacet('identity', 'gongchen');
    await settle(String(gongchen.length), '功臣');
    assert.deepEqual(sortIds(gongchen), (await entryIds(page)).sort());
    assert.equal(await identity.locator('[data-index-focus="identity:gongchen"]').getAttribute('aria-current'), 'true');
    // 没有命中的词条不渲染成空按钮。
    assert.equal(
      await identity.locator('.lt-index-choices [aria-disabled="true"]').count(),
      0,
      (await identity.innerText()).replace(/\s+/g, ' '),
    );

    // 搜王羲之：专题视图里不出现琅琊王氏，一级切换报出世家视图里的命中数。
    const search = page.getByRole('search', { name: '搜索群像' }).getByRole('searchbox');
    await search.fill('王羲之');
    await search.press('Enter');
    await page.waitForURL((url) => url.searchParams.get('q') === '王羲之');
    const xishiFamilies = families.filter((collection) => matches(collection, '王羲之'));
    await summary.filter({ hasText: '王羲之' }).waitFor();
    assert.ok((await entryIds(page)).every((id) => topics.some((collection) => collection.id === id)));
    assert.match((await tier.innerText()).replace(/\s+/g, ' '), new RegExp(` 世家大族 ${xishiFamilies.length}$`));

    // 切到世家视图：只留世家，去掉专题那边的标签条件，关键词与时代带走。
    await activate(tier.locator('[data-index-focus="tag:family"]'));
    await page.waitForURL((url) => url.searchParams.get('tag') === 'family');
    await settle(String(xishiFamilies.length), '世家大族');
    assert.deepEqual(sortIds(xishiFamilies), (await entryIds(page)).sort());
    assert.equal(params(page).has('identity'), false);
    assert.equal(params(page).get('q'), '王羲之');

    // 搜索框是原生 GET 表单，清空后地址里会留下空的 q=。
    await search.fill('');
    await search.press('Enter');
    await page.waitForURL((url) => !url.searchParams.get('q'));
    await settle(String(families.length), '世家大族');
    assert.equal(await page.locator('[data-index-facet="category"]').count(), 0, '世家全是 era，不设主分类');
    assert.equal(await page.locator('[data-index-facet="identity"]').count(), 0);
    assert.equal(await tier.locator('[data-index-focus="tag:family"]').getAttribute('aria-current'), 'true');
    assert.equal(await page.getByRole('combobox', { name: '排序' }).inputValue(), 'era');
    const familyIds = await entryIds(page);
    assert.ok(
      familyIds.every((id) => families.some((collection) => collection.id === id)),
      familyIds.join(' '),
    );
    // 郡望地域：没有世家带地域标签时整行不渲染；有命中时只列有命中的词条，点进去的结果都带那个地域。
    const region = page.locator('[data-index-facet="region"]');
    if (regionHits.length === 0) {
      assert.equal(await region.count(), 0);
    } else {
      const hitRegions = regions.filter((term) => families.some((collection) => collection.tags?.includes(term.name)));
      const listed = await region
        .locator('.lt-index-choices a[data-index-focus]')
        .evaluateAll((links) =>
          links.map((link) => (link as HTMLAnchorElement).dataset.indexFocus!.slice('region:'.length)),
        );
      assert.deepEqual(listed.sort(), ['', ...hitRegions.map((term) => term.id)].sort());
      for (const term of hitRegions) {
        await pickFacet('region', term.id);
        const expected = families.filter((collection) => collection.tags?.includes(term.name));
        await settle(String(expected.length), term.name);
        const rendered = await entryIds(page);
        if (expected.length <= 12) {
          assert.deepEqual(sortIds(expected), rendered.sort());
        } else {
          const expectedIds = new Set(expected.map((collection) => collection.id));
          assert.equal(rendered.length, 12);
          assert.ok(rendered.every((id) => expectedIds.has(id)));
        }
      }
    }

    // 切回专题。
    await activate(tier.locator('[data-index-focus="tag:"]'));
    await page.waitForURL((url) => !url.searchParams.has('tag'));
    await settle(String(topics.length), '组群像');
    assert.equal(await tier.locator('[data-index-focus="tag:"]').getAttribute('aria-current'), 'true');

    // 规范地址直达。
    await page.goto(new URL('/collections?tag=family', origin).href);
    await settle(String(families.length), '世家大族');
    assert.equal(await tier.locator('[data-index-focus="tag:family"]').getAttribute('aria-current'), 'true');
    assert.equal(new URL(page.url()).search, '?tag=family');

    // 一级切换在桌面与窄屏都是并排的两个链接：可见、可点、不收进下拉、触控高度够。
    const choices = tier.locator('a');
    assert.equal(await choices.count(), 2);
    const boxes = await Promise.all(
      (await choices.all()).map(async (choice) => {
        assert.ok(await choice.isVisible());
        return choice.boundingBox();
      }),
    );
    assert.ok(
      boxes.every((box) => box && box.height >= (mobile ? 44 : 40)),
      JSON.stringify(boxes),
    );
    assert.ok(boxes[0]!.x < boxes[1]!.x, '两个选项左右并排');
    assert.equal(await tier.locator('select').count(), 0);
    await page.close();
  }
});
