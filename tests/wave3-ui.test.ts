import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { renderCollectionDetail } from '../src/site/collection';
import { resolveCollectionView } from '../src/site/collection-views';
import { retrySiteData, type SiteLibrary } from '../src/site/data';
import { renderEventDetail } from '../src/site/event';
import { homePage } from '../src/site/home';
import { loadSitePage, sitePageTitle, siteSectionFor } from '../src/site/page-loader';
import { PLACE_KIND_NAMES, placePage, placesDirectory, renderPlaceDetail } from '../src/site/places';
import { searchPage } from '../src/site/search';
import type { Catalog, CollectionDetail, PlaceDetail, PlaceIndex, PlaceSummary } from '../src/types';
import { catalog, event, person } from './fixtures';

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

test('「一城千年」目录页支持搜索精确优先、区域/类型可用选项筛选与三种排序', () => {
  assert.deepEqual(PLACE_KIND_NAMES, {
    capital: '历代都城',
    city: '文化重镇',
    battlefield: '古战场',
    pass: '关隘要津',
    region: '地理区域',
  });

  const places: PlaceSummary[] = [
    {
      id: 'luoyang',
      name: '洛阳',
      modernName: '今河南洛阳',
      aliases: ['洛邑', '神都', '开封府东'],
      region: '中原',
      kind: 'capital',
      summary: '东都洛邑',
      eventCount: 15,
      personCount: 193,
      dynasties: ['tang'],
    },
    {
      id: 'kaifeng',
      name: '汴京',
      modernName: '今河南开封',
      aliases: ['开封', '汴州', '汴梁'],
      region: '中原',
      kind: 'capital',
      summary: '北宋东京开封府',
      eventCount: 6,
      personCount: 134,
      dynasties: ['song'],
    },
    {
      id: 'chibi',
      name: '赤壁',
      modernName: '今湖北赤壁',
      aliases: ['乌林'],
      region: '荆楚',
      kind: 'battlefield',
      summary: '建安十三年赤壁古战场，曾言与洛阳相望',
      eventCount: 1,
      personCount: 6,
      dynasties: ['eastern-han'],
    },
  ];

  const lib: SiteLibrary = {
    catalog: catalog(),
    people: [],
    events: [],
    collections: [],
    eras: [],
    places,
    failures: [],
  };

  // 搜索「开封」：aliases 精确命中的汴京排在仅包含「开封」的洛阳前面
  const searchHtml = placesDirectory(lib, '?q=开封');
  const kaifengIdx = searchHtml.indexOf('/places/kaifeng');
  const luoyangIdx = searchHtml.indexOf('/places/luoyang');
  assert.ok(kaifengIdx >= 0 && luoyangIdx > kaifengIdx, '精确命中「开封」的汴京应排在洛阳前面');
  assert.match(searchHtml, /今河南开封/);
  assert.match(searchHtml, /汴州/);
  assert.match(searchHtml, /历代都城/);
  assert.match(searchHtml, /6 条事件 · 134 位人物/);

  // 区域筛选仅渲染有命中的可用选项（pass/city/battlefield 在当前搜索结果中为 0，不应出现在筛选芯片区）
  const filtersHtml = searchHtml.match(/<section class="lt-index-filters"[\s\S]*?<\/section>/)?.[0] ?? '';
  assert.match(filtersHtml, /历代都城/);
  assert.match(filtersHtml, /中原/);
  assert.doesNotMatch(filtersHtml, /古战场/);
  assert.doesNotMatch(filtersHtml, /关隘要津/);
  assert.doesNotMatch(filtersHtml, /文化重镇/);

  assert.match(placesDirectory(lib, '?q=不存在的地名'), /没有符合当前条件的历史地名/);
  const regionFiltered = placesDirectory(lib, '?region=荆楚');
  assert.match(regionFiltered, /\/places\/chibi/);
  assert.doesNotMatch(regionFiltered, /\/places\/kaifeng/);
  assert.match(regionFiltered, /古战场/);

  // 按人物最多排序
  const byPeople = placesDirectory(lib, '?sort=people');
  assert.ok(byPeople.indexOf('/places/luoyang') < byPeople.indexOf('/places/kaifeng'));
  assert.ok(byPeople.indexOf('/places/kaifeng') < byPeople.indexOf('/places/chibi'));

  // 按地名拼音排序（汴京 b < 赤壁 c < 洛阳 l）
  const byName = placesDirectory(lib, '?sort=name');
  assert.ok(byName.indexOf('/places/kaifeng') < byName.indexOf('/places/chibi'));
  assert.ok(byName.indexOf('/places/chibi') < byName.indexOf('/places/luoyang'));
});

test('「一城千年」详情页渲染历代角色、朝代事件过滤、人物角色与 XSS 转义及加载兜底', async () => {
  const xss = '<script>alert("place")</script>';
  const cat = catalog({
    dynasties: [
      { id: 'western-han', name: '西汉', from: -202, to: 8 },
      { id: 'tang', name: '唐', from: 618, to: 907 },
    ],
  });
  const detail: PlaceDetail = {
    contractVersion: 1,
    id: 'changan',
    name: '长安',
    modernName: `今陕西西安 ${xss}`,
    aliases: ['西安', '大兴城', xss],
    region: '关中',
    kind: 'capital',
    coords: [108.9402, 34.3416],
    summary: `十三朝古都 ${xss}`,
    eventCount: 2,
    personCount: 2,
    dynasties: ['western-han', 'tang'],
    eraRoles: [
      { era: 'western-han', label: '西汉京师长安' },
      { era: 'tang', label: `唐长安城 ${xss}` },
    ],
    eraBreakdown: [
      { eraId: 'western-han', eraName: '西汉', eventCount: 1 },
      { eraId: 'tang', eraName: '唐', eventCount: 1 },
    ],
    eventRecords: [
      event({
        id: 'han-event',
        display: '汉初定都',
        year: -200,
        dynasties: ['western-han'],
        desc: '定都关中',
        result: '奠定西汉都邑',
      }),
      event({
        id: 'tang-event',
        display: `长安之变 ${xss}`,
        year: 756,
        dynasties: ['tang'],
        desc: `天宝末战事 ${xss}`,
        result: `结果 ${xss}`,
      }),
    ],
    people: [
      {
        person: person({
          id: 'wei-qing',
          name: '卫青',
          display: '卫青',
          death: -106,
          deathAccuracy: 'exact',
        }),
        roles: ['origin', 'experience'],
        eraIds: ['western-han'],
        sampleYear: -130,
        sampleNote: `长安入侍 ${xss}`,
      },
      {
        person: person({
          id: 'li-bai',
          name: '李白',
          display: '李白',
          birth: 701,
          death: 762,
          birthAccuracy: 'approx',
          deathAccuracy: 'approx',
        }),
        roles: ['event'],
        eraIds: ['tang'],
        aliases: ['青莲居士', xss],
        sampleYear: 742,
        sampleNote: '翰林待诏',
      },
    ],
    collections: ['xi-han-ming-jiang'],
    collectionRecords: [
      {
        contractVersion: 1,
        id: 'xi-han-ming-jiang',
        name: '西汉名将',
        category: 'military',
        summary: '漠北之战名将',
        memberCount: 3,
        featuredMembers: [],
      },
    ],
  };

  const lib: SiteLibrary = {
    catalog: cat,
    people: [],
    events: [],
    collections: [],
    eras: [],
    places: [],
    failures: [],
  };

  const fullHtml = renderPlaceDetail(detail, lib, '');
  assert.match(fullHtml, /长安/);
  assert.match(fullHtml, /历代都城/);
  assert.match(fullHtml, /关中/);
  assert.match(fullHtml, /西汉京师长安/);
  assert.match(fullHtml, /全部时期/);
  assert.match(fullHtml, /href="\/year\/-200"/);
  assert.match(fullHtml, /href="\/year\/756"/);
  assert.match(fullHtml, /data-entity-kind="event" data-entity-id="tang-event"/);
  assert.match(fullHtml, /籍贯出身/);
  assert.match(fullHtml, /个人经历/);
  assert.match(fullHtml, /事件参与/);
  assert.match(fullHtml, /href="\/compare\?people=wei-qing"/);
  assert.match(fullHtml, /href="\/collections\/xi-han-ming-jiang"/);
  assert.equal(fullHtml.includes('<script>'), false);
  assert.ok(fullHtml.includes('&lt;script&gt;'));

  // 名录和事件使用相同的时期，保留真实姓名与别名。
  const tangOnly = renderPlaceDetail(detail, lib, '?era=tang');
  assert.match(tangOnly, /data-entity-id="tang-event"/);
  assert.doesNotMatch(tangOnly, /data-entity-id="han-event"/);
  assert.match(tangOnly, /data-entity-id="li-bai"/);
  assert.doesNotMatch(tangOnly, /\/people\/wei-qing/);
  assert.match(tangOnly, /data-roster-aliases="[^"]*青莲居士/);
  assert.equal(tangOnly.includes('<script>'), false);

  // placePage 失败兜底与重试标记
  retrySiteData();
  globalThis.fetch = async () => new Response('fail', { status: 503 });
  const errHtml = await placePage('missing-retry', lib, '');
  assert.match(errHtml, /lt-state-page/);
  assert.match(errHtml, /data-retry-place="missing-retry"/);
});

test('群像「历史路线」渲染 SVG 空间路线拓扑图、节点列表及无坐标回退布局', () => {
  const cat = readJson<Catalog>('public/data/index.json');
  const placeIndex = readJson<PlaceIndex>('public/data/places.json');
  const songMo = readJson<CollectionDetail>('public/data/collections/song-mo-san-jie.json');
  const xiHan = readJson<CollectionDetail>('public/data/collections/xi-han-ming-jiang.json');

  const libWithPlaces: SiteLibrary = {
    catalog: cat,
    people: [],
    events: [],
    collections: [],
    eras: [],
    places: placeIndex.places,
    failures: [],
  };

  const songHtml = renderCollectionDetail(songMo, libWithPlaces, resolveCollectionView(songMo, '?tab=route'));
  assert.match(songHtml, /lt-route-map/);
  assert.match(songHtml, /data-route-layout="geo"/);
  assert.match(songHtml, /viewBox="0 0 800 320"/);
  assert.match(songHtml, /collection-route-arrow/);
  assert.match(songHtml, /lt-route-list/);
  assert.match(songHtml, /href="\/year\/1276"/);
  assert.match(songHtml, /href="\/places\/hangzhou"/);
  assert.match(songHtml, /查看一城千年/);
  assert.match(songHtml, /data-entity-kind="event" data-entity-id="yashan-zhizhan"/);
  assert.match(songHtml, /data-entity-kind="person" data-entity-id="wen-tianxiang"/);

  const hanHtml = renderCollectionDetail(xiHan, libWithPlaces, resolveCollectionView(xiHan, '?tab=route'));
  assert.match(hanHtml, /data-route-layout="geo"/);
  assert.match(hanHtml, /href="\/places\/mobei"/);
  assert.match(hanHtml, /href="\/year\/-119"/);

  // 缺少足够坐标时自动回退横向蜿蜒序列布局
  const libWithoutPlaces: SiteLibrary = { ...libWithPlaces, places: [] };
  const fallbackHtml = renderCollectionDetail(songMo, libWithoutPlaces, resolveCollectionView(songMo, '?tab=route'));
  assert.match(fallbackHtml, /data-route-layout="sequence"/);
  assert.match(fallbackHtml, /lt-route-node/);
});

test('全站搜索地名直达、事件页地点链接与首页轻入口（不改变首页数据包）', async () => {
  const cat = readJson<Catalog>('public/data/index.json');
  const placeIndex = readJson<PlaceIndex>('public/data/places.json');
  const lib: SiteLibrary = {
    catalog: cat,
    people: [],
    events: [],
    collections: [],
    eras: [],
    places: placeIndex.places,
    failures: [],
  };

  // 搜索汴京与开封均命中开封直达卡片与地名结果组
  const bianjingHtml = searchPage('汴京', 'all', lib);
  assert.match(bianjingHtml, /lt-search-place-jump/);
  assert.match(bianjingHtml, /href="\/places\/kaifeng"/);
  assert.match(bianjingHtml, /<h2>地名 <span>/);
  assert.match(bianjingHtml, /输入人名、事件、地名或年份/);
  assert.match(bianjingHtml, /type=place/);

  const kaifengHtml = searchPage('开封', 'all', lib);
  assert.match(kaifengHtml, /lt-search-place-jump/);
  assert.match(kaifengHtml, /href="\/places\/kaifeng"/);

  const placeTabHtml = searchPage('西安', 'place', lib);
  assert.match(placeTabHtml, /href="\/places\/changan"/);

  // 事件详情页地点旁追加「一城千年」直达链接（查中文名，缺省回退 id）
  const ev = event({
    id: 'anshi-zhiluan',
    display: '安史之乱',
    place: '范阳、长安、洛阳',
    placeNow: '今北京、西安、洛阳',
    placeIds: ['changan', 'unknown-place-id'],
  });
  const evHtml = renderEventDetail(
    {
      ...ev,
      contractVersion: 1,
      personRecords: [],
      children: [],
      components: [],
      collections: [],
      sources: [],
    },
    lib,
  );
  assert.match(evHtml, /href="\/places\/changan"/);
  assert.match(evHtml, />长安</);
  assert.match(evHtml, /href="\/places\/unknown-place-id"/);
  assert.match(evHtml, />unknown-place-id</);

  // 首页轻入口存在且首页网络请求绝不拉取 places/reignTitles/relationsGraph/history/military
  const homeHtml = homePage(lib, []);
  assert.match(homeHtml, /lt-home-synchronicity-bar/);
  assert.match(homeHtml, /href="\/places" data-site-link/);

  retrySiteData();
  const requests: string[] = [];
  globalThis.fetch = async (input) => {
    const url = String(input);
    requests.push(url);
    const map: Record<string, unknown> = {
      '/data/index.json': cat,
      '/data/collections.json': [],
      '/data/eras.json': [],
      '/data/places.json': placeIndex,
    };
    const payload = map[url];
    if (payload === undefined) return new Response('missing', { status: 404 });
    return new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  await loadSitePage('/', '');
  assert.deepEqual(requests.sort(), ['/data/collections.json', '/data/eras.json', '/data/index.json']);

  retrySiteData();
  requests.length = 0;
  const placesPageResult = await loadSitePage('/places', '');
  assert.deepEqual(requests.sort(), ['/data/index.json', '/data/places.json']);
  assert.equal(placesPageResult.section, 'places');
  assert.equal(siteSectionFor('/places/changan'), 'places');
  assert.equal(sitePageTitle('/places', '一城千年'), '一城千年 · 历史地名与空间脉络 · 兰台');
});
