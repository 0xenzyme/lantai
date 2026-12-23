import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  compileCollectionSummaries,
  compileConceptDetails,
  compileEraDetails,
  compileEvents,
  compilePlaceDetails,
  compileTopic,
} from '../pipeline/compile';
import type { PipelineData, RegistryEvent, RegistryPerson, TopicDraft } from '../pipeline/types';
import { SiteHeader } from '../src/react/SiteHeader';
import { compareIds, parseTimelineState, timelinePath } from '../src/timeline-state';
import { validateCollectionIndex, validateConceptDetail, validateEraDetail } from '../src/contract';
import { renderCollectionDetail } from '../src/site/collection';
import { resolveCollectionView } from '../src/site/collection-views';
import { comparePage } from '../src/site/compare';
import { renderConceptDetail } from '../src/site/concepts';
import type { SiteLibrary } from '../src/site/data';
import { eraPage } from '../src/site/eras';
import { homePage } from '../src/site/home';
import { renderPlaceDetail } from '../src/site/places';
import { searchPage } from '../src/site/search';
import {
  CONTRACT_VERSION,
  type Catalog,
  type CollectionDetail,
  type CollectionSummary,
  type CollectionView,
  type ConceptDetail,
  type DynastyProfile,
  type EraSummary,
  type EventLineView,
  type PlaceRecord,
  type ReadingPathStepTarget,
  type RegistryCollection,
  type RegistryConcept,
  type RegistryReadingPath,
  type RelationGraphIndex,
  type SearchRecord,
} from '../src/types';
import { catalog } from './fixtures';

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

// ---------- 管线夹具：辽（无专题）、宋（有专题）、西夏、明 ----------

const source = { work: '史记', part: '卷一', kind: 'classic' as const };

function registryPerson(id: string, overrides: Partial<RegistryPerson> = {}): RegistryPerson {
  return {
    id,
    name: id,
    display: id,
    birth: 700,
    birthAccuracy: 'exact',
    death: 760,
    deathAccuracy: 'exact',
    profile: 'brief',
    sources: [source],
    ...overrides,
  };
}

function registryEvent(id: string, overrides: Partial<RegistryEvent> = {}): RegistryEvent {
  return {
    id,
    status: 'published',
    name: id,
    type: 'political',
    importance: 2,
    year: 700,
    yearAccuracy: 'exact',
    sources: [source],
    ...overrides,
  };
}

function series(id: string, overrides: Partial<RegistryCollection> = {}): RegistryCollection {
  return {
    id,
    status: 'published',
    name: id,
    category: 'politics',
    summary: `${id} 简介`,
    members: [
      { id: 'song-a', order: 1 },
      { id: 'song-b', order: 2 },
    ],
    views: ['overview', 'members', 'timeline'],
    defaultView: 'overview',
    sources: [source],
    ...overrides,
  };
}

function readingPath(id: string, targets: ReadingPathStepTarget[], next: string[] = []): RegistryReadingPath {
  return {
    id,
    status: 'published',
    title: `导读${id}`,
    question: '',
    summary: '',
    readingMinutes: 5,
    steps: targets.map((target, index) => ({ order: index + 1, title: `第${index + 1}步`, summary: '', target })),
    next: next.map((href) => ({ label: href, href })),
    sources: [source],
  };
}

const qingmiao: RegistryConcept = {
  id: 'qingmiao',
  status: 'published',
  name: '青苗法',
  category: 'economy',
  summary: '青苗法简介',
  dynasties: ['song'],
  proponents: [{ id: 'song-a', role: '推行' }],
  events: ['song-reform'],
  collections: ['song-series'],
  sources: [source],
};

function pipeline(): PipelineData {
  const liaoPeople = Array.from({ length: 9 }, (_, index) =>
    registryPerson(`liao-${index + 1}`, {
      polity: ['liao'],
      birth: 940 + index * 5,
      death: 1000 + index * 5,
    }),
  );
  const songPeople = ['song-a', 'song-b'].map((id) =>
    registryPerson(id, { polity: ['song'], birth: 1010, death: 1080 }),
  );
  const songTopic: TopicDraft = {
    meta: { id: 'song', title: '宋', subtitle: '', range: [960, 1279] },
    catalog: { region: 'cn', eras: ['song'], themes: [] },
    lanes: [{ id: 'lane', name: '臣', color: '#000000' }],
    people: songPeople.map((person) => ({ id: person.id, lane: 'lane' })),
    relationTypes: [],
    relations: [],
    events: [],
    views: [],
  };
  const profiles = new Map<string, DynastyProfile>([
    ['liao', { id: 'liao', group: 'song-liao-jin-yuan', sources: [source] }],
    ['song', { id: 'song', topics: ['song'], group: 'song-liao-jin-yuan', sources: [source] }],
    ['xixia', { id: 'xixia', group: 'song-liao-jin-yuan', sources: [source] }],
    ['ming', { id: 'ming', group: 'ming-qing', sources: [source] }],
  ]);
  return {
    order: ['song'],
    regions: [],
    eras: [],
    themes: [],
    categories: [],
    polities: [],
    dynasties: [
      { id: 'liao', name: '辽', from: 916, to: 1125 },
      { id: 'song', name: '宋', from: 960, to: 1279 },
      { id: 'xixia', name: '西夏', from: 1038, to: 1227 },
      { id: 'ming', name: '明', from: 1368, to: 1644 },
    ],
    dynastyProfiles: profiles,
    dynastyProfilePaths: new Map(),
    homeEditorial: { dynasties: [], collections: [], events: [] },
    collectionCategories: [{ id: 'politics', name: '政治' }],
    people: new Map([...liaoPeople, ...songPeople].map((person) => [person.id, person])),
    personPaths: new Map(),
    events: new Map([['song-reform', registryEvent('song-reform', { year: 1070, polity: ['song'] })]]),
    eventPaths: new Map(),
    collections: new Map<string, RegistryCollection>([
      [
        'song-series',
        series('song-series', {
          dynasties: ['song'],
          views: ['overview', 'members', 'timeline', 'works', 'route'],
          route: [
            { order: 1, placeId: 'linzi', placeName: '临淄', label: '起点', note: '齐国故都' },
            { order: 2, placeId: 'kaifeng', placeName: '开封', label: '终点', note: '北宋都城' },
          ],
        }),
      ],
      // 跨四朝的中枢型群像：只指向它的导读不该挂到每一个断代页。
      ['founders', series('founders', { dynasties: ['song', 'liao', 'xixia', 'ming'] })],
    ]),
    collectionPaths: new Map(),
    draftCollections: new Map(),
    draftCollectionPaths: new Map(),
    concepts: new Map([['qingmiao', qingmiao]]),
    conceptPaths: new Map(),
    paths: new Map<string, RegistryReadingPath>([
      ['a-direct', readingPath('a-direct', [{ kind: 'concept', id: 'qingmiao', label: '青苗法' }], ['/eras/song'])],
      ['b-person', readingPath('b-person', [{ kind: 'person', id: 'song-a', label: 'song-a' }])],
      ['c-hub', readingPath('c-hub', [{ kind: 'collection', id: 'founders', label: 'founders' }])],
      ['d-event', readingPath('d-event', [{ kind: 'event', id: 'song-reform', label: 'song-reform' }])],
      ['e-year', readingPath('e-year', [{ kind: 'year', year: 1000, label: '1000' }])],
      ['g-collection', readingPath('g-collection', [{ kind: 'collection', id: 'song-series', label: 'song-series' }])],
      ['h-place', readingPath('h-place', [{ kind: 'place', id: 'linzi', label: '临淄' }])],
    ]),
    pathPaths: new Map(),
    topics: [songTopic],
    candidates: new Map(),
    places: [
      {
        id: 'linzi',
        name: '临淄',
        modernName: '今山东淄博',
        aliases: [],
        region: '山东',
        kind: 'city',
        summary: '齐国故都。',
      },
      {
        id: 'kaifeng',
        name: '开封',
        modernName: '今河南开封',
        aliases: [],
        region: '河南',
        kind: 'capital',
        summary: '北宋都城。',
      },
    ] satisfies PlaceRecord[],
  };
}

function compiled() {
  const data = pipeline();
  const events = compileEvents(data);
  const topics = [compileTopic(data, 'song')];
  return {
    summaries: compileCollectionSummaries(data),
    eras: compileEraDetails(data, topics, events),
    concepts: compileConceptDetails(data, events),
    places: compilePlaceDetails(data, events),
  };
}

const refIds = (refs: ReadonlyArray<{ id: string }> | undefined) => refs?.map(({ id }) => id);

test('群像索引透传 views，断代与地名详情里的 collectionRecords 同样带上', () => {
  const { summaries, eras, places } = compiled();
  assert.deepEqual(
    summaries.map(({ id, views }) => [id, views]),
    [
      ['song-series', ['overview', 'members', 'timeline', 'works', 'route']],
      ['founders', ['overview', 'members', 'timeline']],
    ],
  );
  assert.deepEqual(validateCollectionIndex(summaries), []);
  // 地名页的历史路线入口只认 collectionRecords 里的 views。
  const linzi = places.find((place) => place.id === 'linzi')!;
  assert.deepEqual(linzi.collections, ['song-series']);
  assert.deepEqual(
    linzi.collectionRecords.map(({ id, views }) => [id, views]),
    [['song-series', ['overview', 'members', 'timeline', 'works', 'route']]],
  );
  // 辽页的相关群像里也能读到视图，前端不必再按分类猜。
  const liao = eras.find((era) => era.id === 'liao')!;
  assert.deepEqual(
    liao.collectionRecords.map(({ id, views }) => [id, views?.includes('route')]),
    [['founders', false]],
  );
});

test('索引里的未知视图与制度页的坏导读引用会被契约拦下', () => {
  const { summaries, concepts } = compiled();
  const invalidViews = (value: unknown) => value as CollectionView[];
  assert.deepEqual(validateCollectionIndex([{ ...summaries[0]!, views: invalidViews(['overview', 'bogus']) }]), [
    'Collection song-series 的 views 无效',
  ]);
  assert.deepEqual(validateCollectionIndex([{ ...summaries[0]!, views: invalidViews('overview') }]), [
    'Collection song-series 的 views 无效',
  ]);
  assert.deepEqual(validateConceptDetail(concepts[0]!), []);
  assert.match(
    validateConceptDetail({ ...concepts[0]!, relatedPaths: [{ id: '', title: '导读' }] }).join('\n'),
    /制度概念相关导读无效/,
  );
});

test('没有专题的断代把其余人物列进 otherPeople，有专题的断代仍指向专题目录', () => {
  const { eras } = compiled();
  const liao = eras.find((era) => era.id === 'liao')!;
  assert.deepEqual(liao.topics, []);
  assert.equal(liao.personCount, 9);
  assert.deepEqual(
    liao.people.map(({ id }) => id),
    ['liao-1', 'liao-2', 'liao-3', 'liao-4', 'liao-5', 'liao-6'],
  );
  assert.deepEqual(
    liao.otherPeople?.map(({ id }) => id),
    ['liao-7', 'liao-8', 'liao-9'],
  );
  assert.deepEqual(validateEraDetail(liao, 'liao'), []);

  const song = eras.find((era) => era.id === 'song')!;
  assert.deepEqual(song.topics, ['song']);
  assert.equal(song.otherPeople, undefined);
  // 没有专题也没有被藏起来的人物时，不凭空多出一个入口。
  for (const id of ['xixia', 'ming']) {
    const era = eras.find((item) => item.id === id)!;
    assert.equal(era.personCount, 0);
    assert.equal(era.otherPeople, undefined);
  }
});

test('相关导读按步骤目标反向挂载：直达与专属步骤算数，跨朝中枢型目标不把导读刷到每个断代', () => {
  const { eras, concepts, places } = compiled();
  const byEra = new Map(eras.map((era) => [era.id, era]));
  // 宋：next 直达 + 制度步骤的 a-direct 最相关；人物、事件、单朝群像同分，保持收录顺序；年份只均到 1 分排最后。
  assert.deepEqual(refIds(byEra.get('song')!.relatedPaths), [
    'a-direct',
    'b-person',
    'd-event',
    'g-collection',
    'e-year',
  ]);
  // 辽：1000 年落在辽宋两朝各得 1 分；事件声明了政权，不再按年份同时挂到辽。
  assert.deepEqual(refIds(byEra.get('liao')!.relatedPaths), ['e-year']);
  // 跨四朝的 founders 只值 0.5 分，西夏与明因此没有相关导读。
  assert.equal('relatedPaths' in byEra.get('xixia')!, false);
  assert.equal('relatedPaths' in byEra.get('ming')!, false);

  // 制度页：直达本制度、以其人物、事件、群像为步骤的导读都挂上，中枢型群像同理不挂。
  assert.deepEqual(refIds(concepts[0]!.relatedPaths), ['a-direct', 'b-person', 'd-event', 'g-collection']);
  // 地名步骤只回挂地名页，不向断代扩散。
  assert.deepEqual(refIds(places.find((place) => place.id === 'linzi')!.relatedPaths), ['h-place']);
});

test('事件声明政权时只认政权所在朝代，对不上时退回年份命中', () => {
  const data = pipeline();
  // 1044 年同时落在辽、宋、西夏的区间里。
  data.events.set('song-edict', registryEvent('song-edict', { year: 1044, polity: ['song'] }));
  data.events.set('liao-song-treaty', registryEvent('liao-song-treaty', { year: 1044, polity: ['liao', 'song'] }));
  data.events.set('no-polity', registryEvent('no-polity', { year: 1044 }));
  const paths = data.paths!;
  paths.set('i-song', readingPath('i-song', [{ kind: 'event', id: 'song-edict', label: 'edict' }]));
  paths.set('j-treaty', readingPath('j-treaty', [{ kind: 'event', id: 'liao-song-treaty', label: 'treaty' }]));
  paths.set('k-legacy', readingPath('k-legacy', [{ kind: 'event', id: 'no-polity', label: 'legacy' }]));
  const byEra = new Map(
    compileEraDetails(data, [compileTopic(data, 'song')], compileEvents(data)).map((era) => [era.id, era]),
  );
  const has = (era: string, path: string) => refIds(byEra.get(era)!.relatedPaths)?.includes(path) ?? false;
  // 只声明宋的事件不再按年份同时挂到辽与西夏。
  assert.deepEqual(
    ['liao', 'song', 'xixia'].filter((era) => has(era, 'i-song')),
    ['song'],
  );
  // 两个政权各得 1 分，辽宋都挂，西夏不挂。
  assert.deepEqual(
    ['liao', 'song', 'xixia'].filter((era) => has(era, 'j-treaty')),
    ['liao', 'song'],
  );
  // 没有政权的事件退回年份命中：三朝均分 2/3 分，单凭它挂不上任何断代。
  assert.deepEqual(
    ['liao', 'song', 'xixia'].filter((era) => has(era, 'k-legacy')),
    [],
  );
});

// ---------- 站点渲染 ----------

const siteLibrary = (overrides: Partial<SiteLibrary> = {}): SiteLibrary => ({
  catalog: catalog({ collectionCategories: [{ id: 'politics', name: '政治' }] }),
  people: [],
  events: [],
  collections: [],
  eras: [],
  failures: [],
  ...overrides,
});

function summary(id: string, overrides: Partial<CollectionSummary> = {}): CollectionSummary {
  return {
    contractVersion: CONTRACT_VERSION,
    id,
    name: id,
    category: 'politics',
    summary: `${id} 简介`,
    memberCount: 2,
    featuredMembers: [],
    ...overrides,
  };
}

test('作品搜索按群像索引的 views 给出作品导读；旧索引缺 views 时才按分类兜底', () => {
  const lib = siteLibrary({
    collections: [
      summary('with-works', { views: ['overview', 'members', 'timeline', 'works'] }),
      // 文学类但没开作品页签：链接点进去落不到作品视图，不再给。
      summary('literature-no-tab', { category: 'literature', views: ['overview', 'members'] }),
      summary('legacy-literature', { category: 'literature' }),
      summary('legacy-politics', { category: 'politics' }),
    ],
    works: [
      {
        id: 'w1',
        title: '测试作品',
        authorId: 'a',
        authorName: '甲',
        collectionIds: ['with-works', 'literature-no-tab', 'legacy-literature', 'legacy-politics'],
      },
    ],
  });
  const html = searchPage('测试作品', 'all', lib);
  assert.match(html, /href="\/collections\/with-works\?tab=works" data-site-link>with-works · 作品导读/);
  assert.match(html, /href="\/collections\/legacy-literature\?tab=works" data-site-link>legacy-literature · 作品导读/);
  assert.doesNotMatch(html, /literature-no-tab · 作品导读/);
  assert.doesNotMatch(html, /legacy-politics · 作品导读/);
});

test('地名页相关群像按 views 给出「历史路线」直达', () => {
  const linzi = compiled().places.find((place) => place.id === 'linzi')!;
  const html = renderPlaceDetail(linzi, siteLibrary(), '');
  assert.match(html, /href="\/collections\/song-series\?tab=route" data-site-link>历史路线/);
  const withoutRoute = renderPlaceDetail(
    { ...linzi, collectionRecords: linzi.collectionRecords.map((item) => ({ ...item, views: ['overview'] })) },
    siteLibrary(),
    '',
  );
  assert.doesNotMatch(withoutRoute, /历史路线/);
});

test('制度详情页渲染「相关导读」并保持编译给出的相关度顺序；没有导读的制度不出空区块', () => {
  const concept = compiled().concepts[0]!;
  const html = renderConceptDetail(concept, siteLibrary());
  const section = html.match(/<section class="lt-section"><h2>相关导读<\/h2>([\s\S]*?)<\/section>/)?.[1] ?? '';
  assert.deepEqual(
    [...section.matchAll(/href="\/paths\/([^"]+)" data-site-link>/g)].map(([_, id]) => id),
    ['a-direct', 'b-person', 'd-event', 'g-collection'],
  );
  const bare: ConceptDetail = { ...concept, relatedPaths: undefined };
  assert.doesNotMatch(renderConceptDetail(bare, siteLibrary()), /相关导读/);
});

test('首页推荐朝代按 editorial 配置全量展示，不再静默截到四项', () => {
  const eras: EraSummary[] = ['qin', 'western-han', 'tang', 'song', 'ming'].map((id) => ({
    contractVersion: CONTRACT_VERSION,
    id,
    name: id,
    from: -221,
    to: 1644,
    group: 'pre-qin',
    personCount: 0,
    eventCount: 0,
  }));
  const html = homePage(
    siteLibrary({
      eras,
      catalog: catalog({
        editorial: { dynasties: ['qin', 'western-han', 'tang', 'song', 'ming'], collections: [], events: [] },
      }),
    }),
  );
  assert.equal((html.match(/class="lt-home-era-link"/g) ?? []).length, 5);
  assert.match(html, /data-era-id="ming"/);
});

test('顶栏操作说明引用「+ 对比人物」：选中人物、尚无对比时卡片上就是这个按钮', () => {
  const html = renderToStaticMarkup(createElement(SiteHeader, { section: 'timeline', query: '' }));
  // 卡片的发起对比按钮在 compareCount 为 0 时是「+ 对比人物」，已有对比才改成「+ 添加对比」；
  // 后者还是对比态聚焦条上另一个控件的名字。提示描述的是第一步，所以引用前者。
  assert.ok(html.includes('选中人物后可点「+ 对比人物」'));
});

test('群像详情声明了 cover 时在横幅右半幅渲染封面图层，缺省时沿用通用横幅', () => {
  const library = siteLibrary({ catalog: readJson<Catalog>('public/data/index.json') });
  const withCover = readJson<CollectionDetail>('public/data/collections/rujia-chuancheng.json');
  assert.ok(withCover.cover, '夹具应声明 cover');
  const html = renderCollectionDetail(withCover, library, resolveCollectionView(withCover, ''));
  const banner = html.slice(0, html.indexOf('</header>'));
  assert.match(
    banner,
    /<img class="lt-page-banner-art"[^>]*\/><img class="lt-collection-detail-cover" src="\/media\/collections\/rujia-chuancheng-960\.webp" alt="[^"]+" data-collection-cover decoding="async" \/>/,
  );
  // 封面在文字层之下：通用横幅仍在，加载失败或窄屏隐藏封面时露出来的是它。
  assert.ok(banner.indexOf('lt-collection-detail-cover') < banner.indexOf('lt-page-banner-inner'));

  const withoutCover = readJson<CollectionDetail>('public/data/collections/san-cao.json');
  assert.equal(withoutCover.cover, undefined);
  assert.doesNotMatch(
    renderCollectionDetail(withoutCover, library, resolveCollectionView(withoutCover, '')),
    /lt-collection-detail-cover|data-collection-cover/,
  );
});

test('自由对比台给出带 compare 参数的年表同屏对比入口，不足两人时不出现', () => {
  const lib = siteLibrary({
    catalog: readJson<Catalog>('public/data/index.json'),
    people: readJson<SearchRecord[]>('public/data/people.json'),
    events: ['history', 'military'].map((id) => readJson<EventLineView>(`public/data/${id}.json`)),
    relationsGraph: readJson<RelationGraphIndex>('public/data/relations-graph.json').edges,
  });
  const html = comparePage(lib, '?people=su-shi,wang-anshi');
  assert.match(
    html,
    /<a class="lt-compare-text-action" href="\/timeline\?compare=su-shi,wang-anshi" data-timeline-link>在年表中同屏对比<\/a>/,
  );
  assert.doesNotMatch(comparePage(lib, '?people=su-shi'), /在年表中同屏对比/);
  assert.doesNotMatch(comparePage(lib, ''), /在年表中同屏对比/);
});

test('年表地址解析与写回 compare 名单：去空、去重、保持主人物在先，可原样往返', () => {
  assert.deepEqual(compareIds(' su-shi , wang-an-shi ,, su-shi '), ['su-shi', 'wang-an-shi']);
  assert.deepEqual(compareIds(null), []);
  assert.deepEqual(compareIds(','), []);
  assert.deepEqual(parseTimelineState('?compare=su-shi,wang-an-shi'), { compare: ['su-shi', 'wang-an-shi'] });
  assert.equal('compare' in parseTimelineState('?from=900&to=1300'), false);
  const state = { compare: ['su-shi', 'wang-an-shi', 'sima-guang'], from: 900, to: 1300 };
  const url = new URL(timelinePath(state), 'https://example.org');
  assert.equal(url.searchParams.get('compare'), 'su-shi,wang-an-shi,sima-guang');
  assert.deepEqual(parseTimelineState(url.search), state);
  // 不在对比态时不写 compare，旧地址不会被补上空参数。
  assert.equal(timelinePath({ from: 900, to: 1300 }).includes('compare='), false);
});

test('无专题断代页：概览给出全部人物入口，人物页签列出其余全部人物', async (t) => {
  const detail = compiled().eras.find((era) => era.id === 'liao')!;
  const previousFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = previousFetch;
  });
  const requested: string[] = [];
  globalThis.fetch = async (input) => {
    requested.push(String(input));
    return Response.json(detail);
  };
  const overview = await eraPage('liao', siteLibrary(), '');
  assert.match(
    overview,
    /class="lt-era-more" href="\/eras\/liao\?tab=people" data-site-link>查看辽全部 9 位人物 →<\/a>/,
  );

  const peopleTab = await eraPage('liao', siteLibrary(), '?tab=people');
  assert.match(peopleTab, /更多辽人物/);
  // 六位重点人物加其余三位，全部可点进列传。
  for (const id of ['liao-1', 'liao-2', 'liao-3', 'liao-4', 'liao-5', 'liao-6', 'liao-7', 'liao-8', 'liao-9']) {
    assert.ok(peopleTab.includes(`data-entity-kind="person" data-entity-id="${id}"`), `人物页签应列出 ${id}`);
  }
  assert.deepEqual(requested, ['/data/eras/liao.json', '/data/eras/liao.json']);
});
