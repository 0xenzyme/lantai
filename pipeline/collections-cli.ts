import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  COLLECTION_DIR,
  COLLECTION_ID_PATTERN,
  COLLECTION_INDEX_NAME,
  COLLECTION_TEMPLATE,
  coerceCollectionMarkdown,
  collectionIndexRows,
  formatCollectionIndex,
  formatCollectionMarkdown,
  parseCollectionMarkdown,
  publishedCollectionMarkdown,
  readCollectionMarkdown,
} from './collection-md';
import {
  analyzeCollectionViewGates,
  COLLECTION_VIEW_GATE_CODES,
  COLLECTION_VIEW_GATE_LABELS,
  COLLECTION_VIEW_GATES_STRICT,
  COLLECTION_VIEW_GATE_THRESHOLDS,
  collectionViewGateLevel,
  collectionViewGateMessages,
  lintCollections,
  p1g1Scope,
  summarizeCollectionViewGates,
  type CollectionP1G1Scope,
  type CollectionViewAudit,
  type CollectionViewGateSummary,
} from './lint';
import { loadPipeline } from './load';
import type { LintMessage, PipelineData, RegistryPerson } from './types';

const pipelineRoot = dirname(fileURLToPath(import.meta.url));
const contentRoot = join(pipelineRoot, '..', 'content');
const collectionDir = join(contentRoot, COLLECTION_DIR);

function usage(): void {
  console.error(
    [
      '用法：',
      '  npm run collections:check',
      '  npm run collections:format',
      '  npm run collections:new -- <id>',
      '  npm run collections:gaps                                 全站已发布群像的视图缺口清单，同 --audit',
      '  npm run collections:gaps -- --audit [--json] [--id <id>[,<id>...]]',
      '  npm run collections:gaps -- <姓名或id>... 或 --file <路径>   候选人物缺口自检',
    ].join('\n'),
  );
  process.exit(1);
}

function report(messages: LintMessage[]): void {
  for (const message of messages.filter((item) => item.level === 'warning')) {
    console.warn(`warning ${message.path}: ${message.message}`);
  }
  const errors = messages.filter((item) => item.level === 'error');
  if (errors.length > 0) {
    console.error(errors.map((item) => `error ${item.path}: ${item.message}`).join('\n'));
    process.exit(1);
  }
}

function tagSummaryText(tags: CollectionViewGateSummary['tags']): string {
  return `词表外词条 ${tags.unknownTerms} 个（出现 ${tags.unknownUses} 次、涉及 ${tags.withUnknown} 组、一次性 ${tags.unknownSingles} 个）`;
}

/** 标签门禁要有词表才查得动；正式仓库缺文件是硬伤，不能在警告态下静默跳过。 */
function requireCollectionTags(data: PipelineData): void {
  if (data.collectionTags) return;
  console.error('error pipeline/vocab/collection-tags.json: 受控标签词表缺失，标签门禁无法执行');
  process.exit(1);
}

/** 视图门禁按 COLLECTION_VIEW_GATES_STRICT 报 warning 或 error；错误态下硬门禁 error 导致非零退出，软告警保留 warning。 */
function reportCollectionViewGates(audit: CollectionViewAudit[]): void {
  const summary = summarizeCollectionViewGates(audit);
  if (summary.problems === 0) {
    console.log(`视图门禁：${summary.total} 组已发布群像全部通过`);
    return;
  }
  const messages = collectionViewGateMessages(audit);
  const errors = messages.filter((message) => message.level === 'error');
  const warnings = messages.filter((message) => message.level === 'warning');
  if (errors.length > 0) {
    console.error(errors.map((message) => `error ${message.path}: ${message.message}`).join('\n'));
  }
  for (const message of warnings) {
    console.warn(`warning ${message.path}: ${message.message}`);
  }
  console.log(
    `视图门禁（${COLLECTION_VIEW_GATES_STRICT ? '错误态' : '警告态'}）：${summary.flagged}/${summary.total} 组有待治项，共 ${summary.problems} 项（error ${errors.length}，warning ${warnings.length}）`,
  );
  for (const code of COLLECTION_VIEW_GATE_CODES) {
    if (summary.byCode[code] > 0) {
      const level = collectionViewGateLevel(COLLECTION_VIEW_GATES_STRICT, code);
      console.log(`  [${level}] ${COLLECTION_VIEW_GATE_LABELS[code]}：${summary.byCode[code]} 组`);
    }
  }
  console.log(`  标签：${tagSummaryText(summary.tags)}`);
  if (errors.length > 0) {
    console.error(
      `视图门禁处于错误态，${errors.length} 项硬门禁未通过；逐组清单见 npm run collections:gaps -- --audit`,
    );
    process.exit(1);
  }
  console.log('  硬门禁全部通过（其余为软告警，不影响退出码）；逐组清单见 npm run collections:gaps -- --audit');
}

function commandCheck(): void {
  const files = readCollectionMarkdown(contentRoot);
  report(files.flatMap((file) => file.messages));
  const data = loadPipeline(pipelineRoot);
  report(lintCollections(data));
  requireCollectionTags(data);
  reportCollectionViewGates(analyzeCollectionViewGates(data));
  console.log(`collections check passed：模板 1，索引 1，已发布 ${publishedCollectionMarkdown(files).length} 个`);
}

interface GapReport {
  total: number;
  matched: Array<{ query: string; matches: Array<Pick<RegistryPerson, 'id' | 'name' | 'display'>> }>;
  missing: string[];
}

export function checkCollectionGaps(data: PipelineData, queries: string[]): GapReport {
  const terms = new Set(queries.flatMap((query) => query.split(/[\s,，、]+/)).filter(Boolean));
  const report: GapReport = { total: terms.size, matched: [], missing: [] };
  const people = [...data.people.values()];
  for (const query of terms) {
    const exact = data.people.get(query);
    let matches = exact ? [exact] : people.filter((person) => person.name === query || person.display === query);
    if (!matches.length) matches = people.filter((person) => person.aliases?.includes(query));
    if (matches.length) {
      report.matched.push({ query, matches: matches.map(({ id, name, display }) => ({ id, name, display })) });
    } else {
      report.missing.push(query);
    }
  }
  return report;
}

/** collections:gaps 的参数。清单模式与候选人物自检互斥。 */
export interface GapOptions {
  /** 全站（或 --id 选定）已发布群像的视图缺口清单 */
  audit: boolean;
  /** 清单模式输出 JSON */
  json: boolean;
  /** 只看这些群像；空数组表示全部已发布群像 */
  ids: string[];
  /** 候选人物缺口自检的检索词 */
  queries: string[];
}

/** 返回错误文案表示参数不合法。无参数等同于 --audit。 */
export function parseGapOptions(args: string[]): GapOptions | string {
  const options: GapOptions = { audit: false, json: false, ids: [], queries: [] };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--audit') options.audit = true;
    else if (arg === '--json') options.json = true;
    else if (arg === '--id' || arg === '--file') {
      const value = args[++i];
      if (!value || value.startsWith('--')) return `${arg} 后面要跟${arg === '--id' ? '群像 id' : '文件路径'}`;
      if (arg === '--id') options.ids.push(...value.split(/[\s,，、]+/).filter(Boolean));
      else options.queries.push(readFileSync(value, 'utf8').replace(/#.*$/gm, ''));
    } else if (arg.startsWith('--')) return `未知参数 ${arg}`;
    else options.queries.push(arg);
  }
  // --json 与 --id 只对清单有意义，带了就进清单模式。
  options.audit ||= args.length === 0 || options.json || options.ids.length > 0;
  if (options.audit && options.queries.length > 0) {
    return '清单模式（--audit、--json、--id）不接受姓名或 --file；候选人物缺口自检请去掉这几个参数';
  }
  return options;
}

/** collections:gaps 清单模式的结构化输出：--json 原样输出，可读模式由 formatGapReport 排版。 */
export interface CollectionGapReport {
  schema: 'collections-gaps/1';
  total: number;
  summary: CollectionViewGateSummary;
  /** 非世家大题治理 P1-G1 的派发范围 */
  p1g1: CollectionP1G1Scope;
  collections: CollectionViewAudit[];
}

export function collectionGapReport(data: PipelineData, ids: readonly string[] = []): CollectionGapReport {
  const unknown = ids.filter((id) => !data.collections.has(id));
  if (unknown.length > 0) throw new Error(`群像不存在或未发布：${unknown.join('、')}`);
  const audit = analyzeCollectionViewGates(data);
  const collections = ids.length > 0 ? audit.filter((entry) => ids.includes(entry.id)) : audit;
  return {
    schema: 'collections-gaps/1',
    total: collections.length,
    summary: summarizeCollectionViewGates(collections),
    p1g1: p1g1Scope(collections),
    collections,
  };
}

function percent(numerator: number, denominator: number): string {
  return denominator === 0 ? '—' : `${((numerator / denominator) * 100).toFixed(1)}%`;
}

function yearText(year: number): string {
  return year < 0 ? `前${-year}年` : `${year}年`;
}

/** 逐项排成几行，每行不超过 width 个字符。 */
function wrapItems(items: string[], indent: string, width = 100): string[] {
  const lines: string[] = [];
  let line = '';
  for (const item of items) {
    const piece = line ? `、${item}` : item;
    if (line && [...line].length + [...piece].length > width) {
      lines.push(`${indent}${line}`);
      line = item;
    } else line += piece;
  }
  if (line) lines.push(`${indent}${line}`);
  return lines;
}

function formatCollectionGap(entry: CollectionViewAudit): string[] {
  const { relations, works, groups, events } = entry;
  const lines = [
    `[${entry.id}] ${entry.name}｜${entry.memberCount} 人${entry.relatedCount > 0 ? `，关联 ${entry.relatedCount} 人` : ''}｜${
      entry.family ? '世家' : '非世家'
    }`,
    `  关系：已核验 ${relations.verified} 条，已引用 ${relations.cited} 条｜作品：${works.authors}/${entry.memberCount} 人有作品，共 ${
      works.total
    } 件｜分组：${groups.defined > 0 ? `${groups.defined} 组，${groups.grouped}/${entry.memberCount} 人归组` : '未设'}｜代表人物 ${
      entry.featured
    } 名｜探索路径 ${entry.paths} 条｜纪事：已挂 ${events.attached} 条，未挂接 ${events.unattached.length} 条`,
  ];
  if (entry.problems.length > 0) {
    // 词表外的标签直接列出来，P1-H1 清洗时不必再翻文件。
    const labels = [
      ...new Set(
        entry.problems.map((problem) =>
          problem.code === 'TAG_UNKNOWN'
            ? `${COLLECTION_VIEW_GATE_LABELS.TAG_UNKNOWN}（${entry.tags.unknown.join('、')}）`
            : COLLECTION_VIEW_GATE_LABELS[problem.code],
        ),
      ),
    ];
    lines.push(`  待治：${labels.join('、')}`);
  }
  if (relations.missing.length > 0) {
    lines.push(`  成员与关联人物之间已核验、群像尚未引用的关系 ${relations.missing.length} 条：`);
    lines.push(
      ...wrapItems(
        relations.missing.map((edge) => `${edge.source}→${edge.target}/${edge.type}`),
        '    ',
      ),
    );
  }
  if (events.unattached.length > 0) {
    lines.push(`  成员已参与、群像尚未挂接的已发布纪事 ${events.unattached.length} 条：`);
    for (const event of events.unattached) {
      lines.push(`    ${yearText(event.year)} ${event.name}（${event.id}）：${event.personIds.join('、')}`);
    }
  }
  if (lines.length === 2) lines.push('  无缺口');
  return lines;
}

export function formatGapReport(report: CollectionGapReport): string {
  const { summary, p1g1 } = report;
  const lines = [
    `群像缺口清单：已发布 ${summary.total} 组（非世家 ${summary.total - summary.family}、世家 ${summary.family}），${
      summary.flagged
    } 组有待治项，共 ${summary.problems} 项`,
    `关系引用完备率 ${percent(summary.relations.cited, summary.relations.verified)}：成员与关联人物之间已核验 ${summary.relations.verified} 条，已引用 ${summary.relations.cited} 条，未引用 ${summary.relations.missing} 条`,
    '待治项：',
    ...COLLECTION_VIEW_GATE_CODES.filter((code) => summary.byCode[code] > 0).map(
      (code) => `  ${COLLECTION_VIEW_GATE_LABELS[code]}：${summary.byCode[code]} 组`,
    ),
    '规划指标对照：',
    `  memberGroups：≥ ${COLLECTION_VIEW_GATE_THRESHOLDS.groupMinMembers} 人未分组 ${
      summary.largeUngrouped.nonFamily + summary.largeUngrouped.family
    } 组（非世家 ${summary.largeUngrouped.nonFamily}、世家 ${summary.largeUngrouped.family}）；世家未设分组 ${
      summary.familyGroups.withoutGroups
    } 组、设了分组但有成员未归组 ${summary.familyGroups.partial} 组`,
    `  works：已声明 ${summary.works.declared} 组，其中作者不足一半 ${summary.works.belowHalf} 组、仅 1 人有作品 ${summary.works.singleAuthor} 组、仅 1 件作品 ${summary.works.singleWork} 组；达标而漏开 ${summary.byCode.WORKS_VIEW_MISSING} 组`,
    `  route：已声明 ${summary.route.declared} 组，节点坐标齐全 ${summary.route.plottable} 组，缺坐标节点 ${summary.route.missingSteps} 个`,
    `  featuredMembers 为空 ${summary.featuredEmpty} 组；path ${summary.withPath}/${summary.total} 组；events 已声明 ${summary.events.declared} 组，其中仅 1 条纪事 ${summary.events.single} 组；成员已参与而未挂接的纪事涉及 ${summary.events.withUnattached} 组`,
    `  tags：缺 tags ${summary.byCode.TAGS_MISSING} 组、世家缺郡望地域标签 ${summary.byCode.FAMILY_REGION_MISSING} 组、${tagSummaryText(summary.tags)}`,
    `P1-G1 非世家集合 ${p1g1.ids.length} 组：≥ ${COLLECTION_VIEW_GATE_THRESHOLDS.groupMinMembers} 人 ${p1g1.large.length} 组、图内 ≥ ${COLLECTION_VIEW_GATE_THRESHOLDS.relationsGraphEdges} 条边而未开 relations 视图 ${p1g1.relationsViewMissing.length} 组、已声明且 ≥ ${COLLECTION_VIEW_GATE_THRESHOLDS.relationsGraphEdges} 条边 ${p1g1.relationsDeclared.length} 组`,
    `  ${p1g1.ids.join(' ') || '无'}`,
    '',
    '逐组清单：',
  ];
  for (const entry of report.collections) lines.push(...formatCollectionGap(entry));
  return lines.join('\n');
}

function commandGaps(args: string[]): void {
  const options = parseGapOptions(args);
  if (typeof options === 'string') {
    console.error(options);
    return usage();
  }
  const data = loadPipeline(pipelineRoot);
  if (options.audit) {
    requireCollectionTags(data);
    let report: CollectionGapReport;
    try {
      report = collectionGapReport(data, options.ids);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
    if (options.json) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    else console.log(formatGapReport(report));
    return;
  }
  const { total, matched, missing } = checkCollectionGaps(data, options.queries);
  if (!total) return usage();
  console.log(`群像缺口检查：命中 ${matched.length}/${total}，缺 ${missing.length} 人`);
  for (const { query, matches } of matched) {
    const ids = matches.map(({ id }) => id).join(', ');
    console.log(`${query}：${matches.length > 1 ? `[歧义: ${ids}]` : ids}`);
  }
  console.log(`缺口名单：${missing.join('、') || '无'}`);
}

function rewriteIndex(): boolean {
  const files = readdirSync(collectionDir)
    .filter((name) => name.endsWith('.md') && !name.startsWith('_'))
    .sort()
    .map((name) =>
      parseCollectionMarkdown(readFileSync(join(collectionDir, name), 'utf8'), `content/${COLLECTION_DIR}/${name}`),
    );
  const rows = collectionIndexRows(files);
  if (!rows) return false;
  const next = formatCollectionIndex(rows);
  const indexFull = join(contentRoot, COLLECTION_INDEX_NAME);
  if (existsSync(indexFull) && readFileSync(indexFull, 'utf8').replace(/\r\n/g, '\n') === next) return false;
  writeFileSync(indexFull, next);
  console.log(`已整理 content/${COLLECTION_INDEX_NAME}`);
  return true;
}

function commandFormat(): void {
  if (!existsSync(collectionDir)) {
    console.error('没有 content/collections/，先运行 collections:new');
    process.exit(1);
  }
  const plans = readdirSync(collectionDir)
    .filter((name) => name.endsWith('.md') && !name.startsWith('_'))
    .sort()
    .map((name) => {
      const full = join(collectionDir, name);
      const original = readFileSync(full, 'utf8').replace(/\r\n/g, '\n');
      const result = coerceCollectionMarkdown(original);
      if (result.error || !result.formatted) {
        console.error(`content/${COLLECTION_DIR}/${name}: ${result.error ?? '无法整理'}`);
        process.exit(1);
      }
      return { full, original, formatted: result.formatted, name };
    });
  let changed = 0;
  for (const plan of plans) {
    if (plan.original === plan.formatted) continue;
    writeFileSync(plan.full, plan.formatted);
    changed += 1;
    console.log(`已整理 content/${COLLECTION_DIR}/${plan.name}`);
  }
  if (rewriteIndex()) changed += 1;
  console.log(changed === 0 ? 'Collection Markdown 已是规定格式' : `整理了 ${changed} 个文件`);
}

function commandNew(id: string | undefined): void {
  if (!id || !COLLECTION_ID_PATTERN.test(id)) {
    console.error('id 必须是小写 kebab-case');
    process.exit(1);
  }
  const target = join(collectionDir, `${id}.md`);
  if (existsSync(target)) {
    console.error(`Collection ${id} 已存在，不新建`);
    process.exit(1);
  }
  mkdirSync(collectionDir, { recursive: true });
  writeFileSync(
    target,
    formatCollectionMarkdown({
      ...COLLECTION_TEMPLATE,
      id,
      members: COLLECTION_TEMPLATE.members.map((member) => ({ ...member })),
      sources: COLLECTION_TEMPLATE.sources.map((source) => ({ ...source })),
    }),
  );
  if (!existsSync(join(contentRoot, COLLECTION_INDEX_NAME))) {
    writeFileSync(join(contentRoot, COLLECTION_INDEX_NAME), formatCollectionIndex([]));
  }
  console.log(`已写 content/${COLLECTION_DIR}/${id}.md`);
  console.log('这是 draft 骨架。核实策展说明、成员和出处后才能改为 published。');
}

export function runCollectionsCommand(argv: string[]): void {
  const command = argv[0];
  if (command === 'check') commandCheck();
  else if (command === 'gaps') commandGaps(argv.slice(1));
  else if (command === 'format') commandFormat();
  else if (command === 'new') commandNew(argv[1]);
  else usage();
}
