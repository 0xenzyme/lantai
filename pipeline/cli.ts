import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  compileAll,
  compileCollectionDetails,
  compileCollectionSummaries,
  compileConceptDetails,
  compileEraDetails,
  compileEraSummaries,
  compileEventDetails,
  compilePathDetails,
  compilePeopleSearch,
  compilePlaceDetails,
  toPrettyJson,
} from './compile';
import { checkLegacyEventManifest } from './event-migration';
import { EventMarkdownError } from './event-md';
import { CollectionMarkdownError } from './collection-md';
import { ConceptMarkdownError } from './concept-md';
import { checkEditorial } from './editorial-check';
import { PathMarkdownError } from './path-md';
import { lintPipeline, summarizeRoster } from './lint';
import { lintTimelineEventSchema, lintTimelinePeopleSchema } from './lint-schema';
import { loadPipeline } from './load';
import { PersonMarkdownError } from './person-md';
import type { LintMessage, PipelineData } from './types';

const pipelineRoot = dirname(fileURLToPath(new URL(import.meta.url)));
const outDir = join(pipelineRoot, '..', 'public', 'data');
const checkOnly = process.argv.includes('--check');

/** 已登记但没进任何专题的人：lint 只逐条告警，这里汇总成一份可复制的清单 */
function reportOrphans(lints: LintMessage[]): void {
  const ids = lints
    .filter((item) => item.message.includes('未被任何专题收录'))
    .map(
      (item) =>
        item.path
          .split('/')
          .pop()
          ?.replace(/\.(json|md)$/, '') ?? item.path,
    );
  if (ids.length === 0) return;
  console.warn(`已登记但未被任何专题收录（${ids.length} 人）：${ids.join(' ')}`);
}

function reportAndExit(errors: string[], warnings: string[]): void {
  for (const warning of warnings) console.warn(warning);
  if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
}

/** 顶层运行时 JSON 由浏览器直接加载，压缩空白以控制首包与按需包体积；个体详情仍保留缩进便于审阅。 */
function toOutputJson(name: string, value: unknown): string {
  return name.includes('/') ? toPrettyJson(value) : `${JSON.stringify(value)}\n`;
}

function main(): void {
  const migrationProblems = checkLegacyEventManifest(pipelineRoot);
  if (migrationProblems.length > 0) {
    reportAndExit(
      migrationProblems.map((problem) => `error pipeline/events-migration-manifest.json: ${problem}`),
      [],
    );
  }
  let data: PipelineData;
  try {
    data = loadPipeline(pipelineRoot);
  } catch (error) {
    if (
      error instanceof PersonMarkdownError ||
      error instanceof EventMarkdownError ||
      error instanceof CollectionMarkdownError ||
      error instanceof ConceptMarkdownError ||
      error instanceof PathMarkdownError
    ) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
  // 策展一致性先于编译：坏引用会被原样带进 index.json，先在源头报清楚再往下走。
  const editorial = checkEditorial(data);
  reportAndExit(
    editorial.filter((item) => item.level === 'error').map((item) => `error ${item.path}: ${item.message}`),
    editorial.filter((item) => item.level === 'warning').map((item) => `warning ${item.path}: ${item.message}`),
  );
  const {
    catalog,
    topics,
    events,
    lines,
    timelinePeople,
    timelineEvents,
    personDetails,
    reignTitles,
    relationsGraph,
    places,
    works,
    concepts,
    paths,
  } = compileAll(data);
  const lints = lintPipeline(data, topics, catalog);
  const roster = summarizeRoster(data);
  console.log(
    `收录进度：简表 ${roster.brief} 人，详表 ${roster.full} 人，候选待核 ${roster.pending} 人，不收 ${roster.rejected} 人，事件 ${events.length} 条`,
  );
  const errors = lints.filter((item) => item.level === 'error').map((item) => `error ${item.path}: ${item.message}`);
  errors.push(
    ...lintTimelinePeopleSchema(
      { contractVersion: catalog.contractVersion, people: timelinePeople },
      'public/data/timeline-people.json',
    )
      .filter((item) => item.level === 'error')
      .map((item) => `error ${item.path}: ${item.message}`),
    ...lintTimelineEventSchema(
      { contractVersion: catalog.contractVersion, events: timelineEvents },
      'public/data/timeline-events.json',
    )
      .filter((item) => item.level === 'error')
      .map((item) => `error ${item.path}: ${item.message}`),
  );
  const warnings = lints
    .filter((item) => item.level === 'warning')
    .map((item) => `warning ${item.path}: ${item.message}`);
  reportOrphans(lints);

  const biographies = new Map(personDetails.map((detail) => [detail.id, detail]));
  const files: Array<[string, unknown]> = [
    ['index.json', catalog],
    ['people.json', compilePeopleSearch({ people: biographies }, topics)],
    ['timeline-people.json', { contractVersion: catalog.contractVersion, people: timelinePeople }],
    [
      'timeline-activities.json',
      {
        contractVersion: catalog.contractVersion,
        people: Object.fromEntries(
          topics.flatMap((topic) =>
            topic.people.flatMap((person) =>
              person.activityPoints?.length ? [[person.id, person.activityPoints] as const] : [],
            ),
          ),
        ),
      },
    ],
    ['timeline-events.json', { contractVersion: catalog.contractVersion, events: timelineEvents }],
    ['collections.json', compileCollectionSummaries(data)],
    ['eras.json', compileEraSummaries(data, topics, events)],
    ['reign-titles.json', reignTitles],
    ['relations-graph.json', relationsGraph],
    ['places.json', places],
    ['works.json', works],
    ['concepts.json', concepts],
    ['paths.json', paths],
    ...lines.map((line) => [`${line.id}.json`, line] as [string, unknown]),
    ...topics.map((topic) => [`${topic.meta.id}.json`, topic] as [string, unknown]),
    ...[...biographies.values()].map((detail) => [`people/${detail.id}.json`, detail] as [string, unknown]),
    ...compileEventDetails(data, events).map((detail) => [`events/${detail.id}.json`, detail] as [string, unknown]),
    ...compileCollectionDetails(data, events, biographies).map(
      (detail) => [`collections/${detail.id}.json`, detail] as [string, unknown],
    ),
    ...compileEraDetails(data, topics, events).map((detail) => [`eras/${detail.id}.json`, detail] as [string, unknown]),
    ...compilePlaceDetails(data, events).map((detail) => [`places/${detail.id}.json`, detail] as [string, unknown]),
    ...compileConceptDetails(data, events).map((detail) => [`concepts/${detail.id}.json`, detail] as [string, unknown]),
    ...compilePathDetails(data).map((detail) => [`paths/${detail.id}.json`, detail] as [string, unknown]),
  ];

  if (checkOnly) {
    const mismatches: string[] = [];
    const expectedNames = new Set(files.map(([name]) => name));
    for (const [name, value] of files) {
      const expected = toOutputJson(name, value);
      let actual = '';
      try {
        actual = readFileSync(join(outDir, name), 'utf8');
      } catch {
        mismatches.push(`public/data/${name} 不存在`);
        continue;
      }
      if (actual !== expected) mismatches.push(`public/data/${name} 与管线输出不一致`);
    }
    if (existsSync(outDir)) {
      const visit = (directory: string, prefix: string): void => {
        for (const entry of readdirSync(directory, { withFileTypes: true })) {
          const name = `${prefix}${entry.name}`;
          if (entry.isDirectory()) visit(join(directory, entry.name), `${name}/`);
          else if (!expectedNames.has(name)) mismatches.push(`public/data/${name} 是多余的 stale 产物`);
        }
      };
      visit(outDir, '');
    }
    reportAndExit([...errors, ...mismatches], warnings);
    console.log(`content check passed：${topics.length} 个专题`);
    return;
  }

  reportAndExit(errors, warnings);
  const outputParent = dirname(outDir);
  mkdirSync(outputParent, { recursive: true });
  const tempDir = mkdtempSync(join(outputParent, '.data-tmp-'));
  try {
    for (const [name, value] of files) {
      const target = join(tempDir, name);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, toOutputJson(name, value), 'utf8');
    }
  } catch (error) {
    rmSync(tempDir, { recursive: true, force: true });
    throw error;
  }
  const backupDir = `${outDir}.previous`;
  if (existsSync(backupDir)) rmSync(backupDir, { recursive: true, force: true });
  if (existsSync(outDir)) renameSync(outDir, backupDir);
  try {
    renameSync(tempDir, outDir);
  } catch (error) {
    if (existsSync(backupDir) && !existsSync(outDir)) renameSync(backupDir, outDir);
    if (existsSync(tempDir)) rmSync(tempDir, { recursive: true, force: true });
    throw error;
  }
  if (existsSync(backupDir)) rmSync(backupDir, { recursive: true, force: true });
  console.log(`wrote ${files.length} files to public/data`);
}

main();
