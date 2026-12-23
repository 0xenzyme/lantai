import assert from 'node:assert/strict';
import test from 'node:test';
import { matchMultiPersonCompare, type SearchableEvent, type SearchablePerson } from '../src/app/compare-query';

const PEOPLE: readonly SearchablePerson[] = [
  { id: 'liu-xie-xiandi', name: '刘协', display: '汉献帝', aliases: ['山阳公'] },
  { id: 'zhuge-liang', name: '诸葛亮', display: '诸葛亮', aliases: ['诸葛孔明', '武侯'] },
  { id: 'cao-cao', name: '曹操', display: '曹操', aliases: ['曹孟德'] },
  { id: 'liu-bei', name: '刘备', display: '刘备', aliases: ['刘玄德'] },
  { id: 'sun-quan', name: '孙权', display: '孙权', aliases: ['孙仲谋'] },
  { id: 'zheng-he', name: '郑和', display: '郑和', aliases: ['三保太监'] },
  { id: 'qi-jiguang', name: '戚继光', display: '戚继光', aliases: [] },
];

const EVENTS: readonly SearchableEvent[] = [
  { id: 'wang-yu-ma', name: '王与马共天下', display: '王与马共天下', aliases: [] },
];

test('matchMultiPersonCompare 解析空格、标点、vs 与中文连词分隔的多人对比', () => {
  for (const query of [
    '汉献帝 诸葛亮',
    '汉献帝、诸葛亮',
    '汉献帝，诸葛亮',
    '汉献帝 vs 诸葛亮',
    '汉献帝VS诸葛亮',
    '汉献帝 对比 诸葛亮',
    '汉献帝跟诸葛亮',
    '汉献帝与诸葛亮',
    '汉献帝和诸葛亮',
    '刘协 诸葛孔明',
  ]) {
    const match = matchMultiPersonCompare(query, PEOPLE, EVENTS);
    assert.deepEqual(match, { ids: ['liu-xie-xiandi', 'zhuge-liang'], names: ['汉献帝', '诸葛亮'] }, query);
  }

  const triple = matchMultiPersonCompare('曹操、刘备、孙权', PEOPLE, EVENTS);
  assert.deepEqual(triple, {
    ids: ['cao-cao', 'liu-bei', 'sun-quan'],
    names: ['曹操', '刘备', '孙权'],
  });
});

test('matchMultiPersonCompare 保护含连词的单人/事件名，且支持郑和与其他人并列对比', () => {
  assert.equal(matchMultiPersonCompare('郑和', PEOPLE, EVENTS), null);
  assert.equal(matchMultiPersonCompare('汉献帝', PEOPLE, EVENTS), null);
  assert.equal(matchMultiPersonCompare('王与马共天下', PEOPLE, EVENTS), null);
  assert.equal(matchMultiPersonCompare('汉献帝 不存在的人', PEOPLE, EVENTS), null);

  const mingPair = matchMultiPersonCompare('郑和 戚继光', PEOPLE, EVENTS);
  assert.deepEqual(mingPair, { ids: ['zheng-he', 'qi-jiguang'], names: ['郑和', '戚继光'] });
});

test('matchMultiPersonCompare 在对比拾取态下合并当前主人物', () => {
  const match = matchMultiPersonCompare('诸葛亮 曹操', PEOPLE, EVENTS, 'liu-xie-xiandi');
  assert.deepEqual(match, {
    ids: ['liu-xie-xiandi', 'zhuge-liang', 'cao-cao'],
    names: ['汉献帝', '诸葛亮', '曹操'],
  });
});
