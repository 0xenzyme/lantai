import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { retrySiteData } from '../src/site/data';
import { loadSitePage, sitePageTitle, siteSectionFor } from '../src/site/page-loader';
import { renderShareCardSvg, type ShareCardPayload } from '../src/site/share-cards';
import { isStudyStorageAvailable } from '../src/site/study-store';

function unescapeHtml(raw: string): string {
  return raw
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');
}

function extractSharePayloads(html: string): Array<{ kind: string; payload: ShareCardPayload }> {
  const results: Array<{ kind: string; payload: ShareCardPayload }> = [];
  const regex = /data-share-card="([^"]+)"\s+data-share-payload="([^"]+)"/g;
  for (const match of html.matchAll(regex)) {
    const kind = match[1];
    const jsonText = unescapeHtml(match[2]);
    const payload = JSON.parse(jsonText) as ShareCardPayload;
    results.push({ kind, payload });
  }
  return results;
}

async function withMockFetch<T>(fn: (requests: string[]) => Promise<T>): Promise<{ result: T; requests: string[] }> {
  const previousFetch = globalThis.fetch;
  const requests: string[] = [];
  retrySiteData();
  globalThis.fetch = async (input) => {
    const url = String(input);
    requests.push(url);
    if (!/^\/data\/[a-z0-9-]+(?:\/[a-z0-9-]+)?\.json$/.test(url)) {
      return new Response('invalid path', { status: 404 });
    }
    try {
      const filePath = join(process.cwd(), 'public', url.slice(1));
      const raw = readFileSync(filePath, 'utf8');
      return new Response(raw, { status: 200, headers: { 'Content-Type': 'application/json' } });
    } catch {
      return new Response('missing', { status: 404 });
    }
  };
  try {
    const result = await fn(requests);
    return { result, requests };
  } finally {
    globalThis.fetch = previousFetch;
    retrySiteData();
  }
}

test('wave5-ui: /study 在无 localStorage 的 Node SSR 下正常渲染且不含 lt-state-page', async () => {
  assert.equal(isStudyStorageAvailable(), false);
  const { result: page, requests } = await withMockFetch(() => loadSitePage('/study', ''));

  assert.equal(page.section, 'study');
  assert.equal(siteSectionFor('/study'), 'study');
  assert.equal(sitePageTitle('/study', '我的书房'), '我的书房 · 收藏、对比与探索足迹 · 兰台');
  assert.equal(page.library.failures.length, 0);
  assert.equal(page.content.includes('lt-state-page'), false);

  assert.match(page.content, /data-study-page/);
  assert.match(page.content, /我的书房/);
  assert.match(page.content, /data-study-export/);
  assert.match(page.content, /data-study-import-trigger/);
  assert.match(page.content, /data-study-import-file/);
  assert.match(page.content, /data-study-storage-notice/);
  assert.match(page.content, /data-study-feedback/);
  assert.match(page.content, /data-study-footprints/);
  assert.match(page.content, new RegExp(`data-footprint-total-eras="${page.library.eras.length}"`));
  assert.match(page.content, new RegExp(`data-footprint-total-collections="${page.library.collections.length}"`));
  assert.match(page.content, new RegExp(`data-footprint-total-places="${page.library.places?.length ?? 0}"`));
  assert.match(page.content, new RegExp(`data-footprint-total-concepts="${page.library.concepts?.length ?? 0}"`));
  assert.match(page.content, new RegExp(`data-footprint-total-paths="${page.library.paths?.length ?? 0}"`));
  assert.match(page.content, /data-study-comparisons/);
  assert.match(page.content, /data-study-comparison-list/);
  assert.match(page.content, /data-study-bookmarks/);
  assert.match(page.content, /data-study-bookmark-list/);
  assert.match(page.content, /data-study-filter="all"/);
  assert.match(page.content, /data-study-filter="person"/);
  assert.match(page.content, /data-study-filter="event"/);
  assert.match(page.content, /data-study-filter="collection"/);
  assert.match(page.content, /data-study-filter="place"/);
  assert.match(page.content, /data-study-filter="concept"/);
  assert.match(page.content, /data-study-filter="path"/);
  assert.match(page.content, /data-study-clear/);

  assert.deepEqual(requests.sort(), [
    '/data/collections.json',
    '/data/concepts.json',
    '/data/eras.json',
    '/data/index.json',
    '/data/paths.json',
    '/data/places.json',
  ]);
});

test('wave5-ui: 全站详情页均正确挂载收藏按钮与探索足迹标记', async () => {
  const { result: pages } = await withMockFetch(async () => ({
    person: await loadSitePage('/people/su-shi', ''),
    event: await loadSitePage('/events/anshi-zhiluan', ''),
    collection: await loadSitePage('/collections/han-chu-san-jie', ''),
    place: await loadSitePage('/places/changan', ''),
    concept: await loadSitePage('/concepts/qingmiao-yifa', ''),
    path: await loadSitePage('/paths/yifa-zhizheng', ''),
    era: await loadSitePage('/eras/tang', ''),
  }));

  assert.match(pages.person.content, /data-study-bookmark data-bookmark-kind="person" data-bookmark-id="su-shi"/);
  assert.match(pages.person.content, /data-bookmark-href="\/people\/su-shi"/);

  assert.match(pages.event.content, /data-study-bookmark data-bookmark-kind="event" data-bookmark-id="anshi-zhiluan"/);
  assert.match(pages.event.content, /data-bookmark-href="\/events\/anshi-zhiluan"/);

  assert.match(
    pages.collection.content,
    /data-study-bookmark data-bookmark-kind="collection" data-bookmark-id="han-chu-san-jie"/,
  );
  assert.match(
    pages.collection.content,
    /data-study-footprint-bucket="collections" data-study-footprint-id="han-chu-san-jie"/,
  );

  assert.match(pages.place.content, /data-study-bookmark data-bookmark-kind="place" data-bookmark-id="changan"/);
  assert.match(pages.place.content, /data-study-footprint-bucket="places" data-study-footprint-id="changan"/);

  assert.match(
    pages.concept.content,
    /data-study-bookmark data-bookmark-kind="concept" data-bookmark-id="qingmiao-yifa"/,
  );
  assert.match(pages.concept.content, /data-study-footprint-bucket="concepts" data-study-footprint-id="qingmiao-yifa"/);

  assert.match(pages.path.content, /data-study-bookmark data-bookmark-kind="path" data-bookmark-id="yifa-zhizheng"/);
  assert.match(pages.path.content, /data-study-footprint-bucket="paths" data-study-footprint-id="yifa-zhizheng"/);

  assert.match(pages.era.content, /data-study-footprint-bucket="eras" data-study-footprint-id="tang"/);
});

test('wave5-ui: 4 类分享卡载荷均可解析并通过 renderShareCardSvg 渲染合法 SVG，对比页支持保存组合', async () => {
  const { result: pages } = await withMockFetch(async () => ({
    year: await loadSitePage('/year/755', ''),
    compare: await loadSitePage('/compare', '?people=su-shi,wang-anshi'),
    collection: await loadSitePage('/collections/han-chu-san-jie', ''),
  }));

  const yearCards = extractSharePayloads(pages.year.content);
  assert.equal(yearCards.length, 1);
  assert.equal(yearCards[0].kind, 'year');
  assert.equal(yearCards[0].payload.kind, 'year');

  const compareCards = extractSharePayloads(pages.compare.content);
  assert.equal(compareCards.length, 1);
  assert.equal(compareCards[0].kind, 'compare');
  assert.equal(compareCards[0].payload.kind, 'compare');
  assert.match(pages.compare.content, /data-study-save-compare/);
  assert.match(pages.compare.content, /data-compare-ids="su-shi,wang-anshi"/);
  assert.match(pages.compare.content, /data-compare-labels=/);

  const collectionCards = extractSharePayloads(pages.collection.content);
  assert.ok(collectionCards.some((c) => c.kind === 'collection' && c.payload.kind === 'collection'));
  assert.ok(collectionCards.some((c) => c.kind === 'comparison' && c.payload.kind === 'comparison'));

  for (const { payload } of [...yearCards, ...compareCards, ...collectionCards]) {
    const rendered = renderShareCardSvg(payload);
    assert.ok(rendered.svg.includes('<svg'), `分享卡 ${payload.kind} 必须包含 <svg`);
    assert.ok(rendered.svg.includes(`viewBox="0 0 880 ${rendered.height}"`));
    assert.ok(rendered.svg.includes('出处与口径'));
    assert.ok(rendered.svg.includes('lantai.0xenzyme.dev/'));
  }
});

test('wave5-ui: 首页包含 /study 轻入口且零多余首包请求', async () => {
  const { result: home, requests } = await withMockFetch(() => loadSitePage('/', ''));
  assert.match(home.content, /class="lt-home-synchronicity-bar"[\s\S]*?href="\/study" data-site-link/);
  assert.match(home.content, /我的书房/);
  assert.ok(requests.includes('/data/index.json'));
  assert.ok(requests.includes('/data/collections.json'));
  assert.ok(requests.includes('/data/eras.json'));
  assert.equal(
    requests.some((r) =>
      [
        '/data/people.json',
        '/data/history.json',
        '/data/military.json',
        '/data/places.json',
        '/data/concepts.json',
        '/data/paths.json',
        '/data/works.json',
        '/data/reign-titles.json',
        '/data/relations-graph.json',
      ].includes(r),
    ),
    false,
    `首页不得请求全量扩展数据包：${requests.join(', ')}`,
  );
});
