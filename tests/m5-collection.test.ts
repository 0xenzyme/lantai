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

test('M5 真实 Collection 开放五个视图并保留显式关系', () => {
  assert.equal(realCollection.id, 'rujia-chuancheng');
  assert.deepEqual(
    realCollection.members.map((member) => member.id),
    ['kong-zi', 'yan-hui', 'zeng-zi', 'meng-zi', 'zhu-xi'],
  );
  assert.deepEqual(availableCollectionViews(realCollection), [
    'overview',
    'members',
    'timeline',
    'relations',
    'events',
  ]);
  assert.equal(realCollection.listType, 'curated');
  assert.equal(realCollection.resolvedRelations.length, 2);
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
    if (requiredWorks[member.id].length === 0 || member.id === 'kong-zi') {
      assert.deepEqual(workIds, requiredWorks[member.id], `${member.id} 只保留写明出处的作品，不应被补造作品`);
    } else {
      for (const expectedId of requiredWorks[member.id]) {
        assert.ok(workIds.includes(expectedId), `${member.id} 应保留 ${expectedId}`);
      }
    }
    for (const work of detail.works ?? []) {
      assert.ok(work.sources.length > 0, `${member.id} 的 ${work.id} 应写明出处`);
    }
  }
  assert.deepEqual(
    featuredCollectionMembers(realCollection).map((member) => member.id),
    ['kong-zi', 'meng-zi', 'zhu-xi'],
  );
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
    /class="lt-path-view" href="\/collections\/han-chu-san-jie\?tab=relations&member=liu-bang&relation=graph#collection-view"/,
  );
});

test('M5 跨时代范围覆盖朱熹并保留未知、BCE 和日期精度', () => {
  assert.deepEqual(collectionTimelineBounds(realCollection), { from: -604, to: 1253 });
  assert.equal(collectionTimelineUrl(realCollection), '/timeline?collection=rujia-chuancheng&from=-604&to=1253');
  const topic = collectionTimelineTopic(realCollection);
  assert.deepEqual(
    topic.people.map(({ id }) => id),
    realCollection.members.map(({ id }) => id),
  );
  assert.deepEqual(topic.meta.range, [-604, 1253]);
  assert.equal(topic.relations.length, 2);
  assert.equal(timelineMembers(realCollection).dated.length, 5);
  assert.equal(timelineMembers(realCollection).undated.length, 0);
  const html = renderCollectionDetail(realCollection, library, resolveCollectionView(realCollection, '?tab=timeline'));
  assert.match(html, /前 551（异说）/);
  assert.match(html, /约 前 372/);
  assert.match(html, /1130—1200/);
  assert.match(html, /保留前551年作为一说/);
  assert.doesNotMatch(html, /from=-560|to=-90/);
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
  assert.equal(resolveCollectionView(realCollection, '?tab=works').tab, 'overview');
  assert.equal(resolveCollectionView(realCollection, '?tab=route').tab, 'overview');
});

test('M5 关系图包含孤立成员但不生成额外关系，移动默认可读列表', () => {
  const state = resolveCollectionView(realCollection, '?tab=relations&member=meng-zi', 'list');
  const html = renderCollectionDetail(realCollection, library, state);
  assert.equal((html.match(/class="lt-relation-node[ "]/g) ?? []).length, 5);
  assert.equal((html.match(/class="lt-relation-edge[ "]/g) ?? []).length, 2);
  assert.match(html, /当前成员：<strong>孟子<\/strong>/);
  assert.match(html, /该成员没有系列内直接关系/);
  assert.match(html, /lt-relation-graph-container" hidden/);
  assert.doesNotMatch(html, /孟子 → 朱熹|朱熹 → 孟子/);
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
  for (const html of [overview, render('?tab=members')]) {
    assert.match(html, /5 位成员/);
    assert.match(html, /后世合称/);
    assert.match(html, /名单见&lt;附录&gt;/);
    assert.match(html, /关联人物（不计入正式名单）/);
    const relatedSection = html.split('id="collection-related-people"')[1].split('</section>')[0];
    for (const text of ['/people/guide', '引荐&lt;诸人&gt;', '据&lt;年谱&gt;推算', '考证推算'])
      assert.ok(relatedSection.includes(text));
    assert.doesNotMatch(html.match(/<ol class="lt-collection-member-list[^]*?<\/ol>/)![0], /guide/);
    assert.doesNotMatch(html, /<附录>|<诸人>|<者>|<年谱>/);
  }
  assert.match(overview, /查看全部 5 位人物/);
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
  assert.equal((graph.match(/class="lt-relation-node[ "]/g) ?? []).length, 6);
  assert.equal((graph.match(/class="lt-relation-edge[ "]/g) ?? []).length, 3);
  assert.match(graph, /data-member-id="guide" data-person-role="related"/);
  assert.match(graph, /data-collection-member-filter="guide"[^>]*aria-pressed="true"/);
  assert.equal((graph.match(/<li data-relation-source=/g) ?? []).length, 1);
  const topic = collectionTimelineTopic(fixture);
  assert.deepEqual(topic.meta.range, [-963, 1263]);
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
