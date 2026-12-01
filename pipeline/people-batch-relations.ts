import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Relation } from '../src/types';
import { atomicJson, readText, safePath } from './content-io';
import { parseContentBatch } from './content-batch';
import { loadPipeline } from './load';
import {
  batchDir,
  type RelationChangeProposal,
  type RelationEdgeProposal,
  type RelationProposal,
} from './people-batch-assemble';

/**
 * 把批次里已通过独立审核的关系提案写进 topic.json。
 * 关系不属于人物正文候选载荷，所以单独合并：只有审核结论为 pass 的人物，
 * 它提交的新关系、note 修订与边修订才会被写入。默认只报告，--apply 才落盘。
 */

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** 关系 note 在人物页列表和画布卡片里是一行说明，写长了会挤掉正文。 */
export const RELATION_NOTE_MAX = 50;

interface RelationOutcomeFields {
  by: string;
  topic: string;
  source: string;
  target: string;
  type: string;
  note: string;
  reason?: string;
}

/** Separate result variants expose exact edge snapshots only for structural changes. */
export type RelationOutcome =
  | (RelationOutcomeFields & {
      kind: 'relation';
      state: 'added' | 'fixed' | 'exists' | 'rejected';
    })
  | (RelationOutcomeFields & {
      kind: 'change';
      state: 'changed' | 'removed' | 'unchanged' | 'rejected';
      change: {
        operation: RelationChangeProposal['operation'];
        before: RelationEdgeProposal;
        after: RelationEdgeProposal | null;
      };
    });

interface TopicFile {
  people: Array<{ id: string }>;
  relationTypes: Array<{ id: string; directed?: boolean }>;
  relations: Relation[];
}

/** 无向类型在合并与查重时不在乎方向，与 lint 的 mergeTopicRelations 同一口径。 */
function edgeKey(topic: TopicFile, relation: Pick<RelationProposal, 'source' | 'target' | 'type'>): string {
  const directed = topic.relationTypes.find((item) => item.id === relation.type)?.directed ?? false;
  const ends = directed ? [relation.source, relation.target] : [relation.source, relation.target].sort();
  return `${ends.join('\0')}\0${relation.type}`;
}

function readJson<T>(path: string): T | null {
  const text = readText(path);
  return text === null ? null : (JSON.parse(text) as T);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRelationEdge(value: unknown, requireNote: boolean): value is RelationEdgeProposal {
  if (!isRecord(value)) return false;
  return (
    typeof value.source === 'string' &&
    Boolean(value.source.trim()) &&
    typeof value.target === 'string' &&
    Boolean(value.target.trim()) &&
    typeof value.type === 'string' &&
    Boolean(value.type.trim()) &&
    (value.since === undefined || (typeof value.since === 'number' && Number.isInteger(value.since))) &&
    typeof value.note === 'string' &&
    (!requireNote || Boolean(value.note.trim()))
  );
}

function copyRelationEdge(edge: RelationEdgeProposal): RelationEdgeProposal {
  const { source, target, type, since, note } = edge;
  return since === undefined ? { source, target, type, note } : { source, target, type, since, note };
}

function parseRelationChanges(value: unknown): Array<RelationChangeProposal & { by: string }> {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error('relations.proposed.json 的 changes 必须是数组');
  return value.map((raw, index) => {
    if (!isRecord(raw) || typeof raw.by !== 'string' || !raw.by.trim()) {
      throw new Error(`relations.proposed.json 的 changes[${index}] 缺少 by`);
    }
    if (typeof raw.topic !== 'string' || !raw.topic.trim() || !isRelationEdge(raw.before, false)) {
      throw new Error(`relations.proposed.json 的 changes[${index}] before/topic 无效`);
    }
    if (raw.operation === 'remove') {
      return {
        by: raw.by,
        operation: raw.operation,
        topic: raw.topic,
        before: copyRelationEdge(raw.before),
      };
    }
    if (raw.operation === 'replace' && isRelationEdge(raw.after, true)) {
      return {
        by: raw.by,
        operation: raw.operation,
        topic: raw.topic,
        before: copyRelationEdge(raw.before),
        after: copyRelationEdge(raw.after),
      };
    }
    throw new Error(`relations.proposed.json 的 changes[${index}] 必须是有效的 replace 或 remove 操作`);
  });
}

export function mergeRelations(root: string, batchId: string, apply: boolean): RelationOutcome[] {
  const proposed = readJson<{
    relations: Array<RelationProposal & { by: string }>;
    fixes: Array<RelationProposal & { by: string }>;
    changes?: unknown;
  }>(safePath(root, batchDir(batchId, 'relations.proposed.json')));
  if (!proposed) return [];
  const changes = parseRelationChanges(proposed.changes);
  const batchPath = safePath(root, batchDir(batchId, 'batch.json'));
  const batchText = readText(batchPath);
  if (batchText === null) return [];
  const batch = parseContentBatch(JSON.parse(batchText));
  const passed = new Set(
    batch.items.filter((item) => item.review?.decision === 'pass').map((item) => item.proposal.id),
  );
  const data = loadPipeline(join(root, 'pipeline'));
  const topics = new Map<string, TopicFile>();
  const topicFile = (id: string): TopicFile | undefined => {
    const cached = topics.get(id);
    if (cached) return cached;
    const path = `pipeline/topics/${id}/topic.json`;
    if (!existsSync(safePath(root, path))) return undefined;
    const loaded = JSON.parse(readFileSync(safePath(root, path), 'utf8')) as TopicFile;
    topics.set(id, loaded);
    return loaded;
  };

  const handle = (edge: RelationProposal & { by: string }, fix: boolean): RelationOutcome => {
    const outcome: RelationOutcome = {
      by: edge.by,
      topic: edge.topic,
      source: edge.source,
      target: edge.target,
      type: edge.type,
      note: edge.note,
      kind: 'relation',
      state: 'rejected',
    };
    const reject = (reason: string): RelationOutcome => ({ ...outcome, reason });
    if (!passed.has(edge.by)) return reject('该项没有通过独立审核');
    const topic = topicFile(edge.topic);
    if (!topic) return reject(`专题 ${edge.topic} 不存在`);
    const member = (id: string) => data.people.has(id) && topic.people.some((person) => person.id === id);
    for (const [label, id] of [
      ['source', edge.source],
      ['target', edge.target],
    ] as const) {
      if (!member(id)) return reject(`${label} ${id} 不是专题 ${edge.topic} 收录的人物`);
    }
    if (edge.source === edge.target) return reject('关系的两端不能是同一个人');
    if (!topic.relationTypes.some((item) => item.id === edge.type)) {
      return reject(`type ${edge.type} 不在专题 ${edge.topic} 的 relationTypes 里`);
    }
    if (edge.note.length > RELATION_NOTE_MAX) return reject(`note 超过 ${RELATION_NOTE_MAX} 字`);
    const key = edgeKey(topic, edge);
    const found = topic.relations.filter((relation) => edgeKey(topic, relation) === key);
    if (!fix) {
      if (found.length) return { ...outcome, state: 'exists', reason: found[0].note };
      topic.relations.push({ source: edge.source, target: edge.target, type: edge.type, note: edge.note });
      return { ...outcome, state: 'added' };
    }
    if (!found.length) return reject('要修订的关系边不存在');
    for (const relation of found) relation.note = edge.note;
    return { ...outcome, state: 'fixed' };
  };

  const handleChange = (change: RelationChangeProposal & { by: string }): RelationOutcome => {
    const { before } = change;
    const outcome: RelationOutcome = {
      by: change.by,
      topic: change.topic,
      source: before.source,
      target: before.target,
      type: before.type,
      note: change.operation === 'replace' ? change.after.note : before.note,
      kind: 'change',
      state: 'rejected',
      change: {
        operation: change.operation,
        before,
        after: change.operation === 'replace' ? change.after : null,
      },
    };
    const reject = (reason: string): RelationOutcome => ({ ...outcome, reason });
    if (!passed.has(change.by)) return reject('该项没有通过独立审核');
    const topic = topicFile(change.topic);
    if (!topic) return reject(`专题 ${change.topic} 不存在`);

    const beforeKey = edgeKey(topic, before);
    const matches = topic.relations
      .map((relation, index) => ({ relation, index }))
      .filter(({ relation }) => edgeKey(topic, relation) === beforeKey);
    if (matches.length > 1) return reject('原关系边不唯一，不能安全修订');
    if (!matches.length) {
      if (change.operation === 'remove') return { ...outcome, state: 'unchanged', reason: '原关系边已不存在' };
      const afterKey = edgeKey(topic, change.after);
      const existing = topic.relations.find((relation) => edgeKey(topic, relation) === afterKey);
      if (existing && (existing.note ?? '') === change.after.note && existing.since === change.after.since) {
        return { ...outcome, state: 'unchanged', reason: '目标关系边已存在' };
      }
      return reject('原关系边已变化；请重新检查后再提案');
    }

    const { relation: existing, index } = matches[0];
    if ((existing.note ?? '') !== before.note || existing.since !== before.since) {
      return reject('原关系 note 或年代已变化；请重新检查后再提案');
    }
    if (change.operation === 'remove') {
      topic.relations.splice(index, 1);
      return { ...outcome, state: 'removed' };
    }

    const after = change.after;
    const member = (id: string) => data.people.has(id) && topic.people.some((person) => person.id === id);
    if (!member(after.source)) return reject(`after.source ${after.source} 不是专题 ${change.topic} 收录的人物`);
    if (!member(after.target)) return reject(`after.target ${after.target} 不是专题 ${change.topic} 收录的人物`);
    if (after.source === after.target) return reject('关系的两端不能是同一个人');
    if (!topic.relationTypes.some((item) => item.id === after.type)) {
      return reject(`after.type ${after.type} 不在专题 ${change.topic} 的 relationTypes 里`);
    }
    if (after.note.length > RELATION_NOTE_MAX) return reject(`after.note 超过 ${RELATION_NOTE_MAX} 字`);

    const afterKey = edgeKey(topic, after);
    const duplicate = topic.relations.some(
      (relation, otherIndex) => otherIndex !== index && edgeKey(topic, relation) === afterKey,
    );
    if (duplicate) return reject('目标关系边已存在，不能安全合并');
    topic.relations[index] = { ...after };
    return { ...outcome, state: 'changed' };
  };

  const outcomes = [
    ...proposed.relations.map((edge) => handle(edge, false)),
    ...proposed.fixes.map((edge) => handle(edge, true)),
    ...changes.map((change) => handleChange(change)),
  ];
  const writable = outcomes.some(
    (item) => item.state === 'added' || item.state === 'fixed' || item.state === 'changed' || item.state === 'removed',
  );
  if (apply && writable) {
    for (const [id, topic] of topics) {
      if (
        outcomes.some(
          (item) =>
            item.topic === id &&
            (item.state === 'added' || item.state === 'fixed' || item.state === 'changed' || item.state === 'removed'),
        )
      ) {
        atomicJson(root, `pipeline/topics/${id}/topic.json`, topic);
      }
    }
  }
  atomicJson(root, batchDir(batchId, 'relations.applied.json'), { applied: apply && writable, outcomes });
  return outcomes;
}

function main(): void {
  const args = process.argv.slice(2);
  let id = '';
  let apply = false;
  let json = false;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--id') id = args[++i] ?? '';
    else if (args[i] === '--apply') apply = true;
    else if (args[i] === '--json') json = true;
    else throw new Error(`未知参数 ${args[i]}，用法：--id <批次id> [--apply] [--json]`);
  }
  if (!id) throw new Error('需要 --id <批次id>');
  const outcomes = mergeRelations(repoRoot, id, apply);
  if (json) {
    console.log(JSON.stringify({ applied: apply, outcomes }, null, 1));
    return;
  }
  const count = (state: RelationOutcome['state']) => outcomes.filter((item) => item.state === state).length;
  console.log(
    `${apply ? '已写入' : '预演'}：新增 ${count('added')}，修订 note ${count('fixed')}，改边 ${count('changed')}，删边 ${count('removed')}，已存在 ${count('exists')}，未变化 ${count('unchanged')}，拒绝 ${count('rejected')}`,
  );
  for (const item of outcomes.filter((entry) => entry.state === 'rejected')) {
    if (item.kind === 'change') {
      console.log(
        `  拒绝 ${item.by}: ${item.change.before.source}→${item.change.before.target}/${item.change.before.type} ${item.reason}`,
      );
    } else {
      console.log(`  拒绝 ${item.by}: ${item.source}→${item.target}/${item.type} ${item.reason}`);
    }
  }
  if (count('rejected')) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(String(error));
    process.exitCode = 1;
  }
}
