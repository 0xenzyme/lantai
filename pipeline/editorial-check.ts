import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Accuracy, ComparePreset, HomeEditorial, YearSlice } from '../src/types';
import { loadPipeline } from './load';
import type { LintMessage, PipelineData, RegistryEvent, RegistryPerson } from './types';

const pipelineRoot = dirname(fileURLToPath(import.meta.url));

/** 三份策展配置的仓库相对路径；检查结果以它定位。 */
export const EDITORIAL_PATHS = {
  home: 'pipeline/editorial/home.json',
  presets: 'pipeline/editorial/compare-presets.json',
  slices: 'pipeline/editorial/year-slices.json',
} as const;

type Problem = Pick<LintMessage, 'level' | 'message'>;

/** 与 lint-schema.ts 相同的 JSON Schema 子集。那边不导出通用入口，策展 schema 在这里自带一份解释器。 */
interface SchemaRule {
  title?: string;
  type?: string | string[];
  $ref?: string;
  items?: SchemaRule;
  required?: string[];
  properties?: Record<string, SchemaRule>;
  additionalProperties?: boolean;
  minLength?: number;
  minItems?: number;
  maxItems?: number;
  pattern?: string;
  $defs?: Record<string, SchemaRule>;
}

function readSchema(name: string): SchemaRule {
  return JSON.parse(readFileSync(join(pipelineRoot, 'schema', name), 'utf8')) as SchemaRule;
}

const homeSchema = readSchema('home-editorial.schema.json');
const comparePresetsSchema = readSchema('compare-presets.schema.json');
const yearSlicesSchema = readSchema('year-slices.schema.json');

const TYPE_NAMES: Record<string, string> = {
  object: '对象',
  array: '数组',
  string: '字符串',
  integer: '整数',
};

/** 顶层对象的问题不带字段名前缀；其下逐级写成 `presets[0].people` 这样的位置。 */
const ROOT = '';

function typeMatches(value: unknown, type: string): boolean {
  if (type === 'object') return typeof value === 'object' && value !== null && !Array.isArray(value);
  if (type === 'array') return Array.isArray(value);
  if (type === 'integer') return typeof value === 'number' && Number.isInteger(value);
  return typeof value === type;
}

function resolveRule(rule: SchemaRule, root: SchemaRule): SchemaRule {
  if (!rule.$ref) return rule;
  const match = /^#\/\$defs\/([^/]+)$/.exec(rule.$ref);
  return (match && root.$defs?.[match[1]]) || rule;
}

function schemaProblems(value: unknown, ruleInput: SchemaRule, root: SchemaRule, at: string): string[] {
  const where = at || '顶层';
  const problems: string[] = [];
  const rule = resolveRule(ruleInput, root);
  if (rule.type) {
    const types = Array.isArray(rule.type) ? rule.type : [rule.type];
    if (!types.some((type) => typeMatches(value, type))) {
      return [`${where} 应为${types.map((type) => TYPE_NAMES[type] ?? type).join(' 或 ')}`];
    }
  }
  if (Array.isArray(value)) {
    if (rule.minItems !== undefined && value.length < rule.minItems)
      problems.push(`${where} 至少需要 ${rule.minItems} 项`);
    if (rule.maxItems !== undefined && value.length > rule.maxItems)
      problems.push(`${where} 最多只能有 ${rule.maxItems} 项`);
    if (rule.items) {
      value.forEach((item, index) => problems.push(...schemaProblems(item, rule.items!, root, `${at}[${index}]`)));
    }
    return problems;
  }
  if (typeof value === 'string') {
    if (rule.minLength !== undefined && value.length < rule.minLength) problems.push(`${where} 不能为空`);
    if (rule.pattern && !new RegExp(rule.pattern).test(value)) problems.push(`${where} 不符合格式 ${rule.pattern}`);
    return problems;
  }
  if (typeof value !== 'object' || value === null) return problems;
  const record = value as Record<string, unknown>;
  for (const required of rule.required ?? []) {
    if (record[required] === undefined) problems.push(`${where} 缺少必填字段 ${required}`);
  }
  for (const [key, child] of Object.entries(record)) {
    const childRule = rule.properties?.[key];
    if (!childRule) {
      if (resolveRule(ruleInput, root).additionalProperties === false) {
        problems.push(`${where} 的字段 ${key} 不在 ${root.title}.schema.json 中`);
      }
      continue;
    }
    problems.push(...schemaProblems(child, childRule, root, at ? `${at}.${key}` : key));
  }
  return problems;
}

function schemaMessages(value: unknown, schema: SchemaRule, path: string): LintMessage[] {
  return schemaProblems(value, schema, schema, ROOT).map((message) => ({ level: 'error', path, message }));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function yearLabel(year: number, accuracy: Accuracy = 'exact'): string {
  return `${accuracy === 'approx' ? '约 ' : ''}${year < 0 ? `前 ${-year}` : year}${accuracy === 'disputed' ? '（异说）' : ''}`;
}

/** 一列 id 引用：不重复，且都真实存在。类型不对的项交给 schema 报，这里跳过。 */
function idProblems(
  ids: readonly unknown[],
  exists: (id: string) => boolean,
  describe: { duplicate: (id: string) => string; missing: (id: string) => string },
): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (typeof id !== 'string') continue;
    if (seen.has(id)) problems.push(describe.duplicate(id));
    seen.add(id);
    if (!exists(id)) problems.push(describe.missing(id));
  }
  return problems;
}

/**
 * 共同在世区间能算就算：最晚的生年晚于最早的卒年，就一定没有交集，缺项也挡不住这个结论；
 * 其余缺项只提醒，不下结论。口径与对比台的「全体共同在世区间」一致。
 */
function overlapProblems(label: string, people: readonly RegistryPerson[]): Problem[] {
  // 提示给编辑看：用本名加编号，不用「卫大将军」这类轴上称谓。
  const name = (person: RegistryPerson): string => `${person.name}（${person.id}）`;
  const latestBirth = people.reduce<RegistryPerson | undefined>(
    (last, person) => (person.birth !== undefined && (!last || last.birth! < person.birth) ? person : last),
    undefined,
  );
  const earliestDeath = people.reduce<RegistryPerson | undefined>(
    (first, person) => (person.death !== undefined && (!first || first.death! > person.death) ? person : first),
    undefined,
  );
  if (
    latestBirth?.birth !== undefined &&
    earliestDeath?.death !== undefined &&
    latestBirth.birth > earliestDeath.death
  ) {
    return [
      {
        level: 'error',
        message: `${label}：人物没有共同在世区间。${name(latestBirth)} 生于 ${yearLabel(latestBirth.birth, latestBirth.birthAccuracy)}，晚于 ${name(earliestDeath)} 的卒年 ${yearLabel(earliestDeath.death, earliestDeath.deathAccuracy)}`,
      },
    ];
  }
  const missing = people
    .filter((person) => person.birth === undefined || person.death === undefined)
    .map((person) => `${name(person)} ${person.birth === undefined ? '生年' : '卒年'}未详`);
  return missing.length
    ? [{ level: 'warning', message: `${label}：生卒记载不全（${missing.join('、')}），无法确认有共同在世区间` }]
    : [];
}

/** 与「那一年」页面同口径：当年开始的，或跨年持续到这一年的。 */
function eventHitsYear(event: RegistryEvent, year: number): boolean {
  return event.year === year || (event.endYear !== undefined && event.year < year && year <= event.endYear);
}

function checkHome(data: PipelineData): LintMessage[] {
  const home: Partial<HomeEditorial> = isRecord(data.homeEditorial) ? data.homeEditorial : {};
  const messages = schemaMessages(data.homeEditorial, homeSchema, EDITORIAL_PATHS.home);
  const dynastyIds = new Set(data.dynasties.map((item) => item.id));
  const publishedPaths = data.paths ?? new Map();
  const fields: Array<[keyof HomeEditorial, string, (id: string) => boolean, string]> = [
    ['dynasties', '推荐朝代', (id) => dynastyIds.has(id), '推荐朝代不存在'],
    ['collections', '推荐群像', (id) => data.collections.has(id), '推荐群像不存在或未发布'],
    ['events', '推荐纪事', (id) => data.events.has(id), '推荐纪事不存在或未发布'],
    ['paths', '首页导读', (id) => publishedPaths.has(id), '首页导读不存在或未发布'],
  ];
  for (const [field, label, exists, missing] of fields) {
    const ids = home[field];
    if (!Array.isArray(ids)) continue;
    for (const message of idProblems(ids, exists, {
      duplicate: (id) => `${label}重复引用 ${id}`,
      missing: (id) => `${missing} ${id}`,
    })) {
      messages.push({ level: 'error', path: EDITORIAL_PATHS.home, message });
    }
  }
  return messages;
}

function checkPresets(data: PipelineData): LintMessage[] {
  const path = EDITORIAL_PATHS.presets;
  if (data.comparePresets === undefined) return [{ level: 'error', path, message: '策展清单文件不存在' }];
  const presets = data.comparePresets;
  const messages = schemaMessages({ presets }, comparePresetsSchema, path);
  const presetIds = new Set<string>();
  /** 人物组合（不计顺序）→ 首次出现的预设，防止两张卡片通向同一场对比。 */
  const peopleSets = new Map<string, string>();
  presets.forEach((raw, index) => {
    if (!isRecord(raw)) return;
    const preset = raw as unknown as Partial<ComparePreset>;
    const id = typeof preset.id === 'string' && preset.id ? preset.id : `#${index + 1}`;
    const label = `对比预设 ${id}`;
    if (!id.startsWith('#')) {
      if (presetIds.has(id)) messages.push({ level: 'error', path, message: `${label} 的 id 重复` });
      presetIds.add(id);
    }
    const people = Array.isArray(preset.people) ? preset.people : [];
    for (const message of idProblems(people, (personId) => data.people.has(personId), {
      duplicate: (personId) => `${label} 的人物重复 ${personId}`,
      missing: (personId) => `${label} 引用的人物不存在 ${personId}`,
    })) {
      messages.push({ level: 'error', path, message });
    }
    const personIds = people.filter((personId): personId is string => typeof personId === 'string');
    const signature = [...new Set(personIds)].sort().join('\u0000');
    if (personIds.length > 0) {
      const previous = peopleSets.get(signature);
      if (previous) messages.push({ level: 'error', path, message: `${label} 与对比预设 ${previous} 的人物完全相同` });
      else peopleSets.set(signature, id);
    }
    const records = personIds.flatMap((personId) => {
      const person = data.people.get(personId);
      return person ? [person] : [];
    });
    if (records.length < 2) return;
    for (const problem of overlapProblems(label, records)) messages.push({ ...problem, path });
  });
  return messages;
}

function checkSlices(data: PipelineData): LintMessage[] {
  const path = EDITORIAL_PATHS.slices;
  if (data.yearSlices === undefined) return [{ level: 'error', path, message: '策展清单文件不存在' }];
  const slices = data.yearSlices;
  const messages = schemaMessages({ slices }, yearSlicesSchema, path);
  const events = [...data.events.values()];
  const seenYears = new Set<number>();
  for (const raw of slices) {
    if (!isRecord(raw)) continue;
    const { year } = raw as unknown as Partial<YearSlice>;
    if (typeof year !== 'number' || !Number.isInteger(year)) continue;
    const label = `年份切片 ${yearLabel(year)}`;
    if (year === 0) {
      messages.push({ level: 'error', path, message: `${label}：不存在公元 0 年` });
      continue;
    }
    if (seenYears.has(year)) messages.push({ level: 'error', path, message: `${label} 重复出现` });
    seenYears.add(year);
    if (!events.some((event) => eventHitsYear(event, year))) {
      messages.push({ level: 'error', path, message: `${label}：这一年没有任何已收录事件` });
    }
  }
  return messages;
}

/**
 * 策展一致性（内容规划 v2 · Q6）：首页、对比预设与「那一年」切片是数据不是代码，
 * 这里核对三份配置符合各自 schema，引用的实体真实存在且不重复，
 * 预设人物有共同在世区间，切片年份命中库内事件。
 */
export function checkEditorial(data: PipelineData): LintMessage[] {
  return [...checkHome(data), ...checkPresets(data), ...checkSlices(data)];
}

function main(): void {
  const messages = checkEditorial(loadPipeline(pipelineRoot));
  for (const item of messages) console.log(`${item.level} ${item.path}: ${item.message}`);
  if (messages.some((item) => item.level === 'error')) process.exit(1);
  console.log(`策展一致性检查通过：${messages.length} 条提醒`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
