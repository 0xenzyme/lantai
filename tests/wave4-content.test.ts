import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  compileAll,
  compileConceptDetails,
  compileConceptSummaries,
  compilePathDetails,
  compilePathSummaries,
  compileWorkIndex,
} from '../pipeline/compile';
import { parseConceptMarkdown } from '../pipeline/concept-md';
import { lintConcepts, lintPaths } from '../pipeline/lint';
import { loadPipeline } from '../pipeline/load';
import { parsePathMarkdown } from '../pipeline/path-md';
import type {
  PipelineData,
  RegistryConcept,
  RegistryEvent,
  RegistryPerson,
  RegistryReadingPath,
} from '../pipeline/types';
import {
  validateCatalog,
  validateCollectionDetail,
  validateConceptDetail,
  validateConceptIndex,
  validatePathDetail,
  validatePathIndex,
  validatePersonDetail,
  validateWorkIndex,
} from '../src/contract';
import { loadConceptDetail, loadConceptIndex, loadPathDetail, loadPathIndex, loadWorkIndex } from '../src/loader';
import {
  loadConcept,
  loadPath,
  loadSiteLibrary,
  retryConcept,
  retryPath,
  retrySiteData,
  SITE_DATA_ALL,
} from '../src/site/data';
import type {
  Catalog,
  CollectionDetail,
  ConceptDetail,
  ConceptIndex,
  PersonDetail,
  ReadingPathDetail,
  ReadingPathIndex,
  WorkIndex,
} from '../src/types';

function read<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

function sampleData(overrides: Partial<PipelineData> = {}): PipelineData {
  return {
    order: [],
    regions: [],
    eras: [],
    themes: [],
    categories: [],
    polities: [{ id: 'song', name: '宋' }],
    dynasties: [{ id: 'song', name: '宋', from: 960, to: 1279 }],
    places: [
      {
        id: 'luoyang',
        name: '洛阳',
        modernName: '今河南洛阳',
        aliases: ['东都'],
        region: 'zhongyuan',
        kind: 'capital',
        summary: '历代古都',
      },
    ],
    dynastyProfiles: new Map(),
    dynastyProfilePaths: new Map(),
    homeEditorial: { dynasties: [], collections: [], events: [] },
    collectionCategories: [{ id: 'literature', name: '文学与艺术' }],
    people: new Map(),
    personPaths: new Map(),
    events: new Map(),
    eventPaths: new Map(),
    collections: new Map(),
    collectionPaths: new Map(),
    draftCollections: new Map(),
    draftCollectionPaths: new Map(),
    concepts: new Map(),
    conceptPaths: new Map(),
    draftConcepts: new Map(),
    draftConceptPaths: new Map(),
    paths: new Map(),
    pathPaths: new Map(),
    draftPaths: new Map(),
    draftPathPaths: new Map(),
    topics: [],
    candidates: new Map(),
    ...overrides,
  };
}

function makePerson(id: string, name: string): RegistryPerson {
  return {
    id,
    name,
    display: name,
    birthAccuracy: 'unknown',
    deathAccuracy: 'unknown',
    profile: 'brief',
    polity: ['song'],
    gender: 'male',
    sources: [{ work: '宋史', part: '卷一', kind: 'classic' }],
  };
}

function makeEvent(id: string, name: string): RegistryEvent {
  return {
    id,
    status: 'published',
    name,
    type: 'institutional',
    catalogs: ['history'],
    importance: 3,
    year: 1069,
    yearAccuracy: 'exact',
    polity: ['song'],
    sources: [{ work: '宋史', part: '卷十四', kind: 'classic' }],
  };
}

test('王安石作品补齐，唐宋八大家与三曹激活 works 视图且通过契约校验', () => {
  const wang = read<PersonDetail>('public/data/people/wang-anshi.json');
  assert.deepEqual(validatePersonDetail(wang, 'wang-anshi'), []);
  assert.deepEqual(
    (wang.works ?? []).map((work) => work.id),
    ['shang-renzong-huangdi-yanshishu', 'san-jing-xinyi', 'zi-shuo', 'wang-anshi-ji'],
  );
  assert.equal(wang.works?.[0].year, 1058);
  assert.equal(wang.works?.[1].year, 1075);

  const baDaJia = read<CollectionDetail>('public/data/collections/tang-song-ba-da-jia.json');
  assert.deepEqual(validateCollectionDetail(baDaJia, 'tang-song-ba-da-jia'), []);
  assert.ok(baDaJia.views.includes('works'));

  const sanCao = read<CollectionDetail>('public/data/collections/san-cao.json');
  assert.deepEqual(validateCollectionDetail(sanCao, 'san-cao'), []);
  assert.deepEqual(
    sanCao.members.map((member) => member.id),
    ['cao-cao', 'cao-pi', 'cao-zhi'],
  );
  // 三曹挂了 4 条纪事，Phase 0 补开 events 视图；works 视图自 Wave 4 起开放。
  assert.deepEqual(sanCao.views, ['overview', 'members', 'timeline', 'relations', 'events', 'works']);
  assert.deepEqual(sanCao.dynasties, ['eastern-han', 'three-kingdoms']);
  assert.equal(sanCao.resolvedRelations.length, 3);
  for (const member of sanCao.people) {
    const detail = read<PersonDetail>(`public/data/people/${member.id}.json`);
    assert.ok((detail.works ?? []).length > 0, `${member.id} 应有作品`);
    assert.ok(detail.collections.includes('san-cao'), `${member.id} 应反向关联 san-cao`);
  }
});

test('works.json 聚合全站作品并通过契约与异常校验', () => {
  const workIndex = read<WorkIndex>('public/data/works.json');
  assert.deepEqual(validateWorkIndex(workIndex), []);
  assert.ok(workIndex.works.length > 1000, `全站作品数应大于 1000，实际为 ${workIndex.works.length}`);

  const wangWork = workIndex.works.find(
    (work) => work.authorId === 'wang-anshi' && work.id === 'shang-renzong-huangdi-yanshishu',
  );
  assert.ok(wangWork);
  assert.equal(wangWork.authorName, '王安石');
  assert.equal(wangWork.year, 1058);
  assert.ok(wangWork.collectionIds.includes('tang-song-ba-da-jia'));

  const caoWork = workIndex.works.find((work) => work.authorId === 'cao-pi' && work.id === 'dian-lun');
  assert.ok(caoWork);
  assert.ok(caoWork.collectionIds.includes('san-cao'));

  // 同名本地作品 id 在不同作者名下共存（如《汉书》在班固与班昭名下）
  const hanshuEntries = workIndex.works.filter((work) => work.id === 'han-shu');
  assert.ok(hanshuEntries.length >= 2);

  // 契约校验拒绝重复 (authorId, id) 与 year=0
  const dupProblems = validateWorkIndex({
    contractVersion: 1,
    works: [
      { id: 'w1', title: '作品甲', authorId: 'a1', authorName: '作者', collectionIds: [] },
      { id: 'w1', title: '作品甲', authorId: 'a1', authorName: '作者', year: 0, collectionIds: [] },
    ],
  });
  assert.ok(dupProblems.some((msg) => msg.includes('重复')));
  assert.ok(dupProblems.some((msg) => msg.includes('year 无效')));
});

test('制度与概念实体通过 Markdown 解析、跨实体 lint 与编译契约校验', () => {
  const data = loadPipeline('pipeline');
  assert.equal(lintConcepts(data).filter((item) => item.level === 'error').length, 0);

  const expectedConceptIds = [
    'junxian-zhi',
    'keju-zhi',
    'lixue-xinxue',
    'neige-zhi',
    'qingmiao-yifa',
    'sansheng-liubu',
    'tuien-ling',
    'weisuo-zhi',
  ];
  const conceptIndex = read<ConceptIndex>('public/data/concepts.json');
  assert.deepEqual(validateConceptIndex(conceptIndex), []);
  assert.ok(conceptIndex.concepts.length >= 16);
  const conceptIds = conceptIndex.concepts.map((item) => item.id);
  for (const id of expectedConceptIds) {
    assert.ok(conceptIds.includes(id), `concepts.json 缺少 ${id}`);
  }

  for (const id of conceptIds) {
    const mdPath = `content/concepts/${id}.md`;
    const parsed = parseConceptMarkdown(readFileSync(mdPath, 'utf8'), mdPath);
    assert.deepEqual(parsed.messages, [], mdPath);
    const detail = read<ConceptDetail>(`public/data/concepts/${id}.json`);
    assert.deepEqual(validateConceptDetail(detail, id), [], id);
  }

  const qingmiao = read<ConceptDetail>('public/data/concepts/qingmiao-yifa.json');
  assert.deepEqual(
    qingmiao.proponentRecords.map((p) => p.id),
    ['wang-anshi', 'zeng-bu'],
  );
  assert.deepEqual(
    qingmiao.opponentRecords.map((p) => p.id),
    ['sima-guang', 'su-shi', 'su-zhe'],
  );
  assert.deepEqual(
    qingmiao.eventRecords.map((e) => e.id),
    ['xining-bianfa', 'yuanyou-genghua'],
  );
  assert.ok(qingmiao.collectionRecords.some((c) => c.id === 'tang-song-ba-da-jia'));
  assert.ok(qingmiao.collectionRecords.some((c) => c.id === 'san-su'));

  // 负向校验：不存在的人物/朝代/事件、year=0、占位文本
  const badConcept: RegistryConcept = {
    id: 'bad-concept',
    status: 'published',
    name: '待填制度',
    category: 'politics',
    summary: '说明',
    dynasties: ['missing-era'],
    proponents: [{ id: 'wang-anshi', role: '推行' }],
    opponents: [
      { id: 'wang-anshi', role: '同时反对' },
      { id: 'missing-person', role: '反对' },
    ],
    evolution: [{ era: '宋', year: 0, yearAccuracy: 'exact', label: '节点', note: '说明' }],
    events: ['missing-event'],
    collections: ['missing-collection'],
    sources: [{ work: '宋史', part: '卷一', kind: 'classic' }],
  };
  const lintMsgs = lintConcepts(
    sampleData({
      people: new Map([['wang-anshi', makePerson('wang-anshi', '王安石')]]),
      concepts: new Map([[badConcept.id, badConcept]]),
    }),
  ).map((item) => item.message);
  assert.ok(lintMsgs.some((msg) => msg.includes('missing-era')));
  assert.ok(lintMsgs.some((msg) => msg.includes('不能同时出现在 proponents 与 opponents')));
  assert.ok(lintMsgs.some((msg) => msg.includes('missing-person')));
  assert.ok(lintMsgs.some((msg) => msg.includes('year 不能为 0')));
  assert.ok(lintMsgs.some((msg) => msg.includes('missing-event')));
  assert.ok(lintMsgs.some((msg) => msg.includes('missing-collection')));
  assert.ok(lintMsgs.some((msg) => msg.includes('占位文本')));
});

test('问题导读切片与 Catalog.homePaths 通过校验、编译并保持首页首包精简', () => {
  const data = loadPipeline('pipeline');
  assert.equal(lintPaths(data).filter((item) => item.level === 'error').length, 0);

  const expectedPathIds = [
    'yifa-zhizheng',
    'kaiguo-yu-tongyi',
    'gongyuan-755-shengtang',
    'yuan-dadu-zhili',
    'shangyang-yu-qinwei',
    'xiaowendi-qiandu-luoyang',
    'zhangjuzheng-yu-shoufu',
    'kangyongqian-mizhe-junji',
  ];
  const pathIndex = read<ReadingPathIndex>('public/data/paths.json');
  assert.deepEqual(validatePathIndex(pathIndex), []);
  assert.ok(pathIndex.paths.length >= 10);
  const pathIds = pathIndex.paths.map((item) => item.id);
  for (const id of expectedPathIds) {
    assert.ok(pathIds.includes(id), `paths.json 缺少 ${id}`);
  }

  for (const id of pathIds) {
    const mdPath = `content/paths/${id}.md`;
    const parsed = parsePathMarkdown(readFileSync(mdPath, 'utf8'), mdPath);
    assert.deepEqual(parsed.messages, [], mdPath);
    const detail = read<ReadingPathDetail>(`public/data/paths/${id}.json`);
    assert.deepEqual(validatePathDetail(detail, id), [], id);
    assert.ok(detail.steps.length >= 3 && detail.steps.length <= 5, `${id} 步数应在 3-5 之间`);
  }

  const catalog = read<Catalog>('public/data/index.json');
  assert.deepEqual(validateCatalog(catalog), []);
  assert.equal(catalog.homePaths?.length, 8);
  assert.deepEqual(
    catalog.homePaths?.map((item) => item.id),
    expectedPathIds,
  );

  // 确认年表首包 4 个文件 gzip 合计仍严格小于 220 KiB（n9-first-package 门禁）
  const firstPackageGzip = execFileSync(
    'gzip',
    [
      '-c',
      'public/data/index.json',
      'public/data/timeline-people.json',
      'public/data/timeline-events.json',
      'public/data/han.json',
    ],
    { maxBuffer: 16 * 1024 * 1024 },
  ).length;
  assert.ok(firstPackageGzip < 220 * 1024, `首包 gzip ${firstPackageGzip} 应小于 220 KiB`);

  // 负向校验：target 引用缺失、year=0、compare 人数不足或缺失
  const badPath: RegistryReadingPath = {
    id: 'bad-path',
    status: 'published',
    title: '导读',
    question: '问题？',
    summary: '摘要',
    readingMinutes: 0,
    steps: [
      { order: 1, title: '一', summary: '述', target: { kind: 'person', id: 'no-person', label: '人' } },
      { order: 1, title: '二', summary: '述', target: { kind: 'event', id: 'no-event', label: '事' } },
      { order: 3, title: '三', summary: '述', target: { kind: 'place', id: 'no-place', label: '地' } },
      { order: 4, title: '四', summary: '述', target: { kind: 'concept', id: 'no-concept', label: '制' } },
      { order: 5, title: '五', summary: '述', target: { kind: 'collection', id: 'no-col', label: '群' } },
      { order: 6, title: '六', summary: '述', target: { kind: 'year', year: 0, label: '年' } },
      { order: 7, title: '七', summary: '述', target: { kind: 'compare', people: ['only-one'], label: '比' } },
    ],
    sources: [{ work: '史记', part: '卷八', kind: 'classic' }],
  };
  const msgs = lintPaths(
    sampleData({
      paths: new Map([[badPath.id, badPath]]),
      events: new Map([['e1', makeEvent('e1', '示例事件')]]),
    }),
  ).map((item) => item.message);
  assert.ok(msgs.some((msg) => msg.includes('readingMinutes')));
  assert.ok(msgs.some((msg) => msg.includes('order 重复')));
  assert.ok(msgs.some((msg) => msg.includes('no-person')));
  assert.ok(msgs.some((msg) => msg.includes('no-event')));
  assert.ok(msgs.some((msg) => msg.includes('no-place')));
  assert.ok(msgs.some((msg) => msg.includes('no-concept')));
  assert.ok(msgs.some((msg) => msg.includes('no-col')));
  assert.ok(msgs.some((msg) => msg.includes('非零整数')));
  assert.ok(msgs.some((msg) => msg.includes('2 至 8 人')));

  // 编译函数直接测试
  const compiled = compileAll({
    ...sampleData({
      regions: [{ id: 'zhongyuan', name: '中原' }],
      eras: [{ id: 'song', name: '宋' }],
      themes: [{ id: 'politics', name: '政治' }],
      categories: [{ id: 'chancellor', name: '宰相', rank: 1 }],
      people: new Map([['wang-anshi', makePerson('wang-anshi', '王安石')]]),
      personPaths: new Map([['wang-anshi', 'content/song/wang-anshi.md']]),
      events: new Map([['xining-bianfa', makeEvent('xining-bianfa', '熙宁变法')]]),
      eventPaths: new Map([['xining-bianfa', 'content/events/xining-bianfa.md']]),
      topics: [
        {
          meta: { id: 'song', title: '宋', subtitle: '宋代', range: [960, 1279] },
          catalog: { region: 'zhongyuan', eras: ['song'], themes: ['politics'] },
          lanes: [{ id: 'chancellor', name: '宰相', color: '#333' }],
          people: [{ id: 'wang-anshi', lane: 'chancellor' }],
          relationTypes: [{ id: 'peer', name: '同僚', color: '#888', dash: null, directed: false }],
          relations: [],
          events: [],
          views: [{ id: 'all', name: '全览', from: 960, to: 1279, focus: 'wang-anshi', brief: '宋' }],
        },
      ],
      candidates: new Map([['song', []]]),
    }),
  });
  assert.equal(compiled.works.contractVersion, 1);
  assert.equal(compiled.concepts.concepts.length, 0);
  assert.equal(compiled.paths.paths.length, 0);
  assert.equal(compileWorkIndex(sampleData()).works.length, 0);
  assert.equal(compileConceptSummaries(sampleData()).concepts.length, 0);
  assert.equal(compileConceptDetails(sampleData(), []).length, 0);
  assert.equal(compilePathSummaries(sampleData()).paths.length, 0);
  assert.equal(compilePathDetails(sampleData()).length, 0);
});

test('前端按需加载 works、concepts、paths 正常且不改变默认首包 SITE_DATA_ALL', async (t) => {
  for (const key of ['works', 'concepts', 'paths'] as const) {
    assert.equal(SITE_DATA_ALL.includes(key), false, `SITE_DATA_ALL 不得包含 ${key}`);
  }

  const realWorks = read<WorkIndex>('public/data/works.json');
  const realConcepts = read<ConceptIndex>('public/data/concepts.json');
  const realQingmiao = read<ConceptDetail>('public/data/concepts/qingmiao-yifa.json');
  const realPaths = read<ReadingPathIndex>('public/data/paths.json');
  const realYifaPath = read<ReadingPathDetail>('public/data/paths/yifa-zhizheng.json');

  retrySiteData();
  const originalFetch = globalThis.fetch;
  const counts = new Map<string, number>();
  let failOnce = false;
  t.after(() => {
    globalThis.fetch = originalFetch;
    retrySiteData();
  });
  globalThis.fetch = async (input) => {
    const url = String(input);
    counts.set(url, (counts.get(url) ?? 0) + 1);
    if (failOnce && url.endsWith('/data/concepts/qingmiao-yifa.json')) {
      failOnce = false;
      return new Response('server error', { status: 500 });
    }
    if (url.endsWith('/data/works.json')) return Response.json(realWorks);
    if (url.endsWith('/data/concepts.json')) return Response.json(realConcepts);
    if (url.endsWith('/data/concepts/qingmiao-yifa.json')) return Response.json(realQingmiao);
    if (url.endsWith('/data/paths.json')) return Response.json(realPaths);
    if (url.endsWith('/data/paths/yifa-zhizheng.json')) return Response.json(realYifaPath);
    return new Response('not found', { status: 404 });
  };

  assert.equal((await loadWorkIndex('/data/works.json')).length, realWorks.works.length);
  assert.equal((await loadConceptIndex('/data/concepts.json')).length, realConcepts.concepts.length);
  assert.equal((await loadConceptDetail('/data/concepts/qingmiao-yifa.json', 'qingmiao-yifa')).id, 'qingmiao-yifa');
  assert.equal((await loadPathIndex('/data/paths.json')).length, realPaths.paths.length);
  assert.equal((await loadPathDetail('/data/paths/yifa-zhizheng.json', 'yifa-zhizheng')).id, 'yifa-zhizheng');

  await assert.rejects(loadConceptDetail('/data/concepts/qingmiao-yifa.json', 'other'), /id 不匹配/);
  await assert.rejects(loadPathDetail('/data/paths/yifa-zhizheng.json', 'other'), /id 不匹配/);

  const lib = await loadSiteLibrary(['works', 'concepts', 'paths']);
  assert.equal(lib.works?.length, realWorks.works.length);
  assert.equal(lib.concepts?.length, realConcepts.concepts.length);
  assert.equal(lib.paths?.length, realPaths.paths.length);
  assert.deepEqual(lib.failures, []);

  counts.clear();
  failOnce = true;
  await assert.rejects(loadConcept('qingmiao-yifa'), /500/);
  const conceptAfterRetry = await loadConcept('qingmiao-yifa');
  assert.equal(conceptAfterRetry.id, 'qingmiao-yifa');
  const conceptCached = await loadConcept('qingmiao-yifa');
  assert.equal(conceptCached.id, 'qingmiao-yifa');
  assert.equal(counts.get('/data/concepts/qingmiao-yifa.json'), 2);
  retryConcept('qingmiao-yifa');
  await loadConcept('qingmiao-yifa');
  assert.equal(counts.get('/data/concepts/qingmiao-yifa.json'), 3);

  const p1 = await loadPath('yifa-zhizheng');
  const p2 = await loadPath('yifa-zhizheng');
  assert.equal(p1.id, 'yifa-zhizheng');
  assert.equal(p2.id, 'yifa-zhizheng');
  assert.equal(counts.get('/data/paths/yifa-zhizheng.json'), 1);
  retryPath('yifa-zhizheng');
  await loadPath('yifa-zhizheng');
  assert.equal(counts.get('/data/paths/yifa-zhizheng.json'), 2);
});
