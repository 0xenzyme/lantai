import { dynastyTopics, eraPersonIds } from './era-people';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { bioLinkProblems, memberGroupReferenceProblems } from '../src/contract';
import {
  FAMILY_COLLECTION_TAG,
  type Catalog,
  type CollectionTagVocabulary,
  type CollectionView,
  type PlaceRecord,
  type Topic,
} from '../src/types';
import { dynastyHits } from './compile';
import type {
  CandidateEntry,
  CrossTopicKin,
  DynastyTerm,
  LintMessage,
  PipelineData,
  RegistryCollection,
  RegistryEvent,
  RegistryPerson,
  SourceRef,
  TopicDraft,
} from './types';
import {
  lintCandidatesSchema,
  lintCatalogSchema,
  lintConceptSchema,
  lintEventSchema,
  lintCollectionSchema,
  lintDynastyProfileSchema,
  lintHomeEditorialSchema,
  lintPathSchema,
  lintPersonSchema,
  lintPlaceSchema,
  lintReignTitleSchema,
  lintTopicSchema,
} from './lint-schema';

const pipelineRoot = dirname(fileURLToPath(new URL(import.meta.url)));

// 人物 polity 是叙事归属，事件 side / belligerents / polity 是事件时点政权。
// 兼容对是跨实体校验的规则数据，集中放在 vocab 文件，避免在代码里形成第二套 polity 口径。
interface PolityCompatFile {
  version: number;
  pairs: Array<{ a: string; b: string; reason: string }>;
}

const polityCompatPath = join(pipelineRoot, 'vocab', 'polity-compat.json');
const polityCompatFile = JSON.parse(readFileSync(polityCompatPath, 'utf8')) as PolityCompatFile;
if (polityCompatFile.version !== 1 || !Array.isArray(polityCompatFile.pairs)) {
  throw new Error('pipeline/vocab/polity-compat.json 必须是 version 1，并包含 pairs 数组');
}
const POLITY_COMPAT: Array<[string, string]> = polityCompatFile.pairs.map((pair) => {
  if (
    !pair ||
    typeof pair.a !== 'string' ||
    typeof pair.b !== 'string' ||
    typeof pair.reason !== 'string' ||
    !pair.reason.trim()
  ) {
    throw new Error('pipeline/vocab/polity-compat.json 的每个 pair 必须有 a、b 和非空 reason');
  }
  return [pair.a, pair.b];
});

const polityCompatSets: Map<string, Set<string>> = (() => {
  const map = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (!map.has(a)) map.set(a, new Set());
    if (!map.has(b)) map.set(b, new Set());
    map.get(a)!.add(a);
    map.get(a)!.add(b);
    map.get(b)!.add(b);
    map.get(b)!.add(a);
  };
  for (const [a, b] of POLITY_COMPAT) link(a, b);
  return map;
})();

function politiesCompatible(a: string[] | undefined, b: string[] | undefined): boolean {
  const listA = a ?? [];
  const listB = b ?? [];
  for (const x of listA) {
    if (listB.includes(x)) return true;
    const set = polityCompatSets.get(x);
    if (set) for (const y of listB) if (set.has(y)) return true;
  }
  return false;
}

function vocabSet(items: { id: string }[]): Set<string> {
  return new Set(items.map((item) => item.id));
}

const CANDIDATE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CANDIDATE_KEYS = new Set(['id', 'name', 'display', 'seat', 'status', 'anchor', 'reason', 'sources']);
export const TOPIC_OVERLAY_KEYS = new Set(['id', 'lane', 'display', 'title', 'bio', 'tags', 'order']);
export const LEGACY_REGISTRY_PEOPLE_ALLOWLIST = new Set(['kuai-zhong']);

export function profileOf(person: RegistryPerson): 'brief' | 'full' {
  if (person.profile) return person.profile;
  return person.bio?.trim() ? 'full' : 'brief';
}

const LOCAL_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ACCURACIES = new Set(['exact', 'approx', 'disputed', 'unknown']);

function lintSources(sources: SourceRef[] | undefined, path: string, tag: string): LintMessage[] {
  const messages: LintMessage[] = [];
  if (!Array.isArray(sources) || sources.length === 0) {
    return [{ level: 'error', path, message: `${tag} 至少需要一条 sources` }];
  }
  const seen = new Set<string>();
  for (const [index, source] of sources.entries()) {
    if (!source || typeof source.work !== 'string' || !source.work.trim()) {
      messages.push({ level: 'error', path, message: `${tag}[${index}] 缺少 work` });
      continue;
    }
    const key = JSON.stringify(source);
    if (seen.has(key)) messages.push({ level: 'error', path, message: `${tag} 不能有重复出处` });
    seen.add(key);
  }
  checkSourcePaths(messages, path, 'SOURCE_LOCAL_PATH', sources);
  return messages;
}

function lintOptionalYear(
  value: {
    year?: number;
    yearAccuracy?: string;
    yearNote?: string;
    endYear?: number;
    endYearAccuracy?: string;
    endYearNote?: string;
  },
  path: string,
  requireAccuracy: boolean,
): LintMessage[] {
  const messages: LintMessage[] = [];
  if (value.year !== undefined && (!Number.isInteger(value.year) || value.year === 0)) {
    messages.push({ level: 'error', path, message: 'year 必须是非零整数' });
  }
  if (requireAccuracy && value.year === undefined && value.yearAccuracy !== 'unknown') {
    messages.push({ level: 'error', path, message: '未知年份时 yearAccuracy 必须为 unknown' });
  }
  if (value.year !== undefined && requireAccuracy && !ACCURACIES.has(value.yearAccuracy ?? '')) {
    messages.push({ level: 'error', path, message: 'yearAccuracy 必须是 exact、approx、disputed 或 unknown' });
  }
  if (value.yearAccuracy === 'unknown' && value.year !== undefined) {
    messages.push({ level: 'error', path, message: 'yearAccuracy 为 unknown 时不能写 year' });
  }
  if ((value.yearAccuracy === 'approx' || value.yearAccuracy === 'disputed') && !value.yearNote?.trim()) {
    messages.push({ level: 'error', path, message: 'approx / disputed 必须写 yearNote' });
  }
  if (value.endYear !== undefined) {
    if (!Number.isInteger(value.endYear) || value.endYear === 0) {
      messages.push({ level: 'error', path, message: 'endYear 必须是非零整数' });
    }
    if (value.year !== undefined && value.endYear < value.year) {
      messages.push({ level: 'error', path, message: 'endYear 不得早于 year' });
    }
    if (!ACCURACIES.has(value.endYearAccuracy ?? '') || value.endYearAccuracy === 'unknown') {
      messages.push({ level: 'error', path, message: '有 endYear 时必须写有效的 endYearAccuracy' });
    }
    if ((value.endYearAccuracy === 'approx' || value.endYearAccuracy === 'disputed') && !value.endYearNote?.trim()) {
      messages.push({ level: 'error', path, message: '结束年 approx / disputed 必须写 endYearNote' });
    }
  } else if (value.endYearAccuracy !== undefined || value.endYearNote !== undefined) {
    messages.push({ level: 'error', path, message: '没有 endYear 时不能写结束精度或说明' });
  }
  return messages;
}

function lintPersonExtensions(person: RegistryPerson, path: string): LintMessage[] {
  const messages: LintMessage[] = [];
  const seen = new Set<string>();
  for (const work of person.works ?? []) {
    const workPath = `${path}#works/${work.id}`;
    if (!LOCAL_ID.test(work.id) || seen.has(work.id)) {
      messages.push({ level: 'error', path: workPath, message: '作品 id 必须是人物内唯一的 kebab-case' });
    }
    seen.add(work.id);
    if (!work.title?.trim()) messages.push({ level: 'error', path: workPath, message: '作品缺少 title' });
    messages.push(...lintOptionalYear(work, workPath, false));
    messages.push(...lintSources(work.sources, workPath, 'sources'));
  }
  for (const experience of person.experiences ?? []) {
    const experiencePath = `${path}#experiences/${experience.id}`;
    if (!LOCAL_ID.test(experience.id) || seen.has(experience.id)) {
      messages.push({ level: 'error', path: experiencePath, message: '作品与经历共享的人物内 id 必须唯一' });
    }
    seen.add(experience.id);
    if (!experience.label?.trim() || !experience.note?.trim()) {
      messages.push({ level: 'error', path: experiencePath, message: '经历必须有 label 与 note' });
    }
    if (
      experience.personalActivity &&
      ((!experience.event && (experience.year === undefined || experience.yearAccuracy === 'unknown')) ||
        !hasReliableSource(experience.sources))
    ) {
      messages.push({ level: 'error', path: experiencePath, message: '纪年页的本人活动必须有纪年和可核出处' });
    }
    messages.push(...lintOptionalYear(experience, experiencePath, true));
    messages.push(...lintSources(experience.sources, experiencePath, 'sources'));
  }
  return messages;
}

function sourceKind(source: SourceRef): 'classic' | 'modern' | 'database' {
  return source.kind ?? 'classic';
}

function hasReliableSource(sources: SourceRef[] | undefined): boolean {
  if (!Array.isArray(sources)) return false;
  return sources.some(
    (source) =>
      source !== null &&
      typeof source === 'object' &&
      typeof source.work === 'string' &&
      source.work.trim() !== '' &&
      sourceKind(source) !== 'database',
  );
}

/** 出处只写书目定位（书名 + 卷次/篇目）。抽取库 raw/ 不在仓库里，本机路径、文件名和行号锚对读者没有定位价值。 */
function localArtifact(value: string): string | null {
  if (value.includes('file://')) return '本机绝对路径';
  if (/(?:^|[^A-Za-z0-9])[A-Za-z]:[\\/]/.test(value)) return '本机绝对路径';
  if (/[\\/](?:Users|home)[\\/]/.test(value)) return '本机绝对路径';
  if (/(^|[\s(（])raw\//.test(value)) return 'raw/ 抽取目录路径';
  if (/\.(?:md|txt)(?:$|[\s)）(（])/.test(value)) return '抽取文件名';
  if (!value.includes('://') && /:\d+(?:[-,]\d+)*/.test(value)) return '抽取文本的行号锚';
  return null;
}

function checkSourcePaths(messages: LintMessage[], path: string, tag: string, sources: SourceRef[] | undefined): void {
  for (const [index, source] of (sources ?? []).entries()) {
    if (source === null || typeof source !== 'object') continue;
    for (const field of ['work', 'part', 'note'] as const) {
      const value = source[field];
      if (typeof value !== 'string') continue;
      const hit = localArtifact(value);
      if (hit) {
        messages.push({
          level: 'error',
          path,
          message: `[${tag}] sources[${index}].${field} 含${hit}；出处写书名与卷次篇目`,
        });
      }
    }
  }
}

export interface RosterReport {
  brief: number;
  full: number;
  pending: number;
  rejected: number;
}

/** 登记按简表/详表计数；候选台账按待核/不收计数。人数本身不是门禁。 */
export function summarizeRoster(data: PipelineData): RosterReport {
  let brief = 0;
  let full = 0;
  for (const person of data.people.values()) {
    if (profileOf(person) === 'brief') brief += 1;
    else full += 1;
  }
  let pending = 0;
  let rejected = 0;
  for (const entries of data.candidates.values()) {
    for (const entry of entries) {
      if (entry.status === 'pending') pending += 1;
      else if (entry.status === 'rejected') rejected += 1;
    }
  }
  return { brief, full, pending, rejected };
}

export function lintRegistryPerson(
  person: RegistryPerson,
  categoryIds: Set<string>,
  polityIds: Set<string>,
  path = `pipeline/registry/people/${person.id}.json`,
  placeIds?: Set<string>,
  publishedPeople?: { has(id: string): boolean },
): LintMessage[] {
  const messages = lintPersonSchema(person, path);
  for (const message of bioLinkProblems(person, publishedPeople)) messages.push({ level: 'error', path, message });
  const categories = Array.isArray(person.categories) ? person.categories : [];
  if (new Set(categories).size !== categories.length) {
    messages.push({ level: 'error', path, message: 'categories 不能有重复值' });
  }
  for (const category of categories) {
    if (!categoryIds.has(category)) {
      messages.push({ level: 'error', path, message: `category ${category} 不在词表中` });
    }
  }
  if (person.primary && Array.isArray(person.categories) && !person.categories.includes(person.primary)) {
    messages.push({ level: 'error', path, message: `primary ${person.primary} 不在 categories 中` });
  }
  const polities = Array.isArray(person.polity) ? person.polity : [];
  if (new Set(polities).size !== polities.length) {
    messages.push({ level: 'error', path, message: 'polity 不能有重复值' });
  }
  for (const polity of polities) {
    if (!polityIds.has(polity)) {
      messages.push({ level: 'error', path, message: `polity ${polity} 不在词表中` });
    }
  }
  if (person.birthPlaceId !== undefined && placeIds && !placeIds.has(person.birthPlaceId)) {
    messages.push({ level: 'error', path, message: `birthPlaceId ${person.birthPlaceId} 不在地点词表中` });
  }
  const activePlaces = Array.isArray(person.activePlaces) ? person.activePlaces : [];
  if (new Set(activePlaces).size !== activePlaces.length) {
    messages.push({ level: 'error', path, message: 'activePlaces 不能有重复值' });
  }
  if (placeIds) {
    for (const placeId of activePlaces) {
      if (!placeIds.has(placeId)) {
        messages.push({ level: 'error', path, message: `activePlaces 引用的地点不在词表中：${placeId}` });
      }
    }
  }
  if (!person.sources || person.sources.length === 0) {
    messages.push({ level: 'error', path, message: '缺少出处' });
  }
  if (person.birth === undefined && person.death === undefined && !hasReliableSource(person.sources)) {
    messages.push({ level: 'error', path, message: '生卒俱不详时，人物身份须有 classic 或 modern 出处支撑' });
  }
  if (person.birth === undefined && person.birthAccuracy !== 'unknown') {
    messages.push({ level: 'error', path, message: '缺生年时 birthAccuracy 应为 unknown' });
  }
  if (person.death === undefined && person.deathAccuracy !== 'unknown') {
    messages.push({ level: 'error', path, message: '缺卒年时 deathAccuracy 应为 unknown' });
  }
  if (person.birth !== undefined && person.birthAccuracy === 'unknown') {
    messages.push({ level: 'error', path, message: 'birthAccuracy 为 unknown 时不应写入 birth' });
  }
  if (person.death !== undefined && person.deathAccuracy === 'unknown') {
    messages.push({ level: 'error', path, message: 'deathAccuracy 为 unknown 时不应写入 death' });
  }
  if (person.birthAccuracy === 'disputed' && !person.birthNote) {
    messages.push({ level: 'error', path, message: '生年异说必须写 birthNote' });
  }
  if (person.deathAccuracy === 'disputed' && !person.deathNote) {
    messages.push({ level: 'error', path, message: '卒年异说必须写 deathNote' });
  }
  if (person.birth !== undefined && person.death !== undefined && person.birth > person.death) {
    messages.push({ level: 'error', path, message: '生年晚于卒年' });
  }
  // 与事件线 [EVENT_YEAR_ZERO] 同一口径：有符号年份里没有公元 0 年
  if (person.birth === 0) {
    messages.push({ level: 'error', path, message: '[PERSON_BIRTH_YEAR_ZERO] birth 不存在公元 0 年，使用 -1 或 1' });
  }
  if (person.death === 0) {
    messages.push({ level: 'error', path, message: '[PERSON_DEATH_YEAR_ZERO] death 不存在公元 0 年，使用 -1 或 1' });
  }
  if ((person.birth !== undefined || person.death !== undefined) && !hasReliableSource(person.sources)) {
    messages.push({ level: 'error', path, message: '年份不能只靠 database 出处支撑，需要 classic 或 modern' });
  }
  if (person.profile === 'full' && !person.bio?.trim()) {
    messages.push({ level: 'error', path, message: '详表缺少 bio' });
  }
  if (person.profile === 'brief' && person.bio?.trim()) {
    messages.push({ level: 'error', path, message: '已写 bio，profile 应为 full' });
  }
  // 详情页把 bio 按空行分段后原样输出，不渲染 Markdown；标题行会把井号露在页面上。
  if (typeof person.bio === 'string' && /^#{1,6}[ \t]+\S/m.test(person.bio)) {
    messages.push({ level: 'error', path, message: '[PERSON_BIO_HEADING] bio 只写正文段落，不写 Markdown 标题' });
  }
  if (person.profile && (!person.polity || person.polity.length === 0)) {
    messages.push({ level: 'error', path, message: '简表必须写 polity' });
  }
  if (person.profile === 'brief' || person.profile === 'full') {
    if (person.birthAccuracy === 'approx' && !person.birthNote?.trim()) {
      messages.push({ level: 'error', path, message: '生年约略必须写 birthNote' });
    }
    if (person.deathAccuracy === 'approx' && !person.deathNote?.trim()) {
      messages.push({ level: 'error', path, message: '卒年约略必须写 deathNote' });
    }
  }
  // 与事件线 [EVENT_PLACEHOLDER] 同一口径：骨架占位不能编进产物。
  const placeholderFields: Array<[string, unknown]> = [
    ['name', person.name],
    ['display', person.display],
    ['title', person.title],
    ['birthNote', person.birthNote],
    ['deathNote', person.deathNote],
    ['bio', person.bio],
  ];
  for (const [field, value] of placeholderFields) {
    if (typeof value === 'string' && /待填|TODO|TBD/i.test(value)) {
      messages.push({ level: 'error', path, message: `[PERSON_PLACEHOLDER] ${field} 仍包含占位符` });
    }
  }
  for (const [field, values] of [
    ['tags', person.tags ?? []],
    ['aliases', person.aliases ?? []],
  ] as const) {
    for (const value of values) {
      if (typeof value === 'string' && /待填|TODO|TBD/i.test(value)) {
        messages.push({ level: 'error', path, message: `[PERSON_PLACEHOLDER] ${field} 仍包含占位符` });
      }
    }
  }
  for (const [index, source] of (person.sources ?? []).entries()) {
    for (const field of ['work', 'part', 'note'] as const) {
      const value = source[field];
      if (typeof value === 'string' && /待填|TODO|TBD/i.test(value)) {
        messages.push({
          level: 'error',
          path,
          message: `[PERSON_PLACEHOLDER] sources[${index}].${field} 仍包含占位符`,
        });
      }
    }
  }
  checkSourcePaths(messages, path, 'PERSON_SOURCE_LOCAL_PATH', person.sources);
  messages.push(...lintPersonExtensions(person, path));
  return messages;
}

/** 事件线的收录范围。含夏，止于民国结束。与 compile.ts 的 EVENT_RANGE 同步。 */
export const EVENT_YEAR_MIN = -2070;
export const EVENT_YEAR_MAX = 1949;

export interface EventLintContext {
  polityIds: Set<string>;
  people: Set<string>;
  placeIds?: Set<string>;
  /** 完整人物登记；events:check 可只传 people，content:check 传入后启用跨实体门禁。 */
  personRecords?: Map<string, RegistryPerson>;
  events: Map<string, RegistryEvent>;
  publishedEventIds?: Set<string>;
}

export function lintRegistryEvent(
  event: RegistryEvent,
  ctx: EventLintContext,
  path = `content/events/${event.id}.md`,
): LintMessage[] {
  const messages = lintEventSchema(event, path);
  const military = event.type === 'military';

  if (military) {
    if (!event.scale) {
      messages.push({ level: 'error', path, message: '军事事件缺少 scale' });
    }
    if (!event.belligerents || event.belligerents.length < 2) {
      messages.push({ level: 'error', path, message: '军事事件至少要写两个交战方' });
    }
    if (event.polity && event.polity.length > 0) {
      messages.push({ level: 'error', path, message: '军事事件用 belligerents 表示政权，不应同时写 polity' });
    }
    if (event.scale === 'war' && typeof event.place === 'string' && event.place) {
      messages.push({ level: 'error', path, message: 'war 是跨地域战争，不应写 place' });
    }
    if (event.scale && event.scale !== 'war' && (typeof event.place !== 'string' || !event.place.trim())) {
      messages.push({ level: 'error', path, message: `${event.scale} 缺少 place` });
    }
    if (event.scale === 'war' && event.endYear === undefined) {
      messages.push({ level: 'error', path, message: '[EVENT_WAR_END_YEAR] war 必须写 endYear' });
    }
    if ((event.scale === 'battle' || event.scale === 'engagement') && event.endYear !== undefined) {
      messages.push({
        level: 'error',
        path,
        message: `[EVENT_POINT_SCALE_END_YEAR] ${event.scale} 是点事件，不应写 endYear`,
      });
    }
  } else {
    if (event.scale) {
      messages.push({ level: 'error', path, message: 'scale 只用于军事事件' });
    }
    if (event.belligerents) {
      messages.push({ level: 'error', path, message: 'belligerents 只用于军事事件' });
    }
    if (!event.polity || event.polity.length === 0) {
      messages.push({ level: 'error', path, message: '非军事事件缺少 polity' });
    }
  }

  if (event.yearAccuracy === 'unknown') {
    messages.push({ level: 'error', path, message: 'yearAccuracy 为 unknown 时不应写 year，事件上不了轴' });
  }
  if (event.year === 0) {
    messages.push({ level: 'error', path, message: '[EVENT_YEAR_ZERO] year 不存在公元 0 年，使用 -1 或 1' });
  }
  if (event.yearAccuracy === 'disputed' && (typeof event.yearNote !== 'string' || !event.yearNote.trim())) {
    messages.push({ level: 'error', path, message: '年份有异说必须写 yearNote' });
  }
  if (event.yearAccuracy === 'approx' && (typeof event.yearNote !== 'string' || !event.yearNote.trim())) {
    messages.push({ level: 'error', path, message: '年份约略必须写 yearNote' });
  }
  if (event.endYear !== undefined && event.endYear < event.year) {
    messages.push({ level: 'error', path, message: 'endYear 早于 year' });
  }
  if (event.endYear !== undefined) {
    if (!event.endYearAccuracy) {
      messages.push({ level: 'error', path, message: '[EVENT_END_YEAR_ACCURACY] 有 endYear 时必须写 endYearAccuracy' });
    }
    if (event.endYearAccuracy === 'unknown') {
      messages.push({ level: 'error', path, message: '[EVENT_END_YEAR_UNKNOWN] endYear 不能标 unknown' });
    }
    if ((event.endYearAccuracy === 'approx' || event.endYearAccuracy === 'disputed') && !event.endYearNote?.trim()) {
      messages.push({
        level: 'error',
        path,
        message: '[EVENT_END_YEAR_NOTE] endYear 约略或有异说时必须写 endYearNote',
      });
    }
  } else if (event.endYearAccuracy !== undefined || event.endYearNote !== undefined) {
    messages.push({ level: 'error', path, message: '[EVENT_END_YEAR_ORPHAN] 没有 endYear 时不能写端点 accuracy/note' });
  }
  if (event.endYear === 0) {
    messages.push({ level: 'error', path, message: '[EVENT_END_YEAR_ZERO] endYear 不存在公元 0 年，使用 -1 或 1' });
  }
  if (event.year < EVENT_YEAR_MIN || event.year > EVENT_YEAR_MAX) {
    messages.push({
      level: 'error',
      path,
      message: `year ${event.year} 超出收录范围 ${EVENT_YEAR_MIN}—${EVENT_YEAR_MAX}`,
    });
  }
  if (event.endYear !== undefined && (event.endYear < EVENT_YEAR_MIN || event.endYear > EVENT_YEAR_MAX)) {
    messages.push({
      level: 'error',
      path,
      message: `endYear ${event.endYear} 超出收录范围 ${EVENT_YEAR_MIN}—${EVENT_YEAR_MAX}`,
    });
  }
  if (!hasReliableSource(event.sources)) {
    messages.push({ level: 'error', path, message: '年份不能只靠 database 出处支撑，需要 classic 或 modern' });
  }

  if (!event.catalogs || event.catalogs.length === 0) {
    const lifecycleStatus = (event as RegistryEvent).status;
    messages.push({
      level: lifecycleStatus === 'published' ? 'error' : 'warning',
      path,
      message:
        lifecycleStatus === 'published'
          ? '[EVENT_CATALOG_REQUIRED] published 事件必须显式声明 catalogs'
          : '[EVENT_CATALOG_DEFAULT] 未显式声明 catalogs，将暂按旧规则推导；新迁移条目应补齐',
    });
  } else {
    const catalogs = new Set(event.catalogs);
    if (event.type === 'military' && !catalogs.has('military')) {
      messages.push({
        level: 'error',
        path,
        message: '[EVENT_CATALOG_MILITARY] type=military 必须进入 military catalog',
      });
    }
    if (catalogs.has('military') && event.type !== 'military' && event.type !== 'rebellion') {
      messages.push({
        level: 'error',
        path,
        message: '[EVENT_CATALOG_TYPE] 只有 military 或 rebellion 可以进入 military catalog',
      });
    }
    if (event.type === 'rebellion' && !catalogs.has('history')) {
      messages.push({
        level: 'warning',
        path,
        message: '[EVENT_CATALOG_REBELLION] rebellion 通常应进入 history catalog；如有武装行动请同时声明 military',
      });
    }
  }

  // draft 允许保留骨架占位；published 事件一旦仍有占位就拒绝进入轴。
  const lifecycleStatus = (event as RegistryEvent & { status?: 'draft' | 'published' }).status;
  if (lifecycleStatus !== 'draft') {
    const placeholderFields: Array<[string, unknown]> = [
      ['name', event.name],
      ['display', event.display],
      ['place', event.place],
      ['placeNow', event.placeNow],
      ['result', event.result],
      ['yearNote', event.yearNote],
      ['desc', event.desc],
    ];
    for (const [field, value] of placeholderFields) {
      if (typeof value === 'string' && /待填|TODO|TBD/i.test(value)) {
        messages.push({ level: 'error', path, message: `[EVENT_PLACEHOLDER] ${field} 仍包含占位符` });
      }
    }
    for (const [index, source] of (event.sources ?? []).entries()) {
      for (const field of ['work', 'part', 'note'] as const) {
        const value = source[field];
        if (typeof value === 'string' && /待填|TODO|TBD/i.test(value)) {
          messages.push({
            level: 'error',
            path,
            message: `[EVENT_PLACEHOLDER] sources[${index}].${field} 仍包含占位符`,
          });
        }
      }
    }
  }
  checkSourcePaths(messages, path, 'EVENT_SOURCE_LOCAL_PATH', event.sources);

  const partIds = new Set<string>();
  for (const part of event.partOf ?? []) {
    partIds.add(part.id);
    const partPath = `${path}#partOf/${part.id}`;
    if (part.id === event.id) messages.push({ level: 'error', path: partPath, message: 'partOf 不能指向自己' });
    if (!part.note?.trim()) messages.push({ level: 'error', path: partPath, message: 'partOf 必须有组成说明 note' });
    messages.push(...lintSources(part.sources, partPath, 'sources'));
    const parent = ctx.events.get(part.id);
    if (!parent || (ctx.publishedEventIds && !ctx.publishedEventIds.has(part.id) && event.status !== 'draft')) {
      messages.push({ level: 'error', path: partPath, message: `partOf ${part.id} 不存在或不是已发布事件` });
      continue;
    }
    const isComposition =
      (parent.type === 'rebellion' ||
        (parent.type === 'military' && (parent.scale === 'war' || parent.scale === 'campaign'))) &&
      parent.endYear !== undefined;
    if (!isComposition) {
      messages.push({ level: 'error', path: partPath, message: `partOf ${part.id} 不是允许的 span 组合事件` });
    }
    if (parent.endYear === undefined) {
      messages.push({ level: 'error', path: partPath, message: `partOf ${part.id} 缺少 endYear，不能作为组合` });
    }
    if (parent.endYear !== undefined && (event.endYear ?? event.year) < parent.year) {
      messages.push({ level: 'error', path: partPath, message: `partOf ${part.id} 与成员时间区间不相交` });
    }
    if (parent.endYear !== undefined && event.year > parent.endYear) {
      messages.push({ level: 'error', path: partPath, message: `partOf ${part.id} 与成员时间区间不相交` });
    }
  }
  if (partIds.size !== (event.partOf ?? []).length) {
    messages.push({ level: 'error', path, message: 'partOf 不能重复引用同一组合' });
  }
  for (const [field, refs] of [
    ['causes', event.causes],
    ['consequences', event.consequences],
  ] as const) {
    if (refs === undefined) continue;
    if (!Array.isArray(refs)) continue;
    if (new Set(refs).size !== refs.length) {
      messages.push({ level: 'error', path, message: `${field} 不能有重复引用` });
    }
    for (const refId of refs) {
      if (refId === event.id) {
        messages.push({ level: 'error', path, message: `${field} 不能引用自身` });
        continue;
      }
      const target = ctx.events.get(refId);
      if (!target || (ctx.publishedEventIds && !ctx.publishedEventIds.has(refId) && event.status !== 'draft')) {
        messages.push({ level: 'error', path, message: `${field} 引用的事件不存在或未发布：${refId}` });
      }
    }
  }
  const belligerents = Array.isArray(event.belligerents) ? event.belligerents : [];
  const polities = Array.isArray(event.polity) ? event.polity : [];
  for (const [label, values] of [
    ['belligerents', belligerents],
    ['polity', polities],
    ['people', event.people ?? []],
  ] as const) {
    if (new Set(values).size !== values.length) {
      messages.push({ level: 'error', path, message: `${label} 不能有重复值` });
    }
  }
  for (const polity of [...belligerents, ...polities]) {
    if (!ctx.polityIds.has(polity)) {
      messages.push({ level: 'error', path, message: `政权 ${polity} 不在词表中` });
    }
  }
  const eventPlaceIds = Array.isArray(event.placeIds) ? event.placeIds : [];
  if (new Set(eventPlaceIds).size !== eventPlaceIds.length) {
    messages.push({ level: 'error', path, message: 'placeIds 不能有重复值' });
  }
  if (ctx.placeIds) {
    for (const placeId of eventPlaceIds) {
      if (!ctx.placeIds.has(placeId)) {
        messages.push({ level: 'error', path, message: `placeIds 引用的地点不在词表中：${placeId}` });
      }
    }
  }
  const commanders = Array.isArray(event.commanders) ? event.commanders : [];
  const people = Array.isArray(event.people) ? event.people : [];
  const sides = new Set(belligerents);
  for (const commander of commanders) {
    if (commander && typeof commander === 'object' && commander.side && !sides.has(commander.side)) {
      messages.push({
        level: 'error',
        path,
        message: `主将 ${commander.id} 的 side ${commander.side} 不在 belligerents 中`,
      });
    }
  }
  for (const id of [...commanders.map((item) => item?.id), ...people]) {
    if (!ctx.people.has(id)) {
      messages.push({ level: 'error', path, message: `引用的人物不存在：${id}` });
    }
  }

  // 事件年份与人物生卒、人物政权归属是交叉证据：确定冲突报错，异说或仅相关人物报提醒。
  if (ctx.personRecords) {
    const eventStart = event.year;
    const eventEnd = event.endYear ?? event.year;
    for (const commander of commanders) {
      const person = ctx.personRecords.get(commander.id);
      if (!person) continue;
      const exactLife = person.birthAccuracy === 'exact' && person.deathAccuracy === 'exact';
      const exactEvent =
        event.yearAccuracy === 'exact' && (event.endYear === undefined || event.endYearAccuracy === 'exact');
      const certainDateConflict = exactLife && exactEvent;
      if (person.birth !== undefined && eventEnd < person.birth) {
        messages.push({
          level: certainDateConflict ? 'error' : 'warning',
          path,
          message: `[EVENT_PERSON_DATE] 主将 ${commander.id} 的事件早于生年`,
        });
      }
      if (person.death !== undefined && eventStart > person.death) {
        messages.push({
          level: certainDateConflict ? 'error' : 'warning',
          path,
          message: `[EVENT_PERSON_DATE] 主将 ${commander.id} 的事件晚于卒年`,
        });
      }
      if (
        commander.side &&
        person.polity &&
        person.polity.length > 0 &&
        !politiesCompatible(person.polity, [commander.side])
      ) {
        messages.push({
          level: 'warning',
          path,
          message: `[EVENT_PERSON_POLITY] 主将 ${commander.id} 的 side=${commander.side} 与人物 polity 不重合，请核对时点归属`,
        });
      }
      if (
        !commander.side &&
        polities.length > 0 &&
        person.polity &&
        person.polity.length > 0 &&
        !politiesCompatible(person.polity, polities)
      ) {
        messages.push({
          level: 'warning',
          path,
          message: `[EVENT_PERSON_POLITY] 主将 ${commander.id} 的 polity 与事件 polity 不重合，请核对时点归属`,
        });
      }
    }
    for (const id of people) {
      if (commanders.some((commander) => commander.id === id)) continue;
      const person = ctx.personRecords.get(id);
      if (!person) continue;
      if (
        (person.birth !== undefined && eventEnd < person.birth) ||
        (person.death !== undefined && eventStart > person.death)
      ) {
        messages.push({
          level: 'warning',
          path,
          message: `[EVENT_PERSON_DATE] 相关人物 ${id} 的事件年份落在生卒范围之外，请核对是否应改为 people/出处说明`,
        });
      }
      if (
        polities.length > 0 &&
        person.polity &&
        person.polity.length > 0 &&
        !politiesCompatible(person.polity, polities)
      ) {
        messages.push({
          level: 'warning',
          path,
          message: `[EVENT_PERSON_POLITY] 相关人物 ${id} 的 polity 与事件 polity 不重合，请核对时点归属`,
        });
      }
    }
  }

  if (event.parent !== undefined) {
    if (event.parent === event.id) {
      messages.push({ level: 'error', path, message: 'parent 不能指向自己' });
    } else {
      const parent = ctx.events.get(event.parent);
      if (!parent) {
        messages.push({ level: 'error', path, message: `parent ${event.parent} 不存在` });
      } else {
        if (parent.parent) {
          messages.push({ level: 'error', path, message: `parent ${event.parent} 自身还有 parent，只允许两层` });
        }
        if (parent.type !== 'military' || parent.scale !== 'war') {
          messages.push({ level: 'error', path, message: `parent ${event.parent} 必须是 scale=war 的军事事件` });
        }
        if (parent.endYear === undefined) {
          messages.push({ level: 'error', path, message: `parent ${event.parent} 是战争时必须写 endYear` });
        }
        if (event.type !== 'military' || (event.scale !== 'campaign' && event.scale !== 'battle')) {
          messages.push({ level: 'error', path, message: 'parent 子事件必须是 scale=campaign 或 battle 的军事事件' });
        }
        const childEnd = event.endYear ?? event.year;
        if (parent.endYear !== undefined && (event.year < parent.year || childEnd > parent.endYear)) {
          messages.push({
            level: 'error',
            path,
            message: `事件时间 ${event.year}—${childEnd} 超出 parent ${event.parent} 的范围 ${parent.year}—${parent.endYear}`,
          });
        }
      }
      const seenParents = new Set<string>([event.id]);
      let cursor = event.parent;
      while (cursor) {
        if (seenParents.has(cursor)) {
          messages.push({ level: 'error', path, message: 'parent 链存在循环' });
          break;
        }
        seenParents.add(cursor);
        cursor = ctx.events.get(cursor)?.parent ?? '';
      }
    }
  }

  if (event.importance === 3 && (typeof event.desc !== 'string' || !event.desc.trim())) {
    messages.push({ level: 'warning', path, message: 'importance 为 3 但还没写正文' });
  }
  if (typeof event.name === 'string' && event.name.length > 8 && !event.display) {
    messages.push({ level: 'warning', path, message: '名称较长但没有 display，轴上标签会挤' });
  }
  if (military && (typeof event.result !== 'string' || !event.result.trim())) {
    messages.push({ level: 'warning', path, message: '军事事件缺少 result' });
  }
  if (!military && (event.sources?.length ?? 0) < 2) {
    messages.push({ level: 'warning', path, message: '非军事事件建议两条出处' });
  }
  return messages;
}

export function isCompositionEvent(event: RegistryEvent): boolean {
  return (
    event.endYear !== undefined &&
    (event.type === 'rebellion' || (event.type === 'military' && (event.scale === 'war' || event.scale === 'campaign')))
  );
}

export function lintEventCompositionGraph(events: Map<string, RegistryEvent>): LintMessage[] {
  const messages: LintMessage[] = [];
  const finished = new Set<string>();
  const visiting = new Set<string>();
  const reported = new Set<string>();
  const visit = (id: string): void => {
    if (finished.has(id)) return;
    if (visiting.has(id)) {
      if (!reported.has(id))
        messages.push({ level: 'error', path: `content/events/${id}.md`, message: 'partOf 链存在循环' });
      reported.add(id);
      return;
    }
    const event = events.get(id);
    if (!event) return;
    visiting.add(id);
    for (const part of event.partOf ?? []) visit(part.id);
    visiting.delete(id);
    finished.add(id);
  };
  for (const id of events.keys()) {
    if (!isCompositionEvent(events.get(id)!)) continue;
    visit(id);
    for (const part of events.get(id)!.partOf ?? []) visit(part.id);
  }
  return messages;
}

function lintDynasties(dynasties: DynastyTerm[]): LintMessage[] {
  const messages: LintMessage[] = [];
  const path = 'pipeline/vocab/dynasties.json';
  const seen = new Set<string>();
  for (const item of dynasties) {
    if (seen.has(item.id)) {
      messages.push({ level: 'error', path, message: `朝代 id 重复：${item.id}` });
    }
    seen.add(item.id);
    if (item.from > item.to) {
      messages.push({ level: 'error', path, message: `${item.id} 的 from 晚于 to` });
    }
  }
  return messages;
}

export function lintReignTitles(data: PipelineData): LintMessage[] {
  const messages: LintMessage[] = [];
  const entries = data.reignTitles ?? [];
  const polityIds = vocabSet(data.polities);
  const seen = new Set<string>();
  for (const [index, entry] of entries.entries()) {
    const path = `pipeline/vocab/reign-titles.json[${index}]`;
    messages.push(...lintReignTitleSchema(entry, path));
    if (!entry || typeof entry !== 'object') continue;
    if (typeof entry.id === 'string' && entry.id.length > 0) {
      if (seen.has(entry.id)) {
        messages.push({ level: 'error', path, message: `年号 id 重复：${entry.id}` });
      }
      seen.add(entry.id);
    }
    if (entry.from === 0) {
      messages.push({ level: 'error', path, message: `${entry.id || index} 的 from 不能为公元 0 年` });
    }
    if (entry.to === 0) {
      messages.push({ level: 'error', path, message: `${entry.id || index} 的 to 不能为公元 0 年` });
    }
    if (Number.isInteger(entry.from) && Number.isInteger(entry.to) && entry.from > entry.to) {
      messages.push({ level: 'error', path, message: `${entry.id || index} 的 from 晚于 to` });
    }
    if (entry.zaiFrom !== undefined) {
      // 「载」从年号内的某一年开始，不能早于元年，也不能晚于末年。
      const span = Number.isInteger(entry.from) && Number.isInteger(entry.to) ? entry.to - entry.from + 1 : 0;
      if (!Number.isInteger(entry.zaiFrom) || entry.zaiFrom < 1 || entry.zaiFrom > span) {
        messages.push({
          level: 'error',
          path,
          message: `${entry.id || index} 的 zaiFrom ${String(entry.zaiFrom)} 应是 1 到 ${span} 之间的年号年数`,
        });
      }
    }
    if (typeof entry.polity === 'string' && entry.polity.length > 0 && !polityIds.has(entry.polity)) {
      messages.push({ level: 'error', path, message: `${entry.id || index} 的 polity ${entry.polity} 不在词表中` });
    }
    if (entry.rulerId !== undefined && !data.people.has(entry.rulerId)) {
      messages.push({ level: 'error', path, message: `${entry.id || index} 的 rulerId ${entry.rulerId} 不在人物库中` });
    }
  }
  return messages;
}

export function lintPlaces(data: PipelineData): LintMessage[] {
  const messages: LintMessage[] = [];
  const places = data.places ?? [];
  const dynastyIds = vocabSet(data.dynasties);
  const seen = new Set<string>();
  for (const [index, place] of places.entries()) {
    const path = `pipeline/vocab/places.json[${index}]`;
    messages.push(...lintPlaceSchema(place, path));
    if (!place || typeof place !== 'object') continue;
    if (typeof place.id === 'string' && place.id.length > 0) {
      if (seen.has(place.id)) {
        messages.push({ level: 'error', path, message: `地点 id 重复：${place.id}` });
      }
      seen.add(place.id);
    }
    if (Array.isArray(place.aliases) && new Set(place.aliases).size !== place.aliases.length) {
      messages.push({ level: 'error', path, message: `${place.id || index} 的 aliases 不能有重复值` });
    }
    if (place.coords !== undefined) {
      const [lng, lat] = Array.isArray(place.coords) ? place.coords : [Number.NaN, Number.NaN];
      if (!Number.isFinite(lng) || !Number.isFinite(lat) || lng < -180 || lng > 180 || lat < -90 || lat > 90) {
        messages.push({ level: 'error', path, message: `${place.id || index} 的 coords 经纬度范围无效` });
      }
    }
    for (const role of place.eraRoles ?? []) {
      if (role && typeof role.era === 'string' && !dynastyIds.has(role.era)) {
        messages.push({
          level: 'error',
          path,
          message: `${place.id || index} 的 eraRoles.era ${role.era} 不在朝代词表中`,
        });
      }
    }
  }
  return messages;
}

/** 同一事件只允许一个 canonical 实体：不同 id 的事件 name 重复即缺陷（事件线规则 0.1）。 */
export function lintEventNameUniqueness(events: Map<string, RegistryEvent>, paths: Map<string, string>): LintMessage[] {
  const messages: LintMessage[] = [];
  const owners = new Map<string, string[]>();
  for (const event of events.values()) {
    const list = owners.get(event.name) ?? [];
    list.push(event.id);
    owners.set(event.name, list);
  }
  for (const [name, ids] of owners) {
    if (ids.length < 2) continue;
    const path = paths.get(ids[0]) ?? `content/events/${ids[0]}.md`;
    messages.push({
      level: 'error',
      path,
      message: `事件 name 重复，同一事件只能有一个 canonical 实体：${name} -> ${ids.join(', ')}`,
    });
  }
  return messages;
}

export function lintEvents(data: PipelineData): LintMessage[] {
  const ctx: EventLintContext = {
    polityIds: vocabSet(data.polities),
    people: new Set(data.people.keys()),
    placeIds: vocabSet(data.places ?? []),
    personRecords: data.people,
    events: data.events,
    publishedEventIds: new Set(data.events.keys()),
  };
  const messages: LintMessage[] = [];
  const aliasOwners = new Map<string, string>();
  for (const event of data.events.values()) {
    const path = data.eventPaths.get(event.id) ?? `content/events/${event.id}.md`;
    messages.push(...lintRegistryEvent(event, ctx, path));
    const aliases = event.aliases ?? [];
    if (new Set(aliases).size !== aliases.length) {
      messages.push({ level: 'error', path, message: 'aliases 不能有重复值' });
    }
    for (const alias of aliases) {
      if (alias === event.id) messages.push({ level: 'error', path, message: `alias 不能等于 canonical id：${alias}` });
      const canonical = data.events.get(alias);
      if (canonical && canonical.id !== event.id) {
        messages.push({ level: 'error', path, message: `alias ${alias} 与另一个 canonical event id 冲突` });
      }
      const owner = aliasOwners.get(alias);
      if (owner && owner !== event.id) {
        messages.push({ level: 'error', path, message: `alias ${alias} 已指向 ${owner}，不能再指向 ${event.id}` });
      } else {
        aliasOwners.set(alias, event.id);
      }
    }
  }
  messages.push(...lintDynasties(data.dynasties));
  messages.push(...lintEventCompositionGraph(data.events));
  messages.push(...lintEventNameUniqueness(data.events, data.eventPaths));
  return messages;
}

interface RelationMerge {
  key: string;
  source: string;
  target: string;
  type: string;
  directed: boolean;
  since?: number;
  notes: string[];
  topicIds: string[];
}

function relationMerge(topic: TopicDraft, relation: TopicDraft['relations'][number]): RelationMerge {
  const relationType = topic.relationTypes.find((item) => item.id === relation.type);
  const directed = relationType?.directed ?? false;
  const [source, target] = directed ? [relation.source, relation.target] : [relation.source, relation.target].sort();
  return {
    key: `${source}\0${target}\0${relation.type}`,
    source,
    target,
    type: relation.type,
    directed,
    since: relation.since,
    notes: relation.note ? [relation.note] : [],
    topicIds: [topic.meta.id],
  };
}

export function mergeTopicRelations(
  topics: TopicDraft[],
  crossTopicKin: CrossTopicKin[] = [],
): { relations: RelationMerge[]; messages: LintMessage[] } {
  const merges = new Map<string, RelationMerge>();
  const messages: LintMessage[] = [];
  for (const topic of topics) {
    for (const relation of topic.relations) {
      const incoming = relationMerge(topic, relation);
      const existing = merges.get(incoming.key);
      if (!existing) {
        merges.set(incoming.key, incoming);
        continue;
      }
      const relationPath = `relations/${existing.source}/${existing.target}/${existing.type}`;
      if (existing.directed !== incoming.directed) {
        messages.push({ level: 'error', path: relationPath, message: '跨专题 relationType directed 冲突' });
      }
      if (existing.since !== undefined && incoming.since !== undefined && existing.since !== incoming.since) {
        messages.push({ level: 'error', path: relationPath, message: '跨专题关系 since 冲突' });
      }
      if (existing.since === undefined) existing.since = incoming.since;
      for (const note of incoming.notes) if (!existing.notes.includes(note)) existing.notes.push(note);
      if (!existing.topicIds.includes(topic.meta.id)) existing.topicIds.push(topic.meta.id);
    }
  }
  const path = 'registry/cross-topic-kin.json';
  const people = new Set(topics.flatMap((topic) => topic.people.map((person) => person.id)));
  if (!Array.isArray(crossTopicKin)) {
    messages.push({ level: 'error', path, message: '跨专题亲缘须为数组' });
  } else {
    for (const entry of crossTopicKin) {
      if (!entry || !people.has(entry.source) || !people.has(entry.target) || entry.source === entry.target) {
        messages.push({ level: 'error', path, message: '亲缘的两端须为不同的已登记人物' });
        continue;
      }
      if (
        typeof entry.note !== 'string' ||
        !entry.note.trim() ||
        typeof entry.citation !== 'string' ||
        !entry.citation.trim()
      ) {
        messages.push({ level: 'error', path, message: `亲缘 ${entry.source} / ${entry.target} 须写明关系与出处` });
        continue;
      }
      const [source, target] = [entry.source, entry.target].sort();
      const key = [source, target, 'kin'].join('\0');
      if (merges.has(key)) {
        messages.push({ level: 'error', path, message: `亲缘重复：${source} / ${target}` });
        continue;
      }
      if (
        topics.some((topic) => topic.people.some((p) => p.id === source) && topic.people.some((p) => p.id === target))
      ) {
        messages.push({ level: 'error', path, message: `亲缘 ${source} / ${target} 有共同专题，应在该专题登记` });
        continue;
      }
      merges.set(key, {
        key,
        source,
        target,
        type: 'kin',
        directed: false,
        topicIds: [],
        notes: [`${entry.note}（${entry.citation}）`],
      });
    }
  }
  return { relations: [...merges.values()], messages };
}

export function lintCollections(data: PipelineData): LintMessage[] {
  const messages: LintMessage[] = [];
  const categoryIds = vocabSet(data.collectionCategories);
  const dynastyIds = vocabSet(data.dynasties);
  const placeIds = vocabSet(data.places ?? []);
  const merged = mergeTopicRelations(data.topics, data.crossTopicKin);
  const conflicts = new Set(merged.messages.map((message) => message.path));
  const relationByKey = new Map(merged.relations.map((relation) => [relation.key, relation]));
  const seenAliases = new Map<string, string>();
  const collections = [...data.collections.values(), ...data.draftCollections.values()];
  for (const collection of collections) {
    const path =
      data.collectionPaths.get(collection.id) ??
      data.draftCollectionPaths.get(collection.id) ??
      `content/collections/${collection.id}.md`;
    if (new Set(collection.events ?? []).size !== (collection.events ?? []).length) {
      messages.push({ level: 'error', path, message: 'events 不能有重复引用' });
    }
    if (new Set(collection.dynasties ?? []).size !== (collection.dynasties ?? []).length) {
      messages.push({ level: 'error', path, message: 'dynasties 不能有重复引用' });
    }
    messages.push(...lintCollectionSchema(collection, path));
    messages.push(...lintSources(collection.sources, path, 'sources'));
    const publishedText = [collection.name, collection.summary, collection.body, collection.listBasis];
    const groups = Array.isArray(collection.memberGroups) ? collection.memberGroups : [];
    const members = Array.isArray(collection.members) ? collection.members : [];
    for (const message of memberGroupReferenceProblems(members, groups))
      messages.push({ level: 'error', path, message });
    for (const [index, group] of groups.entries()) {
      if (!group) continue;
      publishedText.push(group.name, group.basis);
      messages.push(...lintSources(group.sources, path, `memberGroups[${index}].sources`));
    }
    if (Array.isArray(collection.comparisons)) {
      for (const [index, comparison] of collection.comparisons.entries()) {
        if (!comparison) continue;
        publishedText.push(comparison.topic, comparison.history, comparison.alternate, comparison.alternateLabel);
        if (comparison.sources !== undefined)
          messages.push(...lintSources(comparison.sources, path, `comparisons[${index}].sources`));
      }
    }
    if (Array.isArray(collection.route)) {
      for (const step of collection.route) {
        if (!step) continue;
        publishedText.push(step.placeName, step.modernName, step.label, step.note);
      }
    }
    if (!categoryIds.has(collection.category))
      messages.push({ level: 'error', path, message: `未知 category ${collection.category}` });
    if (collection.status === 'published' && /待填|TODO|TBD/i.test(publishedText.join('\n'))) {
      messages.push({ level: 'error', path, message: 'published Collection 仍有占位文本' });
    }
    const memberIds = new Set<string>();
    const orders = new Set<number>();
    for (const member of members) {
      if (memberIds.has(member.id)) messages.push({ level: 'error', path, message: `重复成员 ${member.id}` });
      if (orders.has(member.order)) messages.push({ level: 'error', path, message: `重复成员顺序 ${member.order}` });
      memberIds.add(member.id);
      orders.add(member.order);
      if (!data.people.has(member.id)) messages.push({ level: 'error', path, message: `成员不存在 ${member.id}` });
    }
    if (memberIds.size < 2) messages.push({ level: 'error', path, message: 'Collection 至少需要两名成员' });
    const relatedIds = new Set<string>();
    for (const item of Array.isArray(collection.relatedPeople) ? collection.relatedPeople : []) {
      if (!item) continue;
      if (!data.people.has(item.id)) messages.push({ level: 'error', path, message: `关联人物不存在 ${item.id}` });
      if (relatedIds.has(item.id)) messages.push({ level: 'error', path, message: `重复关联人物 ${item.id}` });
      if (memberIds.has(item.id)) messages.push({ level: 'error', path, message: `关联人物与成员重叠 ${item.id}` });
      relatedIds.add(item.id);
    }
    const allPeopleIds = new Set([...memberIds, ...relatedIds]);
    for (const relation of collection.relations ?? []) {
      if (!allPeopleIds.has(relation.source) || !allPeopleIds.has(relation.target)) {
        messages.push({
          level: 'error',
          path,
          message: `关系 ${relation.source}→${relation.target} 的端点必须是成员或关联人物`,
        });
      }
      const key = resolveCollectionRelationKey(relationByKey, relation);
      const relationPath = key?.replaceAll('\0', '/');
      if (!key || (relationPath !== undefined && conflicts.has(`relations/${relationPath}`))) {
        messages.push({
          level: 'error',
          path,
          message: `Collection 关系引用无法解析 ${relation.source}→${relation.target}/${relation.type}`,
        });
      }
    }
    for (const eventId of collection.events ?? []) {
      if (!data.events.has(eventId))
        messages.push({ level: 'error', path, message: `事件引用不存在或未发布 ${eventId}` });
    }
    for (const dynastyId of collection.dynasties ?? []) {
      if (!dynastyIds.has(dynastyId)) messages.push({ level: 'error', path, message: `朝代引用不存在 ${dynastyId}` });
    }
    const views = Array.isArray(collection.views) ? collection.views : [];
    if (new Set(views).size !== views.length) messages.push({ level: 'error', path, message: 'views 不能重复' });
    for (const view of ['overview', 'members', 'timeline']) {
      if (!views.includes(view as (typeof collection.views)[number]))
        messages.push({ level: 'error', path, message: `必须包含 ${view} 视图` });
    }
    if (!views.includes(collection.defaultView))
      messages.push({ level: 'error', path, message: 'defaultView 必须属于 views' });
    if (views.includes('relations') && (collection.relations ?? []).length === 0)
      messages.push({ level: 'error', path, message: 'relations 视图需要至少一条关系' });
    if (views.includes('events') && (collection.events ?? []).length === 0)
      messages.push({ level: 'error', path, message: 'events 视图需要至少一个事件' });
    if (views.includes('works') && ![...memberIds].some((id) => (data.people.get(id)?.works ?? []).length > 0)) {
      messages.push({ level: 'error', path, message: 'works 视图需要至少一名成员有作品' });
    }
    if (views.includes('route') && (collection.route ?? []).length < 2) {
      messages.push({ level: 'error', path, message: 'route 视图需要至少 2 个路线节点' });
    }
    const routeOrders = new Set<number>();
    for (const step of collection.route ?? []) {
      if (!step) continue;
      if (routeOrders.has(step.order)) {
        messages.push({ level: 'error', path, message: `路线节点 order 重复：${step.order}` });
      }
      routeOrders.add(step.order);
      if (step.placeId !== undefined && !placeIds.has(step.placeId)) {
        messages.push({
          level: 'error',
          path,
          message: `路线节点 ${step.label} 引用的地点不在词表中：${step.placeId}`,
        });
      }
      if (step.year === 0) {
        messages.push({ level: 'error', path, message: `路线节点 ${step.label} 的 year 不能为公元 0 年` });
      }
      if (step.yearAccuracy === 'unknown' && step.year !== undefined) {
        messages.push({
          level: 'error',
          path,
          message: `路线节点 ${step.label} 的 yearAccuracy 为 unknown 时不能写 year`,
        });
      }
      if (step.personIds !== undefined) {
        if (new Set(step.personIds).size !== step.personIds.length) {
          messages.push({ level: 'error', path, message: `路线节点 ${step.label} 的 personIds 不能有重复值` });
        }
        for (const personId of step.personIds) {
          if (!allPeopleIds.has(personId)) {
            messages.push({ level: 'error', path, message: `路线节点 ${step.label} 引用未收录人物 ${personId}` });
          }
        }
      }
      if (step.eventId !== undefined && !data.events.has(step.eventId)) {
        messages.push({
          level: 'error',
          path,
          message: `路线节点 ${step.label} 引用的事件不存在或未发布：${step.eventId}`,
        });
      }
    }
    for (const step of collection.path ?? []) {
      if (Number(Boolean(step.person)) + Number(Boolean(step.event)) > 1)
        messages.push({ level: 'error', path, message: `探索步骤 ${step.label} 至多一个 person 或 event` });
      if (step.person && !allPeopleIds.has(step.person))
        messages.push({ level: 'error', path, message: `探索步骤引用未收录人物 ${step.person}` });
      if (step.event && !(collection.events ?? []).includes(step.event))
        messages.push({ level: 'error', path, message: `探索步骤引用未收录事件 ${step.event}` });
      if (step.view && !views.includes(step.view))
        messages.push({ level: 'error', path, message: `探索步骤视图不可用 ${step.view}` });
    }
    for (const alias of collection.aliases ?? []) {
      const owner = seenAliases.get(alias);
      if (owner || data.collections.has(alias))
        messages.push({ level: 'error', path, message: `alias ${alias} 与其他 Collection 冲突` });
      seenAliases.set(alias, collection.id);
    }
  }
  return messages;
}

export function lintConcepts(data: PipelineData): LintMessage[] {
  const messages: LintMessage[] = [];
  const dynastyIds = vocabSet(data.dynasties);
  const seenAliases = new Map<string, string>();
  const publishedConcepts = data.concepts ?? new Map();
  const concepts = [...publishedConcepts.values(), ...(data.draftConcepts?.values() ?? [])];
  for (const concept of concepts) {
    const path =
      data.conceptPaths?.get(concept.id) ??
      data.draftConceptPaths?.get(concept.id) ??
      `content/concepts/${concept.id}.md`;
    messages.push(...lintConceptSchema(concept, path));
    messages.push(...lintSources(concept.sources, path, 'sources'));
    const textChunks: Array<string | undefined> = [concept.name, concept.summary, concept.body];
    if (new Set(concept.dynasties ?? []).size !== (concept.dynasties ?? []).length) {
      messages.push({ level: 'error', path, message: 'dynasties 不能有重复引用' });
    }
    for (const dynastyId of concept.dynasties ?? []) {
      if (!dynastyIds.has(dynastyId)) {
        messages.push({ level: 'error', path, message: `朝代引用不存在 ${dynastyId}` });
      }
    }
    const proponentIds = new Set<string>();
    for (const item of concept.proponents ?? []) {
      if (!item) continue;
      textChunks.push(item.role);
      if (proponentIds.has(item.id)) messages.push({ level: 'error', path, message: `proponents 人物重复 ${item.id}` });
      proponentIds.add(item.id);
      if (!data.people.has(item.id))
        messages.push({ level: 'error', path, message: `proponents 人物不存在 ${item.id}` });
    }
    const opponentIds = new Set<string>();
    for (const item of concept.opponents ?? []) {
      if (!item) continue;
      textChunks.push(item.role);
      if (opponentIds.has(item.id)) messages.push({ level: 'error', path, message: `opponents 人物重复 ${item.id}` });
      if (proponentIds.has(item.id)) {
        messages.push({ level: 'error', path, message: `人物 ${item.id} 不能同时出现在 proponents 与 opponents` });
      }
      opponentIds.add(item.id);
      if (!data.people.has(item.id))
        messages.push({ level: 'error', path, message: `opponents 人物不存在 ${item.id}` });
    }
    for (const [index, step] of (concept.evolution ?? []).entries()) {
      if (!step) continue;
      textChunks.push(step.era, step.label, step.note);
      if (step.year !== undefined && (!Number.isInteger(step.year) || step.year === 0)) {
        messages.push({ level: 'error', path, message: `evolution[${index}] year 不能为 0` });
      }
      if (step.yearAccuracy === 'unknown' && step.year !== undefined) {
        messages.push({ level: 'error', path, message: `evolution[${index}] yearAccuracy 为 unknown 时不应写 year` });
      }
    }
    if (new Set(concept.events ?? []).size !== (concept.events ?? []).length) {
      messages.push({ level: 'error', path, message: 'events 不能有重复引用' });
    }
    for (const eventId of concept.events ?? []) {
      if (!data.events.has(eventId)) {
        messages.push({ level: 'error', path, message: `事件引用不存在或未发布 ${eventId}` });
      }
    }
    if (new Set(concept.collections ?? []).size !== (concept.collections ?? []).length) {
      messages.push({ level: 'error', path, message: 'collections 不能有重复引用' });
    }
    for (const collectionId of concept.collections ?? []) {
      if (!data.collections.has(collectionId)) {
        messages.push({ level: 'error', path, message: `群像引用不存在或未发布 ${collectionId}` });
      }
    }
    for (const alias of concept.aliases ?? []) {
      const owner = seenAliases.get(alias);
      if (owner || publishedConcepts.has(alias)) {
        messages.push({ level: 'error', path, message: `alias ${alias} 与其他 Concept 冲突` });
      }
      seenAliases.set(alias, concept.id);
    }
    if (concept.status === 'published' && /待填|TODO|TBD/i.test(textChunks.filter(Boolean).join('\n'))) {
      messages.push({ level: 'error', path, message: 'published Concept 仍有占位文本' });
    }
  }
  return messages;
}

export function lintPaths(data: PipelineData): LintMessage[] {
  const messages: LintMessage[] = [];
  const placeIds = vocabSet(data.places ?? []);
  const publishedConcepts = data.concepts ?? new Map();
  const publishedPaths = data.paths ?? new Map();
  const paths = [...publishedPaths.values(), ...(data.draftPaths?.values() ?? [])];
  for (const readingPath of paths) {
    const path =
      data.pathPaths?.get(readingPath.id) ??
      data.draftPathPaths?.get(readingPath.id) ??
      `content/paths/${readingPath.id}.md`;
    messages.push(...lintPathSchema(readingPath, path));
    messages.push(...lintSources(readingPath.sources, path, 'sources'));
    if (!Number.isInteger(readingPath.readingMinutes) || readingPath.readingMinutes < 1) {
      messages.push({ level: 'error', path, message: 'readingMinutes 必须是正整数' });
    }
    const textChunks: Array<string | undefined> = [
      readingPath.title,
      readingPath.question,
      readingPath.summary,
      readingPath.body,
    ];
    const orders = new Set<number>();
    for (const [index, step] of (readingPath.steps ?? []).entries()) {
      if (!step) continue;
      const tag = `steps[${index}]`;
      textChunks.push(step.title, step.summary, step.quote, step.quoteSource, step.target?.label);
      if (!Number.isInteger(step.order) || step.order < 1) {
        messages.push({ level: 'error', path, message: `${tag} order 必须是正整数` });
      } else if (orders.has(step.order)) {
        messages.push({ level: 'error', path, message: `${tag} order 重复：${step.order}` });
      } else {
        orders.add(step.order);
      }
      const target = step.target;
      if (!target) continue;
      if (target.kind === 'person') {
        if (!target.id || !data.people.has(target.id)) {
          messages.push({ level: 'error', path, message: `${tag} target.person 不存在：${target.id ?? '(空)'}` });
        }
      } else if (target.kind === 'event') {
        if (!target.id || !data.events.has(target.id)) {
          messages.push({
            level: 'error',
            path,
            message: `${tag} target.event 不存在或未发布：${target.id ?? '(空)'}`,
          });
        }
      } else if (target.kind === 'place') {
        if (!target.id || !placeIds.has(target.id)) {
          messages.push({ level: 'error', path, message: `${tag} target.place 不在词表中：${target.id ?? '(空)'}` });
        }
      } else if (target.kind === 'concept') {
        if (!target.id || !publishedConcepts.has(target.id)) {
          messages.push({
            level: 'error',
            path,
            message: `${tag} target.concept 不存在或未发布：${target.id ?? '(空)'}`,
          });
        }
      } else if (target.kind === 'collection') {
        if (!target.id || !data.collections.has(target.id)) {
          messages.push({
            level: 'error',
            path,
            message: `${tag} target.collection 不存在或未发布：${target.id ?? '(空)'}`,
          });
        }
      } else if (target.kind === 'year') {
        if (target.year === undefined || !Number.isInteger(target.year) || target.year === 0) {
          messages.push({ level: 'error', path, message: `${tag} target.year 必须是非零整数` });
        }
      } else if (target.kind === 'compare') {
        const people = target.people ?? [];
        if (!Array.isArray(target.people) || people.length < 2 || people.length > 8) {
          messages.push({ level: 'error', path, message: `${tag} target.compare 的 people 需为 2 至 8 人` });
        } else if (new Set(people).size !== people.length) {
          messages.push({ level: 'error', path, message: `${tag} target.compare 的 people 不能重复` });
        } else {
          for (const personId of people) {
            if (!data.people.has(personId)) {
              messages.push({ level: 'error', path, message: `${tag} target.compare 引用的人物不存在：${personId}` });
            }
          }
        }
      }
    }
    for (const [index, nextItem] of (readingPath.next ?? []).entries()) {
      if (!nextItem) continue;
      textChunks.push(nextItem.label);
      if (typeof nextItem.href !== 'string' || !nextItem.href.startsWith('/')) {
        messages.push({ level: 'error', path, message: `next[${index}].href 必须以 / 开头` });
      }
    }
    if (readingPath.status === 'published' && /待填|TODO|TBD/i.test(textChunks.filter(Boolean).join('\n'))) {
      messages.push({ level: 'error', path, message: 'published ReadingPath 仍有占位文本' });
    }
  }
  return messages;
}

export function lintDiscovery(data: PipelineData): LintMessage[] {
  const messages: LintMessage[] = [];
  const dynastyIds = new Set(data.dynasties.map((item) => item.id));
  const topicIds = new Set(data.topics.map((item) => item.meta.id));
  const knownPeople = new Set(data.people.keys());
  const eventDynasties = new Map(
    [...data.events.values()].map((event) => [event.id, dynastyHits(data.dynasties, event.year, event.endYear)]),
  );
  for (const profile of data.dynastyProfiles.values()) {
    const path = data.dynastyProfilePaths.get(profile.id) ?? `pipeline/dynasties/${profile.id}.json`;
    messages.push(...lintDynastyProfileSchema(profile, path), ...lintSources(profile.sources, path, 'sources'));
    if (!dynastyIds.has(profile.id)) messages.push({ level: 'error', path, message: `朝代区间不存在 ${profile.id}` });
    for (const field of ['topics', 'additionalPeople', 'featuredPeople', 'featuredEvents', 'collections'] as const) {
      if (new Set(profile[field] ?? []).size !== (profile[field] ?? []).length)
        messages.push({ level: 'error', path, message: `${field} 不能有重复引用` });
    }
    for (const id of profile.topics ?? [])
      if (!topicIds.has(id)) messages.push({ level: 'error', path, message: `年表专题不存在 ${id}` });
    for (const id of profile.founders ?? [])
      if (!knownPeople.has(id.id)) messages.push({ level: 'error', path, message: `建立者不存在 ${id.id}` });
    const profileTopicIds = dynastyTopics(data, profile.id);
    const profileTopics = data.topics.filter((topic) => profileTopicIds.includes(topic.meta.id));
    if (
      profile.peopleLane &&
      (profileTopics.length !== 1 ||
        profileTopics[0].meta.id !== profile.topics?.[0] ||
        !profileTopics[0].lanes.some((lane) => lane.id === profile.peopleLane))
    )
      messages.push({ level: 'error', path, message: `断代泳道须来自唯一的指定专题：${profile.peopleLane}` });
    for (const id of profile.additionalPeople ?? [])
      if (!knownPeople.has(id)) messages.push({ level: 'error', path, message: `断代人物不存在 ${id}` });
    const eligiblePeople = new Set(eraPersonIds(data, data.topics, profile.id));
    for (const id of profile.featuredPeople ?? []) {
      if (!knownPeople.has(id)) messages.push({ level: 'error', path, message: `推荐人物不存在 ${id}` });
      else if (!eligiblePeople.has(id))
        messages.push({ level: 'error', path, message: `推荐人物不在断代名册中 ${id}` });
    }
    for (const id of profile.featuredEvents ?? []) {
      if (!data.events.has(id)) messages.push({ level: 'error', path, message: `推荐事件不存在 ${id}` });
      else if (!eventDynasties.get(id)?.includes(profile.id))
        messages.push({ level: 'error', path, message: `推荐事件未命中朝代区间 ${id}` });
    }
    for (const id of profile.collections ?? [])
      if (!data.collections.has(id)) messages.push({ level: 'error', path, message: `相关群像不存在或未发布 ${id}` });
  }
  const editorialPath = 'pipeline/editorial/home.json';
  messages.push(...lintHomeEditorialSchema(data.homeEditorial, editorialPath));
  for (const field of ['dynasties', 'collections', 'events'] as const) {
    const ids = data.homeEditorial[field] ?? [];
    if (new Set(ids).size !== ids.length)
      messages.push({ level: 'error', path: editorialPath, message: `${field} 不能有重复推荐` });
  }
  for (const id of data.homeEditorial.dynasties)
    if (!dynastyIds.has(id)) messages.push({ level: 'error', path: editorialPath, message: `推荐朝代不存在 ${id}` });
  for (const id of data.homeEditorial.collections)
    if (!data.collections.has(id))
      messages.push({ level: 'error', path: editorialPath, message: `推荐群像不存在或未发布 ${id}` });
  for (const id of data.homeEditorial.events ?? [])
    if (!data.events.has(id))
      messages.push({ level: 'error', path: editorialPath, message: `推荐事件不存在或未发布 ${id}` });
  return messages;
}

export function resolveCollectionRelationKey(
  relations: ReadonlyMap<string, RelationMerge>,
  ref: { source: string; target: string; type: string },
): string | undefined {
  const forward = [ref.source, ref.target, ref.type].join('\0');
  if (relations.has(forward)) return forward;
  const reverse = [ref.target, ref.source, ref.type].join('\0');
  const other = relations.get(reverse);
  return other && !other.directed ? reverse : undefined;
}

// ---------------------------------------------------------------------------
// Q3 群像视图质量门禁。口径见 docs/内容规划.md 第三节 Q3。
// ---------------------------------------------------------------------------

/**
 * 视图门禁的档位。Phase 0 以警告态上线；Phase 1 收官后切为 true，
 * 已清零的 13 项硬门禁按 error 处理并阻断 collections:check，
 * COLLECTION_VIEW_GATE_ADVISORY_CODES 中的 2 项软告警保留 warning。
 *
 * 门禁只由 collections:check 调用，不并入 lintCollections：人物、事件准入走 lintPipeline，并对 warning 做基线差分，
 * 人物批次给成员补上作品或关系后会带出群像侧的新 warning，而群像文件不在那些批次的文件域里。
 */
export const COLLECTION_VIEW_GATES_STRICT = true;

/** 占比一律用整数相乘比较，避免浮点边界。 */
export const COLLECTION_VIEW_GATE_THRESHOLDS = {
  /** 关系图多于 SPARSE_RELATIONS（8 条）才默认图态，所以 9 条起必须声明 relations 视图。 */
  relationsGraphEdges: 9,
  groupMinMembers: 10,
  worksMinAuthors: 3,
  worksMinWorks: 3,
  featuredFullMembers: 5,
  featuredFullCount: 3,
} as const;

/** 清单与统计里的固定顺序：先视图，再字段；标签三项排最后，它们由 P1-H1 的标签清洗收口。 */
export const COLLECTION_VIEW_GATE_CODES = [
  'RELATIONS_INCOMPLETE',
  'RELATIONS_VIEW_MISSING',
  'WORKS_BELOW_THRESHOLD',
  'WORKS_VIEW_MISSING',
  'GROUPS_MISSING',
  'GROUPS_ORDER_SPLIT',
  'GROUPS_COVERAGE',
  'ROUTE_MISSING_COORDS',
  'FEATURED_MISSING',
  'PATH_MISSING',
  'EVENTS_VIEW_MISSING',
  'EVENTS_SINGLE',
  'TAG_UNKNOWN',
  'TAGS_MISSING',
  'FAMILY_REGION_MISSING',
] as const;

export type CollectionViewGateCode = (typeof COLLECTION_VIEW_GATE_CODES)[number];

/**
 * 严格态下仍保留为 warning 的软告警项：
 * - ROUTE_MISSING_COORDS：待 Phase 2（P2-P1 / P2-C2）补齐地点坐标后再视情况收严；
 * - EVENTS_SINGLE：按 docs/内容规划.md Q3 口径长期作为内容完善提示。
 */
export const COLLECTION_VIEW_GATE_ADVISORY_CODES: ReadonlySet<CollectionViewGateCode> = new Set([
  'ROUTE_MISSING_COORDS',
  'EVENTS_SINGLE',
]);

export const COLLECTION_VIEW_GATE_LABELS: Record<CollectionViewGateCode, string> = {
  RELATIONS_INCOMPLETE: 'relations 引用不完备',
  RELATIONS_VIEW_MISSING: '≥ 9 条关系未开 relations 视图',
  WORKS_BELOW_THRESHOLD: 'works 未达准入线',
  WORKS_VIEW_MISSING: 'works 达标而漏开',
  GROUPS_MISSING: '≥ 10 人未分组',
  GROUPS_ORDER_SPLIT: '分组 order 不连续',
  GROUPS_COVERAGE: '世家的分组覆盖率不足 2/3',
  ROUTE_MISSING_COORDS: 'route 节点缺坐标',
  FEATURED_MISSING: '缺 featuredMembers',
  PATH_MISSING: '缺 path',
  EVENTS_VIEW_MISSING: '有纪事未开 events 视图',
  EVENTS_SINGLE: 'events 仅 1 条纪事',
  TAG_UNKNOWN: 'tags 不在受控词表',
  TAGS_MISSING: '缺 tags',
  FAMILY_REGION_MISSING: '世家缺郡望地域标签',
};

export interface CollectionViewGateProblem {
  code: CollectionViewGateCode;
  message: string;
}

export interface CollectionRelationEdgeRef {
  source: string;
  target: string;
  type: string;
}

export interface CollectionUnattachedEvent {
  id: string;
  name: string;
  year: number;
  /** 群像成员或关联人物里的参与者 */
  personIds: string[];
}

/** 一组已发布群像的视图事实。门禁告警与 collections:gaps 的缺口清单都从这里出，两边不会对不上。 */
export interface CollectionViewAudit {
  id: string;
  path: string;
  name: string;
  /** tags 含「世家大族」 */
  family: boolean;
  memberCount: number;
  relatedCount: number;
  views: CollectionView[];
  relations: {
    declared: boolean;
    /** 两端都落在成员与关联人物之内的已核验边 */
    verified: number;
    /** 其中已被 relations 引用并能解析的边 */
    cited: number;
    missing: CollectionRelationEdgeRef[];
  };
  works: {
    declared: boolean;
    authors: number;
    total: number;
    /** 有作品成员占正式成员的比例 */
    authorShare: number;
    /** 有作品成员 ≥ 3 人、作品 ≥ 3 件、占比 ≥ 30%，三条同时满足 */
    meetsThreshold: boolean;
    /** 作者占比 ≥ 50%，是优质线而不是准入线 */
    meetsQualityLine: boolean;
  };
  groups: {
    defined: number;
    grouped: number;
    coverage: number;
    /** 成员的阅读顺序被别的组或未分组成员隔开的分组 */
    split: string[];
  };
  route: {
    declared: boolean;
    steps: number;
    /** placeId 缺失或解析不到坐标的节点数 */
    missingCoords: number;
  };
  featured: number;
  paths: number;
  events: {
    declared: boolean;
    attached: number;
    /** 成员或关联人物参与过、群像尚未挂接的已发布纪事 */
    unattached: CollectionUnattachedEvent[];
  };
  /** 词表加载后才查：词表外的 tags，以及命中的郡望地域标签 */
  tags: {
    unknown: string[];
    regions: string[];
  };
  problems: CollectionViewGateProblem[];
}

/** 标签门禁要查的两样：全部词条的 name，以及地域组的 name。词表未加载时返回 undefined，不做标签门禁。 */
export interface CollectionTagIndex {
  names: Set<string>;
  regions: string[];
}

export function collectionTagIndex(vocabulary: CollectionTagVocabulary | undefined): CollectionTagIndex | undefined {
  if (!vocabulary) return undefined;
  return {
    names: new Set(vocabulary.flatMap((group) => group.tags.map((tag) => tag.name))),
    regions: (vocabulary.find((group) => group.id === 'region')?.tags ?? []).map((tag) => tag.name),
  };
}

const COLLECTION_TAGS_PATH = 'pipeline/vocab/collection-tags.json';

/** 与前端 memberRoster 同一口径：按阅读顺序逐段渲染，同一个组再次出现就会重复标题。 */
function splitMemberGroups(members: RegistryCollection['members']): string[] {
  const seen = new Set<string>();
  const split = new Set<string>();
  let current: string | undefined;
  for (const member of [...members].sort((left, right) => left.order - right.order)) {
    if (member.groupId === current) continue;
    current = member.groupId;
    if (current === undefined) continue;
    if (seen.has(current)) split.add(current);
    seen.add(current);
  }
  return [...split];
}

function formatEdge(edge: CollectionRelationEdgeRef): string {
  return `${edge.source}→${edge.target}/${edge.type}`;
}

/** 形如「2/10 人（20.0%）」。 */
function shareText(numerator: number, denominator: number): string {
  return `${numerator}/${denominator} 人（${((numerator / denominator) * 100).toFixed(1)}%）`;
}

function auditCollectionViews(
  collection: RegistryCollection,
  path: string,
  people: ReadonlyMap<string, RegistryPerson>,
  merged: RelationMerge[],
  relationByKey: ReadonlyMap<string, RelationMerge>,
  placeById: ReadonlyMap<string, PlaceRecord>,
  eventsByPerson: ReadonlyMap<string, number[]>,
  orderedEvents: RegistryEvent[],
  tagIndex: CollectionTagIndex | undefined,
): CollectionViewAudit {
  const thresholds = COLLECTION_VIEW_GATE_THRESHOLDS;
  const views = collection.views;
  const has = (view: CollectionView) => views.includes(view);
  const members = collection.members;
  const memberIds = new Set(members.map((member) => member.id));
  const peopleIds = new Set([...memberIds, ...(collection.relatedPeople ?? []).map((item) => item.id)]);
  const family = collection.tags?.includes(FAMILY_COLLECTION_TAG) ?? false;

  const verified = merged.filter((relation) => peopleIds.has(relation.source) && peopleIds.has(relation.target));
  const citedKeys = new Set(
    (collection.relations ?? []).map((ref) => resolveCollectionRelationKey(relationByKey, ref)),
  );
  // 对外只给 source / target / type，与群像 relations 的写法一致，可以直接抄进文件。
  const missing = verified
    .filter((relation) => !citedKeys.has(relation.key))
    .map(({ source, target, type }) => ({ source, target, type }));

  let authors = 0;
  let worksTotal = 0;
  for (const member of members) {
    const count = (people.get(member.id)?.works ?? []).length;
    if (count > 0) authors += 1;
    worksTotal += count;
  }
  const worksMeetsThreshold =
    authors >= thresholds.worksMinAuthors &&
    worksTotal >= thresholds.worksMinWorks &&
    authors * 10 >= members.length * 3;
  const worksMeetsQualityLine = authors * 2 >= members.length;

  const groups = Array.isArray(collection.memberGroups) ? collection.memberGroups : [];
  const grouped = members.filter((member) => member.groupId !== undefined).length;
  const split = splitMemberGroups(members);

  // 与前端 projectRouteNodes 同一口径：placeId 要能解析到两个数的坐标才算有坐标。
  const hasCoords = (placeId: string | undefined): boolean => {
    const coords = placeId ? placeById.get(placeId)?.coords : undefined;
    return Array.isArray(coords) && coords.length === 2;
  };
  const routeSteps = Array.isArray(collection.route) ? collection.route : [];
  const coordless = routeSteps.filter((step) => !hasCoords(step.placeId));

  const featured = members.filter((member) => member.featured).length;
  const paths = Array.isArray(collection.path) ? collection.path.length : 0;

  const attachedIds = new Set(collection.events ?? []);
  const unattachedByEvent = new Map<number, string[]>();
  for (const personId of peopleIds) {
    for (const index of eventsByPerson.get(personId) ?? []) {
      if (attachedIds.has(orderedEvents[index].id)) continue;
      const list = unattachedByEvent.get(index);
      if (list) list.push(personId);
      else unattachedByEvent.set(index, [personId]);
    }
  }
  // orderedEvents 已按年份、id 排好，按事件下标回排即得纪年时间序。
  const unattached = [...unattachedByEvent.entries()]
    .sort(([left], [right]) => left - right)
    .map(([index, personIds]) => {
      const event = orderedEvents[index];
      return { id: event.id, name: event.name, year: event.year, personIds };
    });

  const problems: CollectionViewGateProblem[] = [];
  const add = (code: CollectionViewGateCode, message: string): void => {
    problems.push({ code, message });
  };

  if (missing.length > 0) {
    const preview = missing.slice(0, 12).map(formatEdge).join('、');
    add(
      'RELATIONS_INCOMPLETE',
      `成员与关联人物之间已核验关系 ${verified.length} 条，relations 只引用 ${verified.length - missing.length} 条，漏 ${missing.length} 条：${preview}${
        missing.length > 12 ? ' 等' : ''
      }；逐条清单见 npm run collections:gaps -- --audit`,
    );
  }
  if (!has('relations') && verified.length >= thresholds.relationsGraphEdges) {
    add('RELATIONS_VIEW_MISSING', `成员与关联人物之间已有 ${verified.length} 条已核验关系，未声明 relations 视图`);
  }

  if (has('works') && !worksMeetsThreshold) {
    add(
      'WORKS_BELOW_THRESHOLD',
      `声明了 works 视图但未达准入线（有作品成员 ≥ ${thresholds.worksMinAuthors} 人、作品 ≥ ${thresholds.worksMinWorks} 件、占比 ≥ 30%）：有作品成员 ${shareText(authors, members.length)}，作品 ${worksTotal} 件`,
    );
  }
  if (!has('works') && worksMeetsThreshold && worksMeetsQualityLine) {
    add(
      'WORKS_VIEW_MISSING',
      `有作品成员 ${shareText(authors, members.length)}，作品 ${worksTotal} 件，已达准入线且作者过半，未开 works 视图`,
    );
  }

  if (members.length >= thresholds.groupMinMembers && groups.length === 0) {
    add(
      'GROUPS_MISSING',
      `${members.length} 名成员未设 memberGroups（≥ ${thresholds.groupMinMembers} 人的群像必须分组）`,
    );
  }
  if (groups.length > 0 && split.length > 0) {
    add('GROUPS_ORDER_SPLIT', `分组 ${split.join('、')} 的成员 order 不连续，同一组的标题会重复出现`);
  }
  if (family && grouped * 3 < members.length * 2) {
    add(
      'GROUPS_COVERAGE',
      groups.length === 0
        ? `世家大族未设 memberGroups，${members.length} 名成员都未归组；按房支或世代分组，覆盖率须 ≥ 2/3`
        : `世家大族分组覆盖率 ${grouped}/${members.length}，低于 2/3`,
    );
  }

  if (has('route') && coordless.length > 0) {
    const labels = coordless.map((step) => `${step.order}. ${step.placeName}`);
    add(
      'ROUTE_MISSING_COORDS',
      `route 视图有 ${coordless.length}/${routeSteps.length} 个节点的 placeId 解析不到坐标，会回退成序列折线：${labels.join('、')}`,
    );
  }

  const featuredRequired = members.length >= thresholds.featuredFullMembers ? thresholds.featuredFullCount : 1;
  if (featured < featuredRequired) {
    add(
      'FEATURED_MISSING',
      featured === 0
        ? `没有 featured: true 的代表成员${featuredRequired > 1 ? `（≥ ${thresholds.featuredFullMembers} 人的群像取 ${featuredRequired} 名）` : ''}`
        : `代表成员 ${featured} 名，≥ ${thresholds.featuredFullMembers} 人的群像应取 ${featuredRequired} 名`,
    );
  }

  if (paths === 0) add('PATH_MISSING', '没有探索路径 path，published 群像至少 1 条');

  if (attachedIds.size > 0 && !has('events')) {
    add('EVENTS_VIEW_MISSING', `已挂 ${attachedIds.size} 条纪事，未声明 events 视图`);
  }
  if (has('events') && attachedIds.size === 1)
    add('EVENTS_SINGLE', 'events 视图仅 1 条纪事，待从成员已关联的纪事中补挂');

  // 标签口径见 docs/内容规划.md Q2：tags 只能取词表内的值，一题一个身份标签加若干主题标签，世家另带郡望地域标签。
  const tags = collection.tags ?? [];
  const unknown = tagIndex ? tags.filter((tag) => !tagIndex.names.has(tag)) : [];
  const regions = tagIndex ? tags.filter((tag) => tagIndex.regions.includes(tag)) : [];
  if (tagIndex) {
    if (unknown.length > 0) {
      add(
        'TAG_UNKNOWN',
        `tags 里有 ${unknown.length} 个不在受控词表 ${COLLECTION_TAGS_PATH}：${unknown.join('、')}；题目异名进 aliases，能对应词表的替换，其余删除`,
      );
    }
    if (!family && tags.length === 0) {
      add('TAGS_MISSING', `published 群像没有 tags；按受控词表 ${COLLECTION_TAGS_PATH} 取一个身份标签与若干主题标签`);
    }
    if (family && regions.length === 0) {
      add(
        'FAMILY_REGION_MISSING',
        `世家大族缺郡望地域标签；从受控词表 ${COLLECTION_TAGS_PATH} 的地域组取一个：${tagIndex.regions.join('、')}`,
      );
    }
  }

  return {
    id: collection.id,
    path,
    name: collection.name,
    family,
    memberCount: members.length,
    relatedCount: peopleIds.size - memberIds.size,
    views,
    relations: {
      declared: has('relations'),
      verified: verified.length,
      cited: verified.length - missing.length,
      missing,
    },
    works: {
      declared: has('works'),
      authors,
      total: worksTotal,
      authorShare: Math.round((authors / members.length) * 1000) / 1000,
      meetsThreshold: worksMeetsThreshold,
      meetsQualityLine: worksMeetsQualityLine,
    },
    groups: {
      defined: groups.length,
      grouped,
      coverage: Math.round((grouped / members.length) * 1000) / 1000,
      split,
    },
    route: { declared: has('route'), steps: routeSteps.length, missingCoords: coordless.length },
    featured,
    paths,
    events: { declared: has('events'), attached: attachedIds.size, unattached },
    tags: { unknown, regions },
    problems,
  };
}

/** 全部已发布群像的视图事实，按 id 排序。 */
export function analyzeCollectionViewGates(data: PipelineData): CollectionViewAudit[] {
  const merged = mergeTopicRelations(data.topics, data.crossTopicKin).relations;
  const relationByKey = new Map(merged.map((relation) => [relation.key, relation]));
  const placeById = new Map((data.places ?? []).map((place) => [place.id, place]));
  const orderedEvents = [...data.events.values()].sort(
    (left, right) => left.year - right.year || left.id.localeCompare(right.id),
  );
  const eventsByPerson = new Map<string, number[]>();
  orderedEvents.forEach((event, index) => {
    const participants = new Set([...(event.people ?? []), ...(event.commanders ?? []).map((item) => item.id)]);
    for (const personId of participants) {
      const list = eventsByPerson.get(personId);
      if (list) list.push(index);
      else eventsByPerson.set(personId, [index]);
    }
  });
  const tagIndex = collectionTagIndex(data.collectionTags);
  return [...data.collections.values()]
    .sort((left, right) => left.id.localeCompare(right.id))
    .map((collection) =>
      auditCollectionViews(
        collection,
        data.collectionPaths.get(collection.id) ?? `content/collections/${collection.id}.md`,
        data.people,
        merged,
        relationByKey,
        placeById,
        eventsByPerson,
        orderedEvents,
        tagIndex,
      ),
    );
}

/** 门禁告警的级别：警告态一律 warning；错误态下除软告警项外均为 error。 */
export function collectionViewGateLevel(
  strict: boolean = COLLECTION_VIEW_GATES_STRICT,
  code?: CollectionViewGateCode,
): LintMessage['level'] {
  if (!strict) return 'warning';
  if (code && COLLECTION_VIEW_GATE_ADVISORY_CODES.has(code)) return 'warning';
  return 'error';
}

/** message 以 [COLLECTION_<code>] 开头，便于按类统计。 */
export function collectionViewGateMessages(
  audit: CollectionViewAudit[],
  strict: boolean = COLLECTION_VIEW_GATES_STRICT,
): LintMessage[] {
  return audit.flatMap((entry) =>
    entry.problems.map((problem) => ({
      level: collectionViewGateLevel(strict, problem.code),
      path: entry.path,
      message: `[COLLECTION_${problem.code}] ${problem.message}`,
    })),
  );
}

/** P1-G1 非世家大题治理的范围：三部分都只取非世家，并集去重后交给主控写进派发 Prompt。 */
export interface CollectionP1G1Scope {
  ids: string[];
  /** ≥ 10 人的非世家组，按成员数取全集，不随分组补齐而缩水 */
  large: string[];
  /** 图内 ≥ 9 条边而未开 relations 视图 */
  relationsViewMissing: string[];
  /** 已核验边 ≥ 9 条且已声明 relations 视图 */
  relationsDeclared: string[];
}

export function p1g1Scope(audit: CollectionViewAudit[]): CollectionP1G1Scope {
  const nonFamily = audit.filter((entry) => !entry.family);
  const dense = nonFamily.filter(
    (entry) => entry.relations.verified >= COLLECTION_VIEW_GATE_THRESHOLDS.relationsGraphEdges,
  );
  const large = nonFamily
    .filter((entry) => entry.memberCount >= COLLECTION_VIEW_GATE_THRESHOLDS.groupMinMembers)
    .map((entry) => entry.id);
  const relationsViewMissing = dense.filter((entry) => !entry.relations.declared).map((entry) => entry.id);
  const relationsDeclared = dense.filter((entry) => entry.relations.declared).map((entry) => entry.id);
  return {
    ids: [...new Set([...large, ...relationsViewMissing, ...relationsDeclared])].sort(),
    large,
    relationsViewMissing,
    relationsDeclared,
  };
}

export interface CollectionViewGateSummary {
  total: number;
  family: number;
  /** 至少有一项待治的群像 */
  flagged: number;
  problems: number;
  /** 每类待治涉及的群像数 */
  byCode: Record<CollectionViewGateCode, number>;
  relations: { verified: number; cited: number; missing: number };
  /** ≥ 10 人未分组，按是否世家拆开 */
  largeUngrouped: { nonFamily: number; family: number };
  /** 世家未设分组 / 设了分组但有成员未归组 */
  familyGroups: { withoutGroups: number; partial: number };
  /** 只统计已声明 works 的群像 */
  works: { declared: number; belowThreshold: number; belowHalf: number; singleAuthor: number; singleWork: number };
  route: { declared: number; plottable: number; missingSteps: number };
  withPath: number;
  featuredEmpty: number;
  /** 只统计已声明 events 的群像 */
  events: { declared: number; single: number; withUnattached: number };
  /** 已发布群像 tags 里的词表外词条：出现次数、去重个数，以及只被一组使用的个数（对应 F-39 的一次性散词） */
  tags: { withUnknown: number; unknownUses: number; unknownTerms: number; unknownSingles: number };
}

export function summarizeCollectionViewGates(audit: CollectionViewAudit[]): CollectionViewGateSummary {
  const byCode = Object.fromEntries(COLLECTION_VIEW_GATE_CODES.map((code) => [code, 0])) as Record<
    CollectionViewGateCode,
    number
  >;
  for (const entry of audit) {
    for (const code of new Set(entry.problems.map((problem) => problem.code))) byCode[code] += 1;
  }
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const declaredWorks = audit.filter((entry) => entry.works.declared);
  const declaredEvents = audit.filter((entry) => entry.events.declared);
  const declaredRoutes = audit.filter((entry) => entry.route.declared);
  const families = audit.filter((entry) => entry.family);
  const unknownUses = new Map<string, number>();
  for (const entry of audit) {
    for (const tag of new Set(entry.tags.unknown)) unknownUses.set(tag, (unknownUses.get(tag) ?? 0) + 1);
  }
  return {
    total: audit.length,
    family: families.length,
    flagged: audit.filter((entry) => entry.problems.length > 0).length,
    problems: sum(audit.map((entry) => entry.problems.length)),
    byCode,
    relations: {
      verified: sum(audit.map((entry) => entry.relations.verified)),
      cited: sum(audit.map((entry) => entry.relations.cited)),
      missing: sum(audit.map((entry) => entry.relations.missing.length)),
    },
    largeUngrouped: {
      nonFamily: audit.filter(
        (entry) =>
          !entry.family &&
          entry.memberCount >= COLLECTION_VIEW_GATE_THRESHOLDS.groupMinMembers &&
          entry.groups.defined === 0,
      ).length,
      family: families.filter(
        (entry) => entry.memberCount >= COLLECTION_VIEW_GATE_THRESHOLDS.groupMinMembers && entry.groups.defined === 0,
      ).length,
    },
    familyGroups: {
      withoutGroups: families.filter((entry) => entry.groups.defined === 0).length,
      partial: families.filter((entry) => entry.groups.defined > 0 && entry.groups.grouped < entry.memberCount).length,
    },
    works: {
      declared: declaredWorks.length,
      belowThreshold: declaredWorks.filter((entry) => !entry.works.meetsThreshold).length,
      belowHalf: declaredWorks.filter((entry) => !entry.works.meetsQualityLine).length,
      singleAuthor: declaredWorks.filter((entry) => entry.works.authors === 1).length,
      singleWork: declaredWorks.filter((entry) => entry.works.total === 1).length,
    },
    route: {
      declared: declaredRoutes.length,
      plottable: declaredRoutes.filter((entry) => entry.route.missingCoords === 0).length,
      missingSteps: sum(declaredRoutes.map((entry) => entry.route.missingCoords)),
    },
    withPath: audit.filter((entry) => entry.paths > 0).length,
    featuredEmpty: audit.filter((entry) => entry.featured === 0).length,
    events: {
      declared: declaredEvents.length,
      single: declaredEvents.filter((entry) => entry.events.attached === 1).length,
      withUnattached: audit.filter((entry) => entry.events.unattached.length > 0).length,
    },
    tags: {
      withUnknown: audit.filter((entry) => entry.tags.unknown.length > 0).length,
      unknownUses: sum(audit.map((entry) => entry.tags.unknown.length)),
      unknownTerms: unknownUses.size,
      unknownSingles: [...unknownUses.values()].filter((count) => count === 1).length,
    },
  };
}

function lintCandidates(data: PipelineData): LintMessage[] {
  const messages: LintMessage[] = [];
  for (const draft of data.topics) {
    const topicId = draft.meta.id;
    const path = `topics/${topicId}/candidates.json`;
    const entries = data.candidates.get(topicId) ?? [];
    messages.push(...lintCandidatesSchema(entries, path));
    const laneIds = new Set(draft.lanes.map((lane) => lane.id));
    const topicPeople = new Set(draft.people.map((person) => person.id));
    const seen = new Set<string>();

    for (const entry of entries) {
      if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) continue;
      messages.push(...lintCandidateEntry(entry, path, laneIds, topicPeople, data, seen));
    }
  }
  return messages;
}

function lintCandidateEntry(
  entry: CandidateEntry,
  path: string,
  laneIds: Set<string>,
  topicPeople: Set<string>,
  data: PipelineData,
  seen: Set<string>,
): LintMessage[] {
  const messages: LintMessage[] = [];
  const record = entry as unknown as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (!CANDIDATE_KEYS.has(key)) {
      messages.push({ level: 'warning', path, message: `${entry.id || '(无 id)'} 的字段 ${key} 不在候选台账中` });
    }
  }
  if (typeof entry.id !== 'string' || !CANDIDATE_ID.test(entry.id)) {
    messages.push({ level: 'error', path, message: `候选 id 不合法：${entry.id || '(空)'}` });
    return messages;
  }
  if (seen.has(entry.id)) {
    messages.push({ level: 'error', path, message: `候选 id 重复：${entry.id}` });
  }
  seen.add(entry.id);
  if (typeof entry.name !== 'string' || !entry.name.trim()) {
    messages.push({ level: 'error', path, message: `${entry.id} 缺少 name` });
  }
  if (typeof entry.seat !== 'string' || !laneIds.has(entry.seat)) {
    messages.push({ level: 'error', path, message: `${entry.id} 的 seat 不是本专题泳道` });
  }
  if (entry.status !== 'pending' && entry.status !== 'rejected') {
    messages.push({ level: 'error', path, message: `${entry.id} 的 status 只能是 pending 或 rejected` });
    return messages;
  }
  if (entry.status === 'pending') {
    if (typeof entry.anchor !== 'string' || !entry.anchor.trim()) {
      messages.push({ level: 'error', path, message: `${entry.id} 待核但缺少 anchor` });
    }
    if (!hasReliableSource(entry.sources)) {
      messages.push({ level: 'error', path, message: `${entry.id} 待核但没有 classic 或 modern 出处` });
    }
    if (data.people.has(entry.id)) {
      messages.push({ level: 'error', path, message: `${entry.id} 已有登记，简表写入后应移出候选台账` });
    }
    if (topicPeople.has(entry.id)) {
      messages.push({ level: 'error', path, message: `${entry.id} 已收入专题，应移出候选台账` });
    }
  }
  if (entry.status === 'rejected') {
    if (typeof entry.reason !== 'string' || !entry.reason.trim()) {
      messages.push({ level: 'error', path, message: `${entry.id} 已标不收但缺少 reason` });
    }
    if (topicPeople.has(entry.id)) {
      messages.push({ level: 'error', path, message: `${entry.id} 已标不收，但仍在专题 people 里` });
    }
    if (data.people.has(entry.id)) {
      messages.push({ level: 'error', path, message: `${entry.id} 已登记却标为不收，应从候选台账移除或重新说明` });
    }
  }
  return messages;
}

function connectedPeople(topic: Topic): Set<string> {
  const ids = new Set<string>();
  for (const rel of topic.relations) {
    ids.add(rel.source);
    ids.add(rel.target);
  }
  return ids;
}

export function lintPipeline(data: PipelineData, compiled: Topic[], catalog?: Catalog): LintMessage[] {
  const messages: LintMessage[] = [];
  if (catalog) {
    // HomeEditorial has its own schema and is checked by lintDiscovery below. The
    // catalog schema predates the editorial events list, so validate the derived
    // catalog fields there while keeping the source editorial contract complete.
    const catalogForSchema: Catalog = catalog.editorial
      ? {
          ...catalog,
          editorial: Object.fromEntries(
            Object.entries(catalog.editorial).filter(([key]) => key !== 'events'),
          ) as Catalog['editorial'],
        }
      : catalog;
    messages.push(...lintCatalogSchema(catalogForSchema, 'public/data/index.json'));
  }
  for (const topic of compiled) messages.push(...lintTopicSchema(topic, `public/data/${topic.meta.id}.json`));
  const regionIds = vocabSet(data.regions);
  const eraIds = vocabSet(data.eras);
  const themeIds = vocabSet(data.themes);
  const categoryIds = vocabSet(data.categories);
  const polityIds = vocabSet(data.polities);
  const placeIds = vocabSet(data.places ?? []);
  const usedPeople = new Set<string>();
  const approxGaps: string[] = [];
  const polityGaps: string[] = [];

  for (const person of data.people.values()) {
    const path = data.personPaths.get(person.id) ?? `pipeline/registry/people/${person.id}.json`;
    if (path.startsWith('pipeline/registry/people/') && !LEGACY_REGISTRY_PEOPLE_ALLOWLIST.has(person.id)) {
      messages.push({
        level: 'error',
        path,
        message: `禁止在 pipeline/registry/people/ 新增遗留 JSON；请建档至 content/<topic>/${person.id}.md`,
      });
    }
    messages.push(...lintRegistryPerson(person, categoryIds, polityIds, path, placeIds, data.people));
    for (const experience of person.experiences ?? []) {
      if (!experience.event) continue;
      const event = data.events.get(experience.event);
      if (!event) {
        messages.push({
          level: 'error',
          path,
          message: `经历 ${experience.id} 引用的公共事件不存在或未发布 ${experience.event}`,
        });
        continue;
      }
      const linked = [...(event.people ?? []), ...(event.commanders ?? []).map((commander) => commander.id)];
      if (!linked.includes(person.id)) {
        messages.push({
          level: 'error',
          path,
          message: `经历 ${experience.id} 引用的公共事件没有显式关联人物 ${person.id}`,
        });
      }
      if (
        experience.event &&
        (experience.year !== undefined || experience.endYear !== undefined || experience.place !== undefined)
      ) {
        messages.push({
          level: 'error',
          path,
          message: `经历 ${experience.id} 使用 event 时不得复制公共事件的 year/endYear/place`,
        });
      }
    }
    if (!person.profile) {
      if (person.birthAccuracy === 'approx' && person.birth !== undefined && !person.birthNote?.trim()) {
        approxGaps.push(`${person.id} 生年`);
      }
      if (person.deathAccuracy === 'approx' && person.death !== undefined && !person.deathNote?.trim()) {
        approxGaps.push(`${person.id} 卒年`);
      }
      if (!person.polity || person.polity.length === 0) polityGaps.push(person.id);
    }
  }
  if (approxGaps.length > 0) {
    messages.push({
      level: 'warning',
      path: 'registry/people',
      message: `约略年份缺少 note（${approxGaps.length} 处）：${approxGaps.join(' ')}`,
    });
  }
  if (polityGaps.length > 0) {
    messages.push({
      level: 'warning',
      path: 'registry/people',
      message: `登记缺 polity（${polityGaps.length} 人）：${polityGaps.join(' ')}`,
    });
  }

  for (const draft of data.topics) {
    const path = `topics/${draft.meta.id}`;
    if (!regionIds.has(draft.catalog.region)) {
      messages.push({ level: 'error', path, message: `region ${draft.catalog.region} 不在词表中` });
    }
    for (const era of draft.catalog.eras) {
      if (!eraIds.has(era)) {
        messages.push({ level: 'error', path, message: `era ${era} 不在词表中` });
      }
    }
    for (const theme of draft.catalog.themes) {
      if (!themeIds.has(theme)) {
        messages.push({ level: 'error', path, message: `theme ${theme} 不在词表中` });
      }
    }
    if (draft.catalog.eras.length === 0 || draft.catalog.themes.length === 0) {
      messages.push({ level: 'error', path, message: 'eras / themes 不能为空' });
    }

    const overlayIds = new Set<string>();
    for (const overlay of draft.people) {
      for (const key of Object.keys(overlay)) {
        if (!TOPIC_OVERLAY_KEYS.has(key)) {
          messages.push({
            level: 'error',
            path,
            message: `人物 ${overlay.id} 的专题 overlay 不允许覆盖字段 ${key}（仅允许 ${[...TOPIC_OVERLAY_KEYS].join('/')}）`,
          });
        }
      }
      if (overlayIds.has(overlay.id)) {
        messages.push({ level: 'error', path, message: `人物重复收录：${overlay.id}` });
      }
      overlayIds.add(overlay.id);
      usedPeople.add(overlay.id);
      if (!data.people.has(overlay.id)) {
        messages.push({ level: 'error', path, message: `人物未登记：${overlay.id}` });
      }
    }

    for (const rel of draft.relations) {
      if (!rel.note?.trim()) {
        messages.push({
          level: 'error',
          path: `${path}/relations`,
          message: `${rel.source}→${rel.target} 缺少 note`,
        });
      }
    }

    for (const view of draft.views) {
      if (!view.brief?.trim()) {
        messages.push({ level: 'error', path: `${path}/views/${view.id}`, message: '章节缺少 brief' });
      }
      if (!view.focus) {
        messages.push({ level: 'error', path: `${path}/views/${view.id}`, message: '章节缺少 focus' });
      }
    }
  }

  messages.push(...lintCandidates(data));
  messages.push(...lintEvents(data));
  messages.push(...lintPlaces(data));
  messages.push(...lintReignTitles(data));
  messages.push(...lintCollections(data));
  messages.push(...lintConcepts(data));
  messages.push(...lintPaths(data));
  messages.push(...lintDiscovery(data));
  for (const message of mergeTopicRelations(data.topics, data.crossTopicKin).messages) {
    if (message.message.includes('directed')) {
      messages.push(message);
      continue;
    }
    messages.push({
      ...message,
      level: 'warning',
      message: `[RELATION_CONFLICT] ${message.message}`,
    });
  }

  for (const topic of compiled) {
    const linked = connectedPeople(topic);
    const missing = topic.people
      .filter((person) => {
        const registry = data.people.get(person.id);
        return registry !== undefined && profileOf(registry) === 'full' && !linked.has(person.id);
      })
      .map((person) => person.id);
    if (missing.length > 0) {
      messages.push({
        level: 'warning',
        path: `topics/${topic.meta.id}`,
        message: `详表尚未写关系 ${missing.length} 人：${missing.join(' ')}`,
      });
    }
  }

  for (const id of data.people.keys()) {
    if (!usedPeople.has(id)) {
      messages.push({
        level: 'warning',
        path: data.personPaths.get(id) ?? `pipeline/registry/people/${id}.json`,
        message: '已登记但未被任何专题收录',
      });
    }
  }

  return messages;
}
