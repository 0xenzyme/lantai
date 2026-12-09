import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { formatCollectionIndex } from '../pipeline/collection-md';
import { formatConceptIndex } from '../pipeline/concept-md';
import { buildMigrationManifest } from '../pipeline/event-migration';
import { formatEventIndex } from '../pipeline/event-md';
import { formatPathIndex } from '../pipeline/path-md';
import { formatPersonMarkdown, formatTopicIndex, parsePersonMarkdown, topicIndexRows } from '../pipeline/person-md';
import type { RegistryPerson, TopicDraft } from '../pipeline/types';

function fixturePeople(): RegistryPerson[] {
  return ['fixture-ruler', 'fixture-official', 'fixture-third'].map((id, index) => ({
    id,
    name: `测试人物${index + 1}`,
    display: `人物${index + 1}`,
    profile: 'full',
    gender: 'male',
    polity: ['qin'],
    categories: [index === 0 ? 'monarch' : 'official'],
    primary: index === 0 ? 'monarch' : 'official',
    birth: -240 + index,
    birthAccuracy: 'exact',
    death: -200 + index,
    deathAccuracy: 'exact',
    sources: [{ work: '測試書', part: '卷一', kind: 'classic' }],
    experiences: [1, 2, 3].map((sequence) => ({
      id: `fixture-exp-${sequence}`,
      label: `合成经历${sequence}`,
      note: '仅用于自动化测试的经历。',
      year: -230 + sequence,
      yearAccuracy: 'exact',
      sources: [{ work: '測試書', part: '卷一', kind: 'classic' }],
    })),
    bio: '合成人物事迹，仅用于测试内容生产机制。',
  }));
}

export function createContentFixture(prefix: string): string {
  const root = mkdtempSync(join(tmpdir(), prefix));
  const pipelineRoot = join(root, 'pipeline');
  const contentRoot = join(root, 'content');
  cpSync(resolve('pipeline'), pipelineRoot, { recursive: true });
  mkdirSync(contentRoot, { recursive: true });

  for (const entry of readdirSync(join(pipelineRoot, 'topics'))) {
    if (entry !== 'qin') rmSync(join(pipelineRoot, 'topics', entry), { recursive: true, force: true });
  }
  rmSync(join(pipelineRoot, 'registry', 'people'), { recursive: true, force: true });
  mkdirSync(join(pipelineRoot, 'registry', 'people'), { recursive: true });
  writeFileSync(join(pipelineRoot, 'registry', 'cross-topic-kin.json'), '[]\n');
  writeFileSync(join(pipelineRoot, 'topics.json'), '["qin"]\n');
  writeFileSync(join(pipelineRoot, 'topics/qin/candidates.json'), '{"people":[]}\n');
  writeFileSync(join(pipelineRoot, 'editorial/home.json'), '{"dynasties":[],"collections":[],"events":[]}\n');
  writeFileSync(join(pipelineRoot, 'vocab/reign-titles.json'), '[]\n');
  writeFileSync(join(pipelineRoot, 'vocab/places.json'), '[]\n');
  rmSync(join(pipelineRoot, 'dynasties'), { recursive: true, force: true });
  mkdirSync(join(pipelineRoot, 'dynasties'), { recursive: true });

  for (const name of readdirSync(resolve('content'))) {
    if (name.startsWith('_template') && name.endsWith('.md')) {
      cpSync(join(resolve('content'), name), join(contentRoot, name));
    }
  }
  for (const directory of ['qin', 'events', 'collections', 'concepts', 'paths']) {
    mkdirSync(join(contentRoot, directory), { recursive: true });
  }

  const topicPath = join(pipelineRoot, 'topics/qin/topic.json');
  const topic = JSON.parse(readFileSync(topicPath, 'utf8')) as TopicDraft;
  const people = fixturePeople();
  topic.people = people.map((person, index) => ({ id: person.id, lane: index === 0 ? 'qin-ruler' : 'qin-official' }));
  topic.relations = [
    { source: people[0].id, target: people[1].id, type: 'kin', note: '合成关系一' },
    { source: people[0].id, target: people[2].id, type: 'kin', note: '合成关系二' },
  ];
  topic.events = [];
  topic.eventIds = [];
  topic.views = [
    {
      id: 'fixture-view',
      name: '合成视图',
      from: topic.meta.range[0],
      to: topic.meta.range[1],
      brief: '仅用于自动化测试的专题视图。',
      focus: people[0].id,
      people: people.map((person) => person.id),
    },
  ];
  writeFileSync(topicPath, `${JSON.stringify(topic, null, 2)}\n`);

  for (const person of people) {
    writeFileSync(join(contentRoot, 'qin', `${person.id}.md`), formatPersonMarkdown(person));
  }
  const personFiles = people.map((person) =>
    parsePersonMarkdown(
      readFileSync(join(contentRoot, 'qin', `${person.id}.md`), 'utf8'),
      `content/qin/${person.id}.md`,
    ),
  );
  const rows = topicIndexRows(
    topic.people.map((person) => person.id),
    personFiles,
  );
  if (!rows) throw new Error('合成人物夹具索引生成失败');
  writeFileSync(join(contentRoot, 'qin.md'), formatTopicIndex('qin', topic.meta.title, rows));
  writeFileSync(join(contentRoot, 'events.md'), formatEventIndex([]));
  writeFileSync(join(contentRoot, 'collections.md'), formatCollectionIndex([]));
  writeFileSync(join(contentRoot, 'concepts.md'), formatConceptIndex([]));
  writeFileSync(join(contentRoot, 'paths.md'), formatPathIndex([]));
  writeFileSync(
    join(pipelineRoot, 'events-migration-manifest.json'),
    `${JSON.stringify(buildMigrationManifest(pipelineRoot, 'test'), null, 2)}\n`,
  );
  return root;
}
