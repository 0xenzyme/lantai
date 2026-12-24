import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { Catalog, CollectionDetail, PersonDetail } from '../src/types';
import {
  availableCollectionViews,
  collectionTimelineBounds,
  collectionTimelineUrl,
  collectionUrl,
  featuredCollectionMembers,
  resolveCollectionView,
  timelineMembers,
} from '../src/site/collection-views';
import { validateCollectionDetail } from '../src/contract';
import { event, person } from './fixtures';
import { parseHash } from '../src/routing';
import { parseTimelineState } from '../src/timeline-state';
import { loadTopicData, type Library } from '../src/app/model';
import { collectionTimelineTopic } from '../src/collection-timeline';
import { renderCollectionDetail } from '../src/site/collection';
import { loadCollectionPeople, retrySiteData, type SiteLibrary } from '../src/site/data';
import { SPARSE_RELATIONS } from '../src/site/person-relation-graph';

const realCollection = JSON.parse(
  readFileSync('public/data/collections/rujia-chuancheng.json', 'utf8'),
) as CollectionDetail;
const library: SiteLibrary = {
  catalog: JSON.parse(readFileSync('public/data/index.json', 'utf8')) as Catalog,
  people: [],
  events: [],
  collections: [],
  eras: [],
  failures: [],
};

test('M5 真实 Collection 开放六个视图并保留显式关系', () => {
  assert.equal(realCollection.id, 'rujia-chuancheng');
  const memberIds = realCollection.members.map((member) => member.id);
  assert.equal(memberIds.length, 30);
  for (const id of ['kong-zi', 'yan-hui', 'zeng-zi', 'zi-si', 'meng-zi', 'xun-zi', 'cheng-hao', 'cheng-yi', 'zhu-xi']) {
    assert.ok(memberIds.includes(id), `rujia-chuancheng 缺少 ${id}`);
  }
  // 成员作品达标（18 人 73 件），Phase 0 补开 works 视图。
  assert.deepEqual(availableCollectionViews(realCollection), [
    'overview',
    'members',
    'timeline',
    'relations',
    'events',
    'works',
  ]);
  assert.equal(realCollection.listType, 'curated');
  assert.ok(realCollection.resolvedRelations.length >= 29);
  assert.equal(realCollection.eventRecords.length, 3);
  assert.equal(realCollection.defaultView, 'overview');
  // 朱熹、孟子均只保留有写明出处的作品；孔子只收《史记·孔子世家》明记的《春秋》；
  // 颜回、曾子没有整理作品，不应被补造。
  const requiredWorks: Record<string, string[]> = {
    'kong-zi': ['chunqiu'],
    'yan-hui': [],
    'zeng-zi': [],
    'meng-zi': ['meng-zi'],
    'zhu-xi': ['sishu-zhangju-jizhu', 'bailudong-shuyuan-jieshi'],
  };
  for (const member of realCollection.members) {
    const detail = JSON.parse(readFileSync(`public/data/people/${member.id}.json`, 'utf8')) as PersonDetail;
    const workIds = (detail.works ?? []).map((work) => work.id);
    if (Object.hasOwn(requiredWorks, member.id)) {
      if (requiredWorks[member.id].length === 0 || member.id === 'kong-zi') {
        assert.deepEqual(workIds, requiredWorks[member.id], `${member.id} 只保留写明出处的作品，不应被补造作品`);
      } else {
        for (const expectedId of requiredWorks[member.id]) {
          assert.ok(workIds.includes(expectedId), `${member.id} 应保留 ${expectedId}`);
        }
      }
    }
    for (const work of detail.works ?? []) {
      assert.ok(work.sources.length > 0, `${member.id} 的 ${work.id} 应写明出处`);
    }
  }
  const featuredIds = featuredCollectionMembers(realCollection).map((member) => member.id);
  for (const id of ['kong-zi', 'meng-zi', 'zhu-xi']) assert.ok(featuredIds.includes(id));
});

test('Wave 1-4 及 Phase 2 已发布群像；刘邦是汉初三杰的关系入口，独占关联人物泳道', () => {
  const index = JSON.parse(readFileSync('public/data/collections.json', 'utf8')) as Array<{ id: string }>;
  assert.ok(index.length >= 22);
  assert.ok(index.some(({ id }) => id === 'han-chu-san-jie'));
  assert.ok(index.some(({ id }) => id === 'san-cao'));
  assert.ok(index.some(({ id }) => id === 'shuhan-wuhujiang'));
  assert.ok(index.some(({ id }) => id === 'jianan-qizi'));
  assert.ok(index.some(({ id }) => id === 'chibi-zhizhan'));
  const han = JSON.parse(readFileSync('public/data/collections/han-chu-san-jie.json', 'utf8')) as CollectionDetail;
  assert.deepEqual(validateCollectionDetail(han), []);
  assert.equal(han.listType, 'traditional');
  const members = ['xiao-he', 'zhang-liang', 'han-xin'];
  assert.deepEqual(
    han.members.map(({ id }) => id),
    members,
  );
  assert.deepEqual(
    han.relatedPeople?.map(({ id }) => id),
    ['liu-bang'],
  );
  assert.ok(han.comparisons?.some((item) => item.kind === 'history-vs-folklore'));
  const topic = collectionTimelineTopic(han);
  assert.deepEqual(
    topic.lanes.map(({ id }) => id),
    ['members', 'related'],
  );
  assert.deepEqual(
    topic.people.filter((p) => p.lane === 'members').map((p) => p.id),
    members,
  );
  assert.deepEqual(
    topic.people.filter((p) => p.lane === 'related').map((p) => p.id),
    ['liu-bang'],
  );
  const overview = renderCollectionDetail(han, library, resolveCollectionView(han, ''));
  assert.match(
    overview,
    /class="lt-path-view" href="\/collections\/han-chu-san-jie\?tab=relations&member=liu-bang&relation=list#collection-view"/,
  );
});

test('M5 跨时代范围覆盖朱熹并保留未知、BCE 和日期精度', () => {
  assert.deepEqual(collectionTimelineBounds(realCollection), { from: -621, to: 1847 });
  assert.equal(collectionTimelineUrl(realCollection), '/timeline?collection=rujia-chuancheng&from=-621&to=1847');
  const topic = collectionTimelineTopic(realCollection);
  assert.deepEqual(
    topic.people.map(({ id }) => id),
    realCollection.members.map(({ id }) => id),
  );
  assert.deepEqual(topic.meta.range, [-621, 1847]);
  assert.equal(topic.relations.length, realCollection.resolvedRelations.length);
  assert.equal(timelineMembers(realCollection).dated.length + timelineMembers(realCollection).undated.length, 30);
  const html = renderCollectionDetail(realCollection, library, resolveCollectionView(realCollection, '?tab=timeline'));
  assert.match(html, /前 551（异说）/);
  assert.match(html, /约 前 372/);
  assert.match(html, /1130—1200/);
  assert.match(html, /保留前551年作为一说/);
  assert.doesNotMatch(html, /from=-560|to=-90/);
});

test('群像年表的纪事图钉只取生卒范围以内的事件，图例与图钉一一对应', () => {
  // 这个群像的生卒范围是前 621—1847 年（含留白）。范围外的纪事画不进图里，不设图钉、不进图例。
  const spread: CollectionDetail = {
    ...realCollection,
    eventRecords: [
      event({ id: 'after-range', year: 1900 }),
      event({ id: 'before-range', year: -700 }),
      event({ id: 'inside-range', year: 0 }),
    ],
  };
  const html = renderCollectionDetail(spread, library, resolveCollectionView(spread, '?tab=timeline'));
  const pinned = /<div class="lt-timeline-events">([\s\S]*?)<\/div><\/div>/.exec(html)?.[1] ?? '';
  assert.equal((pinned.match(/<span style="left:/g) ?? []).length, 1);
  const legend = /<ul class="lt-timeline-legend">([\s\S]*?)<\/ul>/.exec(html)?.[1] ?? '';
  assert.equal((legend.match(/<li>/g) ?? []).length, 1);
  assert.match(legend, /inside-range/);
  assert.doesNotMatch(legend, /before-range|after-range/);
  // 范围外的纪事仍在「相关纪事」里列出。
  const listed = renderCollectionDetail(spread, library, resolveCollectionView(spread, '?tab=events'));
  for (const id of ['before-range', 'inside-range', 'after-range']) assert.ok(listed.includes(`>${id}</a>`));
});

test('已发布群像的纪事图钉都落在生卒范围以内', () => {
  const index = JSON.parse(readFileSync('public/data/collections.json', 'utf8')) as Array<{ id: string }>;
  let pins = 0;
  for (const entry of index) {
    const id = entry.id;
    const collection = JSON.parse(readFileSync(`public/data/collections/${id}.json`, 'utf8')) as CollectionDetail;
    const html = renderCollectionDetail(collection, library, resolveCollectionView(collection, '?tab=timeline'));
    const pinned = /<div class="lt-timeline-events">([\s\S]*?)<\/div><\/div>/.exec(html)?.[1] ?? '';
    const lefts = [...pinned.matchAll(/left:(-?[\d.]+)%/g)].map((match) => Number(match[1]));
    for (const left of lefts) assert.ok(left >= 0 && left <= 100, `${id} 的纪事图钉落在图外：${left}%`);
    const legend = /<ul class="lt-timeline-legend">([\s\S]*?)<\/ul>/.exec(html)?.[1] ?? '';
    assert.equal((legend.match(/<li>/g) ?? []).length, lefts.length, `${id} 的图例与图钉不对应`);
    pins += lefts.length;
  }
  // 古代农学家包含东汉崔寔至明末宋应星，《齐民要术》（544）落在成员生卒范围内，照常画出。
  const agronomists = JSON.parse(
    readFileSync('public/data/collections/gudai-nongxuejia.json', 'utf8'),
  ) as CollectionDetail;
  assert.ok(agronomists.eventRecords.some((record) => record.year === 544));
  const html = renderCollectionDetail(agronomists, library, resolveCollectionView(agronomists, '?tab=timeline'));
  const legend = /<ul class="lt-timeline-legend">([\s\S]*?)<\/ul>/.exec(html)?.[1] ?? '';
  assert.match(legend, /齐民要术/);
  assert.match(legend, /农政全书/);
  assert.ok(pins > 0);
});

test('M5 tab/defaultView/member 由 Collection 契约驱动，非法参数明确回退', () => {
  const state = resolveCollectionView(realCollection, '?tab=bad&member=bad&relation=bad');
  assert.equal(state.tab, 'overview');
  assert.deepEqual(state.invalid, ['tab', 'member', 'relation']);
  assert.equal(collectionUrl(realCollection, { tab: 'overview' }), '/collections/rujia-chuancheng');
  assert.equal(
    collectionUrl(realCollection, { tab: 'relations', member: 'zhu-xi', relationMode: 'list' }),
    '/collections/rujia-chuancheng?tab=relations&member=zhu-xi&relation=list',
  );
  const generic = { ...realCollection, defaultView: 'members' as const };
  assert.equal(resolveCollectionView(generic, '').tab, 'members');
  assert.equal(collectionUrl(generic, { tab: 'members' }), '/collections/rujia-chuancheng');
  assert.equal(resolveCollectionView(realCollection, '?tab=events').tab, 'events');
  // 视图以群像自己声明的为准：儒家传承已开 works，没声明的群像仍回退到概览。
  assert.equal(resolveCollectionView(realCollection, '?tab=works').tab, 'works');
  const withoutWorks = { ...realCollection, views: realCollection.views.filter((view) => view !== 'works') };
  assert.equal(resolveCollectionView(withoutWorks, '?tab=works').tab, 'overview');
  assert.equal(resolveCollectionView(realCollection, '?tab=route').tab, 'overview');
});

test('M5 关系图包含孤立成员但不生成额外关系；几条关系默认用列表读，关系多才先看图', () => {
  const sparseCollection: CollectionDetail = {
    ...realCollection,
    resolvedRelations: realCollection.resolvedRelations.filter(
      (r) => r.source === 'kong-zi' && (r.target === 'yan-hui' || r.target === 'zeng-zi'),
    ),
  };
  const state = resolveCollectionView(sparseCollection, '?tab=relations&member=meng-zi', 'list');
  const html = renderCollectionDetail(sparseCollection, library, state);
  assert.equal((html.match(/class="lt-relation-node[ "]/g) ?? []).length, sparseCollection.members.length);
  assert.equal((html.match(/class="lt-relation-edge[ "]/g) ?? []).length, 2);
  assert.match(html, /当前成员：<strong>孟子<\/strong>/);
  assert.match(html, /该成员没有系列内直接关系/);
  assert.match(html, /lt-relation-graph-container" hidden/);
  assert.doesNotMatch(html, /孟子 → 朱熹|朱熹 → 孟子/);
  // 与列传页同一口径：关系不多时宽屏也先用列表读；地址里写明了呈现方式就照地址，窄屏一律先读列表。
  assert.equal(resolveCollectionView(sparseCollection, '?tab=relations').relationMode, 'list');
  assert.equal(resolveCollectionView(sparseCollection, '?tab=relations&relation=graph').relationMode, 'graph');
  assert.ok(realCollection.resolvedRelations.length > SPARSE_RELATIONS);
  assert.equal(resolveCollectionView(realCollection, '?tab=relations').relationMode, 'graph');
  assert.equal(resolveCollectionView(realCollection, '?tab=relations', 'list').relationMode, 'list');
  assert.equal(resolveCollectionView(realCollection, '?tab=relations&relation=list').relationMode, 'list');
});

test('M5 关系图与列传页同一种画法：圆点加姓名、连线按类型着色、图下读注记', () => {
  const baseTwo = realCollection.resolvedRelations.filter(
    (r) => r.source === 'kong-zi' && (r.target === 'yan-hui' || r.target === 'zeng-zi'),
  );
  const dense: CollectionDetail = {
    ...realCollection,
    resolvedRelations: [
      ...baseTwo,
      ...['yan-hui', 'zeng-zi', 'meng-zi', 'zhu-xi'].flatMap((target) =>
        (['kin', 'peer', 'contact'] as const).map((type) => ({
          source: 'kong-zi',
          target,
          type,
          directed: type === 'kin',
          notes: [`与${target}的注记`],
          topicIds: [],
        })),
      ),
    ],
  };
  const html = renderCollectionDetail(dense, library, resolveCollectionView(dense, '?tab=relations'));
  assert.equal((html.match(/class="lt-relation-node /g) ?? []).length, realCollection.members.length);
  assert.equal((html.match(/class="lt-relation-edge /g) ?? []).length, dense.resolvedRelations.length);
  // 圆点与姓名，不再是方框。
  assert.equal((html.match(/class="lt-graph-node-circle"/g) ?? []).length, realCollection.members.length);
  assert.doesNotMatch(html, /<rect/);
  // 连线按关系类型着色，箭头也按类型各备一份。
  for (const color of ['#0d766e', '#2e7d32', '#5e4b8b', '#517c77']) assert.ok(html.includes(`stroke="${color}"`));
  assert.match(html, /id="collection-relation-arrow-kin"/);
  // 关系多的图给分类筛选，叫法与列传页一致。
  assert.match(html, /data-graph-filter="all" aria-pressed="true">全部 <span class="lt-pill-count">14<\/span>/);
  assert.match(html, /data-graph-filter="kin"/);
  assert.match(html, /亲族 <span class="lt-pill-count">4<\/span>/);
  assert.match(html, /同僚 <span class="lt-pill-count">4<\/span>/);
  assert.doesNotMatch(html, /同辈|对手/);
  // 统计、缩放工具条、图下的注记与提示。
  assert.match(
    html,
    new RegExp(`<strong>${realCollection.members.length}<\\/strong> 位人物 · <strong>14<\\/strong> 条关系`),
  );
  assert.match(html, /<div class="lt-explore-viewport-tools" data-collection-zoom><\/div>/);
  assert.match(html, /<template data-collection-edge-note="2">/);
  assert.match(html, /点人物筛选关系，点线读注记。/);
  assert.doesNotMatch(html, /仅显示系列显式收录的关系|不从成员顺序或共同时代推断/);
  // 图与列表是同一份关系的两种读法，一次只留一种。
  assert.match(html, /lt-relation-graph-container">/);
  assert.match(html, /lt-relation-list-container" hidden>/);
  const list = renderCollectionDetail(dense, library, resolveCollectionView(dense, '?tab=relations&relation=list'));
  assert.match(list, /lt-relation-graph-container" hidden/);
  assert.match(list, /lt-relation-list-container"><div class="lt-local-graph-header lt-list-graph-header">/);
  assert.doesNotMatch(list, /仅显示系列显式收录的关系/);
  // 同一对人物的多条关系各走一条平行线。
  const lanes = [
    ...html.matchAll(
      /data-relation-source="kong-zi" data-relation-target="yan-hui"[^>]*data-edge-offset="(-?[\d.]+)"/g,
    ),
  ].map((match) => Number(match[1]));
  assert.equal(lanes.length, 4);
  assert.equal(new Set(lanes).size, lanes.length);
  // 选中一位人物：这个人站到画幅中央，其余无关的连线退后。
  const focused = renderCollectionDetail(
    dense,
    library,
    resolveCollectionView(dense, '?tab=relations&member=kong-zi&relation=graph'),
  );
  assert.match(focused, /class="lt-relation-node lt-local-graph-node is-selected is-center"/);
  // 与选中的人直接相连的连线留在前景，其余退后。
  assert.match(focused, /class="lt-relation-edge lt-local-graph-edge is-selected"/);
  assert.equal((focused.match(/class="lt-relation-node lt-local-graph-node is-adjacent"/g) ?? []).length, 4);
  assert.match(focused, /data-member-id="kong-zi" data-node-id="kong-zi"/);
  assert.match(focused, /<g class="lt-edges-group" data-focus>/);
});

test('M5 成员详情并行加载且缓存成功结果，失败可单独重试', async (context) => {
  retrySiteData();
  const originalFetch = globalThis.fetch;
  const counts = new Map<string, number>();
  context.after(() => {
    globalThis.fetch = originalFetch;
    retrySiteData();
  });
  const response = (id: string): PersonDetail => ({
    contractVersion: 1,
    id,
    name: id,
    display: id,
    birthAccuracy: 'unknown',
    deathAccuracy: 'unknown',
    profile: 'brief',
    topics: [],
    relations: [],
    events: [],
    collections: [],
    sources: [{ work: '测试夹具' }],
  });
  let fail = true;
  globalThis.fetch = async (input) => {
    const id = String(input).split('/').pop()!.replace('.json', '');
    counts.set(id, (counts.get(id) ?? 0) + 1);
    if (id === 'fixture-b' && fail) return new Response('failed', { status: 500 });
    return new Response(JSON.stringify(response(id)), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const first = await loadCollectionPeople(['fixture-a', 'fixture-b']);
  assert.deepEqual(
    first.people.map((person) => person.id),
    ['fixture-a'],
  );
  assert.deepEqual(first.failedIds, ['fixture-b']);
  const cached = await loadCollectionPeople(['fixture-a']);
  assert.equal(cached.people.length, 1);
  assert.equal(counts.get('fixture-a'), 1);
  fail = false;
  const retried = await loadCollectionPeople(['fixture-a', 'fixture-b']);
  assert.equal(retried.people.length, 2);
  assert.equal(retried.failedIds.length, 0);
  assert.equal(counts.get('fixture-a'), 1);
  assert.equal(counts.get('fixture-b'), 2);
});

test('群像年表和旧儒学链接只读取群像详情', async (t) => {
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  const requests: string[] = [];
  globalThis.fetch = async (url) => {
    requests.push(String(url));
    return Response.json(realCollection);
  };
  const id = parseTimelineState(collectionTimelineUrl(realCollection)!.split('?')[1]).topic!;
  assert.equal(parseTimelineState('?topic=rujia').topic, id);
  assert.ok(library.catalog);
  assert.equal(parseHash('#rujia/ruhan', library.catalog).topicId, id);
  const topic = await loadTopicData({ topics: library.catalog.topics, topicCache: new Map() } as Library, id);
  assert.deepEqual(requests, ['./data/collections/rujia-chuancheng.json']);
  assert.deepEqual(
    topic?.people.map((person) => person.id),
    realCollection.members.map((member) => member.id),
  );
  assert.deepEqual(topic?.collectionEvents, realCollection.eventRecords);
});

test('名单与异说按出处分区；关联人物可从路径进入关系图，但不是正式成员', () => {
  const related = person({
    id: 'guide',
    display: '引荐<者>',
    birth: -900,
    birthAccuracy: 'approx',
    birthNote: '据<年谱>推算',
  });
  const fixture: CollectionDetail = {
    ...realCollection,
    listType: 'traditional',
    listBasis: '名单见<附录>',
    relatedPeople: [{ id: related.id, role: '引荐<诸人>', featured: true }],
    relatedPeopleRecords: [related],
    path: [{ label: '引荐者的关系', person: 'guide', view: 'relations' }],
    comparisons: [
      {
        topic: '<名单>',
        kind: 'history-vs-folklore',
        history: '<正史>',
        alternate: '<传说>',
        alternateLabel: '<演义>',
        sources: [{ work: '<书目>' }],
      },
      { topic: '异本', kind: 'variant', history: '本传', alternate: '别本' },
    ],
    resolvedRelations: [
      ...realCollection.resolvedRelations,
      { ...realCollection.resolvedRelations[0], source: 'guide' },
    ],
    eventRecords: [event({ id: 'meeting', people: ['guide', 'outside', 'kong-zi'] })],
  };
  assert.deepEqual(validateCollectionDetail(fixture), []);
  assert.ok(validateCollectionDetail({ ...fixture, relatedPeopleRecords: [] }).length);
  const render = (search: string) => renderCollectionDetail(fixture, library, resolveCollectionView(fixture, search));
  const overview = render('');
  const memberCount = realCollection.members.length;
  for (const html of [overview, render('?tab=members')]) {
    assert.match(html, new RegExp(`${memberCount} 位成员`));
    assert.match(html, /后世合称/);
    assert.match(html, /名单见&lt;附录&gt;/);
    assert.match(html, /关联人物（不计入正式名单）/);
    const relatedSection = html.split('id="collection-related-people"')[1].split('</section>')[0];
    for (const text of ['/people/guide', '引荐&lt;诸人&gt;', '据&lt;年谱&gt;推算', '考证推算'])
      assert.ok(relatedSection.includes(text));
    assert.doesNotMatch(html.match(/<ol class="lt-collection-member-list[^]*?<\/ol>/)![0], /guide/);
    assert.doesNotMatch(html, /<附录>|<诸人>|<者>|<年谱>/);
  }
  assert.match(overview, new RegExp(`查看全部 ${memberCount} 位人物`));
  assert.match(overview, /正史与异说对照/);
  for (const text of [
    '&lt;名单&gt;',
    '&lt;正史&gt;',
    '&lt;传说&gt;',
    '&lt;书目&gt;',
    'data-credibility="exact">正史直载',
    'data-credibility="folklore">&lt;演义&gt;',
    'data-credibility="disputed">异说并存',
  ])
    assert.ok(overview.includes(text));
  assert.doesNotMatch(overview, /<名单>|<正史>|<传说>|<演义>|<书目>/);
  const query = '?tab=relations&member=guide';
  assert.deepEqual(resolveCollectionView(fixture, query).invalid, []);
  const graph = render(query);
  assert.equal((graph.match(/class="lt-relation-node[ "]/g) ?? []).length, memberCount + 1);
  assert.equal((graph.match(/class="lt-relation-edge[ "]/g) ?? []).length, fixture.resolvedRelations.length);
  assert.match(graph, /data-member-id="guide" data-person-role="related"/);
  assert.match(graph, /data-collection-member-filter="guide"[^>]*aria-pressed="true"/);
  assert.equal((graph.match(/<li data-relation-source=/g) ?? []).length, 1);
  const topic = collectionTimelineTopic(fixture);
  const expectedBounds = collectionTimelineBounds(fixture);
  assert.ok(expectedBounds);
  assert.deepEqual(topic.meta.range, [expectedBounds.from, expectedBounds.to]);
  assert.deepEqual(
    topic.lanes.map((lane) => lane.id),
    ['members', 'related'],
  );
  assert.deepEqual(
    topic.people.filter((p) => p.lane === 'related').map((p) => p.id),
    ['guide'],
  );
  assert.deepEqual(topic.events[0].people, ['guide', 'kong-zi']);
});

test('分组成员留在编辑顺序的原位，组名出现在该组首位成员处', () => {
  const wangshi = JSON.parse(readFileSync('public/data/collections/langya-wangshi.json', 'utf8')) as CollectionDetail;
  assert.ok(wangshi.memberGroups?.length);
  const roster = renderCollectionDetail(wangshi, library, resolveCollectionView(wangshi, '?tab=members'));
  const beforeRelated = roster.split('id="collection-related-people"')[0];
  assert.deepEqual(
    [...beforeRelated.matchAll(/data-member-id="([^"]+)"[^>]*><span class="lt-data">(\d+)</g)].map(
      ([, id, order]) => `${order}:${id}`,
    ),
    [
      '01:wang-rong',
      '02:wang-yan',
      '03:wang-dao',
      '04:wang-dun',
      '05:wang-xizhi',
      '06:wang-ningzhi',
      '07:wang-xianzhi',
      '08:wang-shenai',
      '09:wang-tanshou',
      '10:wang-sengqian',
      '11:wang-jian-nanchang',
      '12:wang-yan-nanqi',
      '13:wang-su-gongyi',
      '14:wang-rong-yuanchang',
      '15:wang-jun-yun',
    ],
  );
  const groupAt = beforeRelated.indexOf('<h3>王羲之的儿孙</h3>');
  assert.ok(groupAt > beforeRelated.indexOf('data-member-id="wang-dun"'));
  assert.ok(groupAt < beforeRelated.indexOf('data-member-id="wang-xizhi"'));
  assert.ok(beforeRelated.indexOf('<h3>其他成员</h3>') > groupAt);
});

test('群像页头与列表行同样列出时期和世家标签，不包胶囊', () => {
  const wangshi = JSON.parse(readFileSync('public/data/collections/langya-wangshi.json', 'utf8')) as CollectionDetail;
  const html = renderCollectionDetail(wangshi, library, resolveCollectionView(wangshi, ''));
  assert.match(html, /15 位成员/);
  assert.match(
    html,
    /<a href="\/collections\?dynasty=western-jin" data-site-link>西晋<\/a>、<a href="\/collections\?dynasty=eastern-jin" data-site-link>东晋<\/a>/,
  );
  assert.match(html, /<a href="\/collections\?tag=family" data-site-link>世家大族<\/a>/);
  assert.match(html, /<p class="lt-collection-meta">/);
  assert.doesNotMatch(html, /class="lt-tag"/);
  assert.match(html, /查看全部 15 位人物/);
});
