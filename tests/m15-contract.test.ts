import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { lintEventCompositionGraph, lintRegistryEvent } from '../pipeline/lint';
import type { RegistryEvent } from '../pipeline/types';

const schemaRoot = join(dirname(fileURLToPath(import.meta.url)), '..', 'pipeline', 'schema');

function readSchema(file: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(schemaRoot, file), 'utf8')) as Record<string, unknown>;
}

test('M1.5 事件 schema 与组合校验固定 partOf 与 parent 的独立语义', () => {
  const eventSchema = readSchema('event.schema.json') as {
    properties: Record<string, { minItems?: number; items?: { required?: string[] } }>;
  };
  assert.ok(eventSchema.properties.parent, 'event.schema.json 必须定义 parent');
  assert.ok(eventSchema.properties.partOf, 'event.schema.json 必须定义 partOf');
  assert.equal(eventSchema.properties.partOf.minItems, 1, 'partOf 不允许空数组');
  assert.deepEqual(eventSchema.properties.partOf.items?.required, ['id', 'note', 'sources']);

  const baseSource = [{ work: '旧唐书', part: '郭子仪传', kind: 'classic' as const }];
  const rebellion: RegistryEvent = {
    id: 'comp-a',
    status: 'published',
    name: '安史之乱',
    type: 'rebellion',
    catalogs: ['history'],
    importance: 3,
    year: 755,
    yearAccuracy: 'exact',
    endYear: 763,
    endYearAccuracy: 'exact',
    polity: ['tang'],
    sources: baseSource,
  };
  const outOfRangeMember: RegistryEvent = {
    id: 'member-b',
    status: 'published',
    name: '不相交事件',
    type: 'military',
    catalogs: ['military'],
    scale: 'battle',
    importance: 2,
    year: 740,
    yearAccuracy: 'exact',
    place: '某地',
    belligerents: ['tang', 'anshi'],
    partOf: [{ id: 'comp-a', note: '测试', sources: baseSource }],
    sources: baseSource,
  };
  const cycleA: RegistryEvent = {
    ...rebellion,
    id: 'cycle-a',
    partOf: [{ id: 'cycle-b', note: '测试循环', sources: baseSource }],
  };
  const cycleB: RegistryEvent = {
    ...rebellion,
    id: 'cycle-b',
    partOf: [{ id: 'cycle-a', note: '测试循环', sources: baseSource }],
  };

  const eventMap = new Map([
    [rebellion.id, rebellion],
    [outOfRangeMember.id, outOfRangeMember],
  ]);
  const rangeErrors = lintRegistryEvent(
    outOfRangeMember,
    {
      polityIds: new Set(['tang', 'anshi']),
      people: new Set(),
      events: eventMap,
      publishedEventIds: new Set(eventMap.keys()),
    },
    `content/events/${outOfRangeMember.id}.md`,
  ).filter((item) => item.level === 'error');
  assert.ok(
    rangeErrors.some((item) => item.message.includes('相交') || item.message.includes('时间')),
    'partOf 成员与组合事件时间不相交必须报错',
  );

  const cycleErrors = lintEventCompositionGraph(
    new Map([
      [cycleA.id, cycleA],
      [cycleB.id, cycleB],
    ]),
  ).filter((item) => item.level === 'error');
  assert.ok(
    cycleErrors.some((item) => item.message.includes('循环')),
    'partOf 循环引用必须报错',
  );
});

test('人物与 Collection schema 固定 works、experiences、draft 与非空数组约束', () => {
  const personSchema = readSchema('person.schema.json') as {
    properties: Record<string, { minItems?: number }>;
  };
  assert.ok(personSchema.properties.works, 'person.schema.json 必须定义 works');
  assert.ok(personSchema.properties.experiences, 'person.schema.json 必须定义 experiences');
  assert.equal(personSchema.properties.works.minItems, 1, 'works 不允许空数组');
  assert.equal(personSchema.properties.experiences.minItems, 1, 'experiences 不允许空数组');

  const collectionSchema = readSchema('collection.schema.json') as {
    properties: Record<string, { enum?: string[] }>;
  };
  assert.deepEqual(collectionSchema.properties.status?.enum, ['draft', 'published']);
});
