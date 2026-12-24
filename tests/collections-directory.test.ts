import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { collectionsDirectory, collectionTagFacets, isFamilyCollection } from '../src/site/collections-directory';
import type { SiteLibrary } from '../src/site/data';
import {
  FAMILY_COLLECTION_TAG,
  type CollectionSummary,
  type CompiledCollectionTagGroup,
  type EraSummary,
} from '../src/types';
import { catalog } from './fixtures';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

const categories = [
  ['thought', '思想与学术'],
  ['literature', '文学与艺术'],
  ['politics', '政治与制度'],
  ['military', '战争与军事'],
  ['era', '时代群像'],
].map(([id, name]) => ({ id: id!, name: name! }));

const tagGroups: CompiledCollectionTagGroup[] = [
  {
    id: 'identity',
    name: '身份',
    tags: [
      { id: 'diwang', name: '帝王' },
      { id: 'mingchen', name: '名臣' },
      { id: 'shiren', name: '诗人' },
      { id: 'gongchen', name: '功臣' },
    ],
  },
  { id: 'theme', name: '主题', tags: [{ id: 'shici', name: '诗词' }] },
  {
    id: 'region',
    name: '郡望地域',
    tags: [
      { id: 'shandong', name: '山东' },
      { id: 'guanzhong', name: '关中' },
      { id: 'jiangdong', name: '江东' },
    ],
  },
];

function era(id: string, name: string, from: number): EraSummary {
  return { id, name, from, to: from + 200, contractVersion: 1, group: 'qin-han', personCount: 0, eventCount: 0 };
}

const eras = [era('qin', '秦', -221), era('han', '汉', -206), era('tang', '唐', 618), era('song', '宋', 960)];

function summary(id: string, extra: Partial<CollectionSummary>): CollectionSummary {
  return {
    contractVersion: 1,
    id,
    name: id,
    summary: `简介${id}`,
    memberCount: 2,
    featuredMembers: [],
    category: 'thought',
    ...extra,
  };
}

/** 5 组专题与 4 组世家；世家的 category 都是 era，身份只看 tags。 */
const topics: CollectionSummary[] = [
  summary('kaiguo', {
    name: '开国皇帝',
    category: 'politics',
    tags: ['帝王'],
    dynasties: ['qin', 'han', 'tang'],
    featuredOrder: 1,
  }),
  summary('sanjie', {
    name: '汉初三杰',
    category: 'era',
    tags: ['功臣', '诗词'],
    dynasties: ['qin', 'han'],
    featuredOrder: 2,
  }),
  summary('shiren', {
    name: '盛唐诗人',
    category: 'literature',
    tags: ['诗人', '诗词'],
    dynasties: ['tang'],
    featuredOrder: 3,
  }),
  summary('wujiang', { name: '西汉名将', category: 'military', dynasties: ['han'], featuredOrder: 4 }),
  summary('songmo', { name: '宋末三杰', category: 'era', tags: ['名臣'], dynasties: ['song'], featuredOrder: 5 }),
];
const families: CollectionSummary[] = [
  summary('langya', {
    name: '琅琊王氏',
    category: 'era',
    tags: [FAMILY_COLLECTION_TAG, '山东'],
    dynasties: ['han', 'tang'],
    featuredOrder: 58,
  }),
  summary('hongnong', {
    name: '弘农杨氏',
    category: 'era',
    tags: [FAMILY_COLLECTION_TAG, '关中'],
    dynasties: ['qin', 'han', 'tang'],
    featuredOrder: 83,
  }),
  summary('wujun', {
    name: '吴郡陆氏',
    category: 'era',
    tags: [FAMILY_COLLECTION_TAG],
    dynasties: ['tang'],
    featuredOrder: 86,
  }),
  summary('chenjun', {
    name: '陈郡谢氏',
    category: 'era',
    tags: [FAMILY_COLLECTION_TAG],
    dynasties: ['han'],
    featuredOrder: 59,
  }),
];

function library(overrides: Partial<SiteLibrary> = {}, withTags = true): SiteLibrary {
  return {
    catalog: catalog({
      collectionCategories: categories,
      ...(withTags && { collectionTags: tagGroups }),
    }),
    people: [],
    events: [],
    collections: [...topics, ...families],
    eras,
    failures: [],
    ...overrides,
  };
}

/** 结果区按渲染顺序列出的群像 id。 */
const ids = (html: string) =>
  [...html.matchAll(/class="lt-card-primary" href="\/collections\/([^"]+)"/g)].map((m) => m[1]);
const count = (html: string) => html.match(/id="collections-results-summary"[^>]*><strong>(\d+)<\/strong>/)![1];
/** 某一行筛选的桌面链接部分：从它的 data-index-facet 到下一行（或筛选区结束），去掉窄屏用的下拉。 */
function rowOf(html: string, key: string): string {
  const start = html.indexOf(`data-index-facet="${key}"`);
  assert.ok(start >= 0, `缺少 ${key} 筛选行`);
  const rest = html.slice(start);
  const next = rest.indexOf('data-index-facet="', 1);
  const end = rest.indexOf('</section>');
  const block = rest.slice(0, next >= 0 && next < end ? next : end);
  const select = block.indexOf('<label');
  return select >= 0 ? block.slice(0, select) : block;
}
/** 一行筛选里可点的选项：id、是否当前、文字与数字。数字为 0 且未选中的选项渲染成不可点的 span，不在其中。 */
function choices(html: string, key: string): Array<{ id: string; current: boolean; label: string; count?: number }> {
  return [
    ...rowOf(html, key).matchAll(
      /data-index-focus="(?:[^"]*:)?([^"]*)"( aria-current="true")?><span>([^<]*)<\/span>(?:<small>(\d+)<\/small>)?/g,
    ),
  ].map((m) => ({ id: m[1]!, current: Boolean(m[2]), label: m[3]!, count: m[4] ? Number(m[4]) : undefined }));
}
/** 一行里某个文字后面的数字，含不可点的 0。 */
function countOf(html: string, key: string, label: string): number {
  const match = rowOf(html, key).match(new RegExp(`<span>${label}</span>(?:<small>(\\d+)</small>)?`));
  assert.ok(match, `${key} 行缺少「${label}」`);
  return match[1] ? Number(match[1]) : Number.NaN;
}
const hrefParams = (html: string, focus: string): Record<string, string> =>
  Object.fromEntries(
    new URL(
      html.match(new RegExp(`href="([^"]*)" data-site-link data-index-focus="${focus}"`))![1]!.replaceAll('&amp;', '&'),
      'http://lantai.test',
    ).searchParams,
  );
/** 逐页收齐某个查询下的全部群像 id。 */
function allIds(library: SiteLibrary, search: string): string[] {
  const first = collectionsDirectory(library, search);
  const pages = Math.ceil(Number(count(first)) / 12);
  const collected: string[] = [];
  for (let page = 1; page <= pages; page += 1)
    collected.push(...ids(collectionsDirectory(library, `${search}${search ? '&' : '?'}page=${page}`)));
  return collected;
}

test('词表分组映射到目录：身份与主题进专题视图，地域留给世家视图，体系组不在编译产物里', () => {
  const facets = collectionTagFacets(library().catalog);
  assert.deepEqual(
    facets.topic.map((group) => group.id),
    ['identity', 'theme'],
  );
  assert.equal(facets.region?.id, 'region');
  assert.equal(facets.names.get('gongchen'), '功臣');
  assert.equal(facets.names.has('family'), false);
  assert.deepEqual(collectionTagFacets(undefined), { topic: [], region: undefined, names: new Map() });
  assert.deepEqual(collectionTagFacets(catalog()).topic, []);
  assert.equal(isFamilyCollection(families[0]!), true);
  assert.equal(isFamilyCollection(topics[1]!), false);
  assert.equal(isFamilyCollection({}), false);
});

test('专题视图：不混入世家，一级切换与各筛选项的数字取自切换到它后会得到的系列', () => {
  const html = collectionsDirectory(library(), '');
  assert.deepEqual(ids(html), ['kaiguo', 'sanjie', 'shiren', 'wujiang', 'songmo']);
  assert.equal(count(html), '5');
  assert.match(html, /<p>专题 5 组 · 世家大族 4 组 · 5 类主分类<\/p>/);
  // 世家只出现在一级切换的按钮上，结果里没有一行是世家。
  assert.equal(html.match(/<div class="lt-collection-entry-meta"><span>世家大族<\/span>/g), null);

  assert.deepEqual(choices(html, 'tag'), [
    { id: '', current: true, label: '专题', count: 5 },
    { id: 'family', current: false, label: '世家大族', count: 4 },
  ]);
  // 从默认的编辑推荐切过去不带 sort，世家视图用它自己的默认排序。
  assert.deepEqual(hrefParams(html, 'tag:family'), { view: 'list', tag: 'family' });
  assert.deepEqual(hrefParams(html, 'tag:'), { view: 'list' });

  // 主分类的数字是该视图内的真实数量：时代群像只剩非世家的专题。
  assert.equal(countOf(html, 'category', '时代群像'), 2);
  assert.equal(countOf(html, 'category', '政治与制度'), 1);
  assert.equal(countOf(html, 'category', '思想与学术'), 0);
  assert.deepEqual(collectionsDirectory(library(), '?category=era').match(/<strong>(\d+)<\/strong>/)![1], '2');
  assert.deepEqual(ids(collectionsDirectory(library(), '?category=era')), ['sanjie', 'songmo']);

  // 标签各行只列有命中的词条。
  assert.deepEqual(choices(html, 'identity'), [
    { id: '', current: true, label: '不限', count: 5 },
    { id: 'diwang', current: false, label: '帝王', count: 1 },
    { id: 'mingchen', current: false, label: '名臣', count: 1 },
    { id: 'shiren', current: false, label: '诗人', count: 1 },
    { id: 'gongchen', current: false, label: '功臣', count: 1 },
  ]);
  assert.deepEqual(choices(html, 'theme'), [
    { id: '', current: true, label: '不限', count: 5 },
    { id: 'shici', current: false, label: '诗词', count: 2 },
  ]);
  assert.doesNotMatch(html, /data-index-facet="region"/);

  // 一级切换的数字随时代变：换了时代，两个视图各报自己在这个时代里的数量。
  const han = collectionsDirectory(library(), '?dynasty=han');
  assert.deepEqual(
    choices(han, 'tag').map(({ label, count }) => [label, count]),
    [
      ['专题', 3],
      ['世家大族', 3],
    ],
  );
});

test('专题视图的标签筛选：身份与主题各自独立，可叠加；无命中与非法值的处理同其余筛选', () => {
  const render = (search: string) => collectionsDirectory(library(), search);
  assert.deepEqual(ids(render('?identity=gongchen')), ['sanjie']);
  assert.deepEqual(ids(render('?theme=shici')), ['sanjie', 'shiren']);
  assert.deepEqual(ids(render('?identity=shiren&theme=shici')), ['shiren']);
  assert.deepEqual(ids(render('?identity=shiren&theme=shici&category=era')), []);
  assert.match(render('?identity=shiren&theme=shici&category=era'), /没有符合当前条件的群像/);

  // 选了主题之后，身份行的数字只统计这个主题内的专题；没有命中的词条不再列出，顺序跟词表。
  assert.deepEqual(
    choices(render('?theme=shici'), 'identity').map(({ label, count }) => [label, count]),
    [
      ['不限', 2],
      ['诗人', 1],
      ['功臣', 1],
    ],
  );
  assert.deepEqual(
    choices(render('?theme=shici'), 'theme').map(({ label, count, current }) => [label, count, current]),
    [
      ['不限', 5, false],
      ['诗词', 2, true],
    ],
  );
  assert.match(render('?theme=shici'), /<strong>2<\/strong> 组群像<span>诗词<\/span>/);
  assert.deepEqual(hrefParams(render('?theme=shici'), 'theme:'), { view: 'list', sort: 'featured' });

  // 已选的词条在当前条件下没有命中时仍留在行里，结果为空，不会悄悄丢掉筛选条件。
  // 「不限」的数字放掉身份自己：回到不限会得到唐代的两格专题。
  const none = render('?identity=gongchen&dynasty=tang');
  assert.deepEqual(
    choices(none, 'identity').map(({ label, count, current }) => [label, count, current]),
    [
      ['不限', 2, false],
      ['帝王', 1, false],
      ['诗人', 1, false],
      ['功臣', 0, true],
    ],
  );
  assert.equal(count(none), '0');

  // 非法词条按无法识别处理：提示并忽略，专题照常列出。
  assert.match(render('?identity=nope'), /已忽略无法识别的筛选、排序或页码参数：identity/);
  assert.equal(count(render('?identity=nope')), '5');
  // 地域与世家视图绑定，在专题视图里同样按无法识别处理。
  assert.match(render('?region=guanzhong'), /已忽略无法识别的筛选、排序或页码参数：region/);
  assert.equal(count(render('?region=guanzhong')), '5');
});

test('世家视图：只列世家，按兴盛时代排、同期按标题，不设主分类，地域只列有命中的选项', () => {
  const html = collectionsDirectory(library(), '?tag=family');
  assert.deepEqual(ids(html), ['hongnong', 'chenjun', 'langya', 'wujun']);
  assert.equal(count(html), '4');
  assert.match(html, /<strong>4<\/strong> 组群像<span>世家大族<\/span>/);
  assert.doesNotMatch(html, /data-index-facet="category"/);
  assert.doesNotMatch(html, /data-index-facet="identity"/);
  assert.doesNotMatch(html, /data-index-facet="theme"/);
  // 行里写世家大族，不写它那个没有区分度的主分类。
  assert.equal(html.match(/<div class="lt-collection-entry-meta"><span>世家大族<\/span>/g)?.length, 4);
  assert.doesNotMatch(html, /<span>时代群像<\/span>/);

  assert.deepEqual(
    choices(html, 'tag').map(({ label, count, current }) => [label, count, current]),
    [
      ['专题', 5, false],
      ['世家大族', 4, true],
    ],
  );
  assert.match(
    html,
    /<select aria-label="排序"[^>]*><option value="era" selected>按兴盛时代<\/option><option value="name">按家族名称<\/option><\/select>/,
  );
  assert.doesNotMatch(html, /value="featured"/);

  assert.deepEqual(
    choices(html, 'region').map(({ label, count, current }) => [label, count, current]),
    [
      ['不限', 4, true],
      ['山东', 1, false],
      ['关中', 1, false],
    ],
  );
  assert.deepEqual(countOf(html, 'dynasty', '汉'), 3);

  // 按名称排序与搜索照常可用。
  assert.deepEqual(ids(collectionsDirectory(library(), '?tag=family&sort=name')), [
    'chenjun',
    'hongnong',
    'langya',
    'wujun',
  ]);
  assert.deepEqual(ids(collectionsDirectory(library(), '?tag=family&q=杨')), ['hongnong']);
});

test('世家视图的地域筛选：只留该地域的世家，其余筛选与一级切换的数字随之收窄', () => {
  const html = collectionsDirectory(library(), '?tag=family&region=guanzhong');
  assert.deepEqual(ids(html), ['hongnong']);
  assert.match(html, /<strong>1<\/strong> 组群像<span>世家大族 · 关中<\/span>/);
  // 地域行的数字放掉地域自己：切到山东或回到不限各会得到多少。
  assert.deepEqual(
    choices(html, 'region').map(({ label, count, current }) => [label, count, current]),
    [
      ['不限', 4, false],
      ['山东', 1, false],
      ['关中', 1, true],
    ],
  );
  // 一级切换报的是两个视图各自的规模，只随关键词与时代变，不随地域收窄——与点它会到达的页面一致。
  assert.deepEqual(
    choices(html, 'tag').map(({ label, count }) => [label, count]),
    [
      ['专题', 5],
      ['世家大族', 4],
    ],
  );
  assert.deepEqual(hrefParams(html, 'region:'), { tag: 'family', sort: 'era', view: 'list' });
  // 地域与时代叠加。
  assert.deepEqual(ids(collectionsDirectory(library(), '?tag=family&region=shandong&dynasty=tang')), ['langya']);
});

test('地域筛选在没有世家带地域标签时整行不渲染，不留空按钮', () => {
  const bare = library({
    collections: [...topics, ...families.map((family) => ({ ...family, tags: [FAMILY_COLLECTION_TAG] }))],
  });
  const html = collectionsDirectory(bare, '?tag=family');
  assert.equal(count(html), '4');
  assert.doesNotMatch(html, /data-index-facet="region"/);
  // 手工拼出的地域参数仍被接受，只是没有结果。
  assert.equal(count(collectionsDirectory(bare, '?tag=family&region=guanzhong')), '0');
});

test('两个视图互换：只带走关键词与时代，排序各用各的默认值', () => {
  const fromFamily = collectionsDirectory(library(), '?tag=family&dynasty=han&region=shandong&sort=name&q=王');
  assert.deepEqual(hrefParams(fromFamily, 'tag:'), { q: '王', dynasty: 'han', sort: 'name', view: 'list' });
  const fromTopic = collectionsDirectory(library(), '?dynasty=han&identity=diwang&sort=era&view=grid');
  assert.deepEqual(hrefParams(fromTopic, 'tag:family'), { dynasty: 'han', sort: 'era', view: 'grid', tag: 'family' });

  // 从专题视图带着编辑推荐切过去：链接不带 sort；手工带上 sort=featured 也按兴盛时代排，不算非法参数。
  assert.deepEqual(hrefParams(collectionsDirectory(library(), '?sort=featured'), 'tag:family'), {
    view: 'list',
    tag: 'family',
  });
  const carried = collectionsDirectory(library(), '?tag=family&sort=featured');
  assert.doesNotMatch(carried, /lt-notice/);
  assert.deepEqual(ids(carried), ['hongnong', 'chenjun', 'langya', 'wujun']);
  // 主分类与标签属于专题视图，在世家视图里按无法识别处理并被清掉。
  assert.match(
    collectionsDirectory(library(), '?tag=family&category=era'),
    /已忽略无法识别的筛选、排序或页码参数：category/,
  );
  assert.match(
    collectionsDirectory(library(), '?tag=family&identity=diwang'),
    /已忽略无法识别的筛选、排序或页码参数：identity/,
  );
  assert.equal(count(collectionsDirectory(library(), '?tag=family&identity=diwang')), '4');
});

test('旧版目录没有词表时两个视图照常可用，只是没有标签筛选', () => {
  const legacy = library({}, false);
  const html = collectionsDirectory(legacy, '');
  assert.deepEqual(ids(html), ['kaiguo', 'sanjie', 'shiren', 'wujiang', 'songmo']);
  assert.deepEqual(
    choices(html, 'tag').map(({ label, count }) => [label, count]),
    [
      ['专题', 5],
      ['世家大族', 4],
    ],
  );
  assert.doesNotMatch(html, /data-index-facet="identity"/);
  assert.doesNotMatch(html, /data-index-facet="theme"/);
  assert.equal(count(collectionsDirectory(legacy, '?tag=family')), '4');
  // 没有词表就没有身份这一维：手工带来的参数与其它陌生参数一样被忽略，也不会被链接带走。
  const legacyTagged = collectionsDirectory(legacy, '?identity=gongchen');
  assert.equal(count(legacyTagged), '5');
  assert.doesNotMatch(legacyTagged, /lt-notice/);
  assert.deepEqual(hrefParams(legacyTagged, 'tag:family'), { view: 'list', tag: 'family' });
});

function realLibrary(): SiteLibrary {
  const read = (file: string) => JSON.parse(readFileSync(join(repoRoot, 'public/data', file), 'utf8'));
  return {
    catalog: read('index.json'),
    people: [],
    events: [],
    collections: read('collections.json'),
    eras: read('eras.json'),
    failures: [],
  };
}

test('真实内容：专题视图不混入世家、时代群像恢复为 7 组；世家视图列出全部 32 组并按兴盛时代排', () => {
  const real = realLibrary();
  const allFamilies = real.collections.filter(isFamilyCollection);
  const allTopics = real.collections.filter((collection) => !isFamilyCollection(collection));

  // Phase 1 收口基线（2026-12-24）：lidai-nvshiren 并入 lidai-nvzuozhe 后为 73 组专题、32 组世家，全部世家的 category 都是 era。
  assert.equal(allTopics.length, 73);
  assert.equal(allFamilies.length, 32);
  assert.ok(allFamilies.every((collection) => collection.category === 'era'));

  const topic = collectionsDirectory(real, '');
  assert.equal(count(topic), '73');
  assert.deepEqual([...allIds(real, '')].sort(), allTopics.map((collection) => collection.id).sort());
  const eraTopics = collectionsDirectory(real, '?category=era');
  assert.equal(count(eraTopics), '7');
  assert.deepEqual(
    [...ids(eraTopics)].sort(),
    allTopics
      .filter((collection) => collection.category === 'era')
      .map((collection) => collection.id)
      .sort(),
  );
  // P1-H1 清洗完受控标签后，专题视图的身份与主题筛选项全部来自有命中的词表词条。
  const vocabByGroup = new Map((real.catalog?.collectionTags ?? []).map((group) => [group.id, group.tags]));
  const hitNames = (groupId: 'identity' | 'theme' | 'region', pool: CollectionSummary[]) =>
    (vocabByGroup.get(groupId) ?? [])
      .filter((tag) => pool.some((collection) => collection.tags?.includes(tag.name)))
      .map((tag) => tag.name);
  assert.deepEqual(
    choices(topic, 'identity').map(({ label }) => label),
    ['不限', ...hitNames('identity', allTopics)],
  );
  assert.deepEqual(
    choices(topic, 'theme').map(({ label }) => label),
    ['不限', ...hitNames('theme', allTopics)],
  );
  assert.ok(choices(topic, 'identity').length > 10);
  assert.ok(choices(topic, 'theme').length > 15);
  assert.equal(countOf(topic, 'category', '时代群像'), 7);

  const family = collectionsDirectory(real, '?tag=family');
  assert.equal(count(family), '32');
  const eraStart = new Map(real.eras.map((item) => [item.id, item.from]));
  const startYear = (collection: CollectionSummary) =>
    Math.min(...(collection.dynasties ?? []).map((id) => eraStart.get(id) ?? Infinity));
  assert.deepEqual(
    allIds(real, '?tag=family'),
    [...allFamilies]
      .sort(
        (left, right) =>
          startYear(left) - startYear(right) ||
          left.name.localeCompare(right.name, 'zh-CN') ||
          left.id.localeCompare(right.id),
      )
      .map((collection) => collection.id),
  );
  assert.doesNotMatch(family, /data-index-facet="category"/);
  // P1-H1 补齐 32 组世家的郡望地域标签后，世家视图渲染地域行且只列有命中的地域。
  const familyRegions = hitNames('region', allFamilies);
  assert.ok(familyRegions.length > 0);
  assert.match(family, /data-index-facet="region"/);
  assert.deepEqual(
    choices(family, 'region').map(({ label }) => label),
    ['不限', ...familyRegions],
  );
  assert.equal(real.catalog?.collectionTags?.length, 3);
});
