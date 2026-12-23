import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { gzipSync } from 'node:zlib';

import { formatCollectionIndex } from '../pipeline/collection-md';
import { checkEditorial, EDITORIAL_PATHS } from '../pipeline/editorial-check';
import { compileAll, compileCuration, compileHomePaths } from '../pipeline/compile';
import { EVENT_TEMPLATE, formatEventIndex, formatEventMarkdown } from '../pipeline/event-md';
import { loadPipeline } from '../pipeline/load';
import { lintCatalogSchema } from '../pipeline/lint-schema';
import type { LintMessage, PipelineData, RegistryPerson, TopicDraft } from '../pipeline/types';
import { validateCatalog } from '../src/contract';
import type { SiteLibrary } from '../src/site/data';
import { comparePage, comparePresetsOf } from '../src/site/compare';
import { homePage } from '../src/site/home';
import { yearDirectoryPage, yearSlicesOf } from '../src/site/year';
import {
  COMPARE_PRESET_PEOPLE_MAX,
  COMPARE_PRESET_PEOPLE_MIN,
  HOME_PATHS_MAX,
  type Catalog,
  type ComparePreset,
  type EventLineView,
  type ReadingPathSummary,
  type RelationGraphIndex,
  type SearchRecord,
  type YearSlice,
} from '../src/types';

/**
 * 迁移前硬编码在 src/site/compare.ts 与 year.ts 的清单。之后扩容只增不减：
 * 这 4 组、8 项应当一直在策展文件里，页面上的那几张卡片也照旧。
 */
const MIGRATED_PRESET_IDS = [
  'su-shi-vs-wang-anshi',
  'cao-cao-vs-liu-bei-vs-sun-quan',
  'li-bai-vs-du-fu-vs-gao-shi',
  'wei-qing-vs-huo-qubing-vs-li-guang',
];
const MIGRATED_SLICE_YEARS = [-221, 208, 627, 755, 1069, 1279, 1368, 1840];

const errors = (messages: LintMessage[]): LintMessage[] => messages.filter((item) => item.level === 'error');
const warnings = (messages: LintMessage[]): LintMessage[] => messages.filter((item) => item.level === 'warning');

let real: PipelineData | undefined;
/** 真实管线数据只读一遍；各用例都在副本上改，不动这份底稿。 */
function realData(): PipelineData {
  return (real ??= loadPipeline('pipeline'));
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

function person(id: string, name: string, birth?: number, death?: number): RegistryPerson {
  return {
    id,
    name,
    display: name,
    birth,
    birthAccuracy: birth === undefined ? 'unknown' : 'exact',
    death,
    deathAccuracy: death === undefined ? 'unknown' : 'exact',
    sources: [],
  };
}

function preset(id: string, people: string[]): ComparePreset {
  return { id, title: id, subtitle: '对照', people };
}

function siteLibrary(catalog: Catalog | undefined): SiteLibrary {
  return {
    catalog,
    people: readJson<SearchRecord[]>('public/data/people.json'),
    events: ['history', 'military'].map((id) => readJson<EventLineView>(`public/data/${id}.json`)),
    collections: [],
    eras: [],
    relationsGraph: readJson<RelationGraphIndex>('public/data/relations-graph.json').edges,
    failures: [],
  };
}

function presetCards(html: string): string[] {
  return html.match(/<article class="lt-compare-preset-card">[\s\S]*?<\/article>/g) ?? [];
}

function sliceRows(html: string): string[] {
  const list = html.slice(html.indexOf('<ol class="lt-year-slice-list">'), html.indexOf('</ol>'));
  return list.match(/<li><a href="\/year\/-?\d+" data-site-link>[\s\S]*?<\/a><\/li>/g) ?? [];
}

test('真实策展配置通过一致性检查，迁移时的 4 组预设与 8 项切片都还在文件里', () => {
  const data = realData();
  assert.ok((data.comparePresets?.length ?? 0) >= MIGRATED_PRESET_IDS.length);
  assert.ok((data.yearSlices?.length ?? 0) >= MIGRATED_SLICE_YEARS.length);
  for (const id of MIGRATED_PRESET_IDS)
    assert.ok(
      data.comparePresets?.some((item) => item.id === id),
      `缺预设 ${id}`,
    );
  for (const year of MIGRATED_SLICE_YEARS)
    assert.ok(
      data.yearSlices?.some((item) => item.year === year),
      `缺切片 ${year}`,
    );

  const messages = checkEditorial(data);
  assert.deepEqual(errors(messages), []);
  // 卫青、李广生年未详，这一组算不出共同在世区间：只提醒，不拦编译。
  assert.ok(
    warnings(messages).some(
      (item) =>
        item.path === EDITORIAL_PATHS.presets &&
        item.message.includes('wei-qing-vs-huo-qubing-vs-li-guang') &&
        item.message.includes('生卒记载不全'),
    ),
    warnings(messages)
      .map((item) => item.message)
      .join('\n'),
  );
});

test('策展数据随目录编译输出并通过契约与 schema 校验；首页导读按 home.json 的 paths 解析', () => {
  const data = realData();
  const { catalog } = compileAll(data);
  assert.deepEqual(catalog.comparePresets, data.comparePresets);
  assert.deepEqual(catalog.yearSlices, data.yearSlices);
  assert.deepEqual(
    catalog.homePaths?.map((item) => item.id),
    data.homeEditorial.paths,
  );
  assert.ok(
    catalog.homePaths?.every((item) => item.proseLinks === undefined),
    '首页首包不带导读正文内链',
  );
  assert.deepEqual(validateCatalog(catalog), []);
  // lint.ts 校验目录前会剥掉 editorial.events：目录 schema 成文于那个字段之前。
  const { events: _events, ...editorial } = catalog.editorial!;
  assert.deepEqual(lintCatalogSchema({ ...catalog, editorial }, 'public/data/index.json'), []);

  // 加载器给出的空清单照常编译成空数组；清单文件缺席时目录不带字段，页面退回内置清单，检查则报错。
  assert.deepEqual(compileCuration({ ...data, comparePresets: [], yearSlices: [] }), {
    comparePresets: [],
    yearSlices: [],
  });
  const missing = { ...data, comparePresets: undefined, yearSlices: undefined };
  assert.deepEqual(compileCuration(missing), {});
  assert.deepEqual(
    errors(checkEditorial(missing)).map((item) => `${item.path}: ${item.message}`),
    [`${EDITORIAL_PATHS.presets}: 策展清单文件不存在`, `${EDITORIAL_PATHS.slices}: 策展清单文件不存在`],
  );
});

test('管线目录缺策展清单时不影响加载；文件在但形状不对才抛错', (context) => {
  // 只含加载器必需文件的局部管线目录：测试与工具会这样拼，不能因为缺策展清单就加载失败。
  const root = mkdtempSync(join(tmpdir(), 'lantai-editorial-'));
  context.after(() => rmSync(root, { recursive: true, force: true }));
  const pipelineRoot = join(root, 'pipeline');
  const contentRoot = join(root, 'content');
  for (const directory of ['registry/people', 'topics/test', 'vocab']) {
    mkdirSync(join(pipelineRoot, directory), { recursive: true });
  }
  for (const directory of ['events', 'collections']) mkdirSync(join(contentRoot, directory), { recursive: true });
  writeFileSync(join(pipelineRoot, 'topics.json'), '["test"]');
  for (const vocab of ['regions', 'eras', 'themes', 'categories', 'polities', 'dynasties', 'collection-categories']) {
    writeFileSync(join(pipelineRoot, `vocab/${vocab}.json`), '[]');
  }
  const draft: TopicDraft = {
    meta: { id: 'test', title: '测试', subtitle: '', range: [700, 800] },
    catalog: { region: 'cn', eras: ['test'], themes: ['test'] },
    lanes: [],
    people: [],
    relationTypes: [],
    relations: [],
    events: [],
    views: [],
  };
  writeFileSync(join(pipelineRoot, 'topics/test/topic.json'), JSON.stringify(draft));
  writeFileSync(join(pipelineRoot, 'topics/test/candidates.json'), '{"people":[]}');
  for (const name of ['_template.md', '_template-full.md', '_template-collection.md']) {
    copyFileSync(`content/${name}`, join(contentRoot, name));
  }
  writeFileSync(join(contentRoot, '_template-event.md'), formatEventMarkdown(EVENT_TEMPLATE));
  writeFileSync(join(contentRoot, 'events.md'), formatEventIndex([]));
  writeFileSync(join(contentRoot, 'collections.md'), formatCollectionIndex([]));

  const loaded = loadPipeline(pipelineRoot);
  assert.equal(loaded.comparePresets, undefined);
  assert.equal(loaded.yearSlices, undefined);

  mkdirSync(join(pipelineRoot, 'editorial'), { recursive: true });
  const presetsPath = join(pipelineRoot, 'editorial/compare-presets.json');
  writeFileSync(presetsPath, '{}');
  assert.throws(() => loadPipeline(pipelineRoot), /compare-presets\.json 必须包含 presets 数组/);
  writeFileSync(presetsPath, JSON.stringify({ presets: [] }));
  assert.deepEqual(loadPipeline(pipelineRoot).comparePresets, []);
});

test('首页导读上限 4 → 8：配置的 8 篇全部进目录，第 9 篇在 home.json 报错，契约与 schema 同源', () => {
  const summaries: ReadingPathSummary[] = Array.from({ length: 10 }, (_, index) => ({
    id: `path-${index}`,
    title: `导读 ${index}`,
    question: '为何？',
    summary: '摘要',
    readingMinutes: 5,
    stepCount: 3,
  }));
  const paths = summaries.slice(0, HOME_PATHS_MAX).map((item) => item.id);
  const home = { dynasties: [], collections: [], events: [], paths };

  // 配置几篇列几篇，顺序跟着配置走；未知与重复的 id 不带出卡片（由检查报错）。
  assert.equal(compileHomePaths(home, summaries).length, HOME_PATHS_MAX);
  assert.deepEqual(
    compileHomePaths({ ...home, paths: ['path-3', 'path-1'] }, summaries).map((item) => item.id),
    ['path-3', 'path-1'],
  );
  assert.deepEqual(
    compileHomePaths({ ...home, paths: ['path-1', 'no-such-path', 'path-1'] }, summaries).map((item) => item.id),
    ['path-1'],
  );
  // 没配置时沿用导读推荐序，取到上限为止。
  assert.deepEqual(
    compileHomePaths(undefined, summaries).map((item) => item.id),
    paths,
  );

  const data = realData();
  const { catalog } = compileAll(data);
  const cards: ReadingPathSummary[] = summaries.slice(0, 9).map(({ proseLinks: _links, ...card }) => card);
  assert.deepEqual(validateCatalog({ ...catalog, homePaths: cards.slice(0, HOME_PATHS_MAX) }), []);
  assert.ok(
    validateCatalog({ ...catalog, homePaths: cards }).some((item) => item.includes('homePaths')),
    '第 9 篇应被契约拒绝',
  );

  const nine = { ...data.homeEditorial, paths: summaries.slice(0, 9).map((item) => item.id) };
  assert.ok(
    errors(checkEditorial({ ...data, homeEditorial: nine })).some(
      (item) => item.path === EDITORIAL_PATHS.home && item.message.includes(`最多只能有 ${HOME_PATHS_MAX} 项`),
    ),
  );

  interface SchemaNode {
    maxItems?: number;
    properties?: Record<string, SchemaNode>;
  }
  const catalogSchema = readJson<{ properties: Record<string, SchemaNode> }>('pipeline/schema/catalog.schema.json');
  assert.equal(catalogSchema.properties.homePaths.maxItems, HOME_PATHS_MAX);
  assert.equal(catalogSchema.properties.editorial.properties?.paths.maxItems, HOME_PATHS_MAX);
  const homeSchema = readJson<{ properties: Record<string, SchemaNode> }>('pipeline/schema/home-editorial.schema.json');
  assert.equal(homeSchema.properties.paths.maxItems, HOME_PATHS_MAX);
});

test('home.json 引用不存在的 id 或重复时，editorial-check 逐项报错', () => {
  const data = realData();
  const broken = {
    ...data,
    homeEditorial: {
      dynasties: ['tang', 'tang', 'no-such-dynasty'],
      collections: ['kai-guo-huang-di', 'kai-guo-huang-di', 'no-such-collection'],
      events: ['no-such-event'],
      paths: ['yifa-zhizheng', 'yifa-zhizheng', 'no-such-path'],
    },
  };
  const messages = errors(checkEditorial(broken));
  assert.ok(messages.every((item) => item.path === EDITORIAL_PATHS.home));
  const text = messages.map((item) => item.message).join('\n');
  for (const expected of [
    '推荐朝代不存在 no-such-dynasty',
    '推荐朝代重复引用 tang',
    '推荐群像不存在或未发布 no-such-collection',
    '推荐群像重复引用 kai-guo-huang-di',
    '推荐纪事不存在或未发布 no-such-event',
    '首页导读不存在或未发布 no-such-path',
    '首页导读重复引用 yifa-zhizheng',
  ]) {
    assert.ok(text.includes(expected), `缺报错：${expected}\n${text}`);
  }
  assert.ok(
    errors(checkEditorial({ ...data, homeEditorial: { ...data.homeEditorial, extra: [] } as never })).some((item) =>
      item.message.includes('extra'),
    ),
    'schema 外的字段应报错',
  );
});

test('对比预设：坏人物、重复、同组重复、生卒无交集报错；生卒不全只提醒', () => {
  const data = realData();
  const people = new Map<string, RegistryPerson>([
    ['jia', person('jia', '甲', 100, 150)],
    ['yi', person('yi', '乙', 160, 200)],
    ['bing', person('bing', '丙', 120, 180)],
    ['ding', person('ding', '丁', undefined, 170)],
    ['wu', person('wu', '戊', undefined, 150)],
  ]);
  const scoped: PipelineData = { ...data, people };

  const run = (presets: ComparePreset[]): LintMessage[] => checkEditorial({ ...scoped, comparePresets: presets });
  const textOf = (presets: ComparePreset[]): string =>
    errors(run(presets))
      .map((item) => item.message)
      .join('\n');

  assert.deepEqual(run([preset('overlap', ['jia', 'bing'])]), [], '120–150 有交集，应无任何提示');

  const disjoint = errors(run([preset('disjoint', ['jia', 'yi'])]));
  assert.equal(disjoint.length, 1);
  assert.equal(disjoint[0].path, EDITORIAL_PATHS.presets);
  assert.match(
    disjoint[0].message,
    /对比预设 disjoint：人物没有共同在世区间。乙（yi） 生于 160，晚于 甲（jia） 的卒年 150/,
  );

  // 缺项挡不住确定的结论：乙生于 160，戊最晚活到 150，两人不可能同时在世。
  assert.match(textOf([preset('late', ['yi', 'wu'])]), /没有共同在世区间/);

  const incomplete = run([preset('unknown', ['jia', 'ding'])]);
  assert.deepEqual(errors(incomplete), []);
  assert.match(
    warnings(incomplete)[0].message,
    /对比预设 unknown：生卒记载不全（丁（ding） 生年未详），无法确认有共同在世区间/,
  );

  const bad = textOf([
    preset('missing', ['jia', 'no-such-person']),
    preset('dup-person', ['jia', 'ding', 'jia']),
    preset('same-a', ['jia', 'bing']),
    preset('same-b', ['bing', 'jia']),
    preset('dup-id', ['jia']),
    preset('dup-id', ['jia', 'bing']),
  ]);
  for (const expected of [
    '对比预设 missing 引用的人物不存在 no-such-person',
    '对比预设 dup-person 的人物重复 jia',
    '对比预设 same-b 与对比预设 same-a 的人物完全相同',
    '对比预设 dup-id 的 id 重复',
  ]) {
    assert.ok(bad.includes(expected), `缺报错：${expected}\n${bad}`);
  }

  const schema = textOf([
    preset('one', ['jia']),
    preset('many', ['jia', 'jia', 'bing', 'ding', 'wu']),
    { ...preset('extra', ['jia', 'bing']), note: 'x' } as never,
  ]);
  assert.ok(schema.includes('presets[0].people 至少需要 2 项'), schema);
  assert.ok(schema.includes(`presets[1].people 最多只能有 ${COMPARE_PRESET_PEOPLE_MAX} 项`), schema);
  assert.ok(schema.includes('presets[2] 的字段 note 不在 ComparePresets.schema.json 中'), schema);
  assert.equal(COMPARE_PRESET_PEOPLE_MIN, 2);
});

test('年份切片：无事件年份、公元 0 年与重复年份报错；跨年持续的事件算命中', () => {
  const data = realData();
  const events = [...data.events.values()];
  const covered = new Set<number>();
  const started = new Set<number>();
  for (const event of events) {
    started.add(event.year);
    for (let year = event.year; year <= (event.endYear ?? event.year); year += 1) covered.add(year);
  }
  const emptyYear = Array.from({ length: 4000 }, (_, index) => index - 2000).find(
    (year) => year !== 0 && !covered.has(year),
  );
  assert.notEqual(emptyYear, undefined, '测试数据里应能找到没有任何事件的年份');
  const ongoingOnly = events
    .filter((event) => event.endYear !== undefined)
    .flatMap((event) => {
      const years: number[] = [];
      for (let year = event.year + 1; year <= event.endYear!; year += 1) if (!started.has(year)) years.push(year);
      return years;
    })[0];

  const slices: YearSlice[] = [{ year: emptyYear!, title: '空白', note: '无' }];
  const slice = (year: number): YearSlice => ({ year, title: '切片', note: '注' });
  const messages = checkEditorial({
    ...data,
    yearSlices: [
      ...slices,
      slice(0),
      slice(755),
      slice(755),
      ...(ongoingOnly !== undefined ? [slice(ongoingOnly)] : []),
    ],
  });
  const problems = errors(messages);
  assert.ok(problems.every((item) => item.path === EDITORIAL_PATHS.slices));
  const text = problems.map((item) => item.message).join('\n');
  assert.ok(text.includes(`年份切片 前 ${-emptyYear!}：这一年没有任何已收录事件`), text);
  assert.ok(text.includes('不存在公元 0 年'), text);
  assert.ok(text.includes('年份切片 755 重复出现'), text);
  assert.equal(problems.length, 3, `跨年持续的事件应当算命中，755 年本身有事件不应报错\n${text}`);

  const malformed = errors(
    checkEditorial({
      ...data,
      yearSlices: [
        { year: '七五五', title: '类型错', note: '注' },
        { year: 756, note: '缺标题' },
      ] as never,
    }),
  );
  assert.ok(
    malformed.some((item) => item.message === 'slices[0].year 应为整数'),
    malformed.map((item) => item.message).join('\n'),
  );
  assert.ok(
    malformed.some((item) => item.message === 'slices[1] 缺少必填字段 title'),
    malformed.map((item) => item.message).join('\n'),
  );
});

test('页面改读目录里的策展数据：迁移的预设与切片照旧渲染，旧版目录退回内置清单', () => {
  const data = realData();
  const { catalog } = compileAll(data);
  const compiled = siteLibrary(catalog);
  const legacy = siteLibrary(undefined);

  assert.deepEqual(comparePresetsOf(compiled), data.comparePresets);
  assert.equal(comparePresetsOf(legacy).length, MIGRATED_PRESET_IDS.length);
  // 目录给的是空数组就照办，不偷偷退回内置清单。
  assert.deepEqual(comparePresetsOf({ ...compiled, catalog: { ...catalog, comparePresets: [] } }), []);

  const custom = siteLibrary({
    ...catalog,
    comparePresets: [{ id: 'custom', title: '甲 vs 乙', subtitle: '对照', people: ['jia', 'yi'] }],
  });
  assert.match(presetCards(comparePage(custom, ''))[0], /href="\/compare\?people=jia,yi"/);

  const cards = presetCards(comparePage(compiled, ''));
  const legacyCards = presetCards(comparePage(legacy, ''));
  assert.equal(cards.length, data.comparePresets?.length);
  for (const card of legacyCards) assert.ok(cards.includes(card), `迁移的预设卡片应原样保留：\n${card}`);
  assert.match(cards[0], /<h3>苏轼 vs 王安石<\/h3>/);

  assert.deepEqual(yearSlicesOf(compiled), data.yearSlices);
  assert.equal(yearSlicesOf(legacy).length, MIGRATED_SLICE_YEARS.length);
  assert.deepEqual(yearSlicesOf({ ...compiled, catalog: { ...catalog, yearSlices: [] } }), []);
  const rows = sliceRows(yearDirectoryPage(compiled));
  for (const row of sliceRows(yearDirectoryPage(legacy)))
    assert.ok(rows.includes(row), `迁移的切片行应原样保留：\n${row}`);
  assert.match(rows[0], /href="\/year\/-221" data-site-link>[\s\S]*<strong>秦统一六国<\/strong>/);

  // 首页不加自己的截断：目录给几篇导读就列几篇，8 篇都在。
  const pathCards: ReadingPathSummary[] = Array.from({ length: HOME_PATHS_MAX }, (_, index) => ({
    id: `path-${index}`,
    title: `导读 ${index}`,
    question: '为何？',
    summary: '摘要',
    readingMinutes: 5,
    stepCount: 3,
  }));
  const home = homePage(siteLibrary({ ...catalog, homePaths: pathCards }), []);
  const section = home.slice(home.indexOf('class="lt-home-paths"'), home.indexOf('class="lt-home-tools"'));
  assert.equal(section.match(/href="\/paths\/path-\d" data-site-link>/g)?.length, HOME_PATHS_MAX);
  assert.doesNotMatch(homePage(siteLibrary({ ...catalog, homePaths: undefined }), []), /class="lt-home-paths"/);
});

test('策展字段进目录后，年表首包 gzip 合计仍在 220 KiB 以内', () => {
  const { catalog } = compileAll(realData());
  const gzip = (body: string | Buffer): number => gzipSync(body, { level: 6 }).length;
  const total = ['timeline-people.json', 'timeline-events.json', 'han.json'].reduce(
    (sum, name) => sum + gzip(readFileSync(`public/data/${name}`)),
    gzip(`${JSON.stringify(catalog)}\n`),
  );
  assert.ok(total < 220 * 1024, `首包 gzip ${total} 字节应小于 220 KiB`);
});

test('content:check 链路先跑策展一致性再编译，坏引用在源头报出', () => {
  const source = readFileSync('pipeline/cli.ts', 'utf8');
  assert.match(source, /import \{ checkEditorial \} from '\.\/editorial-check'/);
  assert.ok(source.indexOf('checkEditorial(data)') < source.indexOf('compileAll(data)'), '策展检查应先于编译');
});
