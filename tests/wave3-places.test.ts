import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  compileAll,
  compileCollectionDetails,
  compileEvent,
  compilePlaceDetails,
  compilePlaceIndex,
  resolvePlaceIdsForText,
} from '../pipeline/compile';
import { parseCollectionMarkdown } from '../pipeline/collection-md';
import { lintCollections, lintPlaces, lintRegistryEvent, lintRegistryPerson } from '../pipeline/lint';
import { loadPipeline } from '../pipeline/load';
import type { PipelineData, RegistryEvent, RegistryPerson } from '../pipeline/types';
import { validateCollectionDetail, validatePlaceDetail, validatePlaceIndex } from '../src/contract';
import { loadPlaceDetail, loadPlaceIndex } from '../src/loader';
import { loadPlace, loadSiteLibrary, retrySiteData, SITE_DATA_ALL } from '../src/site/data';
import type { PlaceDetail, PlaceIndex, PlaceRecord, RegistryCollection } from '../src/types';

const realPlaces = JSON.parse(readFileSync('pipeline/vocab/places.json', 'utf8')) as PlaceRecord[];
const source = { work: '史记', part: '卫将军骠骑列传', kind: 'classic' as const };

function sampleData(overrides: Partial<PipelineData> = {}): PipelineData {
  return {
    order: [],
    regions: [],
    eras: [],
    themes: [],
    categories: [],
    polities: [{ id: 'han', name: '汉' }],
    dynasties: [{ id: 'western-han', name: '西汉', from: -202, to: 8 }],
    places: realPlaces,
    dynastyProfiles: new Map(),
    dynastyProfilePaths: new Map(),
    homeEditorial: { dynasties: [], collections: [], events: [] },
    collectionCategories: [{ id: 'military', name: '将帅兵家' }],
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

function makePerson(overrides: Partial<RegistryPerson> = {}): RegistryPerson {
  return {
    id: 'wei-qing',
    name: '卫青',
    display: '卫大将军',
    birthAccuracy: 'unknown',
    death: -106,
    deathAccuracy: 'exact',
    profile: 'brief',
    polity: ['han'],
    gender: 'male',
    sources: [source],
    ...overrides,
  };
}

function makeEvent(overrides: Partial<RegistryEvent> = {}): RegistryEvent {
  return {
    id: 'sample-event',
    status: 'published',
    name: '河西之战',
    type: 'military',
    catalogs: ['military'],
    scale: 'campaign',
    importance: 3,
    year: -121,
    yearAccuracy: 'exact',
    place: '姑臧',
    placeNow: '今甘肃武威',
    belligerents: ['han', 'xiongnu'],
    sources: [source],
    ...overrides,
  };
}

function makeCollection(overrides: Partial<RegistryCollection> = {}): RegistryCollection {
  return {
    id: 'test-route',
    status: 'draft',
    name: '测试路线',
    category: 'military',
    summary: '路线测试群像',
    members: [
      { id: 'wei-qing', order: 1 },
      { id: 'huo-qubing', order: 2 },
    ],
    views: ['overview', 'members', 'timeline', 'route'],
    defaultView: 'overview',
    route: [
      { order: 1, placeId: 'changan', placeName: '长安', label: '长安出发', note: '出师点将', personIds: ['wei-qing'] },
      {
        order: 2,
        placeId: 'mobei',
        placeName: '漠北',
        label: '漠北决战',
        note: '绝幕击匈奴',
        personIds: ['huo-qubing'],
      },
    ],
    sources: [source],
    ...overrides,
  };
}

test('places.json 词表数量、核心地点与 lintPlaces 校验全部通过', () => {
  assert.ok(realPlaces.length >= 75 && realPlaces.length <= 200, `places 数量应为 75–200，实际 ${realPlaces.length}`);
  const ids = new Set(realPlaces.map((item) => item.id));
  for (const requiredId of [
    'changan',
    'luoyang',
    'kaifeng',
    'nanjing',
    'beijing',
    'hangzhou',
    'chengdu',
    'taiyuan',
    'jiangling',
    'xiangyang',
    'yangzhou',
    'guangzhou',
    'xianyang',
    'wuwei',
    'handan',
    'shouchun',
    'changsha',
    'nanchang',
    'wuchang',
    'shanghai',
    'fuzhou',
    'suzhou',
    'xuzhou',
    'datong',
    'qufu',
    'linzi',
    'shangqiu',
    'jiujiang',
    'dunhuang',
    'jiuquan',
    'zhangye',
    'chibi',
    'guandu',
    'tongguan',
    'shanhaiguan',
    'yashan',
    'poyanghu',
    'gaixia',
    'baideng',
    'mobei',
    'hanzhong',
    'baidicheng',
    'xingyang',
    'dali',
    'fengxiang',
    'lingwu',
    'dingxiang',
    'daijun',
    'jiangxia',
    'shaoxing',
    'quanzhou',
    'jingdezhen',
    'huizhou',
    'tianjin',
    'ningbo',
    'guilin',
    'kunming',
    'lhasa',
    'shenyang',
    'shangjing-liao',
    'huining',
    'xingqing',
    'yanmenguan',
    'jiayuguan',
    'jiange',
    'kashgar',
    'turpan',
  ]) {
    assert.ok(ids.has(requiredId), `places.json 缺少必需地点：${requiredId}`);
  }
  const data = loadPipeline('pipeline');
  assert.deepEqual(lintPlaces(data), []);

  const badErrors = lintPlaces(
    sampleData({
      places: [
        { ...realPlaces[0] },
        {
          ...realPlaces[0],
          aliases: ['西安', '西安'],
          coords: [200, 95],
          eraRoles: [{ era: 'missing-era', label: '错' }],
        },
      ],
    }),
  ).map((item) => item.message);
  assert.ok(badErrors.some((msg) => msg.includes('地点 id 重复')));
  assert.ok(badErrors.some((msg) => msg.includes('aliases 不能有重复值')));
  assert.ok(badErrors.some((msg) => msg.includes('coords 经纬度范围无效')));
  assert.ok(badErrors.some((msg) => msg.includes('eraRoles.era')));
});

test('resolvePlaceIdsForText 精确识别专名与别名，严防泛称与短别名误匹配', () => {
  assert.deepEqual(resolvePlaceIdsForText('长安', realPlaces), ['changan']);
  assert.deepEqual(resolvePlaceIdsForText('今陕西西安', realPlaces), ['changan']);
  assert.deepEqual(resolvePlaceIdsForText('汴州', realPlaces), ['kaifeng']);
  assert.deepEqual(resolvePlaceIdsForText('开封', realPlaces), ['kaifeng']);
  assert.deepEqual(resolvePlaceIdsForText('临安', realPlaces), ['hangzhou']);
  assert.deepEqual(resolvePlaceIdsForText('皋亭山', realPlaces), ['hangzhou']);
  assert.deepEqual(resolvePlaceIdsForText('武昌、建康（石头城）', realPlaces), ['nanjing', 'wuchang']);

  for (const ambiguous of [
    undefined,
    '',
    '京师',
    '东都',
    '行在',
    '天下',
    '江南',
    '魏',
    '齐',
    '陈',
    '右北平',
    '大理寺',
    '大都督',
    '大同江',
    '河南地',
    '洛阳天津桥',
    '长安兴庆宫',
    '长平公主',
    '甘肃会宁',
    '庆元二年',
    '会稽',
  ]) {
    if (ambiguous === '洛阳天津桥') {
      assert.deepEqual(resolvePlaceIdsForText(ambiguous, realPlaces), ['luoyang']);
    } else if (ambiguous === '长安兴庆宫') {
      assert.deepEqual(resolvePlaceIdsForText(ambiguous, realPlaces), ['changan']);
    } else {
      assert.deepEqual(resolvePlaceIdsForText(ambiguous, realPlaces), [], `不应误匹配：${String(ambiguous)}`);
    }
  }
});

test('事件与人物空间字段校验及空间反向聚合引擎正确去重聚合', () => {
  const placeIds = new Set(realPlaces.map((item) => item.id));
  const p1 = makePerson({
    id: 'wei-qing',
    aliases: ['卫仲卿', '长平侯'],
    birthPlaceId: 'changan',
    activePlaces: ['dingxiang'],
    experiences: [
      {
        id: 'exp-1',
        label: '长安入侍',
        year: -130,
        yearAccuracy: 'exact',
        place: '长安',
        note: '入侍建章宫',
        sources: [source],
      },
      {
        id: 'exp-2',
        label: '京师受赏',
        year: -124,
        yearAccuracy: 'exact',
        place: '京师',
        note: '受封长平侯',
        sources: [source],
      },
    ],
  });
  const p2 = makePerson({
    id: 'huo-qubing',
    name: '霍去病',
    display: '冠军侯',
    birth: -140,
    birthAccuracy: 'approx',
    birthNote: '推算',
    experiences: [
      {
        id: 'exp-3',
        label: '两出河西',
        yearAccuracy: 'unknown',
        event: 'hexi-zhizhan',
        note: '受降浑邪王',
        sources: [source],
      },
    ],
  });

  assert.deepEqual(lintRegistryPerson(p1, new Set(), new Set(['han']), 'content/han/wei-qing.md', placeIds), []);
  const badPersonMsgs = lintRegistryPerson(
    makePerson({ birthPlaceId: 'unknown-place', activePlaces: ['changan', 'changan', 'bad-place'] }),
    new Set(),
    new Set(['han']),
    'content/han/wei-qing.md',
    placeIds,
  ).map((item) => item.message);
  assert.ok(badPersonMsgs.some((msg) => msg.includes('birthPlaceId')));
  assert.ok(badPersonMsgs.some((msg) => msg.includes('activePlaces 不能有重复值')));
  assert.ok(badPersonMsgs.some((msg) => msg.includes('bad-place')));

  const e1 = makeEvent({
    id: 'hexi-zhizhan',
    place: '姑臧',
    placeNow: '今甘肃武威',
    placeIds: ['changan'],
    commanders: [{ id: 'huo-qubing', side: 'han' }],
    people: ['wei-qing'],
  });
  const badEventMsgs = lintRegistryEvent(
    makeEvent({ id: 'bad-event', placeIds: ['changan', 'changan', 'missing-place'] }),
    {
      polityIds: new Set(['han', 'xiongnu']),
      people: new Set(['wei-qing']),
      placeIds,
      events: new Map(),
    },
  ).map((item) => item.message);
  assert.ok(badEventMsgs.some((msg) => msg.includes('placeIds 不能有重复值')));
  assert.ok(badEventMsgs.some((msg) => msg.includes('missing-place')));

  const compiledEvent = compileEvent(e1, [{ id: 'western-han', name: '西汉', from: -202, to: 8 }], realPlaces);
  assert.equal(compiledEvent.place, '姑臧');
  assert.equal(compiledEvent.placeNow, '今甘肃武威');
  assert.deepEqual(compiledEvent.placeIds, ['changan', 'wuwei']);

  const col = makeCollection({ status: 'published', events: ['hexi-zhizhan'] });
  const data = sampleData({
    people: new Map([
      [p1.id, p1],
      [p2.id, p2],
    ]),
    events: new Map([[e1.id, e1]]),
    collections: new Map([[col.id, col]]),
  });
  const index = compilePlaceIndex(data, [compiledEvent]);
  const details = compilePlaceDetails(data, [compiledEvent]);
  assert.deepEqual(validatePlaceIndex(index), []);

  const changanDetail = details.find((item) => item.id === 'changan')!;
  assert.deepEqual(validatePlaceDetail(changanDetail, 'changan'), []);
  assert.equal(changanDetail.eventCount, 1);
  assert.equal(changanDetail.personCount, 2);
  const weiRef = changanDetail.people.find((item) => item.person.id === 'wei-qing')!;
  assert.deepEqual(weiRef.aliases, ['卫仲卿', '长平侯']);
  assert.deepEqual(validatePlaceDetail({ ...changanDetail, people: [{ ...weiRef, aliases: [' '] }] }), [
    '地点详情 people[0] aliases 无效',
  ]);
  assert.deepEqual(weiRef.roles, ['event', 'experience', 'origin']);
  assert.equal(weiRef.sampleNote, '长安入侍');
  assert.equal(weiRef.sampleYear, -130);
  assert.deepEqual(changanDetail.collections, ['test-route']);
  assert.deepEqual(changanDetail.eraBreakdown, [{ eraId: 'western-han', eraName: '西汉', eventCount: 1 }]);

  const wuweiDetail = details.find((item) => item.id === 'wuwei')!;
  const huoRef = wuweiDetail.people.find((item) => item.person.id === 'huo-qubing')!;
  assert.equal('aliases' in huoRef, false);
  assert.deepEqual(huoRef.roles, ['event', 'experience']);

  const dingxiangDetail = details.find((item) => item.id === 'dingxiang')!;
  const weiActiveRef = dingxiangDetail.people.find((item) => item.person.id === 'wei-qing')!;
  assert.deepEqual(weiActiveRef.roles, ['active']);
  assert.equal(weiActiveRef.sampleNote, undefined);
  assert.deepEqual(weiActiveRef.eraIds, ['western-han']);
  assert.deepEqual(dingxiangDetail.eraBreakdown, [{ eraId: 'western-han', eraName: '西汉', eventCount: 0 }]);
});

test('地名名录只按有依据的在世区间匹配朝代，事件结束和身后记载不延长生平', () => {
  const dynasties = [
    { id: 'sui', name: '隋', from: 581, to: 618 },
    { id: 'tang', name: '唐', from: 618, to: 907 },
  ];
  const resident = (id: string, overrides: Partial<RegistryPerson> = {}) =>
    makePerson({ id, death: undefined, deathAccuracy: 'unknown', activePlaces: ['changan'], ...overrides });
  const exp = (year: number) => ({
    id: `exp-${year}`,
    label: '纪年记载',
    year,
    yearAccuracy: 'exact' as const,
    note: '',
    sources: [source],
  });
  const people = [
    resident('birth-only', { birth: 600, birthAccuracy: 'exact' }),
    resident('death-only', { death: 625, deathAccuracy: 'exact' }),
    resident('experience-only', { experiences: [exp(600), exp(630)] }),
    resident('posthumous', { death: 610, deathAccuracy: 'exact', experiences: [exp(625)] }),
    resident('event-only'),
    resident('undated'),
  ];
  const event = compileEvent(
    makeEvent({ year: 617, endYear: 625, placeIds: ['changan'], people: ['event-only'] }),
    dynasties,
    realPlaces,
  );
  const data = sampleData({ dynasties, people: new Map(people.map((person) => [person.id, person])) });
  const changan = compilePlaceDetails(data, [event]).find((place) => place.id === 'changan')!;
  assert.deepEqual(Object.fromEntries(changan.people.map((ref) => [ref.person.id, ref.eraIds])), {
    'birth-only': ['sui'],
    'death-only': ['tang'],
    'experience-only': ['sui', 'tang'],
    posthumous: ['sui'],
    'event-only': ['sui'],
    undated: [],
  });
});

test('群像 route 校验与两篇实装路线编排全部通过', () => {
  const data = sampleData({
    people: new Map([
      ['wei-qing', makePerson({ id: 'wei-qing' })],
      ['huo-qubing', makePerson({ id: 'huo-qubing' })],
    ]),
    events: new Map([['hexi-zhizhan', makeEvent({ id: 'hexi-zhizhan' })]]),
  });

  const invalid = makeCollection({
    status: 'published',
    route: [
      {
        order: 1,
        placeId: 'no-such-place',
        placeName: '待填',
        label: '起点',
        note: '说明',
        personIds: ['missing-p'],
        eventId: 'missing-e',
      },
      { order: 1, placeName: '终点', label: 'TODO', note: '说明' },
    ],
  });
  const shortRoute = makeCollection({
    id: 'short-route',
    route: [{ order: 1, placeName: '长安', label: '唯一', note: '只有一点' }],
  });
  data.collections.set(invalid.id, invalid);
  data.draftCollections.set(shortRoute.id, shortRoute);
  const errors = lintCollections(data).map((item) => item.message);
  assert.ok(errors.some((msg) => msg.includes('order 重复')));
  assert.ok(errors.some((msg) => msg.includes('no-such-place')));
  assert.ok(errors.some((msg) => msg.includes('missing-p')));
  assert.ok(errors.some((msg) => msg.includes('missing-e')));
  assert.ok(errors.some((msg) => msg.includes('占位文本')));
  assert.ok(errors.some((msg) => msg.includes('至少 2 个路线节点')));

  const realPipeline = loadPipeline('pipeline');
  assert.equal(lintCollections(realPipeline).filter((item) => item.level === 'error').length, 0);
  const compiledAll = compileAll(realPipeline);
  const compiledDetails = compileCollectionDetails(realPipeline, compiledAll.events);
  for (const id of ['song-mo-san-jie', 'xi-han-ming-jiang']) {
    const mdText = readFileSync(`content/collections/${id}.md`, 'utf8');
    const parsed = parseCollectionMarkdown(mdText, `content/collections/${id}.md`);
    assert.deepEqual(parsed.messages, []);
    const detail = compiledDetails.find((item) => item.id === id)!;
    assert.ok(detail.views.includes('route'));
    assert.ok((detail.route?.length ?? 0) >= 5);
    assert.deepEqual(validateCollectionDetail(detail, id), []);
  }
});

test('前端契约校验与按需加载 places 正常且不改变默认首包', async (t) => {
  assert.equal(SITE_DATA_ALL.includes('places'), false, 'SITE_DATA_ALL 不得包含 places');

  const realIndex = JSON.parse(readFileSync('public/data/places.json', 'utf8')) as PlaceIndex;
  const realChangan = JSON.parse(readFileSync('public/data/places/changan.json', 'utf8')) as PlaceDetail;
  assert.deepEqual(validatePlaceIndex(realIndex), []);
  assert.deepEqual(validatePlaceDetail(realChangan, 'changan'), []);
  const tangPeople = new Set(
    realChangan.people.filter((ref) => ref.eraIds?.includes('tang')).map((ref) => ref.person.id),
  );
  assert.ok(tangPeople.has('li-bai'));
  assert.ok(!tangPeople.has('wei-qing'));

  assert.ok(validatePlaceIndex({ contractVersion: 99, places: [] }).length > 0);
  assert.ok(validatePlaceDetail({ ...realChangan, id: 'other' }, 'changan').length > 0);
  assert.ok(
    validatePlaceDetail({ ...realChangan, eraBreakdown: [{ eraId: '', eraName: '汉', eventCount: -1 }] }, 'changan')
      .length > 0,
  );

  retrySiteData();
  const originalFetch = globalThis.fetch;
  const requested: string[] = [];
  t.after(() => {
    globalThis.fetch = originalFetch;
    retrySiteData();
  });
  globalThis.fetch = async (input) => {
    const url = String(input);
    requested.push(url);
    if (url.endsWith('/data/places.json')) {
      return Response.json(realIndex);
    }
    if (url.endsWith('/data/places/changan.json')) {
      return Response.json(realChangan);
    }
    return new Response('not found', { status: 404 });
  };

  const loadedIndex = await loadPlaceIndex('/data/places.json');
  assert.equal(loadedIndex.length, realPlaces.length);
  const loadedDetail = await loadPlaceDetail('/data/places/changan.json', 'changan');
  assert.equal(loadedDetail.id, 'changan');

  const lib = await loadSiteLibrary(['places']);
  assert.equal(lib.places?.length, realPlaces.length);
  const cachedPlace = await loadPlace('changan');
  assert.equal(cachedPlace.id, 'changan');
  assert.ok(requested.some((url) => url === '/data/places.json'));
  assert.ok(requested.some((url) => url === '/data/places/changan.json'));
});
