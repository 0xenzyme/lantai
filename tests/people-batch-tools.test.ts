import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { cardBio } from '../src/app/cards';
import { bioParagraphs } from '../src/site/person';
import { auditPeople } from '../pipeline/audit-people';
import { checkEvidence, excerptSegments } from '../pipeline/evidence-check';
import { lintRegistryPerson } from '../pipeline/lint';
import { loadPipeline } from '../pipeline/load';
import { assembleBatch, checkItem, initBatch } from '../pipeline/people-batch-assemble';
import { mergeRelations } from '../pipeline/people-batch-relations';
import { formatPersonMarkdown, parsePersonMarkdown } from '../pipeline/person-md';
import { checkPeopleBatch } from '../pipeline/people-production';
import { readRawPassage, searchRawBook } from '../pipeline/source-search';
import type { ContentEvidence } from '../pipeline/content-batch';
import type { RegistryPerson } from '../pipeline/types';
import type { Relation } from '../src/types';

// 合成的原典与夹具只测试机制，不表达史实。
const root = mkdtempSync(join(tmpdir(), 'lantai-people-batch-tools-'));
cpSync(resolve('pipeline'), join(root, 'pipeline'), { recursive: true });
cpSync(resolve('content'), join(root, 'content'), { recursive: true });
mkdirSync(join(root, 'raw/測試朝/測試書'), { recursive: true });
writeFileSync(join(root, 'raw/測試朝/測試書/卷一.md'), '測試人者，測試朝人也。\n卒於測試十年，年七十。\n');
after(() => rmSync(root, { recursive: true, force: true }));

test('原典检索按繁体逐字命中并标出命中部分', () => {
  const hits = searchRawBook('測試書', /測試朝人/, 5, 4, root);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].path, 'raw/測試朝/測試書/卷一.md');
  assert.equal(hits[0].context, '試人者，【測試朝人】也。卒於');
  // 换行不影响：去掉空白后「也。卒於」跨行相邻。
  assert.equal(searchRawBook('測試書', /人也。卒於/, 5, 0, root).length, 1);
  assert.equal(searchRawBook('測試書', /测试朝人/, 5, 4, root).length, 0, '简体检索不到繁体正文');
});

test('整段读取从首次命中处起连续输出，并可续读', () => {
  assert.equal(readRawPassage('測試書', /測試朝人/, 6, 0, root)?.text, '測試朝人也。');
  assert.equal(readRawPassage('測試書', /測試朝人/, 6, 6, root)?.text, '卒於測試十年');
  assert.equal(readRawPassage('測試書', /測試朝人/, 500, 0, root)?.text.length, 17, '读到底为止');
  assert.equal(readRawPassage('測試書', /不在書裏/, 6, 0, root), undefined);
});

test('摘录校验区分逐字命中、未找到与非本地', () => {
  const evidence: ContentEvidence[] = [
    { id: 'ok', work: '測試書', locator: '卷一', excerpt: '測試人者，測試朝人也。' },
    { id: 'gap', work: '測試書', locator: '卷一', excerpt: '測試人者……年七十。' },
    { id: 'miss', work: '測試書', locator: '卷一', excerpt: '測試人者。生於他鄉。' },
    { id: 'far', work: '別書', locator: '卷二', excerpt: '任意文字' },
  ];
  const results = checkEvidence('someone', evidence, root);
  assert.deepEqual(
    results.map((item) => [item.evidenceId, item.status]),
    [
      ['ok', 'ok'],
      ['gap', 'ok'],
      ['miss', 'not-found'],
      ['far', 'not-local'],
    ],
  );
  assert.match(results[2].detail!, /生於他鄉/);
  assert.deepEqual(excerptSegments('甲。……乙…丙'), ['甲。', '乙', '丙']);
});

test('bio 不接受 Markdown 标题，详情页按空行分段，卡片只取首段', () => {
  const person: RegistryPerson = {
    id: 'fixture',
    name: '夹具',
    display: '夹具',
    profile: 'full',
    gender: 'male',
    polity: ['qin'],
    birthAccuracy: 'unknown',
    deathAccuracy: 'unknown',
    sources: [{ work: '測試書', part: '卷一', kind: 'classic' }],
    bio: '### 早年\n\n第一段。\n\n第二段。',
  };
  const messages = lintRegistryPerson(person, new Set(), new Set(['qin']), 'content/qin/fixture.md');
  assert.ok(messages.some((message) => message.message.includes('PERSON_BIO_HEADING')));
  assert.ok(
    !/PERSON_BIO_HEADING/.test(
      JSON.stringify(lintRegistryPerson({ ...person, bio: '第一段。\n\n第二段。' }, new Set(), new Set(['qin']), 'p')),
    ),
  );

  assert.deepEqual(bioParagraphs('第一段。\n\n第二段。\n\n\n第三段。\n'), ['第一段。', '第二段。', '第三段。']);
  assert.deepEqual(bioParagraphs(undefined), []);
  assert.equal(cardBio('第一段。\n\n第二段。'), '第一段。');
  assert.equal(cardBio('只有一段'), '只有一段');
  assert.equal(cardBio(undefined), undefined);
});

test('传记内链保留正文原文，通过已发布 ID 消歧并拒绝错链', () => {
  const person: RegistryPerson = {
    id: 'fixture',
    name: '甲',
    display: '甲',
    profile: 'full',
    gender: 'unknown',
    polity: ['qin'],
    birthAccuracy: 'unknown',
    deathAccuracy: 'unknown',
    sources: [{ work: '測試書', part: '卷一', kind: 'classic' }],
    bio: '甲从太后至故地。',
    bioLinks: [{ text: '太后', personId: 'queen-mother-a' }],
  };
  const parsed = parsePersonMarkdown(formatPersonMarkdown(person), 'content/qin/fixture.md');
  assert.deepEqual(parsed.person?.bioLinks, person.bioLinks);
  assert.equal(parsed.person?.bio, person.bio);
  const published = new Set(['fixture', 'queen-mother-a', 'queen-mother-b']);
  const linkProblems = (bioLinks: RegistryPerson['bioLinks']) =>
    lintRegistryPerson({ ...person, bioLinks }, new Set(), new Set(['qin']), 'p', undefined, published)
      .map((item) => item.message)
      .filter((message) => message.includes('bioLinks'));
  assert.deepEqual(linkProblems(person.bioLinks), []);
  assert.deepEqual(linkProblems(undefined), []);
  assert.match(linkProblems([{ text: '太后', personId: 'unknown' }]).join(), /不存在或未发布/);
  assert.match(linkProblems([{ text: '王后', personId: 'queen-mother-a' }]).join(), /未出现在传记正文/);
  assert.match(linkProblems([{ text: '甲', personId: 'fixture' }]).join(), /自身/);
  assert.match(
    linkProblems([
      { text: '太后', personId: 'queen-mother-a' },
      { text: '太后', personId: 'queen-mother-b' },
    ]).join(),
    /重复/,
  );
});

test('已独立登记史料不足的人物可保留未知生卒年', () => {
  const person: RegistryPerson = {
    id: 'zhu-yanxi',
    name: '朱延禧',
    display: '朱延禧',
    profile: 'full',
    gender: 'male',
    polity: ['ming'],
    categories: ['chancellor'],
    primary: 'chancellor',
    birthAccuracy: 'unknown',
    deathAccuracy: 'unknown',
    sources: [{ work: '明史', part: '卷110·宰辅年表', kind: 'classic' }],
    bio: '可核的任职经历。',
  };
  const checkedGap = lintRegistryPerson(person, new Set(['chancellor']), new Set(['ming']));
  assert.equal(
    checkedGap.some((message) => message.message === '生卒年全为空'),
    false,
  );

  const unregistered = lintRegistryPerson(
    { ...person, id: 'unregistered-unknown-years' },
    new Set(['chancellor']),
    new Set(['ming']),
  );
  assert.ok(unregistered.some((message) => message.message === '生卒年全为空'));
});

test('体检看板按分类词表回退主分类，并标出已升级人物', () => {
  const report = auditPeople(loadPipeline(resolve('pipeline')), 'song', { includePeople: true });
  assert.equal(report.byTopic.length, 1);
  const people = report.people ?? [];
  // 忽必烈的源文件没有写 primary，编译器按词表 rank 取到 monarch。
  const hubi = people.find((item) => item.id === 'hu-bi-lie');
  assert.equal(hubi?.primary, 'monarch');
  for (let index = 1; index < people.length; index += 1) {
    assert.ok(people[index - 1].priorityScore >= people[index].priorityScore);
  }
  const tang = auditPeople(loadPipeline(resolve('pipeline')), 'tang', { includePeople: true });
  assert.equal((tang.people ?? []).find((item) => item.id === 'li-long-ji')?.upgraded, true);
  assert.ok(tang.overall.upgradedCount > 0 && tang.overall.upgradedCount < tang.totalPeople);
});

test('批次工作目录：自检拦住坏摘录，审核绑定内容指纹，关系变更只应用已通过审核的提案', () => {
  const data = loadPipeline(join(root, 'pipeline'));
  const qin = data.topics.find((topic) => topic.meta.id === 'qin')!;
  const [id, otherId] = qin.people
    .map((person) => person.id)
    .filter((personId) => data.personPaths.get(personId)?.startsWith('content/qin/'));
  const canonical = readFileSync(join(root, data.personPaths.get(id)!), 'utf8');
  const batchId = 'test-batch-tools';
  const directory = join(root, 'workspace/content/raw', batchId);

  const init = initBatch(root, { id: batchId, description: '合成测试批次', author: 'fixture-writer', ids: [id] });
  assert.deepEqual(init.ids, [id]);
  assert.equal(readFileSync(join(directory, 'items', `${id}.md`), 'utf8'), canonical, '草稿从正式原文起步');

  const topicPath = join(root, 'pipeline/topics/qin/topic.json');
  const topic = JSON.parse(readFileSync(topicPath, 'utf8'));
  const thirdId = qin.people.map((person) => person.id).find((personId) => personId !== id && personId !== otherId)!;
  const reversedEdge = { source: otherId, target: id, type: 'ruler-subject', since: -232, note: '待纠正方向' };
  const removableEdge = { source: id, target: thirdId, type: 'ruler-subject', note: '无依据旧边' };
  topic.relations.push(reversedEdge, removableEdge);
  writeFileSync(topicPath, JSON.stringify(topic));

  const parsed = parsePersonMarkdown(canonical, data.personPaths.get(id)!).person!;
  const draft: RegistryPerson = {
    ...parsed,
    sources: [{ work: '測試書', part: '卷一', kind: 'classic' }],
    bio: `${parsed.bio ?? ''}\n\n第二段：卒於測試十年。`.trim(),
  };
  writeFileSync(join(directory, 'items', `${id}.md`), formatPersonMarkdown(draft));
  const sidecarPath = join(directory, 'items', `${id}.json`);
  const skeleton = JSON.parse(readFileSync(sidecarPath, 'utf8'));
  assert.equal(skeleton.admission, '', 'init 只给空的理由与证据骨架');

  const facts = [
    'name',
    'gender',
    'polity',
    'categories',
    'primary',
    'birth',
    'birthAccuracy',
    'birthNote',
    'death',
    'deathAccuracy',
    'deathNote',
    'title',
    'tags',
    'aliases',
    'sources',
    'works',
    'experiences',
    'bio',
  ].filter((field) => draft[field as keyof RegistryPerson] !== undefined);
  const sidecar = (excerpt: string) => ({
    id,
    admission: '合成测试：为已登记人物补第二段传记。',
    evidence: [{ id: 'e1', work: '測試書', locator: '卷一', excerpt }],
    claims: [{ text: '全部字段依据合成原典。', fields: facts, sourceIds: ['e1'] }],
    relations: [{ topic: 'qin', source: id, target: otherId, type: 'peer', note: '同朝为官，合成测试' }],
    relationChanges: [
      {
        operation: 'replace',
        topic: 'qin',
        before: reversedEdge,
        after: {
          topic: 'qin',
          source: id,
          target: otherId,
          type: 'ruler-subject',
          since: -232,
          note: '方向已校正',
        },
      },
      { operation: 'remove', topic: 'qin', before: removableEdge },
    ],
  });
  writeFileSync(sidecarPath, JSON.stringify(sidecar('不在原典的句子')));
  const failed = checkItem(root, batchId, id);
  assert.equal(failed.ok, false);
  assert.ok(
    failed.problems.some((problem) => problem.startsWith('[EXCERPT]')),
    failed.problems.join('; '),
  );

  writeFileSync(sidecarPath, JSON.stringify({ ...sidecar('測試人者……年七十。'), admission: '' }));
  assert.ok(checkItem(root, batchId, id).problems.some((problem) => problem.includes('admission')));

  writeFileSync(sidecarPath, JSON.stringify(sidecar('測試人者……年七十。')));
  const passed = checkItem(root, batchId, id);
  assert.equal(passed.ok, true, passed.problems.join('; '));
  assert.equal(passed.evidence[0].status, 'ok');

  const validSidecar = sidecar('測試人者……年七十。');
  writeFileSync(sidecarPath, JSON.stringify({ ...validSidecar, relationChanges: [] }));
  const emptyChangesHash = checkItem(root, batchId, id).hash;
  writeFileSync(sidecarPath, JSON.stringify({ ...validSidecar, relationChanges: undefined }));
  assert.equal(checkItem(root, batchId, id).hash, emptyChangesHash, '没有关系边变更时沿用旧指纹，避免让既有审核失效');
  writeFileSync(sidecarPath, JSON.stringify(validSidecar));
  assert.equal(checkItem(root, batchId, id).hash, passed.hash, '非空关系变更仍绑定审核指纹');

  assert.equal(assembleBatch(root, batchId).items[id].state, 'awaiting-review', '没有审核结论就不进 batch.json');
  const reviewPath = join(directory, 'reviews', `${id}.json`);
  const review = (proposalHash: string) => ({
    reviewer: 'fixture-reviewer',
    decision: 'pass',
    reason: '合成测试审核结论。',
    proposalHash,
  });
  writeFileSync(reviewPath, JSON.stringify(review('stale')));
  assert.equal(assembleBatch(root, batchId).items[id].state, 'awaiting-review', '指纹不符的旧审核不采用');

  writeFileSync(reviewPath, JSON.stringify(review(passed.hash!)));
  assert.equal(assembleBatch(root, batchId).items[id].state, 'reviewed');
  const batch = JSON.parse(readFileSync(join(directory, 'batch.json'), 'utf8'));
  assert.equal(batch.items.length, 1);
  assert.equal(
    batch.items[0].review.reviewedProposal.after,
    batch.items[0].proposal.after,
    '审核快照由工具按当前候选生成',
  );
  const checked = checkPeopleBatch(batch, root);
  assert.equal(checked.items[0].state, 'ready', checked.items[0].reasons.join('; '));

  const before = JSON.parse(readFileSync(topicPath, 'utf8')).relations.length;
  const preview = mergeRelations(root, batchId, false);
  assert.equal(preview[0].state, 'added', '默认只预演新增关系');
  assert.equal(preview.find((item) => item.state === 'changed')?.state, 'changed', '预演方向修订');
  assert.equal(preview.find((item) => item.state === 'removed')?.state, 'removed', '预演删除关系');
  assert.equal(JSON.parse(readFileSync(topicPath, 'utf8')).relations.length, before);

  const topicSnapshot = readFileSync(topicPath, 'utf8');
  const staleTopic = JSON.parse(topicSnapshot);
  const staleEdge = staleTopic.relations.find(
    (relation: Relation) => relation.source === otherId && relation.target === id && relation.type === 'ruler-subject',
  );
  staleEdge.note = '并发修改';
  writeFileSync(topicPath, JSON.stringify(staleTopic));
  const stale = mergeRelations(root, batchId, false);
  assert.equal(
    stale.find((item) => item.kind === 'change' && item.change.operation === 'replace')?.state,
    'rejected',
    'before 已不匹配时不覆盖并发修改',
  );
  assert.equal(
    JSON.parse(readFileSync(topicPath, 'utf8')).relations.find(
      (relation: Relation) =>
        relation.source === otherId && relation.target === id && relation.type === 'ruler-subject',
    ).note,
    '并发修改',
  );
  writeFileSync(topicPath, topicSnapshot);

  batch.items[0].review.decision = 'needs-revision';
  writeFileSync(join(directory, 'batch.json'), JSON.stringify(batch));
  const denied = mergeRelations(root, batchId, true);
  assert.ok(
    denied.every((item) => item.state === 'rejected'),
    '未通过人物的关系操作全部拒绝',
  );
  assert.equal(JSON.parse(readFileSync(topicPath, 'utf8')).relations.length, before);

  batch.items[0].review.decision = 'pass';
  writeFileSync(join(directory, 'batch.json'), JSON.stringify(batch));
  const applied = mergeRelations(root, batchId, true);
  assert.equal(applied[0].state, 'added');
  assert.equal(applied.find((item) => item.state === 'changed')?.state, 'changed');
  assert.equal(applied.find((item) => item.state === 'removed')?.state, 'removed');
  const merged: Relation[] = JSON.parse(readFileSync(topicPath, 'utf8')).relations;
  assert.equal(merged.length, before, '新增一条并删除一条，替换边不改变数量');
  assert.ok(
    merged.some(
      (relation) =>
        relation.source === id &&
        relation.target === otherId &&
        relation.since === -232 &&
        relation.note === '方向已校正',
    ),
  );
  const correctedEdge = merged.find(
    (relation) => relation.source === id && relation.target === otherId && relation.type === 'ruler-subject',
  );
  assert.ok(correctedEdge);
  assert.equal(Object.hasOwn(correctedEdge, 'topic'), false, 'topic 只用于路由，不能写入 topic.json 关系');
  assert.ok(
    !merged.some(
      (relation) => relation.source === otherId && relation.target === id && relation.type === 'ruler-subject',
    ),
  );
  assert.ok(
    !merged.some(
      (relation) => relation.source === id && relation.target === thirdId && relation.type === 'ruler-subject',
    ),
  );
  const appliedTopic = readFileSync(topicPath, 'utf8');
  const mismatchedTopic = JSON.parse(appliedTopic);
  const targetEdge = mismatchedTopic.relations.find(
    (relation: Relation) => relation.source === id && relation.target === otherId && relation.type === 'ruler-subject',
  );
  targetEdge.since = -231;
  writeFileSync(topicPath, JSON.stringify(mismatchedTopic));
  const metadataMismatch = mergeRelations(root, batchId, true);
  assert.equal(
    metadataMismatch.find((item) => item.kind === 'change' && item.change.operation === 'replace')?.state,
    'rejected',
    '目标边 note 相同但 since 不同，不能视为已完成',
  );
  assert.equal(
    JSON.parse(readFileSync(topicPath, 'utf8')).relations.find(
      (relation: Relation) =>
        relation.source === id && relation.target === otherId && relation.type === 'ruler-subject',
    ).since,
    -231,
    '检测到年代不一致时保留当前数据',
  );
  writeFileSync(topicPath, appliedTopic);

  const rerun = mergeRelations(root, batchId, true);
  assert.equal(rerun[0].state, 'exists', '新增关系可幂等重跑');
  assert.equal(rerun.find((item) => item.kind === 'change' && item.change.operation === 'replace')?.state, 'unchanged');
  assert.equal(rerun.find((item) => item.kind === 'change' && item.change.operation === 'remove')?.state, 'unchanged');
  assert.equal(JSON.parse(readFileSync(topicPath, 'utf8')).relations.length, before);
});

test('自检只对本条目造成的全局错误负责，仓库其他文件的错误单独列出', () => {
  const data = loadPipeline(join(root, 'pipeline'));
  const [id, otherId] = data.topics
    .find((topic) => topic.meta.id === 'qin')!
    .people.map((person) => person.id)
    .filter((personId) => data.personPaths.get(personId)?.startsWith('content/qin/'));
  const otherPath = join(root, data.personPaths.get(otherId)!);
  const original = readFileSync(otherPath, 'utf8');
  // 模拟另一个会话把小标题写进了不相关的人物文件。
  writeFileSync(otherPath, `${original.trimEnd()}\n\n### 小标题\n正文。\n`);
  try {
    const result = checkItem(root, 'test-batch-tools', id);
    assert.equal(result.ok, true, result.problems.join('; '));
    assert.ok(
      result.external.some((error) => error.includes(otherId) && error.includes('PERSON_BIO_HEADING')),
      result.external.join('; '),
    );
    // 整批的准入检查仍然要求全库无错。
    const batch = JSON.parse(readFileSync(join(root, 'workspace/content/raw/test-batch-tools/batch.json'), 'utf8'));
    assert.ok(checkPeopleBatch(batch, root).errors.length > 0);
  } finally {
    writeFileSync(otherPath, original);
  }
});

test('升档批自检要求写齐经历和关系，核心人物要求更高；勘误批不做这项检查', () => {
  const data = loadPipeline(join(root, 'pipeline'));
  const qin = data.topics.find((topic) => topic.meta.id === 'qin')!;
  const [id, otherId] = qin.people
    .map((person) => person.id)
    .filter((personId) => data.personPaths.get(personId)?.startsWith('content/qin/'));
  const canonical = readFileSync(join(root, data.personPaths.get(id)!), 'utf8');
  const parsed = parsePersonMarkdown(canonical, data.personPaths.get(id)!).person!;
  const batchId = 'test-upgrade-completeness';
  const directory = join(root, 'workspace/content/raw', batchId);
  const factFields = [
    'name',
    'gender',
    'polity',
    'categories',
    'primary',
    'birth',
    'birthAccuracy',
    'birthNote',
    'death',
    'deathAccuracy',
    'deathNote',
    'title',
    'tags',
    'aliases',
    'sources',
    'works',
    'experiences',
    'bio',
  ];
  const source = { work: '測試書', part: '卷一', kind: 'classic' as const };
  const experience = (n: number) => ({
    id: `exp-${n}`,
    label: `经历${n}`,
    note: `合成经历${n}。`,
    year: -220 + n,
    yearAccuracy: 'exact' as const,
    sources: [source],
  });
  const edge = (from: string, to: string) => ({
    topic: 'qin',
    source: from,
    target: to,
    type: 'peer',
    note: '同朝为官，合成测试',
  });

  const write = (person: Partial<RegistryPerson>, relations: ReturnType<typeof edge>[]) => {
    const full: RegistryPerson = {
      ...parsed,
      ...person,
      sources: [source],
      bio: `${parsed.bio ?? ''}\n\n第二段：卒於測試十年。`.trim(),
    };
    writeFileSync(join(directory, 'items', `${id}.md`), formatPersonMarkdown(full));
    writeFileSync(
      join(directory, 'items', `${id}.json`),
      JSON.stringify({
        id,
        admission: '合成测试：升档。',
        evidence: [{ id: 'e1', work: '測試書', locator: '卷一', excerpt: '測試人者，測試朝人也。' }],
        claims: [
          {
            text: '全部字段依据合成原典。',
            fields: Object.keys(full).filter((field) => factFields.includes(field)),
            sourceIds: ['e1'],
          },
        ],
        relations,
        existingRelations: [],
      }),
    );
  };
  const completeness = (result: ReturnType<typeof checkItem>) =>
    result.hints.filter((hint) => hint.startsWith('[COMPLETENESS]'));

  initBatch(root, { id: batchId, description: '合成升档批次', author: 'fixture-writer', mode: 'upgrade', ids: [id] });

  write({ categories: ['official'], primary: 'official', experiences: [] }, [edge(id, otherId), edge(otherId, id)]);
  assert.match(completeness(checkItem(root, batchId, id)).join('\n'), /至少 2 条 experiences，现在是 0/);

  write({ categories: ['official'], primary: 'official', experiences: [experience(1), experience(2)] }, []);
  assert.match(completeness(checkItem(root, batchId, id)).join('\n'), /关系合计至少 2 条：已有 0 条，本次新提 0 条/);

  write({ categories: ['official'], primary: 'official', experiences: [experience(1), experience(2)] }, [
    edge(id, otherId),
    edge(otherId, id),
  ]);
  assert.equal(checkItem(root, batchId, id).ok, true, checkItem(root, batchId, id).problems.join('; '));

  write({ categories: ['monarch'], primary: 'monarch', experiences: [experience(1), experience(2)] }, [
    edge(id, otherId),
    edge(otherId, id),
  ]);
  assert.match(completeness(checkItem(root, batchId, id)).join('\n'), /核心人物至少 3 条 experiences，现在是 2/);
});

test('已完整的人物也不能把未变化的原稿当成升档候选', () => {
  const data = loadPipeline(join(root, 'pipeline'));
  const qin = data.topics.find((topic) => topic.meta.id === 'qin')!;
  const [id, otherId] = qin.people
    .map((person) => person.id)
    .filter((personId) => data.personPaths.get(personId)?.startsWith('content/qin/'));
  const canonical = readFileSync(join(root, data.personPaths.get(id)!), 'utf8');
  const person = parsePersonMarkdown(canonical, data.personPaths.get(id)!).person!;
  const batchId = 'test-upgrade-identical';
  const directory = join(root, 'workspace/content/raw', batchId);
  initBatch(root, {
    id: batchId,
    description: '合成升档批次',
    author: 'fixture-writer',
    mode: 'upgrade',
    ids: [id],
  });
  const source = { id: 'e1', work: '測試書', locator: '卷一', excerpt: '測試人者，測試朝人也。' };
  const edge = (from: string, to: string) => ({
    topic: 'qin',
    source: from,
    target: to,
    type: 'peer',
    note: '同朝为官，合成测试',
  });
  const facts = [
    'name',
    'gender',
    'polity',
    'categories',
    'primary',
    'birth',
    'birthAccuracy',
    'birthNote',
    'death',
    'deathAccuracy',
    'deathNote',
    'title',
    'tags',
    'aliases',
    'sources',
    'works',
    'experiences',
    'bio',
  ].filter((field) => person[field as keyof RegistryPerson] !== undefined);
  writeFileSync(
    join(directory, 'items', `${id}.json`),
    JSON.stringify({
      id,
      admission: '合成测试：升档。',
      evidence: [source],
      claims: [{ text: '全部字段依据合成原典。', fields: facts, sourceIds: ['e1'] }],
      relations: [edge(id, otherId), edge(otherId, id)],
      existingRelations: [],
    }),
  );
  // 草稿就是正式原文，init 已经放好，不再改动。
  // 零改动的草稿本身不构成可送审的升档提案；本人物已满足完整度提示，不应伪报缺项。
  const result = checkItem(root, batchId, id);
  assert.equal(result.unchanged, true, '零改动草稿保持「与正式文件相同」终态');
  assert.equal(result.ok, false);
  assert.equal(
    result.hints.some((hint) => hint.startsWith('[COMPLETENESS]')),
    false,
  );
  assert.match(result.problems.join('\n'), /^$/, result.problems.join('; '));
  assert.equal(assembleBatch(root, batchId).items[id].state, 'unchanged');
});
