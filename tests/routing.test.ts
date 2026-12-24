import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  COLLECTION_ID_REDIRECTS,
  canonicalCollectionId,
  decodeHash,
  formatHash,
  formatLineEventHash,
  formatLineHash,
  parseHash,
  redirectLegacyCollection,
} from '../src/routing';
import { catalog } from './fixtures';

const data = catalog();

test('空地址落到目录里的第一个专题', () => {
  const route = parseHash('', data);
  assert.equal(route.axis, 'topic');
  assert.equal(route.topicId, 'han');
  assert.equal(route.viewId, null);
});

test('topic/view 地址解析出专题与章节', () => {
  const route = parseHash('#qin/founding', data);
  assert.equal(route.axis, 'topic');
  assert.equal(route.topicId, 'qin');
  assert.equal(route.viewId, 'founding');
  assert.equal(route.canonicalize, false);
});

test('未知专题保留原名，不改写成默认专题', () => {
  const route = parseHash('#nope/leaf', data);
  assert.equal(route.unknownTopic, 'nope');
  assert.equal(route.topicId, 'han');
});

test('旧链接 #wudi 规范化到 han/wudi', () => {
  const route = parseHash('#wudi', data);
  assert.equal(route.topicId, 'han');
  assert.equal(route.viewId, 'wudi');
  assert.equal(route.canonicalize, true);
});

test('单段专题名按规范链接处理', () => {
  const route = parseHash('#qin', data);
  assert.equal(route.topicId, 'qin');
  assert.equal(route.canonicalize, true);
});

test('事件线优先于专题解析', () => {
  const route = parseHash('#military/event/e1', data);
  assert.equal(route.axis, 'time');
  assert.equal(route.lineId, 'military');
  assert.equal(route.eventId, 'e1');
  assert.equal(route.segmentId, null);
});

test('旧的 segment 形式保留并标记规范化', () => {
  const route = parseHash('#history/seg-1/e1', data);
  assert.equal(route.lineId, 'history');
  assert.equal(route.segmentId, 'seg-1');
  assert.equal(route.eventId, 'e1');
  assert.equal(route.canonicalize, true);
});

test('畸形百分号不会让解码崩溃', () => {
  assert.equal(decodeHash('%zz'), '%zz');
  assert.equal(decodeHash('#%E4%B8%89'), '#三');
});

test('链接格式化稳定', () => {
  assert.equal(formatHash('han', 'wudi'), '#han/wudi');
  assert.equal(formatLineHash('military', 'seg-1'), '#military/seg-1');
  assert.equal(formatLineHash('military', 'seg-1', 'e1'), '#military/event/e1');
  assert.equal(formatLineEventHash('history', 'e1'), '#history/event/e1');
});

test('旧群像 id 跳到合并后的群像', () => {
  assert.equal(COLLECTION_ID_REDIRECTS['lidai-nvshiren'], 'lidai-nvzuozhe');
  assert.equal(redirectLegacyCollection('/collections/lidai-nvshiren', '', ''), '/collections/lidai-nvzuozhe');
  // 末尾斜杠与百分号编码的 id 同样是旧群像
  assert.equal(redirectLegacyCollection('/collections/lidai-nvshiren/', '', ''), '/collections/lidai-nvzuozhe');
  assert.equal(redirectLegacyCollection('/collections/lidai%2Dnvshiren', '', ''), '/collections/lidai-nvzuozhe');
});

test('跳转保留视图与查询参数、hash', () => {
  assert.equal(
    redirectLegacyCollection('/collections/lidai-nvshiren', '?view=works&member=li-qingzhao', '#relations'),
    '/collections/lidai-nvzuozhe?view=works&member=li-qingzhao#relations',
  );
  assert.equal(
    redirectLegacyCollection('/collections/lidai-nvshiren', '?tab=members', ''),
    '/collections/lidai-nvzuozhe?tab=members',
  );
});

test('/timeline?collection= 只换群像 id，其余参数逐字保留', () => {
  assert.equal(
    redirectLegacyCollection('/timeline', '?collection=lidai-nvshiren&from=-62&to=1255', '#top'),
    '/timeline?collection=lidai-nvzuozhe&from=-62&to=1255#top',
  );
  // 别的参数里出现旧 id 不算群像地址
  assert.equal(redirectLegacyCollection('/timeline', '?person=lidai-nvshiren', ''), null);
});

test('规范群像 id 与无关地址原样透传，不改写地址', () => {
  assert.equal(redirectLegacyCollection('/collections/lidai-nvzuozhe', '?tab=works', '#members'), null);
  assert.equal(redirectLegacyCollection('/collections/lidai-shijia', '?tab=route', ''), null);
  assert.equal(redirectLegacyCollection('/collections', '', ''), null);
  assert.equal(redirectLegacyCollection('/people/li-qingzhao', '?tab=works', ''), null);
  assert.equal(redirectLegacyCollection('/timeline', '?collection=lidai-nvzuozhe&from=1', ''), null);
  assert.equal(redirectLegacyCollection('/', '', '#collection:lidai-nvzuozhe'), null);
  assert.equal(redirectLegacyCollection('/', '', '#han/wudi'), null);
  // 与 Object.prototype 同名的路径段不是映射表里的键
  assert.equal(redirectLegacyCollection('/collections/constructor', '', ''), null);
});

test('旧哈希链接 /#collection:<旧 id> 同样跳到规范群像', () => {
  assert.equal(redirectLegacyCollection('/', '', '#collection:lidai-nvshiren'), '/#collection:lidai-nvzuozhe');
  assert.equal(
    redirectLegacyCollection('/legacy.html', '?view=overview', '#collection:lidai-nvshiren/overview'),
    '/legacy.html?view=overview#collection:lidai-nvzuozhe/overview',
  );
});

test('映射链一路跳到终点，写成环也不会卡死', () => {
  const redirects = { 'old-a': 'old-b', 'old-b': 'kept', 'loop-x': 'loop-y', 'loop-y': 'loop-x' };
  assert.equal(canonicalCollectionId('old-a', redirects), 'kept');
  assert.equal(canonicalCollectionId('kept', redirects), 'kept');
  assert.ok(['loop-x', 'loop-y'].includes(canonicalCollectionId('loop-x', redirects)));
});

test('映射表的目标都是群像目录里现有的专题，旧 id 不指向自己', () => {
  const index = JSON.parse(readFileSync('public/data/collections.json', 'utf8')) as Array<{ id: string }>;
  const published = new Set(index.map((collection) => collection.id));
  Object.entries(COLLECTION_ID_REDIRECTS).forEach(([legacy, canonical]) => {
    assert.ok(published.has(canonical), `旧 id「${legacy}」指向的「${canonical}」不在群像目录里`);
    assert.notEqual(canonical, legacy, `旧 id「${legacy}」指向了自己`);
  });
});

test('旧哈希 #collection:<旧 id> 规范化到合并后的群像', () => {
  const route = parseHash('#collection:lidai-nvshiren', data);
  assert.equal(route.topicId, 'collection:lidai-nvzuozhe');
  assert.equal(route.viewId, 'overview');
  assert.equal(route.canonicalize, true);
  assert.equal(parseHash('#collection:lidai-nvzuozhe', data).topicId, 'collection:lidai-nvzuozhe');
});
