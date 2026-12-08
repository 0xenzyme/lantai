import test from 'node:test';
import assert from 'node:assert/strict';
import { createPersonMentionIndex } from '../src/person-mentions';

const people = [
  { id: 'a', name: '杨玉环', display: '杨贵妃', aliases: ['杨太真', '贵妃', '王氏'] },
  { id: 'b', name: '韩信' },
  { id: 'c', name: '韩信儿' },
  { id: 'd', name: '李隆基', aliases: ['唐玄宗', '明皇'] },
  { id: 'e', name: '王氏' },
  { id: 'f', name: '刘彻', aliases: ['孝武皇帝'] },
  { id: 'g', name: '司马炎', aliases: ['孝武皇帝'] },
];
const index = createPersonMentionIndex([...people, people[0]]);
const scope = new Set(people.map(({ id }) => id));

test('只识别上下文内唯一有名目的正名、显示名或别称，一个人只链接一次', () => {
  assert.deepEqual(index.links('唐玄宗见杨太真。杨贵妃名杨玉环。韩信、刘彻。', new Set(['a', 'b', 'd']), [], 'd'), [
    { text: '杨太真', personId: 'a' },
    { text: '韩信', personId: 'b' },
  ]);
});

test('书名、重名、简称和长姓名中的局部字串不链接，后续出现不能反向误标第一次', () => {
  assert.deepEqual(
    index.links('读《唐玄宗实录》。韩信儿与韩信、唐玄宗、孝武皇帝、王氏、贵妃、明皇。', new Set(['b', 'd', 'e', 'f'])),
    [],
  );
  assert.deepEqual(index.links('韩信儿与韩信', scope), [{ text: '韩信儿', personId: 'c' }]);
});

test('人工指定的歧义称谓优先；相交的自动候选不抢占，其他已核实的人仍可链接', () => {
  const explicit = [
    { text: '孝武皇帝', personId: 'g' },
    { text: '韩信', personId: 'b' },
  ];
  assert.deepEqual(index.links('孝武皇帝、韩信儿、司马炎、刘彻。', scope, explicit), [
    ...explicit,
    { text: '刘彻', personId: 'f' },
  ]);
});

test('日期、地名、泛指官职即使与在场人物的目录称呼相同，也不作人物链接', () => {
  const index = createPersonMentionIndex(
    [
      { id: 'emperor', name: '弘历', display: '乾隆' },
      { id: 'officer', name: '霍去病', aliases: ['骠骑将军'] },
      { id: 'scholar', name: '阳城' },
    ],
    ['乾隆', '阳城'],
  );
  assert.deepEqual(
    index.links('乾隆三年。阳城有骠骑将军祠，题为霍去病。', new Set(['emperor', 'officer', 'scholar'])),
    [{ text: '霍去病', personId: 'officer' }],
  );
});

test('经历与作品注记中的引语保持原样，叙述中的安全提及仍可链接', () => {
  assert.deepEqual(index.links('记曰：“杨太真曾访韩信。”后见刘彻与司马炎。', scope, [], 'f', { skipQuotes: true }), [
    { text: '司马炎', personId: 'g' },
  ]);
});
