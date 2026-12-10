import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { comparePage } from '../src/site/compare';
import { retrySiteData, type SiteLibrary } from '../src/site/data';
import { homePage } from '../src/site/home';
import { loadSitePage, sitePageTitle, siteSectionFor } from '../src/site/page-loader';
import { renderPersonDetail } from '../src/site/person';
import { searchPage } from '../src/site/search';
import { yearDirectoryPage, yearSnapshotPage } from '../src/site/year';
import type {
  Catalog,
  EventLineView,
  PersonDetail,
  ReignTitleIndex,
  RelationGraphIndex,
  SearchRecord,
} from '../src/types';
import { catalog, event, eventLine, person } from './fixtures';

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

test('「那一年」索引页与切片页渲染年号、事件、分类过滤、公元0年引导及 XSS 转义', () => {
  const xss = '<script>alert("year")</script>';
  const cat = catalog({
    categories: [{ id: 'poetry', name: '诗人', rank: 1 }],
    polities: [{ id: 'tang', name: '唐' }],
  });
  const liBai: SearchRecord = {
    id: 'li-bai',
    name: '李白',
    display: xss,
    birth: 701,
    death: 762,
    birthAccuracy: 'approx',
    deathAccuracy: 'approx',
    categories: ['poetry'],
    primary: 'poetry',
    polity: ['tang'],
    title: xss,
    topicId: 'tang',
    topicTitle: '唐',
  };
  const ev = event({
    id: 'anshi',
    display: xss,
    year: 755,
    endYear: 763,
    endYearAccuracy: 'exact',
    desc: xss,
  });
  const lib: SiteLibrary = {
    catalog: cat,
    people: [liBai],
    events: [eventLine({ id: 'history', events: [ev] })],
    collections: [],
    eras: [],
    reignTitles: [
      {
        id: 'tang-tianbao',
        name: '天宝',
        polity: 'tang',
        rulerName: '唐玄宗',
        rulerId: 'li-longji',
        from: 742,
        to: 756,
        note: xss,
      },
    ],
    failures: [],
  };

  const dirHtml = yearDirectoryPage(lib);
  assert.match(dirHtml, /data-year-jump-form/);
  assert.match(dirHtml, /href="\/year\/755"/);
  assert.match(dirHtml, /href="\/year\/-221"/);

  const snapHtml = yearSnapshotPage('755', lib, '?category=poetry');
  assert.match(snapHtml, /755 年 · 那一年/);
  assert.match(snapHtml, /天宝 第 14 年/);
  assert.match(snapHtml, /href="\/people\/li-longji"/);
  assert.match(snapHtml, /href="\/year\/754"/);
  assert.match(snapHtml, /href="\/year\/756"/);
  assert.match(snapHtml, /约 54 岁（虚岁 55）/);
  assert.match(snapHtml, /href="\/compare\?people=li-bai"/);
  assert.equal(snapHtml.includes('<script>'), false);
  assert.ok(snapHtml.includes('&lt;script&gt;'));

  const zeroHtml = yearSnapshotPage('0', lib, '');
  assert.match(zeroHtml, /不存在公元 0 年/);
  assert.match(zeroHtml, /href="\/year"/);

  const badHtml = yearSnapshotPage('not-a-year', lib, '');
  assert.match(badHtml, /无法识别该年份/);
});

test('生卒不详的人物只以有据活动出现在相应年份，跨专题不重复，也不计算年龄', () => {
  const entry: SearchRecord = {
    id: 'shusun-tong',
    name: '叔孙通',
    display: '叔孙通',
    topicId: 'han',
    topicTitle: '汉',
    birthAccuracy: 'unknown',
    deathAccuracy: 'unknown',
    activityPoints: [{ id: 'changlegong-chaoyi', year: -200, label: '长乐宫朝仪', yearAccuracy: 'exact' }],
  };
  const library: SiteLibrary = {
    people: [entry, { ...entry, topicId: 'qin' }],
    events: [],
    collections: [],
    eras: [],
    failures: [],
  };
  const year = yearSnapshotPage('-200', library, '');
  assert.equal(year.split('叔孙通：长乐宫朝仪').length - 1, 1);
  assert.match(year, /0 位在世人物/);
  assert.match(year, /href="\/people\/shusun-tong#experience-changlegong-chaoyi"/);
  assert.doesNotMatch(yearSnapshotPage('-199', library, ''), /叔孙通/);
});

test('「自由对比台」渲染空态预设、去重上限、生卒生命条、同龄对照与显式关系路径', () => {
  const cat = readJson<Catalog>('public/data/index.json');
  const people = readJson<SearchRecord[]>('public/data/people.json');
  const history = readJson<EventLineView>('public/data/history.json');
  const military = readJson<EventLineView>('public/data/military.json');
  const relationsGraph = readJson<RelationGraphIndex>('public/data/relations-graph.json').edges;

  const realLib: SiteLibrary = {
    catalog: cat,
    people,
    events: [history, military],
    collections: [],
    eras: [],
    relationsGraph,
    failures: [],
  };

  const emptyHtml = comparePage(realLib, '');
  assert.match(emptyHtml, /选择至少两位人物开始对比/);
  assert.match(emptyHtml, /su-shi,wang-anshi/);
  assert.match(emptyHtml, /data-compare-picker/);
  assert.match(emptyHtml, /data-compare-input/);
  assert.match(emptyHtml, /data-compare-suggestions/);

  const cmpHtml = comparePage(realLib, '?people=su-shi,wang-anshi,su-shi,unknown-id');
  assert.match(cmpHtml, /未在人物库中找到以下编号/);
  assert.match(cmpHtml, /unknown-id/);
  assert.match(cmpHtml, /data-compare-remove="su-shi"/);
  assert.match(cmpHtml, /data-compare-copy/);
  assert.match(cmpHtml, /生命条与重叠区间/);
  assert.match(cmpHtml, /同龄对照表/);
  assert.match(cmpHtml, /共同直接参与/);
  assert.match(cmpHtml, /共同在世期间大事件/);
  assert.match(cmpHtml, /仅基于站内显式史料关系，无记录不臆造连线/);

  const unknown = comparePage(realLib, '?people=ji-pifang,ji-xie');
  assert.match(unknown, /全体共同在世区间：生卒记载不全，无法确定/);
  assert.doesNotMatch(unknown, /无全体同时在世区间/);
  const disjoint = comparePage(realLib, '?people=ji-pifang,su-shi');
  assert.match(disjoint, /全体共同在世区间：没有重叠/);
});

test('全站搜索、人物详情与首页轻入口渲染正确且不改动首页数据包', async () => {
  const cat = readJson<Catalog>('public/data/index.json');
  const reignTitles = readJson<ReignTitleIndex>('public/data/reign-titles.json').reignTitles;
  const lib: SiteLibrary = {
    catalog: cat,
    people: [
      {
        id: 'li-bai',
        name: '李白',
        display: '李白',
        birth: 701,
        death: 762,
        birthAccuracy: 'approx',
        deathAccuracy: 'approx',
        topicId: 'tang',
        topicTitle: '唐',
      },
    ],
    events: [],
    collections: [
      {
        contractVersion: 1,
        id: 'shengtang-shitan',
        name: '盛唐诗坛',
        category: 'literature',
        summary: '盛唐诗人',
        memberCount: 2,
        memberSearchTerms: ['李白', '杜甫'],
        featuredMembers: [person({ id: 'li-bai', name: '李白', display: '李白' })],
      },
    ],
    eras: [],
    reignTitles,
    failures: [],
  };

  // 纯年份/年号搜索不应落入空态
  const timeSearch = searchPage('天宝十四载', 'all', lib);
  assert.match(timeSearch, /lt-search-time-jump/);
  assert.match(timeSearch, /href="\/year\/755"/);
  assert.doesNotMatch(timeSearch, /lt-empty-results/);

  // 人物搜索带群像标签与以此人开始对比入口；群像支持成员名命中
  const personSearch = searchPage('李白', 'all', lib);
  assert.match(personSearch, /href="\/compare\?people=li-bai"/);
  assert.match(personSearch, /盛唐诗坛/);
  const memberCollectionSearch = searchPage('杜甫', 'collection', lib);
  assert.match(memberCollectionSearch, /盛唐诗坛/);

  // 人物详情包含以此人开始对比
  const detail: PersonDetail = {
    contractVersion: 1,
    id: 'li-bai',
    name: '李白',
    display: '李白',
    birth: 701,
    death: 762,
    birthAccuracy: 'approx',
    deathAccuracy: 'approx',
    profile: 'full',
    topics: [{ id: 'tang', title: '唐', lane: 'poetry' }],
    relations: [],
    events: [],
    collections: [],
    sources: [],
  };
  assert.match(renderPersonDetail(detail, lib), /href="\/compare\?people=li-bai"/);

  // 首页入口
  const homeHtml = homePage(lib);
  assert.match(homeHtml, /href="\/year" data-site-link/);
  assert.match(homeHtml, /href="\/compare" data-site-link/);

  // page-loader 路由分发与按需数据包边界
  assert.equal(siteSectionFor('/year'), 'year');
  assert.equal(siteSectionFor('/year/755'), 'year');
  assert.equal(siteSectionFor('/compare'), 'compare');
  assert.match(sitePageTitle('/year', ''), /那一年/);
  assert.match(sitePageTitle('/compare', ''), /自由对比台/);

  retrySiteData();
  const originalFetch = globalThis.fetch;
  const requested: string[] = [];
  try {
    globalThis.fetch = async (input) => {
      const url = String(input);
      requested.push(url);
      if (url === '/data/index.json') {
        return new Response(JSON.stringify(cat), { headers: { 'Content-Type': 'application/json' } });
      }
      if (url === '/data/reign-titles.json') {
        return new Response(JSON.stringify({ contractVersion: 1, reignTitles }), {
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/data/relations-graph.json') {
        return new Response(JSON.stringify({ contractVersion: 1, edges: [] }), {
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/data/history.json' || url === '/data/military.json') {
        return new Response(
          JSON.stringify({
            contractVersion: 1,
            id: url.includes('history') ? 'history' : 'military',
            title: '事件',
            range: [-2070, 1949],
            segments: [],
            dynasties: [],
            events: [],
          }),
          { headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify([]), { headers: { 'Content-Type': 'application/json' } });
    };

    await loadSitePage('/year/755', '');
    assert.ok(requested.includes('/data/reign-titles.json'));
    assert.ok(!requested.includes('/data/relations-graph.json'));

    requested.length = 0;
    retrySiteData();
    await loadSitePage('/compare', '');
    assert.ok(requested.includes('/data/relations-graph.json'));
    assert.ok(!requested.includes('/data/reign-titles.json'));
  } finally {
    globalThis.fetch = originalFetch;
    retrySiteData();
  }
});
