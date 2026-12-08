import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { createLibrary, ensureLine, ensurePersonBio, topicForDynasty } from '../src/app/model';
import { CONTRACT_VERSION, type Catalog, type EraDetail, type EventLineView, type SearchRecord } from '../src/types';
import { catalog, event, eventLine } from './fixtures';

function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
}

test('底部朝代入口与每个断代的编目专题一致，未编专题的年代不借用邻近或并行政权', () => {
  const index = JSON.parse(readFileSync('public/data/index.json', 'utf8')) as Catalog;
  const dynasties = index.dynasties!;
  for (const dynasty of dynasties) {
    const detail = JSON.parse(readFileSync(`public/data/eras/${dynasty.id}.json`, 'utf8')) as EraDetail;
    const topic = topicForDynasty({ topics: index.topics, dynasties }, dynasty.id);
    assert.deepEqual(topic ? [topic.id] : [], detail.topics, dynasty.name);
  }
});

test('瘦索引失败回退 people.json，事件线加载后补出事件检索', async () => {
  const personRow: SearchRecord = {
    id: 'li-bai',
    name: '李白',
    display: '李白',
    birth: 701,
    death: 762,
    birthAccuracy: 'exact',
    deathAccuracy: 'exact',
    topicId: 'tang',
    topicTitle: '唐',
  };
  const military = eventLine({ id: 'military', events: [event({ id: 'e1', aliases: ['别名'] })] });
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.endsWith('/data/index.json')) return json(catalog());
    if (url.endsWith('/data/people.json')) return json([personRow]);
    if (url.endsWith('/data/military.json')) return json(military satisfies EventLineView);
    return json({ message: 'missing' }, 500);
  };

  const library = await createLibrary();
  assert.deepEqual(
    library.people.map((record) => record.id),
    ['li-bai'],
    '瘦索引 500 时应回退到 people.json 的人物行',
  );
  assert.equal(library.events.length, 0, '首包不加载完整事件线');
  assert.equal(library.eventSearch.length, 0, '事件瘦索引失败时先保持空检索');

  await ensureLine(library, 'military');
  assert.equal(library.events.length, 1);
  assert.deepEqual(
    library.eventSearch.map((record) => record.id),
    ['e1'],
    '完整事件线加载后应补出可检索的事件行',
  );
  assert.deepEqual(library.eventSearch[0].catalogs, ['military']);
});

test('ensurePersonBio 缓存无传记但有生卒说明的详情，且加载失败可重试', async () => {
  let detailCalls = 0;
  let shouldFail = false;
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.endsWith('/data/index.json')) return json(catalog());
    if (url.endsWith('/data/people.json')) return json([]);
    if (url.endsWith('/data/people/duan-zhilian.json')) {
      detailCalls += 1;
      if (shouldFail) return json({ message: 'error' }, 500);
      return json({
        contractVersion: CONTRACT_VERSION,
        id: 'duan-zhilian',
        name: '段智廉',
        display: '段智廉',
        profile: 'full',
        deathNote: '《大理国史》记其卒年',
        sources: [{ work: '大理国史', kind: 'classic' }],
        topics: [{ id: 'song', title: '宋', kind: 'era', range: [960, 1279] }],
        events: [],
        relations: [],
        collections: [],
      });
    }
    return json({ message: 'missing' }, 404);
  };

  const library = await createLibrary();
  shouldFail = true;
  const failed = await ensurePersonBio(library, 'duan-zhilian');
  assert.deepEqual(failed, { ok: false });
  assert.equal(library.personBio.has('duan-zhilian'), false);

  shouldFail = false;
  const first = await ensurePersonBio(library, 'duan-zhilian');
  assert.deepEqual(first, { ok: true, bio: undefined, bioLinks: undefined, notes: ['《大理国史》记其卒年'] });
  const second = await ensurePersonBio(library, 'duan-zhilian');
  assert.deepEqual(second, { ok: true, bio: undefined, bioLinks: undefined, notes: ['《大理国史》记其卒年'] });
  assert.equal(detailCalls, 2, '失败后允许重拉，成功无正文后二次打开应命中缓存');
});
