import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { loadCollectionDetail, loadCollectionIndex, loadEventDetail, loadPersonDetail } from '../src/loader';
import type { EventDetail, PersonDetail } from '../src/types';

function read<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

function localFetch(url: string): Promise<Response> {
  const path = url.startsWith('/') ? url.slice(1) : url;
  return Promise.resolve(new Response(readFileSync(path, 'utf8'), { status: 200 }));
}

test('李白作品、经历、出处与别名贯通正式 loader，不生成安史之乱关系', async () => {
  globalThis.fetch = localFetch as typeof fetch;
  const person = await loadPersonDetail('public/data/people/li-bai.json', 'li-bai');
  assert.ok(person.aliases?.includes('李太白'));
  assert.ok(person.sources.some((source) => source.work === '新唐书'));
  const workTitles = (person.works ?? []).map((work) => work.title);
  for (const title of ['蜀道难', '将进酒', '梦游天姥吟留别', '早发白帝城']) {
    assert.ok(workTitles.includes(title), title);
  }
  assert.ok(workTitles.length >= 4);
  assert.equal(person.works?.[0].year, undefined);
  assert.equal(person.works?.[0].yearAccuracy, undefined);
  const changanExp = person.experiences?.find((e) => e.id === 'changan-hanlin');
  assert.ok(changanExp);
  assert.equal(changanExp.yearAccuracy, 'approx');
  assert.match(changanExp.yearNote ?? '', /天宝初/);
  assert.equal(
    person.events.some((event) => event.id === 'anshi-zhiluan'),
    false,
  );
  assert.ok(person.collections.includes('shengtang-shiren'));
});

test('资料不足人物缺省读取，不伪造年份、归属或可选字段', async () => {
  globalThis.fetch = localFetch as typeof fetch;
  const brief = await loadPersonDetail('public/data/people/duan-zhilian.json', 'duan-zhilian');
  assert.equal(brief.profile, 'brief');
  assert.equal(brief.birthAccuracy, 'unknown');
  assert.equal(brief.bio, undefined);
  assert.equal(brief.works, undefined);
  assert.equal(brief.experiences, undefined);
  const legacy = read<PersonDetail>('public/data/people/kuai-zhong.json');
  assert.equal(legacy.birth, undefined);
  assert.equal(legacy.polity, undefined);
  assert.equal(legacy.works, undefined);
  assert.equal(legacy.experiences, undefined);
  const migrated = read<PersonDetail>('public/data/people/bao-xu.json');
  assert.deepEqual(migrated.polity, ['zhou']);
  assert.equal(migrated.profile, 'full');
});

test('安史之乱组合保留事实类型，成员和组成说明、出处可往返', async () => {
  globalThis.fetch = localFetch as typeof fetch;
  const event = await loadEventDetail('public/data/events/anshi-zhiluan.json', 'anshi-zhiluan');
  assert.equal(event.type, 'rebellion');
  assert.equal(event.parent, undefined);
  assert.deepEqual(event.children, []);
  assert.deepEqual(event.components.map((component) => component.event.id).sort(), [
    'mawei-zhibian',
    'suiyang-baowei-zhan',
    'xiangjisi-zhizhan',
  ]);
  for (const component of event.components) {
    assert.ok(component.note.length > 0);
    assert.ok(component.sources.length > 0);
    assert.equal(component.event.people?.includes('li-bai'), false);
  }
  const child = read<EventDetail>('public/data/events/xiangjisi-zhizhan.json');
  assert.equal(child.type, 'military');
  assert.equal(child.partOf?.[0].id, 'anshi-zhiluan');
});

test('儒家 Collection 跨专题含朱熹，成员反查和显式关系正确', async () => {
  globalThis.fetch = localFetch as typeof fetch;
  const index = await loadCollectionIndex('public/data/collections.json');
  const indexIds = index.map((collection) => collection.id);
  for (const id of [
    'han-chu-san-jie',
    'kai-guo-huang-di',
    'rujia-chuancheng',
    'san-cao',
    'song-mo-san-jie',
    'tang-song-ba-da-jia',
    'xi-han-ming-jiang',
    'zhen-guan-ming-chen',
  ]) {
    assert.ok(indexIds.includes(id), `collections.json 缺少 ${id}`);
  }
  const collection = await loadCollectionDetail('public/data/collections/rujia-chuancheng.json', 'rujia-chuancheng');
  const memberIds = collection.members.map((member) => member.id);
  for (const id of [
    'kong-zi',
    'yan-hui',
    'zeng-zi',
    'zi-si',
    'meng-zi',
    'xun-zi',
    'dong-zhongshu',
    'cheng-hao',
    'cheng-yi',
    'zhu-xi',
    'wang-shouren',
    'gu-yanwu',
    'wang-fuzhi',
  ]) {
    assert.ok(memberIds.includes(id), `rujia-chuancheng 缺少 ${id}`);
  }
  assert.equal(collection.people.length, 30);
  const pairs = collection.resolvedRelations.map((relation) => `${relation.source}/${relation.target}`);
  assert.ok(pairs.length >= 29, `rujia-chuancheng 应引用全部已核验关系，实际 ${pairs.length}`);
  for (const expected of ['kong-zi/yan-hui', 'kong-zi/zeng-zi', 'cheng-yi/zhu-xi', 'lu-jiuyuan/zhu-xi']) {
    assert.ok(pairs.includes(expected), `rujia-chuancheng 缺少显式关系 ${expected}`);
  }
  assert.equal(
    pairs.includes('meng-zi/zhu-xi') || pairs.includes('zhu-xi/meng-zi'),
    false,
    '不应臆造跨时代无直接交往的关系',
  );
  const zhuXiCollections = read<PersonDetail>('public/data/people/zhu-xi.json').collections;
  for (const id of ['rujia-chuancheng', 'songming-lixue']) {
    assert.ok(zhuXiCollections.includes(id), id);
  }
  const personTopics = new Map(
    collection.members.map((member) => [
      member.id,
      read<PersonDetail>(`public/data/people/${member.id}.json`).topics.map((topic) => topic.id),
    ]),
  );
  assert.equal(personTopics.get('kong-zi')?.includes('rujia'), false);
  assert.ok(personTopics.get('kong-zi')?.includes('chunqiu'));
  assert.ok(personTopics.get('zhu-xi')?.includes('song'));
});
