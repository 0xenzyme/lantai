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
import type { LintMessage, RegistryReadingPath } from './types';

export const PATH_MD_KEYS = [
  'id',
  'status',
  'title',
  'question',
  'summary',
  'tags',
  'featuredOrder',
  'readingMinutes',
  'steps',
  'next',
  'sources',
] as const;

export const PATH_DIR = 'paths';
export const PATH_TEMPLATE_NAME = '_template-path.md';
export const PATH_INDEX_NAME = 'paths.md';
export const PATH_TEMPLATE_PATH = `content/${PATH_TEMPLATE_NAME}`;
export const PATH_INDEX_PATH = `content/${PATH_INDEX_NAME}`;
export const PATH_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const PATH_TARGET_KINDS = new Set(['person', 'event', 'year', 'place', 'concept', 'collection', 'compare']);

export const PATH_TEMPLATE: RegistryReadingPath = {
  id: 'example-path',
  status: 'draft',
  title: '待填',
  question: '待填：读者带着什么问题进入这条线索？',
  summary: '待填。说明这条问题导读由哪几步组成。',
  readingMinutes: 3,
  steps: [
    {
      order: 1,
      title: '待填',
      summary: '待填。这一步要核对的史实或节点。',
      target: {
        kind: 'person',
        id: 'example-person',
        label: '查看人物',
      },
    },
  ],
  sources: [{ work: '待填', part: '待填', kind: 'classic' }],
};

export class PathMarkdownError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PathMarkdownError';
  }
}

export interface PathMarkdownFile {
  path: string;
  readingPath?: RegistryReadingPath;
  messages: LintMessage[];
}

export interface PathIndexRow {
  id: string;
  title: string;
  stepCount: number;
  readingMinutes: number;
}

export function formatPathMarkdown(readingPath: RegistryReadingPath): string {
  const front = stringifyFrontmatter(readingPath as unknown as Record<string, unknown>, PATH_MD_KEYS);
  const body = readingPath.body?.trim();
  return body ? `---\n${front}\n---\n\n${body}\n` : `---\n${front}\n---\n`;
}

export function parsePathMarkdown(text: string, path: string): PathMarkdownFile {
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
    if (key !== 'body' && !PATH_MD_KEYS.includes(key as (typeof PATH_MD_KEYS)[number])) {
      messages.push({ level: 'error', path, message: `字段 ${key} 不在 ReadingPath 模板中` });
    }
  }
  if (parsed.status !== 'draft' && parsed.status !== 'published') {
    messages.push({ level: 'error', path, message: 'status 必须是 draft 或 published' });
  }
  for (const step of Array.isArray(parsed.steps) ? parsed.steps : []) {
    if (isRecord(step) && isRecord(step.target) && !PATH_TARGET_KINDS.has(String(step.target.kind))) {
      messages.push({ level: 'error', path, message: `未知 target.kind ${String(step.target.kind)}` });
    }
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
  const readingPath = parsed as unknown as RegistryReadingPath;
  if (typeof readingPath.id !== 'string') readingPath.id = '';
  const body = split.body.trim();
  if (body) readingPath.body = body;
  const filename = path.split('/').pop()?.replace(/\.md$/, '');
  if (filename && !filename.startsWith('_')) {
    if (!PATH_ID_PATTERN.test(readingPath.id ?? '')) {
      messages.push({ level: 'error', path, message: `id 不合法：${String(readingPath.id || '(空)')}` });
    } else if (readingPath.id !== filename) {
      messages.push({ level: 'error', path, message: `id ${readingPath.id} 与文件名不一致` });
    }
  }
  if (messages.length === 0 && formatPathMarkdown(readingPath) !== normalized) {
    messages.push({ level: 'error', path, message: '格式与模板不一致，运行 npm run paths:format' });
  }
  return { path, readingPath, messages };
}

export function coercePathMarkdown(text: string): { formatted?: string; error?: string } {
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
  const unknown = Object.keys(parsed).find((key) => !PATH_MD_KEYS.includes(key as (typeof PATH_MD_KEYS)[number]));
  if (unknown) return { error: `文首含未知字段：${unknown}；不会自动丢弃` };
  const readingPath = parsed as unknown as RegistryReadingPath;
  const body = split.body.trim();
  if (body) readingPath.body = body;
  return { formatted: formatPathMarkdown(readingPath) };
}

export function publishedPathMarkdown(files: PathMarkdownFile[]): PathMarkdownFile[] {
  return files.filter(
    (file) => file.readingPath?.status === 'published' && !file.path.split('/').pop()?.startsWith('_'),
  );
}

export function pathIndexRows(files: PathMarkdownFile[]): PathIndexRow[] | undefined {
  const published = publishedPathMarkdown(files);
  if (published.some((file) => !file.readingPath || file.messages.some((message) => message.level === 'error'))) {
    return undefined;
  }
  return published
    .map((file) => ({
      id: file.readingPath!.id,
      title: file.readingPath!.title,
      stepCount: Array.isArray(file.readingPath!.steps) ? file.readingPath!.steps.length : 0,
      readingMinutes: file.readingPath!.readingMinutes,
    }))
    .sort((left, right) => left.id.localeCompare(right.id));
}

export function formatPathIndex(rows: PathIndexRow[]): string {
  return [
    '# 问题导读切片索引',
    '',
    '本文件是 `content/paths/` 的已发布问题导读切片索引。由 `pipeline/paths-cli.ts` 生成。',
    '',
    '| id | 标题 | 步数 | 阅读时长（分） |',
    '| --- | --- | --- | --- |',
    ...rows.map(
      (row) =>
        `| [${row.id}](${PATH_DIR}/${row.id}.md) | ${tableCell(row.title)} | ${row.stepCount} | ${row.readingMinutes} |`,
    ),
    '',
  ].join('\n');
}

export function readPathMarkdown(contentRoot: string): PathMarkdownFile[] {
  const files: PathMarkdownFile[] = [];
  const directory = join(contentRoot, PATH_DIR);
  const indexFull = join(contentRoot, PATH_INDEX_NAME);
  const templateFull = join(contentRoot, PATH_TEMPLATE_NAME);
  if (existsSync(templateFull)) {
    const parsed = parsePathMarkdown(readFileSync(templateFull, 'utf8'), PATH_TEMPLATE_PATH);
    if (readFileSync(templateFull, 'utf8').replace(/\r\n/g, '\n') !== formatPathMarkdown(PATH_TEMPLATE)) {
      parsed.messages.push({
        level: 'error',
        path: PATH_TEMPLATE_PATH,
        message: '模板与 path-md.ts 不一致',
      });
    }
    files.push(parsed);
  } else if (existsSync(directory)) {
    files.push({
      path: PATH_TEMPLATE_PATH,
      messages: [{ level: 'error', path: PATH_TEMPLATE_PATH, message: '缺少模板文件' }],
    });
  }
  if (!existsSync(directory)) {
    if (existsSync(indexFull)) {
      files.push({
        path: PATH_INDEX_PATH,
        messages: [{ level: 'error', path: PATH_INDEX_PATH, message: '有索引但没有目录' }],
      });
    }
    return files;
  }
  const paths = readdirSync(directory)
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((name) => {
      const path = `content/${PATH_DIR}/${name}`;
      return name.startsWith('_')
        ? { path, messages: [{ level: 'error' as const, path, message: '模板放在 content/ 根目录' }] }
        : parsePathMarkdown(readFileSync(join(directory, name), 'utf8'), path);
    });
  files.push(...paths);
  const rows = pathIndexRows(paths);
  if (!rows) {
    files.push({
      path: PATH_INDEX_PATH,
      messages: [{ level: 'error', path: PATH_INDEX_PATH, message: 'ReadingPath 文件未通过，索引暂不核对' }],
    });
    return files;
  }
  if (!existsSync(indexFull)) {
    files.push({
      path: PATH_INDEX_PATH,
      messages: [{ level: 'error', path: PATH_INDEX_PATH, message: '缺少索引' }],
    });
  } else if (readFileSync(indexFull, 'utf8').replace(/\r\n/g, '\n') !== formatPathIndex(rows)) {
    files.push({
      path: PATH_INDEX_PATH,
      messages: [{ level: 'error', path: PATH_INDEX_PATH, message: '索引与 ReadingPath 文件不一致' }],
    });
  }
  return files;
}
