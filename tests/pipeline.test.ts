import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { compileAll, compilePeopleSearch } from '../pipeline/compile';
import { bioLinkProblems, validatePersonDetail } from '../src/contract';
import { datedPersonExperiences } from '../src/activity-dates';
import { lintPipeline } from '../pipeline/lint';
import { loadPipeline } from '../pipeline/load';

const pipelineRoot = join(dirname(fileURLToPath(import.meta.url)), '..', 'pipeline');

test('真实内容可以加载、编译并通过错误级校验', () => {
  const data = loadPipeline(pipelineRoot);
  assert.ok(data.order.length > 0, '专题列表不能为空');
  assert.ok(data.people.size > 0, '人物库不能为空');
  assert.ok(data.events.size > 0, '事件库不能为空');

  const { catalog, topics, events, lines, timelinePeople, timelineEvents, personDetails, works } = compileAll(data);

  assert.equal(topics.length, data.order.length);
  assert.deepEqual(
    catalog.topics.map((item) => item.id),
    data.order,
  );
  assert.equal(lines.length, 2);
  assert.ok(events.length >= data.events.size, '编译后的事件不能少于源文件数');
  assert.ok(timelinePeople.length > 0, '年表人物瘦索引不能为空');
  assert.ok(timelineEvents.length > 0, '年表事件瘦索引不能为空');
  assert.equal(
    new Set(timelinePeople.map((record) => record.id)).size,
    timelinePeople.length,
    '人物瘦索引 id 必须唯一',
  );
  assert.equal(
    new Set(timelineEvents.map((record) => record.id)).size,
    timelineEvents.length,
    '事件瘦索引 id 必须唯一',
  );
  assert.equal(
    timelinePeople.some((record) => 'bio' in record || 'bioLinks' in record),
    false,
    '人物瘦索引不得包含 bio 或 bioLinks',
  );
  assert.equal(
    topics.some((topic) => topic.people.some((person) => 'bio' in person || 'bioLinks' in person)),
    false,
    '专题载荷不得包含传记正文，卡片按需读取人物详情',
  );
  const biographies = new Map(personDetails.map((detail) => [detail.id, detail]));
  for (const person of biographies.values()) {
    assert.deepEqual(bioLinkProblems(person, biographies), [], person.id);
    assert.equal(person.bio, data.people.get(person.id)?.bio, person.id);
  }
  // 写同名人、地方、年代和行动时不能跨实体随意替换；较晚的明确地名仍可链接。
  for (const [id, word] of [
    ['deng-mengnv', '长安'],
    ['tao-zhongwen', '大清'],
    ['ying-ji', '西周'],
    ['zhou-nanwang', '西周'],
    ['liu-che', '泰山封禅'],
    ['yue-fei', '平荆湖'],
    ['zhao-guangyi', '收复燕云'],
    ['liu-yao', '赤壁'],
  ]) {
    const article = biographies.get(id)!;
    const fields = [
      { text: article.bio, links: article.proseLinks?.bio },
      ...(article.experiences ?? []).map((item) => ({ text: item.note, links: item.proseLinks?.note })),
    ].filter((field) => field.text?.includes(word));
    assert.ok(fields.length, id);
    assert.ok(!fields.some((field) => field.links?.some((link) => link.text === word)), `${id}：${word}`);
  }
  const poet = biographies.get('li-bai')!;
  assert.ok(
    poet.proseLinks?.bio?.some((link) => 'kind' in link && link.kind === 'event' && link.id === 'anshi-zhiluan'),
  );
  assert.ok(
    events
      .find((e) => e.id === 'anshi-zhiluan')
      ?.proseLinks?.desc?.some((link) => 'kind' in link && link.kind === 'place' && link.id === 'changan'),
  );
  assert.deepEqual(
    biographies.get('shi-si-ming')?.proseLinks?.bio?.find((link) => link.text === '长安'),
    { text: '长安', kind: 'place', id: 'changan', occurrence: 1 },
  );
  const suShi = biographies.get('su-shi')!;
  const suShiLead = suShi.bio?.split('\n', 1)[0] ?? '';
  const suShiLeadProse = suShi.proseLinks?.bio?.filter((link) => suShiLead.includes(link.text));
  assert.ok(suShiLeadProse?.length, '苏轼首段应包含跨实体 proseLinks');
  assert.deepEqual(compilePeopleSearch({ people: biographies }, topics).find((p) => p.id === suShi.id)?.proseLinks, {
    bio: suShiLeadProse,
  });
  assert.ok(
    poet.experiences?.some((item) =>
      item.proseLinks?.note?.some((link) => 'personId' in link && link.personId === 'du-fu'),
    ),
  );
  const poetWork = poet.works?.find((item) =>
    item.proseLinks?.note?.some((link) => 'personId' in link && link.personId === 'du-fu'),
  );
  assert.ok(poetWork);
  const indexedWork = works.works.find((work) => work.authorId === poet.id && work.id === poetWork.id);
  assert.deepEqual(indexedWork?.proseLinks, poetWork.proseLinks);
  const directory = compilePeopleSearch({ people: biographies }, topics);
  const pan = biographies.get('pan-geng')!;
  const move = events.find((item) => item.id === 'pangeng-qiandu')!;
  const originalExperience = pan.experiences?.find((item) => item.event === move.id)!;
  assert.equal(originalExperience.year, undefined, '编辑只引用公共事件，不抄事件年');
  assert.deepEqual(validatePersonDetail(pan), []);
  const moveExperience = datedPersonExperiences(pan).find((item) => item.id === originalExperience.id)!;
  assert.equal(moveExperience.year, move.year);
  assert.equal(moveExperience.yearAccuracy, move.yearAccuracy);
  assert.equal(moveExperience.yearNote, move.yearNote);
  const indexed = directory
    .find((record) => record.id === pan.id)
    ?.activityPoints?.find((point) => point.id === moveExperience.id);
  assert.equal(indexed?.year, move.year);
  assert.equal(indexed?.yearAccuracy, move.yearAccuracy);
  assert.equal(
    datedPersonExperiences({ ...pan, experiences: [{ ...originalExperience, personalActivity: undefined }] })[0].year,
    undefined,
  );
  for (const [id, peer] of [
    ['liu-qi', 'dou-yifang'],
    ['guan-yu', 'liu-bei'],
    ['su-shi', 'su-zhe'],
  ]) {
    const biography = biographies.get(id)!;
    const lead = biography.bio?.split('\n', 1)[0] ?? '';
    const expectedLeadLinks = biography.bioLinks?.filter((link) => lead.includes(link.text));
    assert.ok(
      biography.bioLinks?.some((link) => link.personId === peer),
      id,
    );
    assert.deepEqual(directory.find((entry) => entry.id === id)?.bioLinks, expectedLeadLinks, id);
  }
  const lineEventIds = new Set(lines.flatMap((line) => line.events.map((event) => event.id)));
  assert.deepEqual(
    new Set(timelineEvents.map((record) => record.id)),
    lineEventIds,
    '事件瘦索引必须覆盖两条事件线的并集',
  );

  for (const topic of topics) assert.equal(topic.contractVersion, catalog.contractVersion);
  const ids = new Set(events.map((item) => item.id));
  assert.equal(ids.size, events.length, '事件 id 必须全局唯一');

  const errors = lintPipeline(data, topics, catalog).filter((item) => item.level === 'error');
  assert.deepEqual(
    errors.map((item) => `${item.path}: ${item.message}`),
    [],
  );
});
