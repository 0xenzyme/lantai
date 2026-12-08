import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import type { SiteLibrary } from '../src/site/data';
import { searchPage } from '../src/site/search';
import { parseTimeQuery } from '../src/site/synchronicity';
import type { ReignTitleIndex, SearchRecord } from '../src/types';
import { catalog, person } from './fixtures';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

function makePersonRecord(overrides: Partial<SearchRecord> & Pick<SearchRecord, 'id' | 'name'>): SearchRecord {
  return {
    display: overrides.name,
    birthAccuracy: 'exact',
    deathAccuracy: 'exact',
    topicId: 'tang',
    topicTitle: '唐',
    ...overrides,
  };
}

test('searchPage 人物卡优先通过 memberIds 命中非精选群像成员，并在缺少 memberIds 时回退 featuredMembers', () => {
  const cat = catalog();
  const qinQiong = makePersonRecord({
    id: 'qin-qiong',
    name: '秦琼',
    birth: 571,
    death: 638,
    birthAccuracy: 'approx',
    title: '凌烟阁功臣',
  });
  const liBai = makePersonRecord({
    id: 'li-bai',
    name: '李白',
    birth: 701,
    death: 762,
    birthAccuracy: 'approx',
    title: '盛唐诗人',
  });
  const xssName = '<script>alert("col")</script>';

  const lib: SiteLibrary = {
    catalog: cat,
    people: [qinQiong, liBai],
    events: [],
    collections: [
      {
        contractVersion: 1,
        id: 'lingyan-24',
        name: '凌烟阁二十四功臣',
        category: 'politics',
        summary: '贞观十七年太宗诏图功臣二十四人于凌烟阁',
        memberCount: 24,
        memberIds: ['zhangsun-wuji', 'fang-xuanling', 'du-ruhui', 'qin-qiong'],
        featuredMembers: [
          person({ id: 'zhangsun-wuji', name: '长孙无忌', display: '长孙无忌' }),
          person({ id: 'fang-xuanling', name: '房玄龄', display: '房玄龄' }),
          person({ id: 'du-ruhui', name: '杜如晦', display: '杜如晦' }),
        ],
      },
      {
        contractVersion: 1,
        id: 'legacy-poetry',
        name: `盛唐诗坛 ${xssName}`,
        category: 'literature',
        summary: '旧版 fixture（无 memberIds）',
        memberCount: 2,
        featuredMembers: [person({ id: 'li-bai', name: '李白', display: '李白' })],
      },
    ],
    eras: [],
    failures: [],
  };

  const qinHtml = searchPage('秦琼', 'all', lib);
  assert.match(qinHtml, /href="\/collections\/lingyan-24"/);
  assert.match(qinHtml, /凌烟阁二十四功臣/);
  assert.doesNotMatch(qinHtml, /href="\/collections\/legacy-poetry"/);

  const liHtml = searchPage('李白', 'person', lib);
  assert.match(liHtml, /href="\/collections\/legacy-poetry"/);
  assert.equal(liHtml.includes('<script>'), false);
  assert.match(liHtml, /&lt;script&gt;alert\(&quot;col&quot;\)&lt;\/script&gt;/);
  assert.doesNotMatch(liHtml, /href="\/collections\/lingyan-24"/);
});

test('searchPage 在 type=all 时检索 paths 并渲染「问题切片导读」区块与转义卡片', () => {
  const cat = catalog();
  const xss = '<img src=x onerror=alert(1)>';
  const lib: SiteLibrary = {
    catalog: cat,
    people: [],
    events: [],
    collections: [],
    eras: [],
    paths: [
      {
        id: 'an-shi-turning-point',
        title: '安史之乱为何重塑唐代藩镇格局',
        question: '盛唐如何从开元极盛转入藩镇割据？',
        summary: '从天宝边军体制、范阳起兵到中唐两税法与藩镇并立。',
        tags: ['安史之乱', '藩镇'],
        readingMinutes: 8,
        stepCount: 4,
      },
      {
        id: 'xss-path',
        title: `制度变迁 ${xss}`,
        question: `改革引子 ${xss}`,
        summary: `内容摘要 ${xss}`,
        readingMinutes: 5,
        stepCount: 3,
      },
    ],
    failures: [],
  };

  const byQuestion = searchPage('藩镇割据', 'all', lib);
  assert.match(byQuestion, /「藩镇割据」共找到 1 条结果/);
  assert.match(byQuestion, /<h2>问题切片导读 <span>1<\/span><\/h2>/);
  assert.match(byQuestion, /href="\/paths\/an-shi-turning-point" data-site-link/);
  assert.match(byQuestion, /盛唐如何从开元极盛转入藩镇割据？/);
  assert.match(byQuestion, /4 步导读 · 约 8 分钟/);
  assert.doesNotMatch(byQuestion, /lt-empty-results/);

  const bySummary = searchPage('两税法', 'all', lib);
  assert.match(bySummary, /href="\/paths\/an-shi-turning-point"/);

  const personOnly = searchPage('藩镇割据', 'person', lib);
  assert.match(personOnly, /「藩镇割据」共找到 0 条结果/);
  assert.doesNotMatch(personOnly, /问题切片导读/);

  const xssHtml = searchPage('制度变迁', 'all', lib);
  assert.equal(xssHtml.includes(xss), false);
  assert.match(xssHtml, /&lt;img src=x onerror=alert\(1\)&gt;/);
});

test('parseTimeQuery 接入年号表后可准确解析天宝十四载等年号与公元年份', () => {
  const reignIndex = JSON.parse(
    readFileSync(join(repoRoot, 'public', 'data', 'reign-titles.json'), 'utf8'),
  ) as ReignTitleIndex;

  const tianbao14 = parseTimeQuery('天宝十四载', reignIndex.reignTitles);
  assert.ok(tianbao14.length >= 1);
  assert.equal(tianbao14[0].year, 755);
  assert.match(tianbao14[0].label, /755/);

  const yuanyou1 = parseTimeQuery('元祐元年', reignIndex.reignTitles);
  assert.ok(yuanyou1.length >= 1);
  assert.equal(yuanyou1[0].year, 1086);

  assert.deepEqual(
    parseTimeQuery('755', reignIndex.reignTitles).map((item) => item.year),
    [755],
  );
  assert.deepEqual(
    parseTimeQuery('前221', reignIndex.reignTitles).map((item) => item.year),
    [-221],
  );
  assert.deepEqual(parseTimeQuery('公元0年', reignIndex.reignTitles), []);
  assert.deepEqual(parseTimeQuery('天宝十四载', []), []);
});

test('QuickSearch 遵守 loader 边界、降级策略并接入年号与多实体索引', () => {
  const quickSearchCode = readFileSync(join(repoRoot, 'src', 'react', 'QuickSearch.tsx'), 'utf8');

  assert.equal(/\bfetch\s*\(/.test(quickSearchCode), false, 'QuickSearch 不得裸写 fetch()');
  assert.equal(/public\/data/.test(quickSearchCode), false, 'QuickSearch 不得直接引用 public/data');
  assert.equal(
    /\bdangerouslySetInnerHTML\b/.test(quickSearchCode),
    false,
    'QuickSearch 不得使用 dangerouslySetInnerHTML',
  );

  for (const loaderName of [
    'loadTimelinePeopleIndex',
    'loadTimelineEventIndex',
    'loadReignTitles',
    'loadCollectionIndex',
    'loadPlaceIndex',
    'loadConceptIndex',
    'loadPathIndex',
  ]) {
    assert.ok(quickSearchCode.includes(loaderName), `QuickSearch 必须复用 src/loader.ts 的 ${loaderName}`);
  }

  for (const jsonPath of [
    '/data/reign-titles.json',
    '/data/collections.json',
    '/data/places.json',
    '/data/concepts.json',
    '/data/paths.json',
  ]) {
    assert.ok(quickSearchCode.includes(jsonPath), `QuickSearch 应加载 ${jsonPath}`);
  }

  assert.match(quickSearchCode, /parseTimeQuery\(query,\s*index\?\.reignTitles \?\? \[\]\)/);
});

test('搜索分页不截断分类总量，切换类型保留其他分类的计数与返回入口', () => {
  const lib: SiteLibrary = {
    catalog: catalog(),
    events: [],
    eras: [],
    collections: [],
    failures: [],
    people: Array.from({ length: 60 }, (_, i) =>
      makePersonRecord({ id: `person-${String(i).padStart(2, '0')}`, name: `测试${i}` }),
    ),
  };
  const preview = searchPage('测试', 'all', lib);
  const last = searchPage('测试', 'person', lib, false, 3);
  const empty = searchPage('测试', 'event', lib);
  assert.match(preview, /共找到 60 条结果/);
  assert.equal((preview.match(/class="lt-search-card-actions"/g) ?? []).length, 4);
  assert.match(preview, /查看全部人物/);
  assert.match(last, /第 3 \/ 3 页/);
  assert.match(last, /data-entity-id="person-59"/);
  assert.doesNotMatch(last, /data-entity-id="person-00"/);
  assert.match(empty, /人物<span class="lt-search-tab-count">60/);
  assert.match(empty, /查看其他类型的 60 条结果/);
});
