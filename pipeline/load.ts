import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { EventMarkdownError, publishedEventMarkdown, readEventMarkdown } from './event-md';
import { CollectionMarkdownError, readCollectionMarkdown } from './collection-md';
import { ConceptMarkdownError, readConceptMarkdown } from './concept-md';
import { PathMarkdownError, readPathMarkdown } from './path-md';
import { PersonMarkdownError, publishedPersonMarkdown, readContentMarkdown } from './person-md';
import { FAMILY_COLLECTION_TAG, FAMILY_COLLECTION_TAG_ID } from '../src/types';
import type {
  CollectionTagGroup,
  CollectionTagTerm,
  CollectionTagVocabulary,
  ComparePreset,
  DynastyProfile,
  HomeEditorial,
  PlaceRecord,
  RegistryConcept,
  RegistryReadingPath,
  ReignTitle,
  YearSlice,
} from '../src/types';
import type {
  CandidateFile,
  CrossTopicKin,
  CategoryFile,
  DynastyTerm,
  PipelineData,
  RegistryEvent,
  RegistryPerson,
  RegistryCollection,
  TopicDraft,
  VocabFile,
} from './types';

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

function listJsonFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json') && !entry.name.startsWith('_'))
    .map((entry) => join(dir, entry.name))
    .sort();
}

/**
 * 策展清单（对比预设、年份切片）：这里只认顶层形状，字段细节交给 editorial-check 按 schema 逐条报告。
 * 文件缺席返回 undefined 而不抛错，因为测试会拼出只含部分文件的管线目录；正式仓库缺文件由 editorial-check 报错。
 */
function readEditorialList<T>(path: string, key: string): T[] | undefined {
  if (!existsSync(path)) return undefined;
  const value = readJson<unknown>(path) as Record<string, unknown> | null;
  const items = value?.[key];
  if (!Array.isArray(items)) throw new Error(`${path} 必须包含 ${key} 数组`);
  return items as T[];
}

const COLLECTION_TAG_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** 目录按组 id 认筛选维度：体系组走一级切换，地域组只在世家视图出现，其余各组在专题视图各占一行。 */
export const COLLECTION_TAG_GROUP_IDS = ['system', 'identity', 'theme', 'region'] as const;

/**
 * 词表自身先过一遍，坏了就加载失败。词条 id 全表唯一，它兼作目录的 query 参数值；词条 name 全表唯一，
 * 它就是群像 tags 里的写法；体系组必须正好是「世家大族」，否则 ?tag=family 与前端常量会对不上。
 */
export function parseCollectionTagVocabulary(value: unknown, path: string): CollectionTagVocabulary {
  if (!Array.isArray(value)) throw new Error(`${path} 必须是分组数组`);
  const problems: string[] = [];
  const groupIds = new Set<string>();
  const termIds = new Set<string>();
  const names = new Set<string>();
  value.forEach((input: unknown, index: number) => {
    const at = `${path} 第 ${index + 1} 组`;
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      problems.push(`${at}不是对象`);
      return;
    }
    const group = input as Partial<CollectionTagGroup>;
    if (typeof group.id !== 'string' || !(COLLECTION_TAG_GROUP_IDS as readonly string[]).includes(group.id)) {
      problems.push(`${at}的 id 必须是 ${COLLECTION_TAG_GROUP_IDS.join('、')} 之一`);
    } else if (groupIds.has(group.id)) problems.push(`分组 id 重复：${group.id}`);
    else groupIds.add(group.id);
    if (typeof group.name !== 'string' || !group.name.trim()) problems.push(`${at}缺少 name`);
    if (!Array.isArray(group.tags) || group.tags.length === 0) {
      problems.push(`${at}的 tags 必须是非空数组`);
      return;
    }
    group.tags.forEach((input: unknown, termIndex: number) => {
      const termAt = `${at}第 ${termIndex + 1} 个词条`;
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        problems.push(`${termAt}不是对象`);
        return;
      }
      const term = input as Partial<CollectionTagTerm>;
      if (typeof term.id !== 'string' || !COLLECTION_TAG_ID.test(term.id)) {
        problems.push(`${termAt}的 id 必须是小写 kebab-case`);
      } else if (termIds.has(term.id)) problems.push(`词条 id 重复：${term.id}`);
      else termIds.add(term.id);
      if (typeof term.name !== 'string' || !term.name.trim()) problems.push(`${termAt}缺少 name`);
      else if (names.has(term.name)) problems.push(`词条 name 重复：${term.name}`);
      else names.add(term.name);
    });
  });
  const system = (value as Partial<CollectionTagGroup>[]).find((group) => group?.id === 'system');
  const systemTags = system?.tags as Partial<CollectionTagTerm>[] | undefined;
  if (!systemTags) problems.push(`${path} 缺少体系组 system`);
  else if (
    systemTags.length !== 1 ||
    systemTags[0].id !== FAMILY_COLLECTION_TAG_ID ||
    systemTags[0].name !== FAMILY_COLLECTION_TAG
  ) {
    problems.push(`${path} 的体系组必须正好是 ${FAMILY_COLLECTION_TAG_ID}／${FAMILY_COLLECTION_TAG} 一个词条`);
  }
  if (!(value as Partial<CollectionTagGroup>[]).some((group) => group?.id === 'region')) {
    problems.push(`${path} 缺少地域组 region`);
  }
  if (problems.length > 0) throw new Error(problems.join('\n'));
  return value as CollectionTagVocabulary;
}

export function loadPipeline(
  root: string,
  options: { allowEventIndexDrift?: boolean; allowTopicIndexDrift?: boolean } = {},
): PipelineData {
  const order = readJson<string[]>(join(root, 'topics.json'));
  if (!Array.isArray(order) || order.length === 0) {
    throw new Error('pipeline/topics.json 必须是非空的专题 id 列表');
  }

  const regions = readJson<VocabFile[]>(join(root, 'vocab/regions.json'));
  const eras = readJson<VocabFile[]>(join(root, 'vocab/eras.json'));
  const themes = readJson<VocabFile[]>(join(root, 'vocab/themes.json'));
  const categories = readJson<CategoryFile[]>(join(root, 'vocab/categories.json'));
  const polities = readJson<VocabFile[]>(join(root, 'vocab/polities.json'));
  const dynasties = readJson<DynastyTerm[]>(join(root, 'vocab/dynasties.json'));
  const reignTitlesPath = join(root, 'vocab/reign-titles.json');
  const reignTitles = existsSync(reignTitlesPath) ? readJson<ReignTitle[]>(reignTitlesPath) : [];
  const placesPath = join(root, 'vocab/places.json');
  const places = existsSync(placesPath) ? readJson<PlaceRecord[]>(placesPath) : [];
  const collectionCategories = readJson<VocabFile[]>(join(root, 'vocab/collection-categories.json'));
  // 词表缺席时返回 undefined：测试与工具会拼出只含部分文件的管线目录。正式仓库缺文件由 collections:check 报错。
  const collectionTagsPath = join(root, 'vocab/collection-tags.json');
  const collectionTags = existsSync(collectionTagsPath)
    ? parseCollectionTagVocabulary(readJson<unknown>(collectionTagsPath), 'pipeline/vocab/collection-tags.json')
    : undefined;
  const dynastyProfiles = new Map<string, DynastyProfile>();
  const dynastyProfilePaths = new Map<string, string>();
  const profileDir = join(root, 'dynasties');
  for (const file of existsSync(profileDir) ? listJsonFiles(profileDir) : []) {
    const profile = readJson<DynastyProfile>(file);
    if (
      !profile.id ||
      profile.id !==
        file
          .replace(/\\/g, '/')
          .split('/')
          .pop()
          ?.replace(/\.json$/, '')
    ) {
      throw new Error(`${file} 的 DynastyProfile id 与文件名不一致`);
    }
    if (dynastyProfiles.has(profile.id)) throw new Error(`DynastyProfile id 重复：${profile.id}`);
    dynastyProfiles.set(profile.id, profile);
    dynastyProfilePaths.set(profile.id, `pipeline/dynasties/${profile.id}.json`);
  }
  const editorialPath = join(root, 'editorial/home.json');
  const homeEditorial = existsSync(editorialPath)
    ? readJson<HomeEditorial>(editorialPath)
    : { dynasties: [], collections: [] };
  const comparePresets = readEditorialList<ComparePreset>(join(root, 'editorial/compare-presets.json'), 'presets');
  const yearSlices = readEditorialList<YearSlice>(join(root, 'editorial/year-slices.json'), 'slices');

  const people = new Map<string, RegistryPerson>();
  const personPaths = new Map<string, string>();
  for (const file of listJsonFiles(join(root, 'registry/people'))) {
    const person = readJson<RegistryPerson>(file);
    const expectedId = file
      .replace(/\\/g, '/')
      .split('/')
      .pop()
      ?.replace(/\.json$/, '');
    if (!person.id) throw new Error(`${file} 缺少 id`);
    if (expectedId && person.id !== expectedId) {
      throw new Error(`${file} 的 id ${person.id} 与文件名不一致`);
    }
    if (people.has(person.id)) throw new Error(`人物 id 重复：${person.id}`);
    people.set(person.id, person);
    personPaths.set(person.id, `pipeline/registry/people/${person.id}.json`);
  }

  const topics: TopicDraft[] = [];
  const candidates = new Map<string, CandidateFile['people']>();
  const seen = new Set<string>();
  for (const id of order) {
    const draft = readJson<TopicDraft>(join(root, 'topics', id, 'topic.json'));
    if (draft.meta.id !== id) {
      throw new Error(`专题 ${id} 的 meta.id 为 ${draft.meta.id}`);
    }
    if (seen.has(id)) throw new Error(`topics.json 中重复：${id}`);
    seen.add(id);
    topics.push(draft);

    const candidatePath = join(root, 'topics', id, 'candidates.json');
    const ledger = readJson<CandidateFile>(candidatePath);
    if (!ledger || !Array.isArray(ledger.people)) {
      throw new Error(`${candidatePath} 必须包含 people 数组`);
    }
    candidates.set(id, ledger.people);
  }

  const markdownFiles = readContentMarkdown(
    join(root, '..', 'content'),
    topics.map((topic) => ({
      id: topic.meta.id,
      title: topic.meta.title,
      people: topic.people.map((person) => person.id),
    })),
    { allowIndexDrift: options.allowTopicIndexDrift },
  );
  const markdownErrors: string[] = [];
  for (const file of markdownFiles) {
    for (const message of file.messages) {
      if (message.level === 'error') markdownErrors.push(`${message.path}: ${message.message}`);
    }
  }
  const seenMarkdown = new Map<string, string>();
  for (const file of publishedPersonMarkdown(markdownFiles)) {
    const id = file.person?.id;
    if (!id) continue;
    const previous = seenMarkdown.get(id);
    if (previous) markdownErrors.push(`人物 ${id} 同时在 ${previous} 和 ${file.path}`);
    else seenMarkdown.set(id, file.path);
    if (people.has(id)) markdownErrors.push(`人物 ${id} 同时在 pipeline/registry/people/${id}.json 和 ${file.path}`);
  }
  if (markdownErrors.length > 0) throw new PersonMarkdownError(markdownErrors.join('\n'));
  for (const file of publishedPersonMarkdown(markdownFiles)) {
    if (!file.person) continue;
    people.set(file.person.id, file.person);
    personPaths.set(file.person.id, file.path);
  }

  const events = new Map<string, RegistryEvent>();
  const eventPaths = new Map<string, string>();
  const eventFiles = readEventMarkdown(join(root, '..', 'content'));
  const eventErrors: string[] = [];
  for (const file of eventFiles) {
    if (options.allowEventIndexDrift && file.path === 'content/events.md') continue;
    for (const message of file.messages) {
      if (message.level === 'error') eventErrors.push(`${message.path}: ${message.message}`);
    }
  }
  const seenEvents = new Map<string, string>();
  for (const file of publishedEventMarkdown(eventFiles)) {
    const id = file.event?.id;
    if (!id) continue;
    const previous = seenEvents.get(id);
    if (previous) eventErrors.push(`事件 ${id} 同时在 ${previous} 和 ${file.path}`);
    else seenEvents.set(id, file.path);
  }
  if (eventErrors.length > 0) throw new EventMarkdownError(eventErrors.join('\n'));
  for (const file of publishedEventMarkdown(eventFiles)) {
    if (!file.event) continue;
    events.set(file.event.id, file.event);
    eventPaths.set(file.event.id, file.path);
  }

  const collections = new Map<string, RegistryCollection>();
  const collectionPaths = new Map<string, string>();
  const draftCollections = new Map<string, RegistryCollection>();
  const draftCollectionPaths = new Map<string, string>();
  const collectionFiles = readCollectionMarkdown(join(root, '..', 'content'));
  const collectionErrors: string[] = [];
  for (const file of collectionFiles) {
    for (const message of file.messages) {
      if (message.level === 'error') collectionErrors.push(`${message.path}: ${message.message}`);
    }
  }
  for (const file of collectionFiles) {
    const id = file.collection?.id;
    if (!id || file.path.split('/').pop()?.startsWith('_')) continue;
    const target = file.collection?.status === 'published' ? collections : draftCollections;
    const targetPaths = file.collection?.status === 'published' ? collectionPaths : draftCollectionPaths;
    if (collections.has(id) || draftCollections.has(id)) collectionErrors.push(`Collection id 重复：${id}`);
    if (target.has(id)) collectionErrors.push(`Collection id 重复：${id}`);
    target.set(id, file.collection!);
    targetPaths.set(id, file.path);
  }
  if (collectionErrors.length > 0) throw new CollectionMarkdownError(collectionErrors.join('\n'));

  const concepts = new Map<string, RegistryConcept>();
  const conceptPaths = new Map<string, string>();
  const draftConcepts = new Map<string, RegistryConcept>();
  const draftConceptPaths = new Map<string, string>();
  const conceptFiles = readConceptMarkdown(join(root, '..', 'content'));
  const conceptErrors: string[] = [];
  for (const file of conceptFiles) {
    for (const message of file.messages) {
      if (message.level === 'error') conceptErrors.push(`${message.path}: ${message.message}`);
    }
  }
  for (const file of conceptFiles) {
    const id = file.concept?.id;
    if (!id || file.path.split('/').pop()?.startsWith('_')) continue;
    const target = file.concept?.status === 'published' ? concepts : draftConcepts;
    const targetPaths = file.concept?.status === 'published' ? conceptPaths : draftConceptPaths;
    if (concepts.has(id) || draftConcepts.has(id)) conceptErrors.push(`Concept id 重复：${id}`);
    target.set(id, file.concept!);
    targetPaths.set(id, file.path);
  }
  if (conceptErrors.length > 0) throw new ConceptMarkdownError(conceptErrors.join('\n'));

  const paths = new Map<string, RegistryReadingPath>();
  const pathPaths = new Map<string, string>();
  const draftPaths = new Map<string, RegistryReadingPath>();
  const draftPathPaths = new Map<string, string>();
  const pathFiles = readPathMarkdown(join(root, '..', 'content'));
  const pathErrors: string[] = [];
  for (const file of pathFiles) {
    for (const message of file.messages) {
      if (message.level === 'error') pathErrors.push(`${message.path}: ${message.message}`);
    }
  }
  for (const file of pathFiles) {
    const id = file.readingPath?.id;
    if (!id || file.path.split('/').pop()?.startsWith('_')) continue;
    const target = file.readingPath?.status === 'published' ? paths : draftPaths;
    const targetPaths = file.readingPath?.status === 'published' ? pathPaths : draftPathPaths;
    if (paths.has(id) || draftPaths.has(id)) pathErrors.push(`ReadingPath id 重复：${id}`);
    target.set(id, file.readingPath!);
    targetPaths.set(id, file.path);
  }
  if (pathErrors.length > 0) throw new PathMarkdownError(pathErrors.join('\n'));

  return {
    order,
    regions,
    eras,
    themes,
    categories,
    polities,
    dynasties,
    reignTitles,
    places,
    dynastyProfiles,
    dynastyProfilePaths,
    homeEditorial,
    comparePresets,
    yearSlices,
    collectionCategories,
    collectionTags,
    people,
    personPaths,
    events,
    eventPaths,
    collections,
    collectionPaths,
    draftCollections,
    draftCollectionPaths,
    concepts,
    conceptPaths,
    draftConcepts,
    draftConceptPaths,
    paths,
    pathPaths,
    draftPaths,
    draftPathPaths,
    topics,
    crossTopicKin: existsSync(join(root, 'registry', 'cross-topic-kin.json'))
      ? readJson<CrossTopicKin[]>(join(root, 'registry', 'cross-topic-kin.json'))
      : [],
    candidates,
  };
}
