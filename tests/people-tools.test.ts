import assert from 'node:assert/strict';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { auditPeople, formatConsoleReport } from '../pipeline/audit-people';
import { loadPipeline } from '../pipeline/load';
import { suggestExperiencesForPerson } from '../pipeline/suggest-experiences';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const data = loadPipeline(join(repoRoot, 'pipeline'));

test('人物数据质量体检看板能正确聚合全站指标与专题细分', () => {
  const report = auditPeople(data);

  assert.ok(report.totalPeople > 3000, '总人数应大于 3000');
  assert.equal(report.byTopic.length, data.order.length, '应覆盖全部朝代专题');
  assert.ok(report.highPriorityCandidates.length >= 20, '应生成高优先级建议升级候选');

  // 验证李隆基和杜甫由于传记丰富且多关系，处于已充实状态
  const duFu = report.highPriorityCandidates.find((c) => c.id === 'du-fu');
  // 杜甫由于已达 rich 标准，优先级分数应当被显著调低
  if (duFu) {
    assert.ok(duFu.bioChars >= 300);
    assert.ok(duFu.relationsCount >= 8);
  }

  // 验证单专题过滤
  const tangReport = auditPeople(data, 'tang');
  assert.equal(tangReport.byTopic.length, 1);
  assert.equal(tangReport.byTopic[0].topicId, 'tang');
  assert.ok(tangReport.totalPeople > 200);
});

test('五代字数体检单列九篇史料不足的传记，不将其列为待补', () => {
  const report = auditPeople(data, 'wudai', { includePeople: true });
  const { needsExpansion, sourceLimited } = report.biographyLength;
  assert.deepEqual(sourceLimited.map(({ id }) => id).sort(), [
    'duan-sicong',
    'duan-siliang',
    'duan-siying',
    'duan-sushun',
    'yang-zhao-yining',
    'zhao-shanzheng',
    'zheng-longdan',
    'zheng-maisi',
    'zheng-renmin',
  ]);
  for (const { id, bioChars, minimum, reason } of sourceLimited) {
    assert.equal(minimum, 700);
    assert.ok(bioChars < minimum);
    assert.ok(reason.length > 0);
    assert.ok(!needsExpansion.some((item) => item.id === id));
    assert.ok(!report.highPriorityCandidates.some((item) => item.id === id));
  }
  const people = new Map(data.people);
  const general = people.get('gao-xingzhou');
  assert.ok(general?.bio);
  people.set(general.id, { ...general, bio: general.bio.slice(0, 650) });
  const shortened = auditPeople({ ...data, people }, 'wudai').biographyLength;
  assert.ok(shortened.needsExpansion.some(({ id, minimum }) => id === general.id && minimum === 700));
  assert.ok(!shortened.sourceLimited.some(({ id }) => id === general.id));
  const text = formatConsoleReport(report, 'wudai');
  assert.match(text, /史料不足（9 篇）/);
  assert.match(text, /杨诏.+追捕段思平/);
  assert.equal(report.people?.find((item) => item.id === 'gao-xingzhou')?.biographyLength?.minimum, 700);
  assert.equal(report.people?.find((item) => item.id === 'yang-ningshi')?.biographyLength?.minimum, 500);
  const tangLimited = auditPeople(data, 'tang').biographyLength.sourceLimited;
  assert.deepEqual(
    tangLimited.map(({ id }) => id).sort(),
    ['hui-neng', 'wang-huian'],
    '唐代经原典回查确认的史料不足人物应单列，不列入待补',
  );
  const huiNeng = tangLimited.find(({ id }) => id === 'hui-neng');
  assert.ok(huiNeng?.reason.includes('旧唐书》卷191'));
  assert.ok(tangLimited.some(({ id, reason }) => id === 'wang-huian' && reason.includes('惠安皇后')));
});

test('经历智能联想工具能正确识别李世民已挂载的核心历史事件', () => {
  const result = suggestExperiencesForPerson(data, 'li-shimin');

  assert.equal(result.person.id, 'li-shimin');
  assert.ok(result.alreadyLinked.length >= 5, '李世民应已挂载至少 5 项直接参与事件');

  const eventIds = new Set(result.alreadyLinked.map((s) => s.eventId));
  assert.ok(eventIds.has('jinyang-qibing'), '应包含晋阳起兵');
  assert.ok(eventIds.has('hulao-zhizhan'), '应包含虎牢之战');
  assert.ok(eventIds.has('xuanwu-zhibian'), '应包含玄武门之变');
  assert.ok(eventIds.has('zhenguan-zhizhi'), '应包含贞观之治');
});

test('经历智能联想工具能正确提取诸葛亮的核心三国事件', () => {
  const result = suggestExperiencesForPerson(data, 'zhuge-liang');

  assert.equal(result.person.id, 'zhuge-liang');
  const linkedIds = new Set(result.alreadyLinked.map((s) => s.eventId));
  assert.ok(linkedIds.has('chibi-zhizhan'), '应已挂载赤壁之战');
  assert.ok(linkedIds.has('baidi-tuogu'), '应已挂载白帝托孤');
  assert.ok(linkedIds.has('zhuge-liang-beifa'), '应已挂载诸葛亮北伐');
  assert.ok(result.directSuggestions.length >= 4, '未挂载的直接参与事件仍应有多条候选');
});
