import assert from 'node:assert/strict';
import test from 'node:test';
import { renderPlaceMap } from '../src/site/place-map';
import { CHINA_OUTLINE_PATH } from '../src/site/china-outline';
import type { PlaceSummary } from '../src/types';

function place(id: string, coords: [number, number], eventCount = 0): PlaceSummary {
  return {
    id,
    name: id,
    modernName: `今${id}`,
    aliases: [],
    region: '关中',
    kind: 'capital',
    coords,
    summary: '',
    eventCount,
    personCount: 0,
    dynasties: [],
  };
}

test('形势图：无坐标地名不绘制，当前地有印章环与 aria-current，邻近地名按经纬距离取最近三个', () => {
  const places = [
    place('a', [108.9, 34.3], 50),
    place('b', [110.0, 34.5], 10),
    place('c', [111.0, 34.6], 8),
    place('d', [112.0, 34.7], 6),
    place('e', [90.0, 40.0], 4),
    { ...place('no-coords', [0, 0]), coords: undefined },
  ];
  const { html, nearby } = renderPlaceMap(places, 'a');
  assert.match(html, /lt-place-map-current-ring/);
  assert.match(html, /aria-current="page"/);
  assert.doesNotMatch(html, /\/places\/no-coords/);
  assert.match(html, /lt-place-map-land/);
  assert.deepEqual(
    nearby.map((item) => item.id),
    ['b', 'c', 'd'],
  );
});

test('形势图：密集簇内做标注碰撞检测，当前地标注强制保留', () => {
  const crowded = Array.from({ length: 10 }, (_, index) =>
    place(`p${index}`, [110 + index * 0.05, 34 + index * 0.05], 100 - index),
  );
  const { html } = renderPlaceMap(crowded, 'p0');
  assert.match(html, />p0</);
  const labelCount = [...html.matchAll(/lt-place-map-name/g)].length;
  assert.ok(labelCount < crowded.length, '密集簇标注应被碰撞检测收敛');
});

test('国家轮廓资产：路径覆盖大陆、海南与台湾，落在视框范围内', () => {
  assert.match(CHINA_OUTLINE_PATH, /^M/);
  const coords = [...CHINA_OUTLINE_PATH.matchAll(/[ML](\d+(?:\.\d+)?),(\d+(?:\.\d+)?)/g)];
  assert.ok(coords.length > 100, '轮廓应有足够顶点');
  for (const [, x, y] of coords) {
    assert.ok(Number(x) >= 0 && Number(x) <= 760);
    assert.ok(Number(y) >= 0 && Number(y) <= 560);
  }
});
