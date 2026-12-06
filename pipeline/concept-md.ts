import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  SOURCE_KEYS,
  SOURCE_KINDS,
  isRecord,
  normalizeNewlines,
  parseFrontmatter,
  splitMarkdown,
  stringifyFrontmatter,
  tableCell,
} from './frontmatter';
import type { LintMessage, RegistryConcept } from './types';

export const CONCEPT_MD_KEYS = [
  'id',
  'status',
  'name',
  'aliases',
  'category',
  'summary',
  'dynasties',
  'proponents',
  'opponents',
  'evolution',
  'events',
  'collections',
  'sources',
] as const;

export const CONCEPT_DIR = 'concepts';
export const CONCEPT_TEMPLATE_NAME = '_template-concept.md';
export const CONCEPT_INDEX_NAME = 'concepts.md';
export const CONCEPT_TEMPLATE_PATH = `content/${CONCEPT_TEMPLATE_NAME}`;
export const CONCEPT_INDEX_PATH = `content/${CONCEPT_INDEX_NAME}`;
export const CONCEPT_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const CONCEPT_CATEGORIES = new Set(['politics', 'economy', 'selection', 'military', 'thought']);

export const CONCEPT_TEMPLATE: RegistryConcept = {
  id: 'example-concept',
  status: 'draft',
  name: '待填',
  category: 'politics',
  summary: '待填。概括该制度或概念的核心机制与历史影响。',
  dynasties: ['qin'],
  sources: [{ work: '待填', part: '待填', kind: 'classic' }],
};

export class ConceptMarkdownError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConceptMarkdownError';
  }
}

export interface ConceptMarkdownFile {
  path: string;
  concept?: RegistryConcept;
  messages: LintMessage[];
}

export interface ConceptIndexRow {
  id: string;
  name: string;
  category: string;
  dynastyCount: number;
}

export function formatConceptMarkdown(concept: RegistryConcept): string {
  const front = stringifyFrontmatter(concept as unknown as Record<string, unknown>, CONCEPT_MD_KEYS);
  const body = concept.body?.trim();
  return body ? `---\n${front}\n---\n\n${body}\n` : `---\n${front}\n---\n`;
}

export function parseConceptMarkdown(text: string, path: string): ConceptMarkdownFile {
  const messages: LintMessage[] = [];
  const normalized = normalizeNewlines(text);
  const split = splitMarkdown(normalized);
  if (!split) return { path, messages: [{ level: 'error', path, message: '缺少文首' }] };
  let parsed: unknown;
  try {
    parsed = parseFrontmatter(split.front);
  } catch (error) {
    return {
      path,
      messages: [
        { level: 'error', path, message: `文首无法解析：${error instanceof Error ? error.message : String(error)}` },
      ],
    };
  }
  if (!isRecord(parsed)) return { path, messages: [{ level: 'error', path, message: '文首必须是字段表' }] };
  if (Object.hasOwn(parsed, 'body')) {
    messages.push({ level: 'error', path, message: 'body 写在正文，不要写进文首' });
  }
  for (const key of Object.keys(parsed)) {
    if (key !== 'body' && !CONCEPT_MD_KEYS.includes(key as (typeof CONCEPT_MD_KEYS)[number])) {
      messages.push({ level: 'error', path, message: `字段 ${key} 不在 Concept 模板中` });
    }
  }
  if (parsed.status !== 'draft' && parsed.status !== 'published') {
    messages.push({ level: 'error', path, message: 'status 必须是 draft 或 published' });
  }
  if (!CONCEPT_CATEGORIES.has(String(parsed.category))) {
    messages.push({
      level: 'error',
      path,
      message: `category 必须是 ${[...CONCEPT_CATEGORIES].join('、')}`,
    });
  }
  if (parsed.sources !== undefined) {
    if (!Array.isArray(parsed.sources)) {
      messages.push({ level: 'error', path, message: 'sources 必须是数组' });
    } else {
      for (const source of parsed.sources) {
        if (!isRecord(source)) {
          messages.push({ level: 'error', path, message: 'sources 出处必须是字段表' });
          continue;
        }
        for (const key of Object.keys(source)) {
          if (!SOURCE_KEYS.includes(key as (typeof SOURCE_KEYS)[number])) {
            messages.push({ level: 'error', path, message: `sources 出处字段 ${key} 不在模板中` });
          }
        }
        if (source.kind !== undefined && !SOURCE_KINDS.has(String(source.kind))) {
          messages.push({ level: 'error', path, message: 'sources 出处 kind 必须是 classic、modern 或 database' });
        }
      }
    }
  }
  const concept = parsed as unknown as RegistryConcept;
  if (typeof concept.id !== 'string') concept.id = '';
  const body = split.body.trim();
  if (body) concept.body = body;
  const filename = path.split('/').pop()?.replace(/\.md$/, '');
  if (filename && !filename.startsWith('_')) {
    if (!CONCEPT_ID_PATTERN.test(concept.id ?? '')) {
      messages.push({ level: 'error', path, message: `id 不合法：${String(concept.id || '(空)')}` });
    } else if (concept.id !== filename) {
      messages.push({ level: 'error', path, message: `id ${concept.id} 与文件名不一致` });
    }
  }
  if (messages.length === 0 && formatConceptMarkdown(concept) !== normalized) {
    messages.push({ level: 'error', path, message: '格式与模板不一致，运行 npm run concepts:format' });
  }
  return { path, concept, messages };
}

export function coerceConceptMarkdown(text: string): { formatted?: string; error?: string } {
  const normalized = normalizeNewlines(text);
  const split = splitMarkdown(normalized);
  if (!split) return { error: '缺少文首' };
  let parsed: unknown;
  try {
    parsed = parseFrontmatter(split.front);
  } catch (error) {
    return { error: `文首无法解析：${error instanceof Error ? error.message : String(error)}` };
  }
  if (!isRecord(parsed)) return { error: '文首必须是字段表' };
  if (Object.hasOwn(parsed, 'body')) return { error: 'body 必须只保留在正文，请先移出文首' };
  const unknown = Object.keys(parsed).find((key) => !CONCEPT_MD_KEYS.includes(key as (typeof CONCEPT_MD_KEYS)[number]));
  if (unknown) return { error: `文首含未知字段：${unknown}；不会自动丢弃` };
  const concept = parsed as unknown as RegistryConcept;
  const body = split.body.trim();
  if (body) concept.body = body;
  return { formatted: formatConceptMarkdown(concept) };
}

export function publishedConceptMarkdown(files: ConceptMarkdownFile[]): ConceptMarkdownFile[] {
  return files.filter((file) => file.concept?.status === 'published' && !file.path.split('/').pop()?.startsWith('_'));
}

export function conceptIndexRows(files: ConceptMarkdownFile[]): ConceptIndexRow[] | undefined {
  const published = publishedConceptMarkdown(files);
  if (published.some((file) => !file.concept || file.messages.some((message) => message.level === 'error'))) {
    return undefined;
  }
  return published
    .map((file) => ({
      id: file.concept!.id,
      name: file.concept!.name,
      category: file.concept!.category,
      dynastyCount: Array.isArray(file.concept!.dynasties) ? file.concept!.dynasties.length : 0,
    }))
    .sort((left, right) => left.id.localeCompare(right.id));
}

export function formatConceptIndex(rows: ConceptIndexRow[]): string {
  return [
    '# 制度与概念索引',
    '',
    '本文件是 `content/concepts/` 的已发布制度概念索引。由 `pipeline/concepts-cli.ts` 生成。',
    '',
    '| id | 名称 | 分类 | 朝代跨度 |',
    '| --- | --- | --- | --- |',
    ...rows.map(
      (row) =>
        `| [${row.id}](${CONCEPT_DIR}/${row.id}.md) | ${tableCell(row.name)} | ${row.category} | ${row.dynastyCount} |`,
    ),
    '',
  ].join('\n');
}

export function readConceptMarkdown(contentRoot: string): ConceptMarkdownFile[] {
  const files: ConceptMarkdownFile[] = [];
  const directory = join(contentRoot, CONCEPT_DIR);
  const indexFull = join(contentRoot, CONCEPT_INDEX_NAME);
  const templateFull = join(contentRoot, CONCEPT_TEMPLATE_NAME);
  if (existsSync(templateFull)) {
    const parsed = parseConceptMarkdown(readFileSync(templateFull, 'utf8'), CONCEPT_TEMPLATE_PATH);
    if (readFileSync(templateFull, 'utf8').replace(/\r\n/g, '\n') !== formatConceptMarkdown(CONCEPT_TEMPLATE)) {
      parsed.messages.push({
        level: 'error',
        path: CONCEPT_TEMPLATE_PATH,
        message: '模板与 concept-md.ts 不一致',
      });
    }
    files.push(parsed);
  } else if (existsSync(directory)) {
    files.push({
      path: CONCEPT_TEMPLATE_PATH,
      messages: [{ level: 'error', path: CONCEPT_TEMPLATE_PATH, message: '缺少模板文件' }],
    });
  }
  if (!existsSync(directory)) {
    if (existsSync(indexFull)) {
      files.push({
        path: CONCEPT_INDEX_PATH,
        messages: [{ level: 'error', path: CONCEPT_INDEX_PATH, message: '有索引但没有目录' }],
      });
    }
    return files;
  }
  const concepts = readdirSync(directory)
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((name) => {
      const path = `content/${CONCEPT_DIR}/${name}`;
      return name.startsWith('_')
        ? { path, messages: [{ level: 'error' as const, path, message: '模板放在 content/ 根目录' }] }
        : parseConceptMarkdown(readFileSync(join(directory, name), 'utf8'), path);
    });
  files.push(...concepts);
  const rows = conceptIndexRows(concepts);
  if (!rows) {
    files.push({
      path: CONCEPT_INDEX_PATH,
      messages: [{ level: 'error', path: CONCEPT_INDEX_PATH, message: 'Concept 文件未通过，索引暂不核对' }],
    });
    return files;
  }
  if (!existsSync(indexFull)) {
    files.push({
      path: CONCEPT_INDEX_PATH,
      messages: [{ level: 'error', path: CONCEPT_INDEX_PATH, message: '缺少索引' }],
    });
  } else if (readFileSync(indexFull, 'utf8').replace(/\r\n/g, '\n') !== formatConceptIndex(rows)) {
    files.push({
      path: CONCEPT_INDEX_PATH,
      messages: [{ level: 'error', path: CONCEPT_INDEX_PATH, message: '索引与 Concept 文件不一致' }],
    });
  }
  return files;
}
