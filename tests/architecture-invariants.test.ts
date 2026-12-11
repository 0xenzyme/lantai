import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { compileAll } from '../pipeline/compile';
import { checkLegacyEventManifest } from '../pipeline/event-migration';
import { lintPipeline } from '../pipeline/lint';
import type { PipelineData, RegistryPerson, TopicDraft } from '../pipeline/types';
import { renderEventCard, renderPersonCard, type CardContext } from '../src/app/cards';
import type { Library } from '../src/app/model';
import type { Palette } from '../src/app/skins';
import { catalog, event, person, topic } from './fixtures';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcRoot = join(repoRoot, 'src');
const pipelineRoot = join(repoRoot, 'pipeline');

function walkFiles(dir: string, ext: RegExp): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) out.push(...walkFiles(full, ext));
    else if (ext.test(entry)) out.push(full);
  }
  return out.sort();
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

test('详情页的专属样式不再复制到全站样式表', () => {
  const globalCss = stripComments(readFileSync(join(srcRoot, 'styles.css'), 'utf8'));
  for (const [file, scope] of [
    ['directories.css', '.lt-directory-page'],
    ['person.css', '.lt-person-page'],
    ['details.css', '.lt-detail-page'],
    ['event.css', '.lt-event-page'],
    ['search.css', '.lt-search-page'],
  ]) {
    const pageCss = readFileSync(join(srcRoot, 'site', 'styles', file), 'utf8');
    assert.ok(pageCss.includes(scope), `${file} 应提供 ${scope} 页面样式`);
    assert.ok(!globalCss.includes(scope), `${scope} 规则应在 ${file} 中维护`);
  }
});

test('前端数据读取边界：fetch 仅限 src/loader.ts，渲染层不直读 public/data 或 /data/', () => {
  const files = walkFiles(srcRoot, /\.tsx?$/);
  for (const file of files) {
    const rel = relative(repoRoot, file).replace(/\\/g, '/');
    const code = stripComments(readFileSync(file, 'utf8'));

    assert.equal(/['"`][^'"`]*public\/data\b/.test(code), false, `${rel} 不得直接引用 public/data`);

    if (rel !== 'src/loader.ts') {
      assert.equal(/\bfetch\s*\(/.test(code), false, `${rel} 不得直接调用 fetch()；请通过 src/loader.ts 读取数据`);
    }

    if (rel.startsWith('src/app/')) {
      assert.equal(/['"`]\.?\/data\//.test(code), false, `${rel} 属于画布渲染层，不得直接拼接 /data/ 路径`);
    }
  }
});

test('前端 HTML 注入边界：禁止不安全写入 API 且卡片渲染转义数据文本', () => {
  const allowedDangerousHtml = new Set(['src/react/SiteHeader.tsx', 'src/react/SitePage.tsx']);
  const files = walkFiles(srcRoot, /\.tsx?$/);
  for (const file of files) {
    const rel = relative(repoRoot, file).replace(/\\/g, '/');
    const code = stripComments(readFileSync(file, 'utf8'));

    assert.equal(/\bdocument\.write\s*\(/.test(code), false, `${rel} 禁止使用 document.write`);
    assert.equal(/\.outerHTML\s*=/.test(code), false, `${rel} 禁止直接写入 outerHTML`);
    assert.equal(/\.insertAdjacentHTML\s*\(/.test(code), false, `${rel} 禁止直接调用 insertAdjacentHTML`);

    if (!allowedDangerousHtml.has(rel)) {
      assert.equal(/\bdangerouslySetInnerHTML\b/.test(code), false, `${rel} 不在 dangerouslySetInnerHTML 白名单内`);
    }
  }

  const xss = '<script>alert("xss")</script>';
  const cat = catalog();
  const sampleTopic = topic({
    people: [
      person({
        id: 'p1',
        name: xss,
        display: xss,
        title: xss,
        bio: `传记 ${xss}`,
        birthNote: xss,
        tags: [xss],
      }),
    ],
  });
  const sampleEvent = event({
    id: 'e1',
    name: xss,
    display: xss,
    place: xss,
    result: xss,
    desc: xss,
  });
  const library: Library = {
    catalog: cat,
    topics: cat.topics,
    lines: {
      military: { id: 'military', title: '军事', range: [-2070, 1949], events: [sampleEvent], dynasties: [] },
      history: { id: 'history', title: '历史事件', range: [-2070, 1949], events: [sampleEvent], dynasties: [] },
    },
    events: [sampleEvent],
    eventById: new Map([[sampleEvent.id, sampleEvent]]),
    eventsByPerson: new Map(),
    eventSearch: [],
    dynasties: [],
    categoryNames: new Map(),
    polityNames: new Map(),
    people: [],
    personById: new Map(),
    topicCache: new Map(),
    personBio: new Map(),
    personBioLoads: new Map(),
    loadedLines: new Set(),
    lineLoads: new Map(),
  };
  const palette: Palette = {
    paper: '#fff',
    ink: '#000',
    ink2: '#222',
    muted: '#666',
    line: '#ccc',
    hair: '#eee',
    accent: '#c00',
    laneLabel: '#444',
    headerBg: '#ddd',
    axisText: '#ead5b7',
    labelInBar: '#fff',
    ribbonBg: '#eee',
    ribbonText: '#fff',
    density: '#999',
    viewportWash: '#eee',
    eventAlpha: 0.1,
    eventAlphaDim: 0.03,
  };
  const ctx: CardContext = { library, palette, topic: sampleTopic };

  const personHtml = renderPersonCard(ctx, 'p1');
  assert.equal(personHtml.includes('<script>'), false, '人物卡必须转义数据文本中的 HTML 标签');
  assert.ok(personHtml.includes('&lt;script&gt;'), '人物卡应保留转义后的文本');

  const eventHtml = renderEventCard(ctx, sampleEvent);
  assert.equal(eventHtml.includes('<script>'), false, '事件卡必须转义数据文本中的 HTML 标签');
  assert.ok(eventHtml.includes('&lt;script&gt;'), '事件卡应保留转义后的文本');
});

test('polity-compat.json 是唯一事件-人物政权兼容表且结构合法', () => {
  const compatPath = join(pipelineRoot, 'vocab', 'polity-compat.json');
  const compat = JSON.parse(readFileSync(compatPath, 'utf8')) as {
    version: number;
    pairs: Array<{ a: string; b: string; reason: string }>;
  };
  assert.equal(compat.version, 1);
  assert.ok(Array.isArray(compat.pairs) && compat.pairs.length > 0);
  const seen = new Set<string>();
  for (const pair of compat.pairs) {
    assert.ok(pair.a.trim() && pair.b.trim(), 'compat pair 的 a/b 不能为空');
    assert.ok(pair.reason.trim(), `compat pair ${pair.a}-${pair.b} 必须写明 reason`);
    const key = [pair.a, pair.b].sort().join('\0');
    assert.equal(seen.has(key), false, `polity-compat.json 存在重复兼容对：${pair.a} / ${pair.b}`);
    seen.add(key);
  }

  for (const file of [...walkFiles(srcRoot, /\.tsx?$/), ...walkFiles(pipelineRoot, /\.ts$/)]) {
    const rel = relative(repoRoot, file).replace(/\\/g, '/');
    if (rel === 'pipeline/lint.ts') continue;
    const code = stripComments(readFileSync(file, 'utf8'));
    assert.equal(
      /\bPOLITY_COMPAT\b|polity-compat\.json/.test(code),
      false,
      `${rel} 不得另写或私自复制 polity-compat 兼容表`,
    );
  }
});

test('旧专题内联 events[] 保持冻结，与 migration manifest 逐条一致', () => {
  const problems = checkLegacyEventManifest(pipelineRoot);
  assert.deepEqual(problems, []);
});

test('lintPipeline 拒绝专题 overlay 覆盖 polity 或生卒字段，且拒绝新增遗留 JSON', () => {
  const samplePerson: RegistryPerson = {
    id: 'sample-person',
    name: '测试人物',
    display: '测试人物',
    profile: 'brief',
    gender: 'male',
    birth: 700,
    birthAccuracy: 'exact',
    death: 750,
    deathAccuracy: 'exact',
    polity: ['tang'],
    sources: [{ work: '旧唐书', part: '卷一', kind: 'classic' }],
  };
  const fakeLegacy: RegistryPerson = {
    ...samplePerson,
    id: 'new-legacy-person',
  };
  const baseTopic: TopicDraft = {
    meta: { id: 'tang', title: '唐', subtitle: '唐代', range: [618, 907] },
    catalog: { region: 'cn', eras: ['tang'], themes: ['dynasty'] },
    lanes: [{ id: 'general', name: '名将', color: '#3f7d52' }],
    people: [{ id: samplePerson.id, lane: 'general' }],
    relationTypes: [{ id: 'peer', name: '同僚', color: '#888888', dash: null, directed: false }],
    relations: [],
    events: [],
    views: [{ id: 'all', name: '全览', from: 618, to: 907, focus: samplePerson.id, brief: '总览' }],
  };
  const baseData: PipelineData = {
    order: ['tang'],
    regions: [{ id: 'cn', name: '中国' }],
    eras: [{ id: 'tang', name: '唐' }],
    themes: [{ id: 'dynasty', name: '王朝' }],
    categories: [{ id: 'general', name: '将帅', rank: 1 }],
    polities: [
      { id: 'tang', name: '唐' },
      { id: 'han', name: '汉' },
    ],
    dynasties: [{ id: 'tang', name: '唐', from: 618, to: 907 }],
    dynastyProfiles: new Map(),
    dynastyProfilePaths: new Map(),
    people: new Map([[samplePerson.id, samplePerson]]),
    personPaths: new Map([[samplePerson.id, 'content/tang/sample-person.md']]),
    events: new Map(),
    eventPaths: new Map(),
    collections: new Map(),
    collectionPaths: new Map(),
    collectionCategories: [],
    draftCollections: new Map(),
    draftCollectionPaths: new Map(),
    homeEditorial: { dynasties: [], collections: [], events: [] },
    topics: [baseTopic],
    candidates: new Map([['tang', []]]),
  };

  const { catalog: compiledCatalog, topics } = compileAll(baseData);

  // 1. 往专题 overlay 注入受禁字段 polity / birth
  const poisonedOverlay = {
    id: samplePerson.id,
    lane: 'general',
    polity: ['han'],
    birth: -100,
  } as unknown as TopicDraft['people'][number];
  const overlayErrors = lintPipeline(
    { ...baseData, topics: [{ ...baseTopic, people: [poisonedOverlay] }] },
    topics,
    compiledCatalog,
  ).filter((msg) => msg.level === 'error' && msg.message.includes('overlay 不允许覆盖字段'));
  assert.equal(overlayErrors.length, 2, '应分别拒绝 overlay 中的 polity 与 birth 字段');

  // 2. 注入非白名单的遗留 JSON 人物路径
  const people = new Map(baseData.people);
  const personPaths = new Map(baseData.personPaths);
  people.set(fakeLegacy.id, fakeLegacy);
  personPaths.set(fakeLegacy.id, `pipeline/registry/people/${fakeLegacy.id}.json`);
  const legacyErrors = lintPipeline({ ...baseData, people, personPaths }, topics, compiledCatalog).filter(
    (msg) => msg.level === 'error' && msg.message.includes('禁止在 pipeline/registry/people/ 新增遗留 JSON'),
  );
  assert.equal(legacyErrors.length, 1);
});
