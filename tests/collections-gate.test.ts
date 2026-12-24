import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { publishedCollectionMarkdown, readCollectionMarkdown } from '../pipeline/collection-md';
import { collectionGapReport, formatGapReport, parseGapOptions } from '../pipeline/collections-cli';
import {
  analyzeCollectionViewGates,
  COLLECTION_VIEW_GATE_ADVISORY_CODES,
  COLLECTION_VIEW_GATES_STRICT,
  collectionTagIndex,
  collectionViewGateMessages,
  p1g1Scope,
  summarizeCollectionViewGates,
  type CollectionViewAudit,
} from '../pipeline/lint';
import { loadPipeline } from '../pipeline/load';
import type { PipelineData, RegistryCollection, RegistryEvent, RegistryPerson, TopicDraft } from '../pipeline/types';
import {
  FAMILY_COLLECTION_TAG,
  type CollectionMember,
  type CollectionRouteStep,
  type CollectionTagVocabulary,
  type CollectionView,
  type PersonWork,
  type PlaceRecord,
} from '../src/types';

const source = { work: '史记', part: '卷一', kind: 'classic' as const };
const baseViews: CollectionView[] = ['overview', 'members', 'timeline'];
const viewsWith = (...views: CollectionView[]): CollectionView[] => [...baseViews, ...views];

function person(id: string, overrides: Partial<RegistryPerson> = {}): RegistryPerson {
  return {
    id,
    name: id,
    display: id,
    birthAccuracy: 'unknown',
    deathAccuracy: 'unknown',
    profile: 'brief',
    polity: ['tang'],
    sources: [source],
    ...overrides,
  };
}

function withWorks(id: string, count: number): RegistryPerson {
  const works: PersonWork[] = Array.from({ length: count }, (_, index) => ({
    id: `w${index + 1}`,
    title: `${id}文${index + 1}`,
    sources: [source],
  }));
  return person(id, { works });
}

function event(id: string, overrides: Partial<RegistryEvent> = {}): RegistryEvent {
  return {
    id,
    status: 'published',
    name: `纪事${id}`,
    type: 'political',
    importance: 2,
    year: 700,
    yearAccuracy: 'exact',
    sources: [source],
    ...overrides,
  };
}

const kin = (sourceId: string, targetId: string) => ({ source: sourceId, target: targetId, type: 'kin', note: '本传' });
const pid = (prefix: string, index: number) => `${prefix}${index}`;

function topic(relations: TopicDraft['relations']): TopicDraft {
  return {
    meta: { id: 'test', title: '测试', subtitle: '', range: [1, 1000] },
    catalog: { region: 'cn', eras: ['test'], themes: ['test'] },
    lanes: [],
    people: [],
    relationTypes: [{ id: 'kin', name: '亲缘', color: '#000000', dash: null, directed: false }],
    relations,
    events: [],
    views: [],
  };
}

const group = (id: string) => ({ id, name: `房支${id}`, basis: '本传记载。', sources: [source] });
const place = (id: string, coords?: [number, number]): PlaceRecord => ({
  id,
  name: id,
  modernName: `今${id}`,
  aliases: [],
  region: 'cn',
  kind: 'city',
  ...(coords && { coords }),
  summary: '',
});
const routeStep = (order: number, overrides: Partial<CollectionRouteStep> = {}): CollectionRouteStep => ({
  order,
  placeName: `地点${order}`,
  label: `第 ${order} 站`,
  note: '路线节点',
  ...overrides,
});

/** 前 3 人标为代表成员，免得每条用例都被 featuredMembers 的告警干扰。 */
const member = (index: number, overrides: Partial<CollectionMember> = {}): CollectionMember => ({
  id: `p${index}`,
  order: index,
  ...(index <= 3 ? { featured: true } : {}),
  ...overrides,
});
const members = (count: number) => Array.from({ length: count }, (_, index) => member(index + 1));
/** 多组群像共处一份管线数据时各用各的人物前缀，关系与作品才不会互相串线。 */
const prefixedMembers = (prefix: string, count: number, groupId?: string): CollectionMember[] =>
  Array.from({ length: count }, (_, index) => ({
    id: pid(prefix, index + 1),
    order: index + 1,
    ...(index < 3 ? { featured: true } : {}),
    ...(groupId && { groupId }),
  }));
/** 全员归入同一组，免得 ≥ 10 人的夹具都带上「未分组」的告警。 */
const allGrouped = (count: number) => ({
  members: members(count).map((item) => ({ ...item, groupId: 'a' })),
  memberGroups: [group('a')],
});
/** p1—p2—…依次相连的亲缘链，count 人共 count-1 条边。 */
const chainRelations = (count: number) =>
  Array.from({ length: count - 1 }, (_, index) => kin(`p${index + 1}`, `p${index + 2}`));
const citeAll = (relations: TopicDraft['relations']) =>
  relations.map(({ source, target, type }) => ({ source, target, type }));
/** 5 人的完全图去掉一条边，恰好 9 条，用来造「不足 10 人却已到图态门槛」的群像。 */
const DENSE_PAIRS = [
  [1, 2],
  [1, 3],
  [1, 4],
  [1, 5],
  [2, 3],
  [2, 4],
  [2, 5],
  [3, 4],
  [3, 5],
];
const denseRelations = (prefix = 'p', count = DENSE_PAIRS.length) =>
  DENSE_PAIRS.slice(0, count).map(([left, right]) => kin(pid(prefix, left), pid(prefix, right)));

/** 各项都达标的两组已发布群像：2 人、代表成员、1 条探索路径，没有任何可选视图。 */
function collection(overrides: Partial<RegistryCollection> = {}): RegistryCollection {
  return {
    id: 'series',
    status: 'published',
    name: '测试群像',
    category: 'thought',
    summary: '用于测试的策展说明',
    members: [member(1), member(2)],
    views: baseViews,
    defaultView: 'overview',
    path: [{ label: '从甲读起', person: 'p1' }],
    sources: [source],
    ...overrides,
  };
}

function data(overrides: Partial<PipelineData> = {}): PipelineData {
  return {
    order: [],
    regions: [],
    eras: [],
    themes: [],
    categories: [],
    polities: [],
    dynasties: [],
    dynastyProfiles: new Map(),
    dynastyProfilePaths: new Map(),
    homeEditorial: { dynasties: [], collections: [], events: [] },
    collectionCategories: [{ id: 'thought', name: '思想' }],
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

/** 单组群像的管线数据：成员与关联人物自动登记，其余按需挂上。 */
function library(
  input: RegistryCollection,
  options: { people?: RegistryPerson[]; topics?: TopicDraft[]; events?: RegistryEvent[]; places?: PlaceRecord[] } = {},
): PipelineData {
  const ids = [...input.members.map(({ id }) => id), ...(input.relatedPeople ?? []).map(({ id }) => id)];
  const people = new Map(ids.map((id) => [id, person(id)]));
  for (const record of options.people ?? []) people.set(record.id, record);
  return data({
    people,
    topics: options.topics ?? [],
    events: new Map((options.events ?? []).map((record) => [record.id, record])),
    places: options.places,
    collections: new Map([[input.id, input]]),
  });
}

function auditOf(pipeline: PipelineData, id = 'series'): CollectionViewAudit {
  const entry = analyzeCollectionViewGates(pipeline).find((item) => item.id === id);
  assert.ok(entry, `缺少群像 ${id} 的分析结果`);
  return entry;
}

const codes = (entry: CollectionViewAudit) => entry.problems.map((problem) => problem.code);

test('relations 引用完备率：成员与关联人物之间已核验而未引用的边逐条报出，无向边不分引用方向', () => {
  const relatedPeople = [{ id: 'r1', role: '引荐者' }];
  const relations = [kin('p1', 'p2'), kin('p1', 'r1'), kin('p1', 'outsider')];
  const entry = auditOf(library(collection({ relatedPeople }), { topics: [topic(relations)] }));
  assert.deepEqual(codes(entry), ['RELATIONS_INCOMPLETE']);
  assert.match(
    entry.problems[0].message,
    /^成员与关联人物之间已核验关系 2 条，relations 只引用 0 条，漏 2 条：p1→p2\/kin、p1→r1\/kin；逐条清单见 npm run collections:gaps -- --audit$/,
  );
  // 一端不在群像里的边不计；清单里的边与群像 relations 的写法一致，可以直接抄进文件。
  assert.deepEqual(entry.relations, {
    declared: false,
    verified: 2,
    cited: 0,
    missing: [
      { source: 'p1', target: 'p2', type: 'kin' },
      { source: 'p1', target: 'r1', type: 'kin' },
    ],
  });

  // 反向引用无向边也算引用。
  const cited = collection({
    relatedPeople,
    relations: [
      { source: 'p2', target: 'p1', type: 'kin' },
      { source: 'r1', target: 'p1', type: 'kin' },
    ],
  });
  const complete = auditOf(library(cited, { topics: [topic([...relations, kin('p2', 'outsider')])] }));
  assert.deepEqual(codes(complete), []);
  assert.deepEqual(
    { verified: complete.relations.verified, cited: complete.relations.cited, missing: complete.relations.missing },
    { verified: 2, cited: 2, missing: [] },
  );
});

test('relations 漏引用超过 12 条时只预览前 12 条，并指向逐条清单', () => {
  const relations = chainRelations(14);
  const grouped = allGrouped(14);
  const input = collection({ ...grouped, relations: [], views: viewsWith('relations') });
  const entry = auditOf(library(input, { topics: [topic(relations)] }));
  assert.deepEqual(codes(entry), ['RELATIONS_INCOMPLETE']);
  const message = entry.problems[0].message;
  assert.equal(message.split('→').length - 1, 12);
  assert.match(message, /漏 13 条：p1→p2\/kin、p2→p3\/kin、.* 等；逐条清单见 npm run collections:gaps -- --audit$/);
  // 清单按专题里的登记顺序列出全部 13 条；无向边的两端取关系图的规范方向（字典序），引用时写哪一头都能解析。
  assert.deepEqual(
    entry.relations.missing.map(({ source, target, type }) => [source, target].sort().join('-') + '/' + type),
    relations.map(({ source, target, type }) => [source, target].sort().join('-') + '/' + type),
  );
});

test('relations 视图：已核验边满 9 条才要求声明，8 条不要求；声明且引用完备即通过', () => {
  const eight = chainRelations(9);
  const sparse = auditOf(
    library(collection({ members: members(9), relations: citeAll(eight) }), { topics: [topic(eight)] }),
  );
  assert.deepEqual(codes(sparse), []);
  assert.equal(sparse.relations.verified, 8);
  assert.equal(sparse.relations.declared, false);

  const nine = chainRelations(10);
  const missingView = auditOf(
    library(collection({ ...allGrouped(10), relations: citeAll(nine) }), { topics: [topic(nine)] }),
  );
  assert.deepEqual(codes(missingView), ['RELATIONS_VIEW_MISSING']);
  assert.match(missingView.problems[0].message, /^成员与关联人物之间已有 9 条已核验关系，未声明 relations 视图$/);

  const declared = collection({ ...allGrouped(10), relations: citeAll(nine), views: viewsWith('relations') });
  assert.deepEqual(codes(auditOf(library(declared, { topics: [topic(nine)] }))), []);
});

test('works 准入线：有作品成员、作品总数、占比三条同时满足才算达标，声明而未达标题告警', () => {
  const cases: Array<{
    label: string;
    size: number;
    people: RegistryPerson[];
    qualityLine: boolean;
    pattern: RegExp;
  }> = [
    {
      label: '仅 2 人有作品',
      size: 10,
      people: [withWorks('p1', 5), withWorks('p2', 1)],
      qualityLine: false,
      pattern: /有作品成员 2\/10 人（20.0%），作品 6 件$/,
    },
    {
      label: '作品总数不足 3 件',
      size: 3,
      people: [withWorks('p1', 1), withWorks('p2', 1)],
      qualityLine: true,
      pattern: /有作品成员 2\/3 人（66.7%），作品 2 件$/,
    },
    {
      label: '占比 3/11 不足 30%',
      size: 11,
      people: [withWorks('p1', 1), withWorks('p2', 1), withWorks('p3', 1)],
      qualityLine: false,
      pattern: /有作品成员 3\/11 人（27.3%），作品 3 件$/,
    },
  ];
  for (const { label, size, people, qualityLine, pattern } of cases) {
    const input = collection({
      ...(size >= 10 ? allGrouped(size) : { members: members(size) }),
      views: viewsWith('works'),
    });
    const entry = auditOf(library(input, { people }));
    assert.deepEqual(codes(entry), ['WORKS_BELOW_THRESHOLD'], label);
    assert.match(
      entry.problems[0].message,
      /^声明了 works 视图但未达准入线（有作品成员 ≥ 3 人、作品 ≥ 3 件、占比 ≥ 30%）：/,
      label,
    );
    assert.match(entry.problems[0].message, pattern, label);
    assert.deepEqual(
      { threshold: entry.works.meetsThreshold, quality: entry.works.meetsQualityLine, declared: entry.works.declared },
      { threshold: false, quality: qualityLine, declared: true },
      label,
    );
  }

  // 3 人、3 件、3/10 恰好 30%，三条都踩线即达标。
  const edge = auditOf(
    library(collection({ ...allGrouped(10), views: viewsWith('works') }), {
      people: [withWorks('p1', 1), withWorks('p2', 1), withWorks('p3', 1)],
    }),
  );
  assert.deepEqual(codes(edge), []);
  assert.deepEqual(edge.works, {
    declared: true,
    authors: 3,
    total: 3,
    authorShare: 0.3,
    meetsThreshold: true,
    meetsQualityLine: false,
  });
});

test('works 达标且作者过半而漏开视图才告警；作者三到五成之间只算达准入线，不要求补开', () => {
  const authors = (count: number) => Array.from({ length: count }, (_, index) => withWorks(`p${index + 1}`, 1));
  const half = auditOf(library(collection(allGrouped(10)), { people: authors(5) }));
  assert.deepEqual(codes(half), ['WORKS_VIEW_MISSING']);
  assert.match(
    half.problems[0].message,
    /^有作品成员 5\/10 人（50.0%），作品 5 件，已达准入线且作者过半，未开 works 视图$/,
  );
  assert.equal(half.works.declared, false);

  for (const count of [3, 4]) {
    const entry = auditOf(library(collection(allGrouped(10)), { people: authors(count) }));
    assert.deepEqual(codes(entry), [], `${count} 位作者`);
    assert.deepEqual(
      { threshold: entry.works.meetsThreshold, quality: entry.works.meetsQualityLine },
      { threshold: true, quality: false },
    );
  }
});

test('memberGroups：满 10 人未设分组才告警，9 人不要求', () => {
  const ten = auditOf(library(collection({ members: members(10) })));
  assert.deepEqual(codes(ten), ['GROUPS_MISSING']);
  assert.match(ten.problems[0].message, /^10 名成员未设 memberGroups（≥ 10 人的群像必须分组）$/);
  assert.deepEqual(ten.groups, { defined: 0, grouped: 0, coverage: 0, split: [] });
  assert.deepEqual(codes(auditOf(library(collection({ members: members(9) })))), []);
});

test('memberGroups：同组成员的 order 被别的组或未分组成员隔开时告警，连成一段则不告警', () => {
  const memberGroups = [group('a'), group('b')];
  const interleaved = [
    member(1, { groupId: 'a' }),
    member(2, { groupId: 'b' }),
    member(3, { groupId: 'a' }),
    member(4, { groupId: 'b' }),
  ];
  const split = auditOf(library(collection({ members: interleaved, memberGroups })));
  assert.deepEqual(codes(split), ['GROUPS_ORDER_SPLIT']);
  assert.match(split.problems[0].message, /^分组 a、b 的成员 order 不连续，同一组的标题会重复出现$/);
  assert.deepEqual(split.groups.split, ['a', 'b']);

  // 未分组成员排在两组之间不影响。
  const contiguous = [
    member(1, { groupId: 'a' }),
    member(2, { groupId: 'a' }),
    member(3),
    member(4, { groupId: 'b' }),
    member(5, { groupId: 'b' }),
  ];
  const clean = auditOf(library(collection({ members: contiguous, memberGroups })));
  assert.deepEqual(codes(clean), []);
  assert.deepEqual(clean.groups, { defined: 2, grouped: 4, coverage: 0.8, split: [] });

  // 未分组成员插进同一组中间，就把该组截成两段。
  const cut = auditOf(
    library(
      collection({ members: [member(1, { groupId: 'a' }), member(2), member(3, { groupId: 'a' })], memberGroups }),
    ),
  );
  assert.deepEqual(codes(cut), ['GROUPS_ORDER_SPLIT']);
  assert.deepEqual(cut.groups.split, ['a']);

  // 先后看 order 的数值，不看数组里的位置。
  const byOrder = auditOf(
    library(
      collection({
        members: [
          member(2, { groupId: 'a' }),
          member(1, { groupId: 'a' }),
          member(3, { groupId: 'b' }),
          member(4, { groupId: 'b' }),
        ],
        memberGroups,
      }),
    ),
  );
  assert.deepEqual(byOrder.groups.split, []);

  // 被截成三段的组只报一次，但每个受影响的组都要报出。
  const triple = auditOf(
    library(
      collection({
        members: [
          member(1, { groupId: 'a' }),
          member(2, { groupId: 'b' }),
          member(3, { groupId: 'a' }),
          member(4, { groupId: 'b' }),
          member(5),
          member(6, { groupId: 'a' }),
        ],
        memberGroups,
      }),
    ),
  );
  assert.deepEqual(triple.groups.split, ['a', 'b']);
  assert.equal(triple.problems.length, 1);
});

test('世家大族分组覆盖率低于 2/3 告警，恰好 2/3 不告警；未设分组的世家同样计入', () => {
  const family = (overrides: Partial<RegistryCollection>) =>
    collection({ tags: [FAMILY_COLLECTION_TAG], ...overrides });
  const ungroupped = auditOf(library(family({ members: members(6) })));
  assert.deepEqual(codes(ungroupped), ['GROUPS_COVERAGE']);
  assert.match(
    ungroupped.problems[0].message,
    /^世家大族未设 memberGroups，6 名成员都未归组；按房支或世代分组，覆盖率须 ≥ 2\/3$/,
  );
  assert.equal(ungroupped.family, true);

  const covered = (groupedIds: string[]) =>
    members(9).map((item) => (groupedIds.includes(item.id) ? { ...item, groupId: 'a' } : item));
  const memberGroups = [group('a')];
  const twoThirds = auditOf(library(family({ members: covered(['p1', 'p2', 'p3', 'p4', 'p5', 'p6']), memberGroups })));
  assert.deepEqual(codes(twoThirds), []);
  assert.deepEqual(twoThirds.groups, { defined: 1, grouped: 6, coverage: 0.667, split: [] });
  const below = auditOf(library(family({ members: covered(['p1', 'p2', 'p3', 'p4', 'p5']), memberGroups })));
  assert.deepEqual(codes(below), ['GROUPS_COVERAGE']);
  assert.match(below.problems[0].message, /^世家大族分组覆盖率 5\/9，低于 2\/3$/);

  // 满 10 人且未分组的世家同时踩两条线；非世家的局部覆盖不设数值门槛。
  const large = auditOf(library(family({ members: members(17) })));
  assert.deepEqual(codes(large), ['GROUPS_MISSING', 'GROUPS_COVERAGE']);
  const ordinary = auditOf(library(collection({ members: covered(['p1', 'p2', 'p3']), memberGroups })));
  assert.equal(ordinary.family, false);
  assert.deepEqual(codes(ordinary), []);
});

test('route：声明的视图里有节点解析不到坐标才告警，未声明 route 时不检查', () => {
  const places = [place('with-coords', [108.9, 34.3]), place('no-coords')];
  const route = [routeStep(1, { placeId: 'with-coords' }), routeStep(2), routeStep(3, { placeId: 'no-coords' })];
  const declared = auditOf(library(collection({ route, views: viewsWith('route') }), { places }));
  assert.deepEqual(codes(declared), ['ROUTE_MISSING_COORDS']);
  assert.match(
    declared.problems[0].message,
    /^route 视图有 2\/3 个节点的 placeId 解析不到坐标，会回退成序列折线：2\. 地点2、3\. 地点3$/,
  );
  assert.deepEqual(declared.route, { declared: true, steps: 3, missingCoords: 2 });

  const plottable = [routeStep(1, { placeId: 'with-coords' }), routeStep(2, { placeId: 'with-coords' })];
  assert.deepEqual(
    codes(auditOf(library(collection({ route: plottable, views: viewsWith('route') }), { places }))),
    [],
  );
  const undeclared = auditOf(library(collection({ route }), { places }));
  assert.deepEqual(codes(undeclared), []);
  assert.deepEqual(undeclared.route, { declared: false, steps: 3, missingCoords: 2 });
});

test('featuredMembers：至少 1 名，满 5 人的群像取 3 名', () => {
  const unfeatured = (count: number, keep: number) =>
    members(count).map((item) => (item.order <= keep ? item : { ...item, featured: undefined }));
  const none = auditOf(library(collection({ members: unfeatured(2, 0) })));
  assert.deepEqual(codes(none), ['FEATURED_MISSING']);
  assert.match(none.problems[0].message, /^没有 featured: true 的代表成员$/);
  assert.equal(none.featured, 0);
  assert.deepEqual(codes(auditOf(library(collection({ members: unfeatured(2, 1) })))), []);
  assert.deepEqual(codes(auditOf(library(collection({ members: unfeatured(4, 1) })))), []);

  const few = auditOf(library(collection({ members: unfeatured(5, 1) })));
  assert.deepEqual(codes(few), ['FEATURED_MISSING']);
  assert.match(few.problems[0].message, /^代表成员 1 名，≥ 5 人的群像应取 3 名$/);
  assert.equal(few.featured, 1);
  assert.deepEqual(codes(auditOf(library(collection({ members: unfeatured(5, 3) })))), []);
  // 一名都没有的大题，告警里带上「取 3 名」的要求。
  const empty = auditOf(
    library(
      collection({
        members: unfeatured(12, 0).map((item) => ({ ...item, groupId: 'a' })),
        memberGroups: [group('a')],
      }),
    ),
  );
  assert.equal(empty.featured, 0);
  assert.match(empty.problems.at(-1)!.message, /^没有 featured: true 的代表成员（≥ 5 人的群像取 3 名）$/);
});

test('path 与 events：缺 path、有纪事未开视图、仅 1 条纪事分别告警', () => {
  const noPath = auditOf(library(collection({ path: undefined })));
  assert.deepEqual(codes(noPath), ['PATH_MISSING']);
  assert.match(noPath.problems[0].message, /^没有探索路径 path，published 群像至少 1 条$/);
  assert.equal(noPath.paths, 0);

  const hidden = auditOf(library(collection({ events: ['e1', 'e2'] })));
  assert.deepEqual(codes(hidden), ['EVENTS_VIEW_MISSING']);
  assert.match(hidden.problems[0].message, /^已挂 2 条纪事，未声明 events 视图$/);

  const single = auditOf(library(collection({ events: ['e1'], views: viewsWith('events') })));
  assert.deepEqual(codes(single), ['EVENTS_SINGLE']);
  assert.match(single.problems[0].message, /^events 视图仅 1 条纪事，待从成员已关联的纪事中补挂$/);
  assert.deepEqual(codes(auditOf(library(collection({ events: ['e1', 'e2'], views: viewsWith('events') })))), []);
});

test('门禁只看已发布群像：draft 不进清单，也不产生告警', () => {
  const draft = collection({ id: 'draft-series', status: 'draft', members: members(12), path: undefined });
  draft.members.forEach((item) => {
    item.featured = undefined;
  });
  const pipeline = data({
    people: new Map(draft.members.map(({ id }) => [id, person(id)])),
    draftCollections: new Map([[draft.id, draft]]),
    draftCollectionPaths: new Map([[draft.id, 'content/collections/draft-series.md']]),
  });
  assert.deepEqual(analyzeCollectionViewGates(pipeline), []);
  assert.deepEqual(collectionViewGateMessages([]), []);
});

test('门禁默认错误态：硬门禁为 error、软告警保持 warning；切到警告态后全部为 warning；message 以可统计的代码开头', () => {
  assert.equal(COLLECTION_VIEW_GATES_STRICT, true);
  assert.deepEqual([...COLLECTION_VIEW_GATE_ADVISORY_CODES].sort(), ['EVENTS_SINGLE', 'ROUTE_MISSING_COORDS']);
  const entry = auditOf(library(collection({ members: members(10), path: undefined })));
  const messages = collectionViewGateMessages([entry]);
  assert.deepEqual(
    messages.map(({ level, path }) => [level, path]),
    [
      ['error', 'content/collections/series.md'],
      ['error', 'content/collections/series.md'],
    ],
  );
  assert.deepEqual(
    messages.map(({ message }) => message.slice(0, message.indexOf(']') + 1)),
    ['[COLLECTION_GROUPS_MISSING]', '[COLLECTION_PATH_MISSING]'],
  );
  assert.deepEqual(
    collectionViewGateMessages([entry], false).map(({ level }) => level),
    ['warning', 'warning'],
  );
  // 软告警项在严格态下仍保持 warning。
  const advisory = auditOf(
    library(
      collection({
        views: viewsWith('events', 'route'),
        route: [routeStep(1, { placeId: 'no-coords' })],
        events: ['evt-one'],
      }),
      {
        places: [place('no-coords')],
        events: [event('evt-one')],
      },
    ),
  );
  assert.deepEqual(
    collectionViewGateMessages([advisory], true).map(({ level, message }) => [
      level,
      message.slice(0, message.indexOf(']') + 1),
    ]),
    [
      ['warning', '[COLLECTION_ROUTE_MISSING_COORDS]'],
      ['warning', '[COLLECTION_EVENTS_SINGLE]'],
    ],
  );
  // 优先取 loadPipeline 记下的源文件路径。
  const located = data({
    collections: new Map([[entry.id, collection({ members: members(10), path: undefined })]]),
    collectionPaths: new Map([[entry.id, 'content/collections/elsewhere.md']]),
  });
  assert.deepEqual(
    collectionViewGateMessages(analyzeCollectionViewGates(located)).map(({ path }) => path),
    ['content/collections/elsewhere.md', 'content/collections/elsewhere.md'],
  );
});

test('P1-G1 集合：≥ 10 人的非世家、图内 ≥ 9 条边而未开视图、已声明且 ≥ 9 条边的非世家，并集去重', () => {
  const inputs = [
    // 只有规模达标。
    collection({ id: 'a-large', members: prefixedMembers('a', 10) }),
    // 不足 10 人，但图内已到 9 条边而没开视图。
    collection({ id: 'b-dense-unopened', members: prefixedMembers('b', 5), relations: citeAll(denseRelations('b')) }),
    collection({
      id: 'c-dense-declared',
      members: prefixedMembers('c', 5),
      relations: citeAll(denseRelations('c')),
      views: viewsWith('relations'),
    }),
    // 世家即便规模、边数都达标也不进集合。
    collection({
      id: 'd-family',
      tags: [FAMILY_COLLECTION_TAG],
      members: prefixedMembers('d', 17),
      relations: citeAll(denseRelations('d')),
    }),
    // 8 条边、5 人，两条都不占。
    collection({ id: 'e-sparse', members: prefixedMembers('e', 5), relations: citeAll(denseRelations('e', 8)) }),
    // 规模与「未开视图」两条都占，并集里只出现一次。
    collection({ id: 'f-both', members: prefixedMembers('f', 10), relations: citeAll(denseRelations('f')) }),
  ];
  const relations = ['b', 'c', 'd', 'f'].flatMap((prefix) => denseRelations(prefix)).concat(denseRelations('e', 8));
  const pipeline = data({
    topics: [topic(relations)],
    collections: new Map(inputs.map((input) => [input.id, input])),
  });
  const audit = analyzeCollectionViewGates(pipeline);
  assert.deepEqual(
    audit.map(({ id }) => id),
    ['a-large', 'b-dense-unopened', 'c-dense-declared', 'd-family', 'e-sparse', 'f-both'],
  );
  assert.deepEqual(p1g1Scope(audit), {
    ids: ['a-large', 'b-dense-unopened', 'c-dense-declared', 'f-both'],
    large: ['a-large', 'f-both'],
    relationsViewMissing: ['b-dense-unopened', 'f-both'],
    relationsDeclared: ['c-dense-declared'],
  });
});

test('缺口清单逐组列出未引用边、作品覆盖、成员已参与而未挂接的纪事', () => {
  const events = [
    event('e-attached', { people: ['p1'] }),
    event('e-commander', { commanders: [{ id: 'p2', side: 'tang' }] }),
    event('e-outsider', { people: ['nobody'] }),
    event('e-related', { year: 650, people: ['r1'] }),
  ];
  const input = collection({
    relatedPeople: [{ id: 'r1', role: '引荐者' }],
    relations: [{ source: 'p1', target: 'p2', type: 'kin' }],
    events: ['e-attached'],
    views: viewsWith('relations', 'works', 'events'),
  });
  const pipeline = library(input, {
    people: [withWorks('p1', 2), withWorks('p2', 1)],
    topics: [topic([kin('p1', 'p2'), kin('p1', 'r1')])],
    events,
  });
  const report = collectionGapReport(pipeline);
  assert.equal(report.schema, 'collections-gaps/1');
  assert.equal(report.total, 1);
  const [entry] = report.collections;
  assert.equal(entry.path, 'content/collections/series.md');
  assert.equal(entry.relatedCount, 1);
  assert.deepEqual(entry.relations, {
    declared: true,
    verified: 2,
    cited: 1,
    missing: [{ source: 'p1', target: 'r1', type: 'kin' }],
  });
  // 主将、关联人物都算参与；已挂接的与无人参与的都不列；按纪年排序。
  assert.deepEqual(entry.events, {
    declared: true,
    attached: 1,
    unattached: [
      { id: 'e-related', name: '纪事e-related', year: 650, personIds: ['r1'] },
      { id: 'e-commander', name: '纪事e-commander', year: 700, personIds: ['p2'] },
    ],
  });
  assert.deepEqual(entry.works, {
    declared: true,
    authors: 2,
    total: 3,
    authorShare: 1,
    meetsThreshold: false,
    meetsQualityLine: true,
  });
  assert.deepEqual(codes(entry), ['RELATIONS_INCOMPLETE', 'WORKS_BELOW_THRESHOLD', 'EVENTS_SINGLE']);
  assert.deepEqual(report.summary.relations, { verified: 2, cited: 1, missing: 1 });
  assert.deepEqual(report.summary.events, { declared: 1, single: 1, withUnattached: 1 });
  assert.equal(report.summary.flagged, 1);
  assert.equal(report.summary.problems, 3);
  assert.deepEqual(report.p1g1, { ids: [], large: [], relationsViewMissing: [], relationsDeclared: [] });
  assert.equal(report.summary.byCode.RELATIONS_INCOMPLETE, 1);
  assert.equal(report.summary.byCode.PATH_MISSING, 0);

  const lines = formatGapReport(report).split('\n');
  assert.equal(lines[0], '群像缺口清单：已发布 1 组（非世家 1、世家 0），1 组有待治项，共 3 项');
  assert.equal(lines[1], '关系引用完备率 50.0%：成员与关联人物之间已核验 2 条，已引用 1 条，未引用 1 条');
  assert.deepEqual(lines.slice(2, 7), [
    '待治项：',
    '  relations 引用不完备：1 组',
    '  works 未达准入线：1 组',
    '  events 仅 1 条纪事：1 组',
    '规划指标对照：',
  ]);
  assert.ok(
    lines.includes(
      '  works：已声明 1 组，其中作者不足一半 0 组、仅 1 人有作品 0 组、仅 1 件作品 0 组；达标而漏开 0 组',
    ),
  );
  assert.ok(lines.includes('  route：已声明 0 组，节点坐标齐全 0 组，缺坐标节点 0 个'));
  assert.ok(
    lines.includes(
      'P1-G1 非世家集合 0 组：≥ 10 人 0 组、图内 ≥ 9 条边而未开 relations 视图 0 组、已声明且 ≥ 9 条边 0 组',
    ),
  );
  const start = lines.indexOf('[series] 测试群像｜2 人，关联 1 人｜非世家');
  assert.ok(start > 0);
  assert.deepEqual(lines.slice(start + 1), [
    '  关系：已核验 2 条，已引用 1 条｜作品：2/2 人有作品，共 3 件｜分组：未设｜代表人物 2 名｜探索路径 1 条｜纪事：已挂 1 条，未挂接 2 条',
    '  待治：relations 引用不完备、works 未达准入线、events 仅 1 条纪事',
    '  成员与关联人物之间已核验、群像尚未引用的关系 1 条：',
    '    p1→r1/kin',
    '  成员已参与、群像尚未挂接的已发布纪事 2 条：',
    '    650年 纪事e-related（e-related）：r1',
    '    700年 纪事e-commander（e-commander）：p2',
  ]);
});

test('缺口清单里毫无缺口的群像标「无缺口」；公元前纪年写成「前 N 年」，已挂接的纪事不再列入', () => {
  const lines = formatGapReport(collectionGapReport(library(collection()))).split('\n');
  assert.deepEqual(lines.slice(-3), [
    '[series] 测试群像｜2 人｜非世家',
    '  关系：已核验 0 条，已引用 0 条｜作品：0/2 人有作品，共 0 件｜分组：未设｜代表人物 2 名｜探索路径 1 条｜纪事：已挂 0 条，未挂接 0 条',
    '  无缺口',
  ]);

  const dated = collectionGapReport(
    library(collection({ events: ['e-new'], views: viewsWith('events') }), {
      events: [event('e-old', { year: -138, people: ['p1'] }), event('e-new', { year: 97, people: ['p1'] })],
    }),
  );
  const list = formatGapReport(dated).split('\n');
  assert.ok(list.includes('    前138年 纪事e-old（e-old）：p1'), list.join('\n'));
  assert.equal(list.filter((line) => line.includes('e-new')).length, 0);
});

test('缺口清单可以用 --id 限定范围，统计与 P1-G1 集合随之收窄；不存在的 id 报错', () => {
  const inputs = [
    collection({ id: 'a-large', members: prefixedMembers('a', 10) }),
    collection({ id: 'b-small', members: prefixedMembers('b', 3) }),
    collection({ id: 'c-family', tags: [FAMILY_COLLECTION_TAG], members: prefixedMembers('c', 12) }),
  ];
  const pipeline = data({ collections: new Map(inputs.map((input) => [input.id, input])) });
  const all = collectionGapReport(pipeline);
  assert.equal(all.total, 3);
  assert.deepEqual(all.p1g1.ids, ['a-large']);
  assert.deepEqual(all.summary.largeUngrouped, { nonFamily: 1, family: 1 });
  assert.equal(all.summary.family, 1);

  const narrowed = collectionGapReport(pipeline, ['c-family', 'b-small']);
  assert.deepEqual(
    narrowed.collections.map(({ id }) => id),
    ['b-small', 'c-family'],
  );
  assert.deepEqual(narrowed.p1g1.ids, []);
  assert.equal(narrowed.summary.total, 2);
  assert.throws(() => collectionGapReport(pipeline, ['ghost']), /群像不存在或未发布：ghost/);
});

test('collections:gaps 参数：无参数等同于 --audit，--json、--id 只进清单模式，与候选人物自检互斥', () => {
  const auditOnly = { audit: true, json: false, ids: [] as string[], queries: [] as string[] };
  assert.deepEqual(parseGapOptions([]), auditOnly);
  assert.deepEqual(parseGapOptions(['--audit']), auditOnly);
  assert.deepEqual(parseGapOptions(['--audit', '--json']), { ...auditOnly, json: true });
  assert.deepEqual(parseGapOptions(['--json']), { ...auditOnly, json: true });
  assert.deepEqual(parseGapOptions(['--id', 'a,b c，d']), { ...auditOnly, ids: ['a', 'b', 'c', 'd'] });
  // 候选人物缺口自检的既有用法不变。
  assert.deepEqual(parseGapOptions(['张三', '李四，王五']), {
    audit: false,
    json: false,
    ids: [],
    queries: ['张三', '李四，王五'],
  });
  assert.match(parseGapOptions(['--audit', '张三']) as string, /^清单模式（--audit、--json、--id）不接受姓名或 --file/);
  assert.match(parseGapOptions(['张三', '--json']) as string, /不接受姓名或 --file/);
  assert.match(parseGapOptions(['--id']) as string, /^--id 后面要跟群像 id$/);
  assert.match(parseGapOptions(['--file', '--json']) as string, /^--file 后面要跟文件路径$/);
  assert.match(parseGapOptions(['--unknown']) as string, /^未知参数 --unknown$/);
});

test('汇总口径：世家缺分组与局部覆盖分开计数，works、events、route 只统计已声明的群像', () => {
  const inputs = [
    // 世家：未设分组。
    collection({ id: 'f-ungrouped', tags: [FAMILY_COLLECTION_TAG], members: prefixedMembers('u', 6) }),
    // 世家：设了分组，全员归组，没有任何待治项。
    collection({
      id: 'f-full',
      tags: [FAMILY_COLLECTION_TAG],
      members: prefixedMembers('v', 6, 'a'),
      memberGroups: [group('a')],
    }),
    // 非世家：10 人；works 已声明但只有 1 人 1 件作品；events 仅 1 条；路线缺一个坐标。
    collection({
      id: 'g-large',
      members: prefixedMembers('q', 10),
      views: viewsWith('works', 'events', 'route'),
      events: ['e1'],
      route: [routeStep(1, { placeId: 'a' }), routeStep(2)],
    }),
    // 非世家：3 人；未声明 works，却已有 3 人 4 件作品，属于达标而漏开。
    collection({ id: 'h-small', members: prefixedMembers('p', 3), events: ['e1'], views: viewsWith('events') }),
  ];
  const pipeline = data({
    people: new Map(
      [withWorks('q1', 1), withWorks('p1', 2), withWorks('p2', 1), withWorks('p3', 1)].map((record) => [
        record.id,
        record,
      ]),
    ),
    events: new Map([['e1', event('e1')]]),
    places: [place('a', [108.9, 34.3])],
    collections: new Map(inputs.map((input) => [input.id, input])),
  });
  const audit = analyzeCollectionViewGates(pipeline);
  assert.deepEqual(Object.fromEntries(audit.map((item) => [item.id, codes(item)])), {
    'f-ungrouped': ['GROUPS_COVERAGE'],
    'f-full': [],
    'g-large': ['WORKS_BELOW_THRESHOLD', 'GROUPS_MISSING', 'ROUTE_MISSING_COORDS', 'EVENTS_SINGLE'],
    'h-small': ['WORKS_VIEW_MISSING', 'EVENTS_SINGLE'],
  });
  const summary = summarizeCollectionViewGates(audit);
  assert.equal(summary.total, 4);
  assert.equal(summary.family, 2);
  assert.equal(summary.flagged, 3);
  assert.equal(summary.problems, 7);
  assert.deepEqual(summary.largeUngrouped, { nonFamily: 1, family: 0 });
  assert.deepEqual(summary.familyGroups, { withoutGroups: 1, partial: 0 });
  assert.deepEqual(summary.works, { declared: 1, belowThreshold: 1, belowHalf: 1, singleAuthor: 1, singleWork: 1 });
  assert.deepEqual(summary.route, { declared: 1, plottable: 0, missingSteps: 1 });
  assert.deepEqual(summary.events, { declared: 2, single: 2, withUnattached: 0 });
  assert.equal(summary.withPath, 4);
  assert.equal(summary.featuredEmpty, 0);
  // 每项待治只有一个代码：按类求和等于总数。
  assert.equal(
    Object.values(summary.byCode).reduce((total, count) => total + count, 0),
    summary.problems,
  );
  assert.deepEqual(summary.byCode, {
    RELATIONS_INCOMPLETE: 0,
    RELATIONS_VIEW_MISSING: 0,
    WORKS_BELOW_THRESHOLD: 1,
    WORKS_VIEW_MISSING: 1,
    GROUPS_MISSING: 1,
    GROUPS_ORDER_SPLIT: 0,
    GROUPS_COVERAGE: 1,
    ROUTE_MISSING_COORDS: 1,
    FEATURED_MISSING: 0,
    PATH_MISSING: 0,
    EVENTS_VIEW_MISSING: 0,
    EVENTS_SINGLE: 2,
    TAG_UNKNOWN: 0,
    TAGS_MISSING: 0,
    FAMILY_REGION_MISSING: 0,
  });
});

const vocabulary: CollectionTagVocabulary = [
  { id: 'system', name: '体系', tags: [{ id: 'family', name: FAMILY_COLLECTION_TAG }] },
  {
    id: 'identity',
    name: '身份',
    tags: [
      { id: 'diwang', name: '帝王' },
      { id: 'mingchen', name: '名臣' },
    ],
  },
  { id: 'theme', name: '主题', tags: [{ id: 'shici', name: '诗词' }] },
  {
    id: 'region',
    name: '郡望地域',
    tags: [
      { id: 'guanzhong', name: '关中' },
      { id: 'hedong', name: '河东' },
    ],
  },
];
/** 带词表的管线数据；其余同 library。 */
const tagged = (input: RegistryCollection, overrides: Partial<PipelineData> = {}): PipelineData => ({
  ...library(input),
  collectionTags: vocabulary,
  ...overrides,
});
/** 分组齐全的世家，免得分组覆盖率的告警干扰标签门禁的断言。 */
const familyPlaced = (tags: string[], overrides: Partial<RegistryCollection> = {}): RegistryCollection =>
  collection({ ...allGrouped(2), tags: [FAMILY_COLLECTION_TAG, ...tags], ...overrides });

test('标签门禁：词表外的 tags 逐个报出，非世家缺 tags 告警，世家另须带郡望地域标签', () => {
  const unknown = auditOf(tagged(collection({ tags: ['名臣', '开国君主', '秦末'] })));
  assert.deepEqual(codes(unknown), ['TAG_UNKNOWN']);
  assert.match(
    unknown.problems[0].message,
    /^tags 里有 2 个不在受控词表 pipeline\/vocab\/collection-tags\.json：开国君主、秦末；题目异名进 aliases，能对应词表的替换，其余删除$/,
  );
  assert.deepEqual(unknown.tags, { unknown: ['开国君主', '秦末'], regions: [] });

  const missing = auditOf(tagged(collection()));
  assert.deepEqual(codes(missing), ['TAGS_MISSING']);
  assert.match(
    missing.problems[0].message,
    /^published 群像没有 tags；按受控词表 pipeline\/vocab\/collection-tags\.json 取一个身份标签与若干主题标签$/,
  );
  assert.deepEqual(missing.tags, { unknown: [], regions: [] });

  const regionless = auditOf(tagged(familyPlaced(['名臣'])));
  assert.deepEqual(codes(regionless), ['FAMILY_REGION_MISSING']);
  assert.match(
    regionless.problems[0].message,
    /^世家大族缺郡望地域标签；从受控词表 pipeline\/vocab\/collection-tags\.json 的地域组取一个：关中、河东$/,
  );
  // 世家不要求身份标签；词表内的标签齐全就没有标签待治项。
  const placed = auditOf(tagged(familyPlaced(['河东', '诗词'])));
  assert.deepEqual(codes(placed), []);
  assert.deepEqual(placed.tags, { unknown: [], regions: ['河东'] });
  assert.deepEqual(codes(auditOf(tagged(collection({ tags: ['帝王', '诗词'] })))), []);
});

test('标签门禁与其余硬门禁同一档：默认 error，切到警告态为 warning；draft 同样不查', () => {
  const entry = auditOf(tagged(collection({ tags: [FAMILY_COLLECTION_TAG, '散词'] })));
  const messages = collectionViewGateMessages([entry]);
  assert.deepEqual(
    messages.map(({ level, message }) => [level, message.slice(0, message.indexOf(']') + 1)]),
    [
      ['error', '[COLLECTION_GROUPS_COVERAGE]'],
      ['error', '[COLLECTION_TAG_UNKNOWN]'],
      ['error', '[COLLECTION_FAMILY_REGION_MISSING]'],
    ],
  );
  assert.deepEqual(
    collectionViewGateMessages([entry], false).map(({ level }) => level),
    ['warning', 'warning', 'warning'],
  );

  const draft = collection({ id: 'draft-series', status: 'draft', tags: ['散词'] });
  draft.members.forEach((item) => {
    item.featured = undefined;
  });
  assert.deepEqual(
    analyzeCollectionViewGates(
      tagged(draft, {
        collections: new Map(),
        draftCollections: new Map([[draft.id, draft]]),
      }),
    ),
    [],
  );
});

test('词表未加载时不做标签门禁；空词表把所有标签都当作词表外', () => {
  assert.deepEqual(codes(auditOf(library(collection()))), []);
  assert.equal(collectionTagIndex(undefined), undefined);
  const empty = analyzeCollectionViewGates({ ...library(collection({ tags: ['名臣'] })), collectionTags: [] });
  assert.deepEqual(codes(empty[0]), ['TAG_UNKNOWN']);
  assert.deepEqual(empty[0].tags, { unknown: ['名臣'], regions: [] });
});

test('汇总与缺口清单统计词表外标签：出现次数、去重个数、一次性个数，并逐组列出词表外的标签', () => {
  const inputs = [
    collection({ id: 'a', tags: ['名臣', '散词甲', '散词乙'] }),
    collection({ id: 'b', tags: ['散词甲', '散词丙'] }),
    collection({ id: 'c', tags: ['帝王'] }),
    collection({ id: 'd' }),
    familyPlaced([], { id: 'e' }),
    familyPlaced(['关中'], { id: 'f' }),
  ];
  const report = collectionGapReport(
    tagged(collection(), { collections: new Map(inputs.map((input) => [input.id, input])) }),
  );
  const { summary } = report;
  assert.deepEqual(summary.tags, { withUnknown: 2, unknownUses: 4, unknownTerms: 3, unknownSingles: 2 });
  assert.equal(summary.byCode.TAG_UNKNOWN, 2);
  assert.equal(summary.byCode.TAGS_MISSING, 1);
  assert.equal(summary.byCode.FAMILY_REGION_MISSING, 1);
  // 每项待治只有一个代码：按类求和等于总数。
  assert.equal(
    Object.values(summary.byCode).reduce((total, count) => total + count, 0),
    summary.problems,
  );
  const lines = formatGapReport(report).split('\n');
  assert.ok(
    lines.includes(
      '  tags：缺 tags 1 组、世家缺郡望地域标签 1 组、词表外词条 3 个（出现 4 次、涉及 2 组、一次性 2 个）',
    ),
  );
  assert.ok(lines.includes('  待治：tags 不在受控词表（散词甲、散词乙）'), lines.join('\n'));
  assert.ok(lines.includes('  待治：缺 tags'));
  assert.ok(lines.includes('  待治：世家缺郡望地域标签'));
  // 标签齐全的群像仍是「无缺口」。
  const clean = lines.indexOf('[c] 测试群像｜2 人｜非世家');
  assert.ok(clean > 0);
  assert.equal(lines[clean + 2], '  无缺口');
});

test('真实内容：清单覆盖 content/collections/ 的全部已发布群像，已引用数不超过已核验数', () => {
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
  const pipeline = loadPipeline(join(repoRoot, 'pipeline'));
  const audit = analyzeCollectionViewGates(pipeline);
  const published = publishedCollectionMarkdown(readCollectionMarkdown(join(repoRoot, 'content')))
    .map(({ collection }) => collection!.id)
    .sort((left, right) => left.localeCompare(right));
  assert.ok(published.length > 0);
  assert.deepEqual(
    audit.map(({ id }) => id),
    published,
  );
  for (const entry of audit) {
    assert.equal(entry.path, `content/collections/${entry.id}.md`, entry.id);
    assert.equal(entry.relations.verified, entry.relations.cited + entry.relations.missing.length, entry.id);
    assert.ok(entry.relations.cited >= 0 && entry.relations.cited <= entry.relations.verified, entry.id);
  }
  const report = collectionGapReport(pipeline);
  assert.equal(report.total, published.length);
  assert.equal(report.summary.relations.cited + report.summary.relations.missing, report.summary.relations.verified);
  // 严格态下 13 项硬门禁全部清零，仅允许软告警存在。
  const gateErrors = collectionViewGateMessages(audit).filter((message) => message.level === 'error');
  assert.deepEqual(gateErrors, []);
  // JSON 是给主控直接取 id 的，必须能完整往返，且只含已发布群像。
  assert.deepEqual(JSON.parse(JSON.stringify(report.p1g1)), report.p1g1);
  assert.ok(report.p1g1.ids.every((id) => published.includes(id)));
});
