import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { compileAll, compileEvent, compileReignTitles, compileRelationsGraph } from '../pipeline/compile';
import { formatEventMarkdown, parseEventMarkdown } from '../pipeline/event-md';
import { lintReignTitles, lintRegistryEvent } from '../pipeline/lint';
import { loadPipeline } from '../pipeline/load';
import type { PipelineData, RegistryEvent, RegistryPerson, TopicDraft } from '../pipeline/types';
import { validateReignTitleIndex, validateRelationGraphIndex } from '../src/contract';
import { loadReignTitles, loadRelationsGraph } from '../src/loader';
import { loadSiteLibrary, retrySiteData, SITE_DATA_ALL, type SiteLibrary } from '../src/site/data';
import {
  ageInYear,
  buildComparison,
  buildYearSnapshot,
  formatChineseNumber,
  formatReignYear,
  MAX_COMPARE_PEOPLE,
  parseChineseNumber,
  parseTimeQuery,
  shiftYear,
  yearSpan,
} from '../src/site/synchronicity';
import {
  CONTRACT_VERSION,
  type Catalog,
  type EventLineView,
  type ReignTitleIndex,
  type RelationGraphIndex,
  type SearchRecord,
} from '../src/types';

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

const source = { work: '史记', part: '本纪', kind: 'classic' as const };

function makeEvent(overrides: Partial<RegistryEvent> = {}): RegistryEvent {
  return {
    id: 'event-a',
    status: 'published',
    name: '事件甲',
    type: 'political',
    catalogs: ['history'],
    importance: 2,
    year: 755,
    yearAccuracy: 'exact',
    polity: ['tang'],
    sources: [source],
    ...overrides,
  };
}

function makePerson(overrides: Partial<RegistryPerson> = {}): RegistryPerson {
  return {
    id: 'person-a',
    name: '人物甲',
    display: '人物甲',
    birth: 700,
    birthAccuracy: 'exact',
    death: 760,
    deathAccuracy: 'exact',
    profile: 'brief',
    polity: ['tang'],
    sources: [source],
    ...overrides,
  };
}

function makePipelineData(overrides: Partial<PipelineData> = {}): PipelineData {
  return {
    order: [],
    regions: [{ id: 'cn', name: '中国' }],
    eras: [{ id: 'tang', name: '唐' }],
    themes: [{ id: 'dynasty', name: '王朝' }],
    categories: [{ id: 'monarch', name: '帝王', rank: 100 }],
    polities: [{ id: 'tang', name: '唐' }],
    dynasties: [{ id: 'tang', name: '唐', from: 618, to: 907 }],
    reignTitles: [],
    dynastyProfiles: new Map(),
    dynastyProfilePaths: new Map(),
    homeEditorial: { dynasties: [], collections: [], events: [] },
    collectionCategories: [],
    people: new Map(),
    personPaths: new Map(),
    events: new Map(),
    eventPaths: new Map(),
    collections: new Map(),
    collectionPaths: new Map(),
    draftCollections: new Map(),
    draftCollectionPaths: new Map(),
    topics: [],
    candidates: new Map(),
    ...overrides,
  };
}

test('跨公元前后历法计算跳过 0 年，并拒绝公元 0 年输入', () => {
  assert.equal(shiftYear(-1, 1), 1);
  assert.equal(shiftYear(1, -1), -1);
  assert.equal(shiftYear(-2, 3), 2);
  assert.equal(shiftYear(2, -3), -2);
  assert.equal(shiftYear(-140, 140), 1);
  assert.equal(shiftYear(1, -140), -140);

  assert.equal(yearSpan(-1, 1), 1);
  assert.equal(yearSpan(1, -1), -1);
  assert.equal(yearSpan(-5, 25), 29);
  assert.equal(yearSpan(-256, -195), 61);
  assert.equal(shiftYear(-5, yearSpan(-5, 25)), 25);

  assert.deepEqual(ageInYear(-5, 25), {
    actual: 29,
    sui: 30,
    accuracy: 'exact',
    label: '29 岁（虚岁 30）',
  });
  assert.deepEqual(ageInYear(701, 755), {
    actual: 54,
    sui: 55,
    accuracy: 'exact',
    label: '54 岁（虚岁 55）',
  });
  assert.equal(ageInYear(712, 755, 'approx').label, '约 43 岁（虚岁 44）');
  assert.equal(ageInYear(712, 755, 'disputed').label, '43 岁（虚岁 44，生年异说）');

  assert.throws(() => shiftYear(0, 1), /公元 0 年/);
  assert.throws(() => yearSpan(0, 10), /公元 0 年/);
  assert.throws(() => ageInYear(0, 10), /公元 0 年/);
  assert.throws(() => ageInYear(-5, 0), /公元 0 年/);
});

test('中文/阿拉伯数字解析与自然意图时间解析（含公元前后、0年拒绝、年号与同名歧义）', () => {
  assert.equal(parseChineseNumber('元'), 1);
  assert.equal(parseChineseNumber('十七'), 17);
  assert.equal(parseChineseNumber('六十一'), 61);
  assert.equal(parseChineseNumber('廿四'), 24);
  assert.equal(parseChineseNumber('一百'), 100);
  assert.equal(parseChineseNumber('一百零五'), 105);
  assert.equal(parseChineseNumber('一百一十'), 110);
  assert.equal(parseChineseNumber('一百二十三'), 123);
  assert.equal(parseChineseNumber('0'), undefined);
  assert.equal(parseChineseNumber('零'), undefined);

  const reignIndex = readJson<ReignTitleIndex>('public/data/reign-titles.json');
  const titles = reignIndex.reignTitles;

  // 公元纪年格式
  assert.deepEqual(
    parseTimeQuery('755', titles).map((m) => m.year),
    [755],
  );
  assert.deepEqual(
    parseTimeQuery('755年', titles).map((m) => m.year),
    [755],
  );
  assert.deepEqual(
    parseTimeQuery('公元755年', titles).map((m) => m.year),
    [755],
  );
  assert.deepEqual(
    parseTimeQuery('前221', titles).map((m) => m.year),
    [-221],
  );
  assert.deepEqual(
    parseTimeQuery('前 221 年', titles).map((m) => m.year),
    [-221],
  );
  assert.deepEqual(
    parseTimeQuery('公元前202', titles).map((m) => m.year),
    [-202],
  );
  assert.deepEqual(
    parseTimeQuery('-202', titles).map((m) => m.year),
    [-202],
  );

  // 明确拒绝 0 年
  for (const zero of ['0', '0年', '公元0年', '公元前0年', '-0']) {
    assert.deepEqual(parseTimeQuery(zero, titles), [], `应拒绝 ${zero}`);
  }

  // 年号 + 中文/阿拉伯年数
  assert.equal(parseTimeQuery('建元元年', titles)[0]?.year, -140);
  assert.equal(parseTimeQuery('太初元年', titles)[0]?.year, -104);
  assert.equal(parseTimeQuery('始建国元年', titles)[0]?.year, 9);
  assert.equal(parseTimeQuery('延康元年', titles)[0]?.year, 220);
  assert.equal(parseTimeQuery('贞观十七年', titles)[0]?.year, 643);
  assert.equal(parseTimeQuery('贞观17年', titles)[0]?.year, 643);
  assert.equal(parseTimeQuery('天宝十四载', titles)[0]?.year, 755);
  assert.equal(parseTimeQuery('元祐元年', titles)[0]?.year, 1086);
  assert.equal(parseTimeQuery('康熙六十一年', titles)[0]?.year, 1722);
  assert.equal(parseTimeQuery('宣统三年', titles)[0]?.year, 1911);

  // 较长年号优先于前缀年号
  const zhongyuan = parseTimeQuery('建武中元元年', titles);
  assert.equal(zhongyuan.length, 1);
  assert.equal(zhongyuan[0]?.year, 56);

  // 超出年号起止范围拒绝
  assert.deepEqual(parseTimeQuery('贞观三十年', titles), []);
  assert.deepEqual(parseTimeQuery('宣统四年', titles), []);

  // 同名年号歧义：至元（1264-1294 与 1335-1340）、建武（25-56、317-318、494-498）
  const zhiyuan3 = parseTimeQuery('至元三年', titles);
  assert.deepEqual(
    zhiyuan3.map((m) => m.year),
    [1266, 1337],
  );
  const zhiyuan20 = parseTimeQuery('至元二十年', titles);
  assert.deepEqual(
    zhiyuan20.map((m) => m.year),
    [1283],
  );
  const jianwu2 = parseTimeQuery('建武二年', titles);
  assert.deepEqual(
    jianwu2.map((m) => m.year),
    [26, 318, 495],
  );
});

test('buildYearSnapshot 生成「那一年」政权年号、当发生/持续中事件、在世人物与导航年份', () => {
  const catalog = readJson<Catalog>('public/data/index.json');
  const people = readJson<SearchRecord[]>('public/data/people.json');
  const history = readJson<EventLineView>('public/data/history.json');
  const military = readJson<EventLineView>('public/data/military.json');
  const reignTitles = readJson<ReignTitleIndex>('public/data/reign-titles.json').reignTitles;

  const library: SiteLibrary = {
    catalog,
    people,
    events: [history, military],
    collections: [],
    eras: [],
    reignTitles,
    failures: [],
  };

  const snap755 = buildYearSnapshot(755, library);
  assert.equal(snap755.year, 755);
  assert.equal(snap755.prevYear, 754);
  assert.equal(snap755.nextYear, 756);
  assert.ok(snap755.prevEventYear !== undefined && snap755.prevEventYear < 755);
  assert.ok(snap755.nextEventYear !== undefined && snap755.nextEventYear > 755);
  assert.ok(snap755.reigns.some((r) => r.id === 'tang-tianbao' && r.reignYear === 14));
  assert.ok(snap755.started.some((e) => e.id === 'anshi-zhiluan'));
  const duFu = snap755.livingPeople.find((p) => p.person.id === 'du-fu');
  const liBai = snap755.livingPeople.find((p) => p.person.id === 'li-bai');
  assert.equal(duFu?.actualAge, 47);
  assert.equal(duFu?.suiAge, 48);
  assert.equal(duFu?.ageAccuracy, 'approx');
  assert.equal(liBai?.actualAge, 54);
  assert.ok(snap755.categoryStats.length > 0);
  // 人物应去重，不能因跨专题重复出现
  assert.equal(new Set(snap755.livingPeople.map((p) => p.person.id)).size, snap755.livingPeople.length);

  // ongoing 事件判定（757 年时安史之乱 755—763 属于 ongoing，不在 started）
  const snap757 = buildYearSnapshot(757, library);
  assert.ok(snap757.ongoing.some((e) => e.id === 'anshi-zhiluan'));
  assert.equal(
    snap757.started.some((e) => e.id === 'anshi-zhiluan'),
    false,
  );

  // 跨公元前后导航
  const snap1 = buildYearSnapshot(1, library);
  assert.equal(snap1.prevYear, -1);
  assert.equal(snap1.nextYear, 2);
  const snapBc1 = buildYearSnapshot(-1, library);
  assert.equal(snapBc1.prevYear, -2);
  assert.equal(snapBc1.nextYear, 1);

  assert.throws(() => buildYearSnapshot(0, library), /公元 0 年/);
});

test('buildComparison 覆盖去重上限、重叠区间、同龄对照、共同事件分区与 BFS 最短路径', () => {
  const catalog = readJson<Catalog>('public/data/index.json');
  const people = readJson<SearchRecord[]>('public/data/people.json');
  const history = readJson<EventLineView>('public/data/history.json');
  const military = readJson<EventLineView>('public/data/military.json');
  const relationsGraph = readJson<RelationGraphIndex>('public/data/relations-graph.json').edges;

  const realLib: SiteLibrary = {
    catalog,
    people,
    events: [history, military],
    collections: [],
    eras: [],
    relationsGraph,
    failures: [],
  };

  // 真实人物对比：苏轼 vs 王安石 vs 司马光
  const cmp = buildComparison(['su-shi', 'wang-anshi', 'sima-guang', 'su-shi'], realLib);
  assert.deepEqual(cmp.personIds, ['su-shi', 'wang-anshi', 'sima-guang']);
  assert.deepEqual(cmp.missingIds, []);
  assert.deepEqual(cmp.commonOverlap, {
    from: 1037,
    to: 1086,
    span: 49,
    inclusiveYears: 50,
  });
  assert.equal(cmp.pairwiseOverlaps.length, 3);
  assert.deepEqual(
    cmp.milestones.map((m) => m.age),
    [20, 30, 40, 50, 60],
  );
  // 共同参与事件与共同在世事件严格互斥
  const participatedSet = new Set(cmp.sharedParticipatedEvents.map((item) => item.event.id));
  assert.equal(
    cmp.sharedLifetimeEvents.some((e) => participatedSet.has(e.id)),
    false,
  );
  assert.ok(cmp.sharedLifetimeEvents.length > 0 || cmp.sharedParticipatedEvents.length > 0);
  // 至少苏轼-王安石或王安石-司马光之间存在关系路径
  assert.ok(cmp.relationPaths.some((path) => path.connected && path.hops !== null && path.hops <= 4));

  // 去重后最多 8 人
  const tenIds = [...new Set(people.filter((p) => p.kind !== 'event').map((p) => p.id))].slice(0, 10);
  const capped = buildComparison(tenIds, realLib);
  assert.equal(capped.personIds.length, MAX_COMPARE_PEOPLE);

  // 合成网络测试：1跳有向边反向连通、4跳与5跳截断、无连通、跨0年重叠与共同参与事件
  const synthPeople: SearchRecord[] = [
    {
      id: 'p1',
      name: '甲',
      display: '甲',
      birth: -5,
      death: 25,
      birthAccuracy: 'exact',
      deathAccuracy: 'exact',
      topicId: 't',
      topicTitle: 'T',
    },
    {
      id: 'p2',
      name: '乙',
      display: '乙',
      birth: -1,
      death: 30,
      birthAccuracy: 'exact',
      deathAccuracy: 'exact',
      topicId: 't',
      topicTitle: 'T',
    },
    {
      id: 'p3',
      name: '丙',
      display: '丙',
      birth: 100,
      death: 150,
      birthAccuracy: 'exact',
      deathAccuracy: 'exact',
      topicId: 't',
      topicTitle: 'T',
    },
    {
      id: 'p4',
      name: '丁',
      display: '丁',
      birth: 100,
      death: 150,
      birthAccuracy: 'exact',
      deathAccuracy: 'exact',
      topicId: 't',
      topicTitle: 'T',
    },
    {
      id: 'p5',
      name: '戊',
      display: '戊',
      birth: 100,
      death: 150,
      birthAccuracy: 'exact',
      deathAccuracy: 'exact',
      topicId: 't',
      topicTitle: 'T',
    },
    {
      id: 'p6',
      name: '己',
      display: '己',
      birth: 100,
      death: 150,
      birthAccuracy: 'exact',
      deathAccuracy: 'exact',
      topicId: 't',
      topicTitle: 'T',
    },
    {
      id: 'iso',
      name: '孤立',
      display: '孤立',
      birth: 100,
      death: 150,
      birthAccuracy: 'exact',
      deathAccuracy: 'exact',
      topicId: 't',
      topicTitle: 'T',
    },
  ];
  const synthEvents: EventLineView = {
    contractVersion: CONTRACT_VERSION,
    id: 'history',
    title: '历史事件',
    range: [-2070, 1949],
    segments: [],
    dynasties: [],
    events: [
      {
        id: 'shared-ev',
        name: '共历事件',
        display: '共历事件',
        kind: 'point',
        type: 'political',
        importance: 3,
        year: 10,
        yearAccuracy: 'exact',
        people: ['p1', 'p2'],
        sources: [source],
      },
      {
        id: 'life-ev',
        name: '同时代事件',
        display: '同时代事件',
        kind: 'point',
        type: 'cultural',
        importance: 2,
        year: 15,
        yearAccuracy: 'exact',
        sources: [source],
      },
    ],
  };
  const synthGraph: RelationGraphIndex['edges'] = [
    { source: 'p2', target: 'p1', type: 'mentor', directed: true, note: 'p2 授业 p1' },
    { source: 'p2', target: 'p3', type: 'peer', directed: false },
    { source: 'p3', target: 'p4', type: 'peer', directed: false },
    { source: 'p4', target: 'p5', type: 'peer', directed: false },
    { source: 'p5', target: 'p6', type: 'peer', directed: false },
  ];
  const synthLib: SiteLibrary = {
    people: synthPeople,
    events: [synthEvents],
    collections: [],
    eras: [],
    relationsGraph: synthGraph,
    failures: [],
  };

  const crossZero = buildComparison(['p1', 'p2'], synthLib);
  assert.deepEqual(crossZero.commonOverlap, { from: -1, to: 25, span: 25, inclusiveYears: 26 });
  assert.deepEqual(
    crossZero.sharedParticipatedEvents.map((x) => x.event.id),
    ['shared-ev'],
  );
  assert.deepEqual(
    crossZero.sharedLifetimeEvents.map((e) => e.id),
    ['life-ev'],
  );
  // p1 -> p2 反向命中 1 跳
  assert.equal(crossZero.relationPaths[0]?.connected, true);
  assert.equal(crossZero.relationPaths[0]?.hops, 1);

  // p1 -> p5 为 4 跳（可连通），p1 -> p6 为 5 跳（超过 4 跳截断），p1 -> iso 无连通
  const hopsCmp = buildComparison(['p1', 'p5', 'p6', 'iso'], synthLib);
  const path15 = hopsCmp.relationPaths.find((r) => r.fromId === 'p1' && r.toId === 'p5')!;
  const path16 = hopsCmp.relationPaths.find((r) => r.fromId === 'p1' && r.toId === 'p6')!;
  const path1Iso = hopsCmp.relationPaths.find((r) => r.fromId === 'p1' && r.toId === 'iso')!;
  assert.equal(path15.connected, true);
  assert.equal(path15.hops, 4);
  assert.equal(path16.connected, false);
  assert.equal(path16.hops, null);
  assert.equal(path16.reason, 'exceeds-max-hops');
  assert.equal(path1Iso.connected, false);
  assert.equal(path1Iso.reason, 'no-path');

  // 无关系图时明确标记 no-graph
  const noGraphCmp = buildComparison(['p1', 'p2'], { ...synthLib, relationsGraph: undefined });
  assert.equal(noGraphCmp.relationPaths[0]?.connected, false);
  assert.equal(noGraphCmp.relationPaths[0]?.reason, 'no-graph');
});

test('reign-titles 与 relations-graph 编译产物、契约校验与按需加载', async () => {
  const reignIndex = readJson<ReignTitleIndex>('public/data/reign-titles.json');
  assert.deepEqual(validateReignTitleIndex(reignIndex), []);
  assert.ok(reignIndex.reignTitles.length >= 100);

  const requiredNames = [
    '建元',
    '太初',
    '始建国',
    '建武',
    '永平',
    '延康',
    '黄初',
    '章武',
    '黄武',
    '太康',
    '永嘉',
    '元嘉',
    '太和',
    '开皇',
    '大业',
    '武德',
    '贞观',
    '永徽',
    '天授',
    '开元',
    '天宝',
    '元和',
    '大中',
    '天复',
    '开宝',
    '雍熙',
    '景德',
    '庆历',
    '熙宁',
    '元丰',
    '元祐',
    '绍圣',
    '政和',
    '宣和',
    '建炎',
    '绍兴',
    '淳熙',
    '咸淳',
    '德祐',
    '至元',
    '大德',
    '至正',
    '洪武',
    '永乐',
    '宣德',
    '正统',
    '成化',
    '弘治',
    '正德',
    '嘉靖',
    '隆庆',
    '万历',
    '崇祯',
    '天命',
    '天聪',
    '崇德',
    '顺治',
    '康熙',
    '雍正',
    '乾隆',
    '嘉庆',
    '道光',
    '咸丰',
    '同治',
    '光绪',
    '宣统',
  ];
  const presentNames = new Set(reignIndex.reignTitles.map((r) => r.name));
  for (const name of requiredNames) {
    assert.ok(presentNames.has(name), `reign-titles.json 应覆盖年号 ${name}`);
  }

  const graphIndex = readJson<RelationGraphIndex>('public/data/relations-graph.json');
  assert.deepEqual(validateRelationGraphIndex(graphIndex), []);
  assert.ok(graphIndex.edges.length > 0);
  assert.equal(
    graphIndex.edges.some((e) => e.source === e.target),
    false,
  );

  // 负例契约校验
  assert.ok(
    validateReignTitleIndex({
      contractVersion: CONTRACT_VERSION,
      reignTitles: [{ id: 'bad', name: '零', polity: 'han', rulerName: '无', from: 0, to: 1 }],
    }).length > 0,
  );
  assert.ok(
    validateRelationGraphIndex({
      contractVersion: CONTRACT_VERSION,
      edges: [{ source: 'a', target: 'a', type: 'peer', directed: false }],
    }).length > 0,
  );

  // 编译函数与 pipeline lint 校验
  const data = loadPipeline('pipeline');
  assert.deepEqual(lintReignTitles(data), []);
  assert.deepEqual(validateReignTitleIndex(compileReignTitles(data)), []);
  assert.deepEqual(validateRelationGraphIndex(compileRelationsGraph(data)), []);

  // lintReignTitles 负例
  const badPipeline = makePipelineData({
    people: new Map([['li-shimin', makePerson({ id: 'li-shimin' })]]),
    reignTitles: [
      { id: 'dup', name: '甲', polity: 'tang', rulerName: '唐太宗', rulerId: 'li-shimin', from: 627, to: 649 },
      { id: 'dup', name: '乙', polity: 'ghost', rulerName: '无名', rulerId: 'missing', from: 0, to: -1 },
    ],
  });
  const rtErrors = lintReignTitles(badPipeline)
    .map((m) => m.message)
    .join('\n');
  assert.match(rtErrors, /id 重复/);
  assert.match(rtErrors, /from 不能为公元 0 年/);
  assert.match(rtErrors, /from 晚于 to/);
  assert.match(rtErrors, /polity ghost 不在词表中/);
  assert.match(rtErrors, /rulerId missing 不在人物库中/);

  // 「载」从年号内的某一年开始，不能早于元年，也不能晚于末年。
  const zaiPipeline = makePipelineData({
    people: new Map([['li-long-ji', makePerson({ id: 'li-long-ji' })]]),
    reignTitles: [
      {
        id: 'tang-tianbao',
        name: '天宝',
        polity: 'tang',
        rulerName: '唐玄宗',
        rulerId: 'li-long-ji',
        from: 742,
        to: 756,
        zaiFrom: 3,
      },
      { id: 'late', name: '甲', polity: 'tang', rulerName: '无', from: 742, to: 756, zaiFrom: 30 },
    ],
  });
  const zaiErrors = lintReignTitles(zaiPipeline)
    .map((m) => m.message)
    .join('\n');
  assert.match(zaiErrors, /late 的 zaiFrom 30 应是 1 到 15 之间/);
  assert.deepEqual(
    lintReignTitles({ ...zaiPipeline, reignTitles: zaiPipeline.reignTitles?.slice(0, 1) }).filter((m) =>
      m.message.includes('zaiFrom'),
    ),
    [],
  );
  assert.match(
    validateReignTitleIndex({
      contractVersion: CONTRACT_VERSION,
      reignTitles: [{ id: 'bad', name: '乙', polity: 'tang', rulerName: '无', from: 742, to: 756, zaiFrom: 0 }],
    }).join('\n'),
    /zaiFrom 无效/,
  );

  // compileAll 同时产出 reignTitles 与 relationsGraph
  const topic: TopicDraft = {
    meta: { id: 'tang', title: '唐', subtitle: '唐代', range: [618, 907] },
    catalog: { region: 'cn', eras: ['tang'], themes: ['dynasty'] },
    lanes: [{ id: 'monarch', name: '帝王', color: '#000' }],
    people: [
      { id: 'a', lane: 'monarch' },
      { id: 'b', lane: 'monarch' },
    ],
    relationTypes: [{ id: 'peer', name: '同僚', color: '#888', dash: null, directed: false }],
    relations: [{ source: 'a', target: 'b', type: 'peer', note: '共事' }],
    events: [],
    views: [{ id: 'all', name: '全览', from: 618, to: 907, focus: 'a', brief: '总览' }],
  };
  const compiled = compileAll(
    makePipelineData({
      order: ['tang'],
      people: new Map([
        ['a', makePerson({ id: 'a' })],
        ['b', makePerson({ id: 'b' })],
      ]),
      reignTitles: [
        { id: 'tang-zhenguan', name: '贞观', polity: 'tang', rulerName: '唐太宗', rulerId: 'a', from: 627, to: 649 },
      ],
      topics: [topic],
      candidates: new Map([['tang', []]]),
    }),
  );
  assert.equal(compiled.reignTitles.reignTitles.length, 1);
  assert.equal(compiled.relationsGraph.edges.length, 1);

  // loader 与按需加载（默认 SITE_DATA_ALL 不请求 reign-titles / relations-graph）
  const originalFetch = globalThis.fetch;
  try {
    const requested: string[] = [];
    globalThis.fetch = async (input) => {
      const url = String(input);
      requested.push(url);
      if (url.endsWith('/data/reign-titles.json')) {
        return new Response(JSON.stringify(reignIndex), { headers: { 'Content-Type': 'application/json' } });
      }
      if (url.endsWith('/data/relations-graph.json')) {
        return new Response(JSON.stringify(graphIndex), { headers: { 'Content-Type': 'application/json' } });
      }
      if (url.endsWith('/data/index.json')) {
        return new Response(readFileSync('public/data/index.json', 'utf8'), {
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify([]), { headers: { 'Content-Type': 'application/json' } });
    };

    assert.equal((await loadReignTitles('/data/reign-titles.json')).length, reignIndex.reignTitles.length);
    assert.equal((await loadRelationsGraph('/data/relations-graph.json')).length, graphIndex.edges.length);

    requested.length = 0;
    retrySiteData();
    assert.equal(SITE_DATA_ALL.includes('reignTitles'), false);
    assert.equal(SITE_DATA_ALL.includes('relationsGraph'), false);
    const defaultLib = await loadSiteLibrary(['catalog']);
    assert.equal(defaultLib.reignTitles, undefined);
    assert.equal(defaultLib.relationsGraph, undefined);
    assert.deepEqual(requested, ['/data/index.json']);

    requested.length = 0;
    retrySiteData();
    const wave2Lib = await loadSiteLibrary(['reignTitles', 'relationsGraph']);
    assert.equal(wave2Lib.reignTitles?.length, reignIndex.reignTitles.length);
    assert.equal(wave2Lib.relationsGraph?.length, graphIndex.edges.length);
    assert.deepEqual(requested.sort(), ['/data/reign-titles.json', '/data/relations-graph.json']);
  } finally {
    globalThis.fetch = originalFetch;
    retrySiteData();
  }
});

test('事件 causes / consequences 向后兼容往返与引用校验', () => {
  const cause = makeEvent({ id: 'cause-event', year: 750 });
  const effect = makeEvent({ id: 'effect-event', year: 760 });
  const target = makeEvent({
    id: 'target-event',
    year: 755,
    causes: ['cause-event'],
    consequences: ['effect-event'],
  });

  const md = formatEventMarkdown(target);
  const parsed = parseEventMarkdown(md, 'content/events/target-event.md');
  assert.deepEqual(parsed.messages, []);
  assert.deepEqual(parsed.event?.causes, ['cause-event']);
  assert.deepEqual(parsed.event?.consequences, ['effect-event']);

  const compiled = compileEvent(target, []);
  assert.deepEqual(compiled.causes, ['cause-event']);
  assert.deepEqual(compiled.consequences, ['effect-event']);

  // 无 causes/consequences 的旧事件完全向后兼容
  const legacy = compileEvent(cause, []);
  assert.equal(legacy.causes, undefined);
  assert.equal(legacy.consequences, undefined);

  const eventMap = new Map([
    [cause.id, cause],
    [effect.id, effect],
    [target.id, target],
  ]);
  const baseCtx = {
    polityIds: new Set(['tang']),
    people: new Set<string>(),
    events: eventMap,
    publishedEventIds: new Set([cause.id, effect.id, target.id]),
  };
  assert.deepEqual(
    lintRegistryEvent(target, baseCtx).filter((m) => m.level === 'error'),
    [],
  );

  const badEvent = makeEvent({
    id: 'target-event',
    causes: ['target-event', 'ghost-event', 'ghost-event'],
    consequences: ['draft-event'],
  });
  const badCtx = {
    ...baseCtx,
    events: new Map([...eventMap, ['draft-event', makeEvent({ id: 'draft-event', status: 'draft' })]]),
  };
  const errors = lintRegistryEvent(badEvent, badCtx)
    .filter((m) => m.level === 'error')
    .map((m) => m.message)
    .join('\n');
  assert.match(errors, /causes 不能引用自身/);
  assert.match(errors, /causes 不能有重复引用/);
  assert.match(errors, /causes 引用的事件不存在或未发布：ghost-event/);
  assert.match(errors, /consequences 引用的事件不存在或未发布：draft-event/);
});

test('年号纪年写成汉字：天宝三载起、至德称「载」，其余称「年」', () => {
  for (const [value, text] of [
    [1, '元'],
    [2, '二'],
    [10, '十'],
    [14, '十四'],
    [20, '二十'],
    [21, '二十一'],
    [61, '六十一'],
  ] as const) {
    assert.equal(formatChineseNumber(value), text);
  }

  // 舊唐書卷九「天寶三載…三載正月…改年為載」；通鑑卷二百二十乾元元年「復以載為年」。
  const titles = readJson<ReignTitleIndex>('public/data/reign-titles.json').reignTitles;
  const byId = (id: string) => titles.find((title) => title.id === id)!;
  assert.equal(formatReignYear(byId('tang-tianbao'), 1), '天宝元年');
  assert.equal(formatReignYear(byId('tang-tianbao'), 2), '天宝二年');
  assert.equal(formatReignYear(byId('tang-tianbao'), 3), '天宝三载');
  assert.equal(formatReignYear(byId('tang-tianbao'), 14), '天宝十四载');
  assert.equal(formatReignYear(byId('tang-zhide'), 1), '至德元载');
  assert.equal(formatReignYear(byId('tang-zhide'), 2), '至德二载');
  assert.equal(formatReignYear(byId('tang-qianyuan'), 1), '乾元元年');
  assert.equal(
    formatReignYear(
      titles.find((title) => title.name === '贞观')!,
      17,
    ),
    '贞观十七年',
  );
  // 没标 zaiFrom 的年号一律称「年」，哪怕年数很大。
  assert.equal(formatReignYear({ name: '开元' }, 15), '开元十五年');

  // 跳转识别沿用规范写法：写成「天宝十四年」也落到同一年，提示语用「载」。
  assert.match(parseTimeQuery('天宝十四载', titles)[0].label, /唐玄宗李隆基 天宝十四载（755 年）$/);
  assert.equal(parseTimeQuery('天宝14年', titles)[0].year, 755);
  assert.match(parseTimeQuery('天宝14年', titles)[0].label, /天宝十四载（755 年）$/);
});
