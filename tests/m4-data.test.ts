import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

import { validateEraDetail, validateEraIndex } from '../src/contract';
import { loadEraDetail, loadEraIndex } from '../src/loader';
import { lintDiscovery } from '../pipeline/lint';
import { loadPipeline } from '../pipeline/load';
import type { EraDetail, EraSummary } from '../src/types';

function read<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

test('全部断代产物通过运行时契约，推荐真实去重且朝代区间完整', () => {
  const eras = read<EraSummary[]>('public/data/eras.json');
  assert.equal(eras.length, 26);
  assert.deepEqual(validateEraIndex(eras), []);
  for (const era of eras) {
    const detail = read<EraDetail>(`public/data/eras/${era.id}.json`);
    assert.deepEqual(validateEraDetail(detail, era.id), [], era.id);
    assert.equal(new Set(detail.people.map((person) => person.id)).size, detail.people.length);
    assert.equal(new Set(detail.events.map((event) => event.id)).size, detail.events.length);
    for (const event of detail.events) assert.ok(event.dynasties?.includes(era.id));
  }
  const tang = read<EraDetail>('public/data/eras/tang.json');
  assert.deepEqual(
    tang.events.map((event) => event.id),
    ['xuanwu-zhibian', 'zhenguan-zhizhi', 'kaiyuan-shengshi', 'anshi-zhiluan', 'huangchao-zhi-luan'],
  );
  assert.equal(tang.founderRecords[0]?.id, 'li-yuan');
  for (const id of ['kai-guo-huang-di', 'tang-song-ba-da-jia', 'zhen-guan-ming-chen']) {
    assert.ok(tang.collections.includes(id), id);
  }
  const threeKingdomsCollections = read<EraDetail>('public/data/eras/three-kingdoms.json').collections;
  for (const id of ['san-cao', 'caowei-wuzi-liangjiang', 'shuhan-wuhujiang']) {
    assert.ok(threeKingdomsCollections.includes(id), id);
  }
  assert.equal(read<EraDetail>('public/data/eras/xia.json').collections.length, 0);
});

test('首页编辑推荐只引用真实朝代和 published Collection，Discovery lint 通过', () => {
  const data = loadPipeline('pipeline');
  assert.deepEqual(
    lintDiscovery(data).filter((message) => message.level === 'error'),
    [],
  );
  const catalog = read<{ editorial: { dynasties: string[]; collections: string[] } }>('public/data/index.json');
  const eras = new Set(read<EraSummary[]>('public/data/eras.json').map((era) => era.id));
  const collections = new Set(read<Array<{ id: string }>>('public/data/collections.json').map((item) => item.id));
  assert.ok(catalog.editorial.dynasties.every((id) => eras.has(id)));
  assert.ok(catalog.editorial.collections.every((id) => collections.has(id)));
  assert.equal(readdirSync('public/data/eras').length, 26);
});

test('断代 loader 校验 expected id、重复推荐与非法区间', async () => {
  const detail = read<EraDetail>('public/data/eras/tang.json');
  globalThis.fetch = async () =>
    new Response(JSON.stringify(detail), { headers: { 'Content-Type': 'application/json' } });
  assert.equal((await loadEraDetail('/eras/tang.json', 'tang')).id, 'tang');
  await assert.rejects(loadEraDetail('/eras/tang.json', 'song'), /id 不匹配/);
  globalThis.fetch = async () =>
    new Response(JSON.stringify([detail, detail]), { headers: { 'Content-Type': 'application/json' } });
  await assert.rejects(loadEraIndex('/eras.json'), /id 或版本无效/);
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ ...detail, people: [detail.people[0], detail.people[0]] }), {
      headers: { 'Content-Type': 'application/json' },
    });
  await assert.rejects(loadEraDetail('/eras/tang.json', 'tang'), /推荐人物不能重复/);
});

test('断代目录人数等于可浏览的断代名册，共用专题不重复计为整朝', () => {
  const index = read<EraSummary[]>('public/data/eras.json');
  const rosters = new Map<string, Set<string>>();
  for (const id of ['western-jin', 'eastern-jin', 'shiliuguo', 'mongol']) {
    const era = read<EraDetail>(`public/data/eras/${id}.json`);
    const ids = [...era.people, ...(era.otherPeople ?? [])].map((person) => person.id);
    assert.equal(new Set(ids).size, ids.length, id);
    assert.equal(ids.length, index.find((entry) => entry.id === id)?.personCount);
    if (id !== 'mongol') {
      const topic = read<{ people: { id: string }[] }>('public/data/liangjin.json');
      assert.equal(era.sharedTopic?.personCount, topic.people.length);
      assert.ok(ids.length < topic.people.length);
    }
    rosters.set(id, new Set(ids));
  }
  assert.ok(rosters.get('western-jin')!.has('pan-yue'));
  assert.ok(!rosters.get('western-jin')!.has('wang-xizhi'));
  assert.ok(rosters.get('eastern-jin')!.has('wang-xizhi'));
  assert.ok(rosters.get('shiliuguo')!.has('jiumo-luoshi'));
  for (const id of ['qiu-chuji', 'wo-kuo-tai', 'meng-ge', 'gui-you']) assert.ok(rosters.get('mongol')!.has(id), id);
});
