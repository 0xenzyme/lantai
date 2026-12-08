import assert from 'node:assert/strict';
import test from 'node:test';
import { matchPersonName } from '../src/site/person-name-match';

test('同一人物可用展示名、姓名或别名查找，并指出匹配的名字', () => {
  const person = { display: '杨贵妃', name: '杨玉环', aliases: ['杨玉环', '杨贵妃', '杨太真'] };
  assert.equal(matchPersonName('杨贵妃', person)?.label, '');
  assert.equal(matchPersonName('杨玉环', person)?.label, '姓名：杨玉环');
  assert.equal(matchPersonName(' 太真 ', person)?.label, '别名：杨太真');
  assert.equal(matchPersonName('杨', person)?.label, '');
  assert.equal(matchPersonName('杜子美', person), undefined);
  assert.deepEqual(matchPersonName('  ', person), { rank: 0, label: '' });
});

test('精确别名优于姓名前缀，姓名前缀优于展示名包含；忽略大小写', () => {
  const person = { display: 'Xabc', name: 'ABCd', aliases: ['Abc'] };
  const exact = matchPersonName('abc', person)!;
  const prefix = matchPersonName('abc', { ...person, aliases: [] })!;
  const contains = matchPersonName('abc', { ...person, name: 'Xabc', aliases: [] })!;
  assert.equal(exact.label, '别名：Abc');
  assert.equal(prefix.label, '姓名：ABCd');
  assert.ok(exact.rank < prefix.rank && prefix.rank < contains.rank);
});
