import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import {
  compileCollectionDetails,
  compileCollectionSummaries,
  compileEraDetails,
  compileTopic,
  compilePersonDetails,
  compileEventDetails,
  compileEvent,
} from '../pipeline/compile';
import { formatCollectionIndex, formatCollectionMarkdown, parseCollectionMarkdown } from '../pipeline/collection-md';
import { checkCollectionGaps } from '../pipeline/collections-cli';
import { EVENT_TEMPLATE, formatEventIndex, formatEventMarkdown, parseEventMarkdown } from '../pipeline/event-md';
import { formatPersonMarkdown, parsePersonMarkdown } from '../pipeline/person-md';
import { loadPipeline } from '../pipeline/load';
import { validateCollectionDetail, validatePersonDetail } from '../src/contract';
import { lintEventMarkdownFiles } from '../pipeline/events-cli';
import {
  lintCollections,
  lintDiscovery,
  lintEventCompositionGraph,
  lintEventNameUniqueness,
  lintRegistryEvent,
  lintRegistryPerson,
  mergeTopicRelations,
} from '../pipeline/lint';
import type { PipelineData, RegistryEvent, RegistryPerson, TopicDraft } from '../pipeline/types';
import { FAMILY_COLLECTION_TAG, type RegistryCollection } from '../src/types';

const source = { work: '史记', part: '孔子世家', kind: 'classic' as const };

function person(overrides: Partial<RegistryPerson> = {}): RegistryPerson {
  return {
    id: 'test-person',
    name: '测试人物',
    display: '测试',
    birth: 700,
    birthAccuracy: 'exact',
    death: 760,
    deathAccuracy: 'exact',
    profile: 'brief',
    polity: ['tang'],
    gender: 'male',
    sources: [source],
    ...overrides,
  };
}

function event(overrides: Partial<RegistryEvent> = {}): RegistryEvent {
  return {
    id: 'battle',
    status: 'published',
    name: '会战',
    type: 'military',
    catalogs: ['military'],
    scale: 'battle',
    importance: 2,
    year: 757,
    yearAccuracy: 'exact',
    place: '某地',
    belligerents: ['tang', 'anshi'],
    sources: [{ work: '旧唐书', part: '郭子仪传', kind: 'classic' }],
    ...overrides,
  };
}

function composition(): RegistryEvent {
  return event({
    id: 'rebellion',
    type: 'rebellion',
    catalogs: ['history'],
    scale: undefined,
    year: 755,
    endYear: 763,
    endYearAccuracy: 'exact',
    place: undefined,
    belligerents: undefined,
    polity: ['tang'],
  });
}

function topic(relations: TopicDraft['relations']): TopicDraft {
  return {
    meta: { id: 'test', title: '测试', subtitle: '', range: [700, 800] },
    catalog: { region: 'cn', eras: ['test'], themes: ['test'] },
    lanes: [],
    people: [],
    relationTypes: [{ id: 'mentor', name: '师承', color: '#000000', dash: null, directed: true }],
    relations,
    events: [],
    views: [],
  };
}

function collection(overrides: Partial<RegistryCollection> = {}): RegistryCollection {
  return {
    id: 'test-series',
    status: 'draft',
    name: '测试系列',
    category: 'thought',
    summary: '用于测试的策展说明',
    members: [
      { id: 'test-person', order: 1 },
      { id: 'other-person', order: 2 },
    ],
    views: ['overview', 'members', 'timeline'],
    defaultView: 'overview',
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

test('群像缺口按 id、姓名或显示名、别名依次精确匹配，保留歧义与首次输入顺序', () => {
  const a = { id: 'first', name: '同名', display: '甲' };
  const b = { id: 'second', name: '同名', display: '乙' };
  const c = { id: 'third', name: 'first', display: '丙' };
  const people = [
    person({ ...a, aliases: ['共用'] }),
    person({ ...b, aliases: ['共用', '甲'] }),
    person({ ...c, aliases: ['同名'] }),
  ];
  const result = checkCollectionGaps(data({ people: new Map(people.map((p) => [p.id, p])) }), [
    'first、同名，甲',
    '共用,缺甲 first',
    '缺乙',
    '同名 缺甲',
    '，',
  ]);
  assert.deepEqual(result, {
    total: 6,
    matched: [
      { query: 'first', matches: [a] },
      { query: '同名', matches: [a, b] },
      { query: '甲', matches: [a] },
      { query: '共用', matches: [a, b] },
    ],
    missing: ['缺甲', '缺乙'],
  });
});

const eventContext = (events: RegistryEvent[]) => ({
  polityIds: new Set(['tang', 'anshi']),
  people: new Set(['test-person']),
  events: new Map(events.map((item) => [item.id, item])),
  publishedEventIds: new Set(events.map((item) => item.id)),
});

test('人物 works 与 experiences 经过 Markdown 格式化和 schema 往返', () => {
  const input = person({
    aliases: ['别名'],
    works: [{ id: 'poem', title: '一首诗', kind: 'poetry', sources: [source] }],
    experiences: [
      {
        id: 'arrival',
        label: '入京',
        year: 742,
        yearAccuracy: 'approx',
        yearNote: '史书只记天宝初',
        note: '入京待诏',
        sources: [source],
      },
    ],
  });
  const formatted = formatPersonMarkdown(input);
  const parsed = parsePersonMarkdown(formatted, 'content/tang/test-person.md');
  assert.deepEqual(parsed.messages, []);
  assert.deepEqual(parsed.person, input);
  assert.deepEqual(lintRegistryPerson(input, new Set(), new Set(['tang'])), []);
  assert.equal(Object.hasOwn(person(), 'works'), false);
});

test('人物扩展拒绝空可选数组、缺来源、精度说明和非法年份', () => {
  const input = person({
    works: [
      {
        id: 'bad',
        title: '作品',
        year: 0,
        yearAccuracy: 'approx',
        sources: [],
      },
    ],
    experiences: [
      {
        id: 'bad',
        label: '经历',
        year: 800,
        yearAccuracy: 'exact',
        endYear: 700,
        endYearAccuracy: 'exact',
        note: '逆序',
        sources: [],
      },
    ],
  });
  const messages = lintRegistryPerson(input, new Set(), new Set(['tang']))
    .map((item) => item.message)
    .join('\n');
  assert.match(messages, /year 必须是非零整数/);
  assert.match(messages, /yearNote/);
  assert.match(messages, /endYear 不得早于 year/);
  assert.match(messages, /至少需要一条 sources/);
  assert.equal(
    lintRegistryPerson(person({ works: [] }), new Set(), new Set(['tang'])).some((item) =>
      item.message.includes('数组至少需要 1 项'),
    ),
    true,
  );
  assert.equal(
    lintRegistryPerson(person({ experiences: [] }), new Set(), new Set(['tang'])).some((item) =>
      item.message.includes('数组至少需要 1 项'),
    ),
    true,
  );
});

test('事件 partOf 格式化保留 rebellion 类型并生成独立 components', () => {
  const parent = composition();
  const child = event({ partOf: [{ id: parent.id, note: '反攻组成会战', sources: [source] }] });
  const parsed = parseEventMarkdown(formatEventMarkdown(child), 'content/events/battle.md');
  assert.deepEqual(parsed.messages, []);
  assert.deepEqual(parsed.event?.partOf, child.partOf);
  assert.deepEqual(
    lintRegistryEvent(child, eventContext([parent, child])).filter((item) => item.level === 'error'),
    [],
  );
  const library = data({
    events: new Map([
      [parent.id, parent],
      [child.id, child],
    ]),
  });
  const compiled = [compileEvent(parent, []), compileEvent(child, [])];
  const parentDetail = compileEventDetails(library, compiled).find((item) => item.id === parent.id)!;
  assert.equal(parentDetail.type, 'rebellion');
  assert.deepEqual(parentDetail.children, []);
  assert.deepEqual(
    parentDetail.components.map((item) => item.event.id),
    [child.id],
  );
});

test('事件组合负例覆盖悬空、自引用、重复、非法组合和时间范围', () => {
  const parent = composition();
  const cases: Array<{ child: RegistryEvent; events: RegistryEvent[]; expected: RegExp }> = [
    {
      child: event({ partOf: [{ id: 'ghost', note: '无', sources: [source] }] }),
      events: [],
      expected: /不存在或不是已发布/,
    },
    {
      child: event({ partOf: [{ id: 'battle', note: '自引用', sources: [source] }] }),
      events: [],
      expected: /不能指向自己/,
    },
    {
      child: event({
        partOf: [
          { id: parent.id, note: '重复', sources: [source] },
          { id: parent.id, note: '重复', sources: [source] },
        ],
      }),
      events: [parent],
      expected: /不能重复/,
    },
    {
      child: event({ partOf: [{ id: parent.id, note: '无来源', sources: [] }] }),
      events: [parent],
      expected: /至少需要一条 sources/,
    },
    {
      child: event({ partOf: [{ id: parent.id, note: '', sources: [source] }] }),
      events: [parent],
      expected: /组成说明/,
    },
    {
      child: event({ year: 800, partOf: [{ id: parent.id, note: '越界', sources: [source] }] }),
      events: [parent],
      expected: /不相交/,
    },
    {
      child: event({ partOf: [{ id: 'battle-other', note: '非法组合', sources: [source] }] }),
      events: [event({ id: 'battle-other' })],
      expected: /不是允许的 span 组合/,
    },
  ];
  for (const { child, events, expected } of cases) {
    const messages = lintRegistryEvent(child, eventContext([...events, child]))
      .map((item) => item.message)
      .join('\n');
    assert.match(messages, expected);
  }
});

test('事件组合负例覆盖组合成员、循环和 draft 引用', () => {
  const parent = composition();
  const nested = event({
    id: 'nested',
    type: 'rebellion',
    catalogs: ['history'],
    scale: undefined,
    place: undefined,
    belligerents: undefined,
    polity: ['tang'],
    endYear: 760,
    endYearAccuracy: 'exact',
    partOf: [{ id: parent.id, note: '组合', sources: [source] }],
  });
  nested.polity = ['tang'];
  const child = event({ partOf: [{ id: nested.id, note: '组合中的组成战役', sources: [source] }] });
  assert.equal(
    lintRegistryEvent(child, eventContext([parent, nested, child])).some((item) => item.level === 'error'),
    false,
  );
  const noEnd = { ...nested, endYear: undefined, endYearAccuracy: undefined };
  const noEndMessages = lintRegistryEvent(child, eventContext([parent, noEnd, child]))
    .map((item) => item.message)
    .join('\n');
  assert.match(noEndMessages, /缺少 endYear/);
  assert.deepEqual(lintEventCompositionGraph(new Map([parent, nested, child].map((item) => [item.id, item]))), []);
  const cycle = composition();
  cycle.id = 'cycle';
  cycle.partOf = [{ id: 'cycle', note: '循环', sources: [source] }];
  assert.match(
    lintEventCompositionGraph(new Map([[cycle.id, cycle]]))
      .map((item) => item.message)
      .join('\n'),
    /循环/,
  );
  const draft = composition();
  draft.status = 'draft';
  const publishedChild = event({ partOf: [{ id: draft.id, note: '草稿', sources: [source] }] });
  const context = eventContext([draft, publishedChild]);
  context.publishedEventIds.delete(draft.id);
  assert.match(
    lintRegistryEvent(publishedChild, context)
      .map((item) => item.message)
      .join('\n'),
    /不存在或不是已发布/,
  );
  assert.equal(lintEventCompositionGraph(new Map([parent, child].map((item) => [item.id, item]))).length, 0);
});

test('事件组合遍历所有父引用分支并拒绝第二分支循环', () => {
  const first = composition();
  first.id = 'first';
  first.partOf = [{ id: 'third', note: '上层', sources: [source] }];
  const second = event({ id: 'second', partOf: [{ id: first.id, note: '第一分支', sources: [source] }] });
  const third = composition();
  third.id = 'third';
  third.partOf = [{ id: second.id, note: '第二分支闭合', sources: [source] }];
  const events = new Map([first, second, third].map((item) => [item.id, item]));
  assert.match(
    lintEventCompositionGraph(events)
      .map((item) => item.message)
      .join('\n'),
    /循环/,
  );
  assert.match(
    lintEventMarkdownFiles(
      [first, second, third].map((item) => ({ path: `content/events/${item.id}.md`, event: item, messages: [] })),
      new Set(['tang', 'anshi']),
      new Set(),
    )
      .map((item) => item.message)
      .join('\n'),
    /循环/,
  );
});

test('独立 events:check 拒绝 published 子事件引用 draft 组合', () => {
  const draft = composition();
  draft.status = 'draft';
  const child = event({ partOf: [{ id: draft.id, note: '引用草稿组合', sources: [source] }] });
  const messages = lintEventMarkdownFiles(
    [draft, child].map((item) => ({ path: `content/events/${item.id}.md`, event: item, messages: [] })),
    new Set(['tang', 'anshi']),
    new Set(),
  );
  assert.match(messages.map((item) => item.message).join('\n'), /不存在或不是已发布/);
});

test('独立 events:check 对解析失败文件返回错误而不是 TypeError', () => {
  const messages = lintEventMarkdownFiles(
    [
      {
        path: 'content/events/broken.md',
        messages: [{ level: 'error', path: 'content/events/broken.md', message: '缺少文首' }],
      },
    ],
    new Set(),
    new Set(),
  );
  assert.equal(messages[0].message, '缺少文首');
});

test('draft Collection 在真实加载路径完整校验但不进入发布集合', () => {
  const root = mkdtempSync(join(tmpdir(), 'lantai-m15-draft-collection-'));
  const pipelineRoot = join(root, 'pipeline');
  const contentRoot = join(root, 'content');
  for (const directory of ['registry/people', 'topics/test', 'vocab'])
    mkdirSync(join(pipelineRoot, directory), { recursive: true });
  mkdirSync(join(contentRoot, 'collections'), { recursive: true });
  mkdirSync(join(contentRoot, 'events'), { recursive: true });
  writeFileSync(join(pipelineRoot, 'topics.json'), '["test"]');
  for (const vocab of ['regions', 'eras', 'themes', 'categories', 'polities', 'dynasties', 'collection-categories']) {
    writeFileSync(
      join(pipelineRoot, `vocab/${vocab}.json`),
      vocab === 'collection-categories' ? '[{"id":"thought","name":"思想"}]' : '[]',
    );
  }
  writeFileSync(join(pipelineRoot, 'topics/test/topic.json'), JSON.stringify(topic([])));
  writeFileSync(join(pipelineRoot, 'topics/test/candidates.json'), '{"people":[]}');
  copyFileSync('content/_template.md', join(contentRoot, '_template.md'));
  copyFileSync('content/_template-full.md', join(contentRoot, '_template-full.md'));
  writeFileSync(join(contentRoot, '_template-event.md'), formatEventMarkdown(EVENT_TEMPLATE));
  writeFileSync(join(contentRoot, 'events.md'), formatEventIndex([]));
  copyFileSync('content/_template-collection.md', join(contentRoot, '_template-collection.md'));
  writeFileSync(join(contentRoot, 'collections.md'), formatCollectionIndex([]));
  writeFileSync(
    join(contentRoot, 'collections/draft-series.md'),
    formatCollectionMarkdown(
      collection({
        id: 'draft-series',
        events: ['missing-event'],
        relations: [{ source: 'test-person', target: 'other-person', type: 'mentor' }],
        views: ['overview', 'members', 'timeline', 'relations', 'events'],
      }),
    ),
  );
  const loaded = loadPipeline(pipelineRoot);
  assert.equal(loaded.collections.size, 0);
  assert.equal(loaded.draftCollections.size, 1);
  const messages = lintCollections(loaded)
    .map((item) => item.message)
    .join('\n');
  assert.match(messages, /成员不存在/);
  assert.match(messages, /事件引用不存在或未发布/);
  assert.match(messages, /关系引用无法解析/);
});

test('Collection draft 格式化和发布编译校验引用，不静默过滤', () => {
  const input = collection({ body: '系列正文' });
  const parsed = parseCollectionMarkdown(formatCollectionMarkdown(input), 'content/collections/test-series.md');
  assert.deepEqual(parsed.messages, []);
  assert.deepEqual(parsed.collection, input);
  assert.equal(parsed.collection?.status, 'draft');
  const people = [person(), person({ id: 'other-person' })];
  const library = data({
    collections: new Map([[input.id, input]]),
    people: new Map(people.map((item) => [item.id, item])),
  });
  assert.equal(compileCollectionDetails(library, [])[0].people.length, 2);
  const ghost = collection({
    id: 'ghost-series',
    members: [
      { id: 'ghost', order: 1 },
      { id: 'test-person', order: 2 },
    ],
  });
  library.collections.set(ghost.id, ghost);
  assert.match(
    lintCollections(library)
      .map((item) => item.message)
      .join('\n'),
    /成员不存在 ghost/,
  );
  assert.throws(() => compileCollectionDetails(library, []), /成员不存在 ghost/);
});

test('Collection 校验空可选、重复成员、事件和视图引用', () => {
  const people = new Map([person(), person({ id: 'other-person' })].map((item) => [item.id, item]));
  const library = data({ people });
  const invalid = collection({
    id: 'invalid',
    events: [],
    views: ['overview', 'members', 'timeline', 'relations'],
    relations: [],
    path: [{ label: '冲突', person: 'test-person', event: 'battle' }],
  });
  library.collections.set(invalid.id, invalid);
  const messages = lintCollections(library)
    .map((item) => item.message)
    .join('\n');
  assert.match(messages, /数组至少需要 1 项/);
  assert.match(messages, /relations 视图需要至少一条关系/);
  assert.match(messages, /至多一个 person 或 event/);
  const duplicate = collection({
    id: 'duplicate',
    members: [
      { id: 'test-person', order: 1 },
      { id: 'test-person', order: 1 },
    ],
  });
  library.collections.set(duplicate.id, duplicate);
  assert.match(
    lintCollections(library)
      .map((item) => item.message)
      .join('\n'),
    /重复成员/,
  );
});

const comparison = {
  topic: '名单差异',
  kind: 'variant' as const,
  history: '正文所录',
  alternate: '另一版本所录',
  alternateLabel: '异本',
  sources: [source],
};

test('Collection 扩展字段往返，并分别编译正式成员和关联人物', () => {
  const relation = { source: 'guide', target: 'test-person', type: 'mentor' };
  const input = collection({
    status: 'published',
    aliases: ['系列别名'],
    listType: 'traditional',
    listBasis: '据传世名录',
    relatedPeople: [{ id: 'guide', role: '引荐者', featured: true }],
    relations: [relation],
    path: [{ label: '从引荐者读起', person: 'guide' }],
    comparisons: [comparison],
    dynasties: ['tang'],
  });
  const parsed = parseCollectionMarkdown(formatCollectionMarkdown(input), 'content/collections/test-series.md');
  assert.deepEqual(parsed.messages, []);
  assert.deepEqual(parsed.collection, input);

  const people = [
    person({ aliases: ['系列别名', '同名'] }),
    person({ id: 'other-person', name: input.name }),
    person({ id: 'guide', name: '引荐人', display: '引荐', aliases: ['同名', '别称'] }),
    person({ id: 'outside' }),
  ];
  const library = data({
    people: new Map(people.map((p) => [p.id, p])),
    topics: [topic([{ ...relation, note: '授业' }])],
    dynasties: [{ id: 'tang', name: '唐', from: 618, to: 907 }],
    collections: new Map([[input.id, input]]),
  });
  assert.deepEqual(lintCollections(library), []);
  const [summary] = compileCollectionSummaries(library);
  assert.equal(summary.listType, input.listType);
  assert.deepEqual(summary.dynasties, input.dynasties);
  assert.equal(summary.memberCount, 2);
  assert.deepEqual(summary.featuredMembers, []);
  assert.deepEqual(summary.memberSearchTerms, ['测试人物', '测试', '同名', '引荐人', '引荐', '别称']);
  const [detail] = compileCollectionDetails(library, []);
  assert.equal(detail.listBasis, input.listBasis);
  assert.deepEqual(detail.comparisons, [comparison]);
  assert.deepEqual(
    detail.people.map((p) => p.id),
    ['test-person', 'other-person'],
  );
  assert.deepEqual(
    detail.relatedPeopleRecords?.map((p) => p.id),
    ['guide'],
  );
  assert.deepEqual(
    detail.resolvedRelations.map(({ source, target, type }) => ({ source, target, type })),
    [relation],
  );
  for (const p of compilePersonDetails(library, [])) {
    assert.deepEqual(p.collections, p.id === 'outside' ? [] : [input.id], p.id);
  }
});

test('世家分组保留可选成员归组；人物可同时是本族成员及另一家的姻亲', () => {
  const listed = collection({
    tags: [FAMILY_COLLECTION_TAG],
    memberGroups: [{ id: 'branch', name: '一支', basis: '本传记载。', sources: [source] }],
    members: [
      { id: 'test-person', order: 1, groupId: 'branch' },
      { id: 'other-person', order: 2 },
    ],
  });
  const linked = collection({
    id: 'another-family',
    tags: [FAMILY_COLLECTION_TAG],
    members: [
      { id: 'other-person', order: 1 },
      { id: 'third-person', order: 2 },
    ],
    relatedPeople: [{ id: 'test-person', role: '姻亲' }],
  });
  const ordinary = collection({ id: 'ordinary' });
  const library = data({
    collections: new Map([listed, linked, ordinary].map((item) => [item.id, item])),
    people: new Map(['test-person', 'other-person', 'third-person', 'outside'].map((id) => [id, person({ id })])),
  });
  const parsed = parseCollectionMarkdown(formatCollectionMarkdown(listed), 'test-series.md');
  assert.deepEqual(parsed.messages, []);
  assert.deepEqual(parsed.collection, listed);
  assert.deepEqual(lintCollections(library), []);
  const [detail] = compileCollectionDetails(library, []);
  assert.deepEqual(detail.memberGroups, listed.memberGroups);
  assert.deepEqual(validateCollectionDetail(detail), []);
  const [, summary] = compileCollectionSummaries(library);
  assert.deepEqual(summary.memberIds, ['other-person', 'third-person']);
  assert.equal(summary.memberCount, 2);
  const people = compilePersonDetails(library, []);
  const both = people.find((p) => p.id === 'test-person')!;
  assert.deepEqual(both.collections, ['another-family', 'ordinary', 'test-series']);
  assert.deepEqual(both.familyLinks, [
    { collectionId: linked.id, kind: 'related', role: '姻亲' },
    { collectionId: listed.id, kind: 'member' },
  ]);
  assert.deepEqual(validatePersonDetail(both), []);
  assert.ok(
    validatePersonDetail({ ...both, familyLinks: [{ collectionId: linked.id, kind: 'related', role: '' }] }).length,
  );
  assert.equal(people.find((p) => p.id === 'outside')?.familyLinks, undefined);
});

test('重复、空置或未声明的成员分组不能通过登记和详情校验', () => {
  const group = { id: 'empty', name: '一支', basis: '本传记载。', sources: [source] };
  const input = collection({
    memberGroups: [group, group],
    members: [
      { id: 'test-person', order: 1, groupId: 'absent' },
      { id: 'other-person', order: 2 },
    ],
  });
  const library = data({
    collections: new Map([[input.id, input]]),
    people: new Map(input.members.map(({ id }) => [id, person({ id })])),
  });
  const [detail] = compileCollectionDetails(library, []);
  for (const problems of [lintCollections(library).map((m) => m.message), validateCollectionDetail(detail)]) {
    assert.ok(problems.includes('重复成员分组 empty'));
    assert.ok(problems.includes('成员 test-person 引用不存在的分组 absent'));
    assert.ok(problems.includes('成员分组 empty 没有成员'));
  }
});

test('旧 Collection 不输出未声明的扩展字段或空搜索词', () => {
  const input = collection({ name: '测试人物', aliases: ['测试'] });
  const library = data({
    people: new Map(input.members.map(({ id }) => [id, person({ id })])),
    collections: new Map([[input.id, input]]),
  });
  const [summary] = compileCollectionSummaries(library);
  for (const key of ['listType', 'dynasties', 'memberSearchTerms']) assert.ok(!Object.hasOwn(summary, key));
  assert.ok(!Object.hasOwn(compileCollectionDetails(library, [])[0], 'relatedPeopleRecords'));
});

test('Collection 拒绝重复、重叠、缺失的关联人物及未收录的关系端点和路径', () => {
  const relation = { source: 'outside', target: 'other-person', type: 'mentor' };
  const input = collection({
    relatedPeople: ['test-person', 'ghost', 'ghost'].map((id) => ({ id, role: '引荐者' })),
    relations: [relation],
    path: [{ label: '外部', person: 'outside' }],
  });
  const library = data({
    collections: new Map([[input.id, input]]),
    topics: [topic([{ ...relation, note: '授业' }])],
    people: new Map(['test-person', 'other-person', 'outside'].map((id) => [id, person({ id })])),
  });
  const messages = lintCollections(library)
    .map((item) => item.message)
    .join('\n');
  for (const error of [
    /重复关联人物 ghost/,
    /关联人物与成员重叠 test-person/,
    /关联人物不存在 ghost/,
    /端点必须是成员或关联人物/,
    /探索步骤引用未收录人物 outside/,
  ])
    assert.match(messages, error);
  assert.throws(() => compileCollectionDetails(library, []), /关联人物不存在 ghost/);
  assert.deepEqual(
    compileCollectionDetails({ ...library, collections: new Map([[input.id, { ...input, relatedPeople: [] }]]) }, [])[0]
      .resolvedRelations,
    [],
  );
});

test('Collection Markdown 检查各条对照的出处字段与 kind，容忍结构错误以供 schema 报错', () => {
  const markdown = formatCollectionMarkdown(collection()).replace(
    'sources:',
    [
      'comparisons:',
      '  - null',
      '  - sources: 非数组',
      '  - sources:',
      '      - work: 书目',
      '        kind: oral',
      '        extra: 未知字段',
      'sources:',
    ].join('\n'),
  );
  const messages = parseCollectionMarkdown(markdown, 'test-series.md')
    .messages.map((item) => item.message)
    .join('\n');
  assert.match(messages, /comparisons\[1\].sources 必须是数组/);
  assert.match(messages, /comparisons\[2\].sources 出处字段 extra/);
  assert.match(messages, /comparisons\[2\].sources 出处 kind/);
});

test('Collection schema 约束新字段，lint 检查对照出处', () => {
  const input = collection({
    listType: 'other',
    listBasis: '',
    relatedPeople: [{ id: 'guide', extra: true }],
    comparisons: [{ ...comparison, kind: 'other', alternate: '', extra: true, sources: [source, source] }],
  } as unknown as Partial<RegistryCollection>);
  const messages = lintCollections(data({ collections: new Map([[input.id, input]]) }))
    .map((item) => item.path + ': ' + item.message)
    .join('\n');
  for (const error of [
    /listType: 取值/,
    /listBasis: 字符串长度/,
    /relatedPeople\[0\]: 缺少必填字段 role/,
    /relatedPeople\[0\]: 字段 extra/,
    /comparisons\[0\].kind: 取值/,
    /comparisons\[0\].alternate: 字符串长度/,
    /comparisons\[0\]: 字段 extra/,
    /comparisons\[0\].sources 不能有重复出处/,
  ])
    assert.match(messages, error);
});

test('Collection 只对已发布的名单依据与对照文本检查占位符', () => {
  for (const field of ['listBasis', 'topic', 'history', 'alternate', 'alternateLabel']) {
    const input = collection(
      field === 'listBasis' ? { listBasis: '待填' } : { comparisons: [{ ...comparison, [field]: 'TBD' }] },
    );
    const library = data({ collections: new Map([[input.id, input]]) });
    const hasPlaceholder = () => lintCollections(library).some((item) => item.message.includes('占位文本'));
    assert.equal(hasPlaceholder(), false, field);
    input.status = 'published';
    assert.equal(hasPlaceholder(), true, field);
  }
});

test('关系主键按方向区分，note 合并且冲突定义报错', () => {
  const directed = topic([{ source: 'a', target: 'b', type: 'mentor', note: '第一份', since: 730 }]);
  const duplicate = topic([{ source: 'a', target: 'b', type: 'mentor', note: '第二份', since: 730 }]);
  const merged = mergeTopicRelations([directed, duplicate]);
  assert.deepEqual(merged.messages, []);
  assert.deepEqual(merged.relations[0].notes, ['第一份', '第二份']);
  const conflict = topic([{ source: 'a', target: 'b', type: 'mentor', note: '冲突', since: 731 }]);
  assert.match(
    mergeTopicRelations([directed, conflict])
      .messages.map((item) => item.message)
      .join('\n'),
    /since 冲突/,
  );
  const reversed = topic([{ source: 'b', target: 'a', type: 'mentor', note: '反向', since: 730 }]);
  assert.equal(mergeTopicRelations([directed, reversed]).relations.length, 2);
  const missing = topic([{ source: 'a', target: 'b', type: 'mentor', note: '未知', since: undefined }]);
  assert.equal(mergeTopicRelations([directed, missing]).messages.length, 0);
  assert.equal(mergeTopicRelations([directed, missing]).relations[0].since, 730);
});

test('跨专题亲缘保留出处，不创造专题席位；群像可以反向引用', () => {
  const parentTopic = { ...topic([]), people: [{ id: 'test-person', lane: 'first' }] };
  const childTopic = {
    ...topic([]),
    meta: { ...topic([]).meta, id: 'later' },
    people: [{ id: 'other-person', lane: 'second' }],
  };
  const topics = [parentTopic, childTopic];
  const kin = { source: 'test-person', target: 'other-person', note: '前者为后者之父。', citation: '某书·某传' };
  const result = mergeTopicRelations(topics, [kin]);
  assert.deepEqual(result.messages, []);
  assert.deepEqual(result.relations[0].notes, ['前者为后者之父。（某书·某传）']);
  assert.deepEqual(result.relations[0].topicIds, []);
  assert.equal(result.relations[0].directed, false);
  const input = collection({ relations: [{ source: kin.target, target: kin.source, type: 'kin' }] });
  const people = new Map([person(), person({ id: 'other-person' })].map((p) => [p.id, p]));
  assert.equal(
    lintCollections(data({ topics, people, crossTopicKin: [kin], collections: new Map([[input.id, input]]) })).some(
      (entry) => entry.message.includes('无法解析'),
    ),
    false,
  );
  assert.match(
    mergeTopicRelations(topics, [kin, { ...kin, source: kin.target, target: kin.source }]).messages[0].message,
    /重复/,
  );
  assert.match(mergeTopicRelations(topics, [{ ...kin, citation: '' }]).messages[0].message, /出处/);
  assert.match(mergeTopicRelations(topics, [{ ...kin, target: 'missing' }]).messages[0].message, /已登记/);
  assert.match(
    mergeTopicRelations([{ ...parentTopic, people: [...parentTopic.people, ...childTopic.people] }], [kin]).messages[0]
      .message,
    /共同专题/,
  );
});

test('Collection directed 关系拒绝反向引用，不静默改写方向', () => {
  const directed = topic([{ source: 'test-person', target: 'other-person', type: 'mentor', note: '明确授受' }]);
  const people = new Map([person(), person({ id: 'other-person' })].map((item) => [item.id, item]));
  const input = collection({
    id: 'directed-series',
    relations: [{ source: 'other-person', target: 'test-person', type: 'mentor' }],
    views: ['overview', 'members', 'timeline', 'relations'],
  });
  const library = data({ people, topics: [directed], collections: new Map([[input.id, input]]) });
  assert.match(
    lintCollections(library)
      .map((item) => item.message)
      .join('\n'),
    /关系引用无法解析/,
  );
});

test('首页编辑事件引用校验重复项和不存在的 event id', () => {
  const library = data({
    events: new Map([['battle', event()]]),
    homeEditorial: { dynasties: [], collections: [], events: ['battle', 'battle', 'ghost'] },
  });
  const messages = lintDiscovery(library)
    .filter((item) => item.level === 'error')
    .map((item) => item.message)
    .join('\n');
  assert.match(messages, /events 不能有重复推荐/);
  assert.match(messages, /推荐事件不存在或未发布 ghost/);
});

test('事件 name 重复是缺陷：同一事件只能有一个 canonical 实体', () => {
  const a = event({ id: 'same-name-a', name: '同名事件' });
  const b = event({ id: 'same-name-b', name: '同名事件' });
  const messages = lintEventNameUniqueness(
    new Map([
      [a.id, a],
      [b.id, b],
    ]),
    new Map(),
  )
    .map((item) => item.message)
    .join('\n');
  assert.match(messages, /事件 name 重复/);
  assert.match(messages, /same-name-a, same-name-b/);

  const ok = lintEventNameUniqueness(new Map([[a.id, a]]), new Map());
  assert.deepEqual(ok, []);
});

test('无专题时代按政权时间窗与建国者去重排序，排除跨朝同名标签并保留有专题时代原逻辑', () => {
  const people = [
    person({ id: 'undated', polity: ['mongol'], birth: undefined, birthAccuracy: 'unknown', death: 760 }),
    person({ id: 'founder', polity: ['yuan'], birth: 660, death: 720 }),
    person({ id: 'also-founder', polity: ['mongol'] }),
    person({ id: 'earliest', polity: ['mongol'], birth: 680 }),
    person({ id: 'later-death-only', polity: ['mongol'], birth: undefined, birthAccuracy: 'unknown', death: 1755 }),
    person({ id: 'later-span', polity: ['mongol'], birth: 1507, death: 1582 }),
    person({
      id: 'no-dates',
      polity: ['mongol'],
      birth: undefined,
      birthAccuracy: 'unknown',
      death: undefined,
      deathAccuracy: 'unknown',
    }),
    person({
      id: 'active',
      polity: ['mongol'],
      birth: undefined,
      death: undefined,
      birthAccuracy: 'unknown',
      deathAccuracy: 'unknown',
      experiences: [
        {
          id: 'participate',
          label: '亲历会战',
          personalActivity: true,
          event: 'battle',
          yearAccuracy: 'unknown',
          note: '亲历会战',
          sources: [source],
        },
      ],
    }),
    person({ id: 'outside', polity: ['test'] }),
  ];
  const draft = topic([]);
  draft.people = [{ id: 'founder', lane: 'members' }];
  const library = data({
    dynasties: ['mongol', 'test', 'xia'].map((id) => ({ id, name: id, from: 650, to: 800 })),
    dynastyProfiles: new Map([
      [
        'mongol',
        {
          id: 'mongol',
          group: 'song-liao-jin-yuan',
          founders: [{ id: 'founder' }, { id: 'also-founder' }],
          sources: [source],
        },
      ],
    ]),
    people: new Map(people.map((p) => [p.id, p])),
    events: new Map([['battle', event()]]),
    topics: [draft],
  });
  const [mongol, withTopic, empty] = compileEraDetails(library, [compileTopic(library, 'test')], []);
  assert.deepEqual(
    mongol.people.map((p) => p.id),
    ['founder', 'earliest', 'also-founder', 'active', 'undated'],
  );
  assert.equal(mongol.personCount, 5);
  assert.deepEqual(
    withTopic.people.map((p) => p.id),
    ['founder'],
  );
  assert.equal(empty.personCount, 0);
});
