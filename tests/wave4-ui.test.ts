import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { renderCollectionDetail } from '../src/site/collection';
import { resolveCollectionView } from '../src/site/collection-views';
import { CONCEPT_CATEGORY_NAMES, conceptPage, conceptsDirectory, renderConceptDetail } from '../src/site/concepts';
import { retrySiteData, type SiteLibrary } from '../src/site/data';
import { homePage } from '../src/site/home';
import { loadSitePage, sitePageTitle, siteSectionFor } from '../src/site/page-loader';
import { pathPage, pathsDirectory, renderPathDetail } from '../src/site/paths';
import { searchPage } from '../src/site/search';
import type {
  Catalog,
  CollectionDetail,
  ConceptDetail,
  ConceptIndex,
  EraSummary,
  PersonDetail,
  ReadingPathDetail,
  ReadingPathIndex,
  WorkIndex,
} from '../src/types';
import { catalog, event, person } from './fixtures';

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

test('制度与概念目录页 (/concepts) 支持搜索精确优先、类别/朝代可用选项筛选与排序', () => {
  assert.deepEqual(CONCEPT_CATEGORY_NAMES, {
    politics: '政治制度',
    economy: '经济赋役',
    selection: '选官科举',
    military: '军事制度',
    thought: '思想学术',
  });

  const conceptIndex = readJson<ConceptIndex>('public/data/concepts.json');
  const eras = readJson<EraSummary[]>('public/data/eras.json');
  const lib: SiteLibrary = {
    catalog: catalog(),
    people: [],
    events: [],
    collections: [],
    eras,
    concepts: conceptIndex.concepts,
    failures: [],
  };

  // 搜索「青苗法」：命中别名「青苗法」的青苗法与役法
  const searchHtml = conceptsDirectory(lib, '?q=青苗法');
  assert.match(searchHtml, /\/concepts\/qingmiao-yifa/);
  assert.match(searchHtml, /经济赋役/);
  assert.match(searchHtml, /宋/);
  assert.doesNotMatch(searchHtml, /\/concepts\/keju-zhi/);

  // 筛选区只渲染有命中的可用选项（当前搜索只命中经济赋役与宋）
  const filtersHtml = searchHtml.match(/<section class="lt-index-filters"[\s\S]*?<\/section>/)?.[0] ?? '';
  assert.match(filtersHtml, /经济赋役/);
  assert.match(filtersHtml, /宋/);
  assert.doesNotMatch(filtersHtml, /选官科举/);
  assert.doesNotMatch(filtersHtml, /军事制度/);

  // 按朝代筛选
  const songOnly = conceptsDirectory(lib, '?dynasty=song');
  assert.match(songOnly, /\/concepts\/qingmiao-yifa/);
  assert.match(songOnly, /\/concepts\/keju-zhi/);
  assert.match(songOnly, /\/concepts\/lixue-xinxue/);
  assert.doesNotMatch(songOnly, /\/concepts\/tuien-ling/);

  // 按类别筛选
  const selectionOnly = conceptsDirectory(lib, '?category=selection');
  assert.match(selectionOnly, /\/concepts\/keju-zhi/);
  assert.doesNotMatch(selectionOnly, /\/concepts\/qingmiao-yifa/);

  // 从实际展示的卡片验证排序；具体概念关联的事件会随内容增补。
  const records = new Map(conceptIndex.concepts.map((concept) => [concept.id, concept]));
  const displayed = (sort: 'name' | 'events') =>
    [...conceptsDirectory(lib, `?sort=${sort}`).matchAll(/<h3><a href="\/concepts\/([^"]+)"/g)].map(([, id]) => {
      const concept = records.get(id);
      assert.ok(concept, `概念卡片应指向目录中的条目：${id}`);
      return concept;
    });
  const names = displayed('name').map((concept) => concept.name);
  assert.ok(names.length > 1);
  assert.deepEqual(
    names,
    [...names].sort((a, b) => a.localeCompare(b, 'zh-CN')),
  );
  const eventCounts = displayed('events').map((concept) => concept.eventCount);
  assert.ok(new Set(eventCounts).size > 1);
  assert.deepEqual(
    eventCounts,
    [...eventCounts].sort((a, b) => b - a),
  );
});

test('制度与概念详情页 (/concepts/:id) 渲染双栏人物对照、跨朝演变、关联事件群像、XSS 转义与兜底重试', async () => {
  const xss = '<script>alert("concept")</script>';
  const eras = readJson<EraSummary[]>('public/data/eras.json');
  const qingmiao = readJson<ConceptDetail>('public/data/concepts/qingmiao-yifa.json');
  const lib: SiteLibrary = {
    catalog: catalog(),
    people: [],
    events: [],
    collections: [],
    eras,
    failures: [],
  };

  const realHtml = renderConceptDetail(qingmiao, lib);
  assert.match(realHtml, /青苗法与役法/);
  assert.match(realHtml, /提出与推行 vs 反对与修正/);
  assert.match(realHtml, /data-entity-kind="person" data-entity-id="wang-anshi"/);
  assert.match(realHtml, /data-entity-kind="person" data-entity-id="sima-guang"/);
  assert.match(realHtml, /href="\/year\/1069"/);
  assert.match(realHtml, /href="\/year\/1086"/);
  assert.match(realHtml, /lt-credibility-badge/);
  assert.match(realHtml, /data-entity-kind="event" data-entity-id="xining-bianfa"/);
  assert.match(realHtml, /href="\/collections\/tang-song-ba-da-jia"/);
  assert.match(realHtml, /宋史/);

  // XSS 转义验证
  const unsafe: ConceptDetail = {
    ...qingmiao,
    name: `制度 ${xss}`,
    aliases: [`别名 ${xss}`],
    summary: `摘要 ${xss}`,
    body: `正文 ${xss}`,
    proponents: [{ id: 'p-pro', role: `推行立场 ${xss}` }],
    opponents: [{ id: 'p-opp', role: `反对立场 ${xss}` }],
    proponentRecords: [person({ id: 'p-pro', display: `推行者 ${xss}`, birth: 1020, birthAccuracy: 'exact' })],
    opponentRecords: [person({ id: 'p-opp', display: `反对者 ${xss}`, birth: 1019, birthAccuracy: 'exact' })],
    evolution: [{ era: `北宋 ${xss}`, year: 1069, yearAccuracy: 'approx', label: `节点 ${xss}`, note: `说明 ${xss}` }],
    eventRecords: [event({ id: 'ev-x', display: `事件 ${xss}`, year: 1069 })],
    collectionRecords: [
      {
        contractVersion: 1,
        id: 'col-x',
        name: `群像 ${xss}`,
        category: 'politics',
        summary: `群像简介 ${xss}`,
        memberCount: 1,
        featuredMembers: [],
      },
    ],
    sources: [{ work: `史籍 ${xss}`, part: `卷一 ${xss}`, note: `注 ${xss}` }],
  };
  const unsafeHtml = renderConceptDetail(unsafe, lib);
  assert.equal(unsafeHtml.includes('<script>'), false);
  assert.ok(unsafeHtml.includes('&lt;script&gt;'));
  assert.match(unsafeHtml, /考证推算/);

  // 失败兜底与 data-retry-concept
  retrySiteData();
  globalThis.fetch = async () => new Response('fail', { status: 503 });
  const errHtml = await conceptPage('retry-concept-id', lib);
  assert.match(errHtml, /lt-state-page/);
  assert.match(errHtml, /data-retry-concept="retry-concept-id"/);
});

test('问题导读切片目录 (/paths) 与详情页 (/paths/:id) 渲染步骤目录、引文与全部 7 种跳转入口', async () => {
  const pathIndex = readJson<ReadingPathIndex>('public/data/paths.json');
  const yifaPath = readJson<ReadingPathDetail>('public/data/paths/yifa-zhizheng.json');
  const lib: SiteLibrary = {
    catalog: catalog(),
    people: [],
    events: [],
    collections: [],
    eras: [],
    paths: pathIndex.paths,
    failures: [],
  };

  const dirHtml = pathsDirectory(lib, '');
  assert.match(dirHtml, /\/paths\/yifa-zhizheng/);
  assert.match(dirHtml, /曾布为什么不肯亲手改掉自己参与制定的役法？/);
  assert.match(dirHtml, /4 步导读/);
  assert.match(dirHtml, /约 4 分钟/);

  const filteredDir = pathsDirectory(lib, '?q=安史之乱&sort=minutes');
  assert.match(filteredDir, /\/paths\/gongyuan-755-shengtang/);
  assert.doesNotMatch(filteredDir, /\/paths\/nangong-sanjie/);

  const realDetailHtml = renderPathDetail(yifaPath, lib);
  assert.match(realDetailHtml, /href="#path-step-1"/);
  assert.match(realDetailHtml, /href="#path-step-4"/);
  assert.match(realDetailHtml, /id="path-step-2"/);
  assert.match(realDetailHtml, /lt-path-step-card/);
  assert.match(realDetailHtml, /<blockquote class="lt-path-quote">/);
  assert.match(realDetailHtml, /《宋史》卷四百七十一·曾布传/);
  assert.match(realDetailHtml, /href="\/year\/1086"/);

  // 全部 7 种 target + XSS 转义
  const xss = '<script>alert("path")</script>';
  const allTargetsPath: ReadingPathDetail = {
    contractVersion: 1,
    id: 'all-targets',
    status: 'published',
    title: `全目标导读 ${xss}`,
    question: `核心问题 ${xss}`,
    summary: `导读摘要 ${xss}`,
    readingMinutes: 5,
    steps: [
      {
        order: 1,
        title: `步一 ${xss}`,
        summary: `解读 ${xss}`,
        quote: `引文 ${xss}`,
        quoteSource: `出处 ${xss}`,
        target: { kind: 'person', id: 'wang-anshi', label: '读人物' },
      },
      {
        order: 2,
        title: '步二',
        summary: '解读二',
        target: { kind: 'event', id: 'xining-bianfa', label: '读事件' },
      },
      {
        order: 3,
        title: '步三',
        summary: '解读三',
        target: { kind: 'year', year: 1069, label: '读年份' },
      },
      {
        order: 4,
        title: '步四',
        summary: '解读四',
        target: { kind: 'place', id: 'kaifeng', label: '读地点' },
      },
      {
        order: 5,
        title: '步五',
        summary: '解读五',
        target: { kind: 'concept', id: 'qingmiao-yifa', label: '读制度' },
      },
      {
        order: 6,
        title: '步六',
        summary: '解读六',
        target: { kind: 'collection', id: 'tang-song-ba-da-jia', label: '读群像' },
      },
      {
        order: 7,
        title: '步七',
        summary: '解读七',
        target: { kind: 'compare', people: ['wang-anshi', 'sima-guang'], label: '去对比' },
      },
    ],
    next: [{ label: `延伸 ${xss}`, href: '/year/1069' }],
    sources: [{ work: `正史 ${xss}` }],
  };

  const allTargetsHtml = renderPathDetail(allTargetsPath, lib);
  assert.match(allTargetsHtml, /href="\/people\/wang-anshi" data-entity-kind="person" data-entity-id="wang-anshi"/);
  assert.match(
    allTargetsHtml,
    /href="\/events\/xining-bianfa" data-entity-kind="event" data-entity-id="xining-bianfa"/,
  );
  assert.match(allTargetsHtml, /href="\/year\/1069"/);
  assert.match(allTargetsHtml, /href="\/places\/kaifeng"/);
  assert.match(allTargetsHtml, /href="\/concepts\/qingmiao-yifa"/);
  assert.match(allTargetsHtml, /href="\/collections\/tang-song-ba-da-jia"/);
  assert.match(allTargetsHtml, /href="\/compare\?people=wang-anshi,sima-guang"/);
  assert.equal(allTargetsHtml.includes('<script>'), false);
  assert.ok(allTargetsHtml.includes('&lt;script&gt;'));

  // 失败兜底与 data-retry-path
  retrySiteData();
  globalThis.fetch = async () => new Response('fail', { status: 503 });
  const errHtml = await pathPage('retry-path-id', lib);
  assert.match(errHtml, /lt-state-page/);
  assert.match(errHtml, /data-retry-path="retry-path-id"/);
});

test('群像 works 视图按成员分组、统计作品数与作者数，并提示未整理作品成员', () => {
  const cat = readJson<Catalog>('public/data/index.json');
  const baDaJia = readJson<CollectionDetail>('public/data/collections/tang-song-ba-da-jia.json');
  const sanCao = readJson<CollectionDetail>('public/data/collections/san-cao.json');
  const lib: SiteLibrary = {
    catalog: cat,
    people: [],
    events: [],
    collections: [],
    eras: [],
    failures: [],
  };

  const baDaJiaPeople = baDaJia.members.map((m) => readJson<PersonDetail>(`public/data/people/${m.id}.json`));
  const baDaJiaHtml = renderCollectionDetail(baDaJia, lib, resolveCollectionView(baDaJia, '?tab=works'), {
    people: baDaJiaPeople,
    failedIds: [],
  });
  assert.match(baDaJiaHtml, /已收录 <strong>8<\/strong> \/ 8 位成员/);
  assert.match(baDaJiaHtml, /王安石/);
  assert.match(baDaJiaHtml, /上仁宗皇帝言事书/);
  assert.match(baDaJiaHtml, /三经新义/);
  assert.match(baDaJiaHtml, /查看出处/);
  assert.equal((baDaJiaHtml.match(/class="lt-collection-work-group"/g) ?? []).length, 8);

  const sanCaoPeople = sanCao.members.map((m) => readJson<PersonDetail>(`public/data/people/${m.id}.json`));
  const sanCaoHtml = renderCollectionDetail(sanCao, lib, resolveCollectionView(sanCao, '?tab=works'), {
    people: sanCaoPeople,
    failedIds: [],
  });
  assert.match(sanCaoHtml, /已收录 <strong>3<\/strong> \/ 3 位成员/);
  assert.match(sanCaoHtml, /接要/);
  assert.match(sanCaoHtml, /典论/);
  assert.match(sanCaoHtml, /陈思王曹植集/);
  assert.equal((sanCaoHtml.match(/class="lt-collection-work-group"/g) ?? []).length, 3);

  // 部分成员尚无作品记录时：仅对有作品成员渲染 work-group，并在提示区列出未整理成员
  const partialPeople = sanCaoPeople.map((p) => (p.id === 'cao-zhi' ? { ...p, works: undefined } : p));
  const partialHtml = renderCollectionDetail(sanCao, lib, resolveCollectionView(sanCao, '?tab=works'), {
    people: partialPeople,
    failedIds: [],
  });
  assert.match(partialHtml, /已收录 <strong>2<\/strong> \/ 3 位成员/);
  assert.equal((partialHtml.match(/class="lt-collection-work-group"/g) ?? []).length, 2);
  assert.match(partialHtml, /尚未整理作品条目/);
  assert.match(partialHtml, /data-entity-id="cao-zhi"/);
});

test('全站检索支持制度与作品检索、直达面板与群像作品入口', () => {
  const cat = readJson<Catalog>('public/data/index.json');
  const conceptIndex = readJson<ConceptIndex>('public/data/concepts.json');
  const workIndex = readJson<WorkIndex>('public/data/works.json');
  const collections = readJson<SiteLibrary['collections']>('public/data/collections.json');
  const lib: SiteLibrary = {
    catalog: cat,
    people: [],
    events: [],
    collections,
    eras: [],
    concepts: conceptIndex.concepts,
    works: workIndex.works,
    failures: [],
  };

  // 搜索「青苗法」：命中制度直达面板与制度结果组
  const conceptHtml = searchPage('青苗法', 'all', lib);
  assert.match(conceptHtml, /lt-search-concept-jump/);
  assert.match(conceptHtml, /href="\/concepts\/qingmiao-yifa"/);
  assert.match(conceptHtml, /<h2>制度与概念 <span>/);
  assert.match(conceptHtml, /type=concept/);
  assert.match(conceptHtml, /type=work/);
  assert.match(conceptHtml, /输入人名、事件、地名或年份/);

  // 搜索「前赤壁赋」：命中作品结果组、作者列传链接与唐宋八大家作品导读入口
  const workHtml = searchPage('前赤壁赋', 'all', lib);
  assert.match(workHtml, /<h2>作品 <span>/);
  assert.match(workHtml, /前赤壁赋/);
  assert.match(workHtml, /data-entity-kind="person" data-entity-id="su-shi"/);
  assert.match(workHtml, /href="\/collections\/tang-song-ba-da-jia\?tab=works"/);
  assert.match(workHtml, /唐宋八大家 · 作品导读/);

  const workTabHtml = searchPage('典论', 'work', lib);
  assert.match(workTabHtml, /data-entity-id="cao-pi"/);
  assert.match(workTabHtml, /href="\/collections\/san-cao\?tab=works"/);
});

test('首页渲染 homePaths 问题切片并保留零多余请求不变量及新路由元数据', async () => {
  const cat = readJson<Catalog>('public/data/index.json');
  const conceptIndex = readJson<ConceptIndex>('public/data/concepts.json');
  const pathIndex = readJson<ReadingPathIndex>('public/data/paths.json');

  const libWithPaths: SiteLibrary = {
    catalog: cat,
    people: [],
    events: [],
    collections: [],
    eras: [],
    failures: [],
  };
  const homeHtml = homePage(libWithPaths, []);
  assert.match(homeHtml, /class="lt-home-paths"/);
  assert.match(homeHtml, /问题切片导读/);
  assert.match(homeHtml, /href="\/paths\/yifa-zhizheng"/);
  assert.match(homeHtml, /href="\/concepts" data-site-link/);
  assert.match(homeHtml, /href="\/paths" data-site-link/);

  // 测试夹具 homePaths 为空时不渲染空板块
  const emptyPathsHome = homePage(
    {
      ...libWithPaths,
      catalog: catalog({ editorial: { dynasties: [], collections: [], events: [] } }),
    },
    [],
  );
  assert.doesNotMatch(emptyPathsHome, /class="lt-home-paths"/);

  // 路由数据包不变量：首页仅加载 catalog/collections/eras
  retrySiteData();
  const requests: string[] = [];
  globalThis.fetch = async (input) => {
    const url = String(input);
    requests.push(url);
    const map: Record<string, unknown> = {
      '/data/index.json': cat,
      '/data/collections.json': [],
      '/data/eras.json': [],
      '/data/concepts.json': conceptIndex,
      '/data/paths.json': pathIndex,
    };
    const payload = map[url];
    if (payload === undefined) return new Response('missing', { status: 404 });
    return new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  await loadSitePage('/', '');
  assert.deepEqual(requests.sort(), ['/data/collections.json', '/data/eras.json', '/data/index.json']);

  retrySiteData();
  requests.length = 0;
  const conceptsResult = await loadSitePage('/concepts', '');
  assert.deepEqual(requests.sort(), ['/data/concepts.json', '/data/index.json']);
  assert.equal(conceptsResult.section, 'concepts');
  assert.equal(siteSectionFor('/concepts/qingmiao-yifa'), 'concepts');
  assert.equal(sitePageTitle('/concepts', '制度与概念'), '制度与概念 · 中国历史制度脉络 · 兰台');

  retrySiteData();
  requests.length = 0;
  const pathsResult = await loadSitePage('/paths', '');
  assert.deepEqual(requests.sort(), ['/data/index.json', '/data/paths.json']);
  assert.equal(pathsResult.section, 'paths');
  assert.equal(siteSectionFor('/paths/yifa-zhizheng'), 'paths');
  assert.equal(sitePageTitle('/paths', '问题切片'), '问题切片 · 专题导读路径 · 兰台');
});
