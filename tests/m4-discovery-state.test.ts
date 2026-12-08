import assert from 'node:assert/strict';
import test from 'node:test';

import type { CollectionSummary } from '../src/types';
import { CREDIBILITY_LABELS, accuracyNote, credibilityBadge, type CredibilityTier } from '../src/site/components';
import { collectionsDirectory } from '../src/site/directories';
import { loadSitePage } from '../src/site/page-loader';
import { retrySiteData } from '../src/site/data';
import { catalog } from './fixtures';
import { collectionSearchScore, directoryUrl, parseDirectoryQuery, searchScore } from '../src/site/discovery-state';

test('目录 query 保留合法筛选，忽略非法值并回到默认排序和视图', () => {
  const state = parseDirectoryQuery(
    '?q=%E6%9D%8E%E7%99%BD&dynasty=tang&category=poetry,official,bad&sort=nope&page=-2&view=bad',
    {
      dynasty: { values: ['tang'] },
      category: { values: ['poetry', 'official'], multiple: true },
      sort: { values: ['birth', 'birth-desc'] },
      view: { values: ['grid', 'list'] },
    },
    { sort: 'birth', view: 'grid' },
  );
  assert.equal(state.q, '李白');
  assert.deepEqual(state.values.category, ['poetry', 'official']);
  assert.equal(state.sort, 'birth');
  assert.equal(state.page, 1);
  assert.equal(state.view, 'grid');
  assert.deepEqual(state.invalid.sort(), ['category', 'page', 'sort', 'view']);
  assert.match(directoryUrl('/people', state, { page: 2 }), /page=2/);
});

test('搜索精确名称和别名优先于其他字段，无命中返回 -1', () => {
  assert.equal(searchScore('李白', ['李白'], ['唐代诗人']), 0);
  assert.equal(searchScore('太白', ['李白', '李太白'], ['唐代诗人']), 2);
  assert.equal(searchScore('李', ['李白'], ['唐代诗人']), 1);
  assert.equal(searchScore('诗人', ['李白'], ['唐代诗人']), 3);
  assert.equal(searchScore('不存在', ['李白'], ['唐代诗人']), -1);
});

test('群像搜索按题名、成员、标签分档；可信度文字和年份说明安全输出', () => {
  for (const [q, expected] of [
    [' A ', 0],
    ['列', 1],
    ['仲尼', 2],
    ['仲', 2],
    ['思想', 3],
    ['无', -1],
  ] as const)
    assert.equal(collectionSearchScore(q, ['某系列', 'a'], ['仲尼'], ['思想史']), expected);
  for (const [tier, label] of Object.entries(CREDIBILITY_LABELS))
    assert.equal(
      credibilityBadge(tier as CredibilityTier),
      `<span class="lt-credibility-badge" data-credibility="${tier}">${label}</span>`,
    );
  assert.match(credibilityBadge('folklore', '<外传>'), /&lt;外传&gt;/);
  for (const tier of ['approx', 'disputed'] as const) {
    assert.match(
      accuracyNote(tier, '<说明>', '生'),
      new RegExp(`<summary>生年份说明[^]*data-credibility="${tier}"[^]*</summary><p>&lt;说明&gt;</p>`),
    );
  }
  assert.match(
    accuracyNote('exact', '直载', '卒'),
    /<summary>卒年份说明 <span class="lt-credibility-badge" data-credibility="exact">正史直载<\/span><\/summary>/,
  );
  assert.equal(accuracyNote('unknown', undefined, '生'), '');
  assert.equal(
    accuracyNote('exact', undefined, '生'),
    '<span class="lt-credibility-badge" data-credibility="exact">正史直载</span>',
  );
});

test('群像目录从路由加载时代，先按命中档位再排序，仅列出可命中的时代', async (t) => {
  const summary = (id: string, extra: Partial<CollectionSummary>): CollectionSummary => ({
    contractVersion: 1,
    id,
    name: id,
    summary: '简介',
    memberCount: 2,
    featuredMembers: [],
    category: 'thought',
    ...extra,
  });
  const collections = [
    summary('tag', { tags: ['仲尼'], featuredOrder: 1 }),
    summary('member', {
      memberSearchTerms: ['孔丘', '仲尼'],
      featuredOrder: 2,
      dynasties: ['late', 'early'],
      listType: 'roster',
    }),
    summary('partial', { name: '读仲尼', featuredOrder: 3, dynasties: ['late'] }),
    summary('exact', { name: '本传', aliases: ['仲尼'], featuredOrder: 4, dynasties: ['late'] }),
  ];
  const eras = ['late', 'early', 'empty'].map((id, i) => ({
    id,
    name: id,
    from: [100, -200, 500][i],
    to: 600,
    contractVersion: 1,
    group: 'pre-qin',
    personCount: 0,
    eventCount: 0,
  }));
  const responses = new Map<string, unknown>([
    ['/data/index.json', catalog()],
    ['/data/collections.json', collections],
    ['/data/eras.json', eras],
  ]);
  const originalFetch = globalThis.fetch;
  retrySiteData();
  t.after(() => {
    globalThis.fetch = originalFetch;
    retrySiteData();
  });
  globalThis.fetch = async (url) => Response.json(responses.get(String(url)));
  const page = await loadSitePage('/collections', '?q=仲尼&sort=featured');
  assert.deepEqual(page.library.failures, []);
  const ids = (html: string) =>
    [...html.matchAll(/class="lt-card-primary" href="\/collections\/([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids(page.content), ['exact', 'partial', 'member', 'tag']);
  const render = (q: string) => collectionsDirectory(page.library, q);
  assert.deepEqual(ids(render('?q=孔丘')), ['member']);
  assert.match(page.content, /原始名册/);
  assert.deepEqual(ids(render('?sort=era')), ['member', 'exact', 'partial', 'tag']);
  const eraOptions = (html: string) =>
    [...html.matchAll(/<option value="([^"]+)"[^>]*>([^<]+)<\/option>/g)]
      .filter((entry) => /dynasty=/.test(entry[1]))
      .map((entry) => entry[2]);
  assert.deepEqual(eraOptions(page.content), ['late（3）', 'early（1）']);
  assert.deepEqual(eraOptions(render('?q=本传')), ['late（1）']);
  const filtered = render('?q=仲尼&dynasty=early&sort=era');
  assert.deepEqual(ids(filtered), ['member']);
  const switchEra = filtered.match(/href="([^"]+)" data-site-link data-index-focus="dynasty:late"/)![1];
  const query = new URL(switchEra.replaceAll('&amp;', '&'), 'http://localhost').searchParams;
  assert.equal(query.get('dynasty'), 'late');
  assert.equal(query.get('q'), '仲尼');
  assert.equal(query.get('sort'), 'era');
  assert.equal(query.has('page'), false);
  assert.match(render('?q=missing&dynasty=early'), /data-index-focus="dynasty:"/);
});
