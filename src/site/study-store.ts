export const STUDY_STORAGE_KEY = 'lantai.study.v1';
export const STUDY_SCHEMA_VERSION = 1;

const MAX_BOOKMARKS = 500;
const MAX_COMPARISONS = 100;
const MAX_COMPARE_PEOPLE = 8;
const MIN_COMPARE_PEOPLE = 2;
const PROBE_KEY = '__lantai_study_probe__';

const BOOKMARK_KINDS = new Set<StudyBookmarkKind>(['person', 'event', 'collection', 'place', 'concept', 'path']);

const BOOKMARK_DIRECTORY: Record<StudyBookmarkKind, string> = {
  person: 'people',
  event: 'events',
  collection: 'collections',
  place: 'places',
  concept: 'concepts',
  path: 'paths',
};

const FOOTPRINT_BUCKETS: readonly StudyFootprintBucket[] = ['eras', 'collections', 'places', 'concepts', 'paths'];

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export interface StudyStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type StudyBookmarkKind = 'person' | 'event' | 'collection' | 'place' | 'concept' | 'path';

export interface StudyBookmark {
  kind: StudyBookmarkKind;
  id: string;
  title: string;
  href: string;
  subtitle?: string;
  savedAt: string;
}

export interface SavedComparison {
  id: string;
  title: string;
  people: string[];
  labels: string[];
  savedAt: string;
}

export type StudyFootprintBucket = 'eras' | 'collections' | 'places' | 'concepts' | 'paths';

export interface StudyFootprints {
  eras: string[];
  collections: string[];
  places: string[];
  concepts: string[];
  paths: string[];
}

export interface StudyState {
  version: 1;
  updatedAt: string;
  bookmarks: StudyBookmark[];
  comparisons: SavedComparison[];
  footprints: StudyFootprints;
}

export type ImportStudyBackupResult =
  | {
      ok: true;
      state: StudyState;
      addedBookmarks: number;
      addedComparisons: number;
      addedFootprints: number;
    }
  | {
      ok: false;
      error: string;
    };

/** 模块级内存回退存储：用于 SSR、无痕模式或存储抛出 SecurityError/QuotaExceededError 时保持会话可用。 */
const moduleMemoryStore = new Map<string, string | null>();
const storageFallbacks = new WeakMap<StudyStorageLike, Map<string, string | null>>();
const degradedStorages = new WeakSet<StudyStorageLike>();

function emptyFootprints(): StudyFootprints {
  return {
    eras: [],
    collections: [],
    places: [],
    concepts: [],
    paths: [],
  };
}

export function emptyStudyState(): StudyState {
  return {
    version: STUDY_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    bookmarks: [],
    comparisons: [],
    footprints: emptyFootprints(),
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function isSafeString(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && !DANGEROUS_KEYS.has(trimmed);
}

function sanitizeJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeJsonValue(item));
  }
  if (typeof value !== 'object' || value === null) {
    return value;
  }
  const clean: Record<string, unknown> = {};
  for (const key of Object.keys(value)) {
    if (DANGEROUS_KEYS.has(key)) continue;
    clean[key] = sanitizeJsonValue((value as Record<string, unknown>)[key]);
  }
  return clean;
}

function safeJsonParse(raw: string): { ok: true; value: unknown } | { ok: false } {
  try {
    const parsed: unknown = JSON.parse(raw, (key, val) => (DANGEROUS_KEYS.has(key) ? undefined : val));
    return { ok: true, value: sanitizeJsonValue(parsed) };
  } catch {
    return { ok: false };
  }
}

function resolveTargetStorage(storage?: StudyStorageLike): StudyStorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function fallbackBucketFor(target: StudyStorageLike | null): Map<string, string | null> {
  if (!target) return moduleMemoryStore;
  let map = storageFallbacks.get(target);
  if (!map) {
    map = new Map<string, string | null>();
    storageFallbacks.set(target, map);
  }
  return map;
}

function readRawFromStorage(storage?: StudyStorageLike): string | null {
  const target = resolveTargetStorage(storage);
  if (!target) {
    return moduleMemoryStore.get(STUDY_STORAGE_KEY) ?? null;
  }
  const fallback = fallbackBucketFor(target);
  if (degradedStorages.has(target) && fallback.has(STUDY_STORAGE_KEY)) {
    return fallback.get(STUDY_STORAGE_KEY) ?? null;
  }
  try {
    const value = target.getItem(STUDY_STORAGE_KEY);
    if (value !== null) return value;
    if (fallback.has(STUDY_STORAGE_KEY)) {
      return fallback.get(STUDY_STORAGE_KEY) ?? null;
    }
    return null;
  } catch {
    degradedStorages.add(target);
    return fallback.get(STUDY_STORAGE_KEY) ?? null;
  }
}

function writeRawToStorage(raw: string, storage?: StudyStorageLike): void {
  const target = resolveTargetStorage(storage);
  if (!target) {
    moduleMemoryStore.set(STUDY_STORAGE_KEY, raw);
    return;
  }
  const fallback = fallbackBucketFor(target);
  try {
    target.setItem(STUDY_STORAGE_KEY, raw);
    degradedStorages.delete(target);
    fallback.delete(STUDY_STORAGE_KEY);
  } catch {
    degradedStorages.add(target);
    fallback.set(STUDY_STORAGE_KEY, raw);
  }
}

function removeRawFromStorage(storage?: StudyStorageLike): void {
  const target = resolveTargetStorage(storage);
  if (!target) {
    moduleMemoryStore.delete(STUDY_STORAGE_KEY);
    return;
  }
  const fallback = fallbackBucketFor(target);
  try {
    target.removeItem(STUDY_STORAGE_KEY);
    degradedStorages.delete(target);
    fallback.delete(STUDY_STORAGE_KEY);
  } catch {
    degradedStorages.add(target);
    fallback.set(STUDY_STORAGE_KEY, null);
  }
}

/** 检测底层持久化存储是否可用（SSR / 无痕 / SecurityError / QuotaExceededError 时安全返回 false）。 */
export function isStudyStorageAvailable(storage?: StudyStorageLike): boolean {
  const target = resolveTargetStorage(storage);
  if (!target || degradedStorages.has(target)) return false;
  try {
    target.setItem(PROBE_KEY, '1');
    const readBack = target.getItem(PROBE_KEY);
    target.removeItem(PROBE_KEY);
    return readBack === '1';
  } catch {
    return false;
  }
}

function normalizeBookmark(entry: unknown, fallbackTime: string): StudyBookmark | null {
  if (!isPlainObject(entry)) return null;
  const kind = entry.kind;
  if (typeof kind !== 'string' || !BOOKMARK_KINDS.has(kind as StudyBookmarkKind)) return null;
  if (!isSafeString(entry.id) || !isSafeString(entry.title) || !isSafeString(entry.href)) return null;
  const savedAt = typeof entry.savedAt === 'string' && entry.savedAt.trim() ? entry.savedAt.trim() : fallbackTime;
  const subtitle = typeof entry.subtitle === 'string' && entry.subtitle.trim() ? entry.subtitle.trim() : undefined;
  const path = `/${BOOKMARK_DIRECTORY[kind as StudyBookmarkKind]}/${encodeURIComponent(entry.id.trim())}`;
  const href = entry.href.trim();
  const bookmark: StudyBookmark = {
    kind: kind as StudyBookmarkKind,
    id: entry.id.trim(),
    title: entry.title.trim(),
    href: href === path || href.startsWith(`${path}?`) || href.startsWith(`${path}#`) ? href : path,
    savedAt,
  };
  if (subtitle !== undefined) bookmark.subtitle = subtitle;
  return bookmark;
}

function normalizeComparison(entry: unknown, fallbackTime: string): SavedComparison | null {
  if (!isPlainObject(entry)) return null;
  if (!Array.isArray(entry.people)) return null;
  const rawLabels = Array.isArray(entry.labels) ? entry.labels : [];
  const seen = new Set<string>();
  const people: string[] = [];
  const labels: string[] = [];

  for (let i = 0; i < entry.people.length && people.length < MAX_COMPARE_PEOPLE; i += 1) {
    const rawId = entry.people[i];
    if (!isSafeString(rawId)) continue;
    const id = rawId.trim();
    if (seen.has(id)) continue;
    seen.add(id);
    people.push(id);
    const rawLabel = rawLabels[i];
    labels.push(typeof rawLabel === 'string' && rawLabel.trim() ? rawLabel.trim() : id);
  }

  if (people.length < MIN_COMPARE_PEOPLE) return null;
  const id = people.join(',');
  if (DANGEROUS_KEYS.has(id)) return null;
  const title = typeof entry.title === 'string' && entry.title.trim() ? entry.title.trim() : labels.join(' · ');
  const savedAt = typeof entry.savedAt === 'string' && entry.savedAt.trim() ? entry.savedAt.trim() : fallbackTime;

  return {
    id,
    title,
    people,
    labels,
    savedAt,
  };
}

function normalizeStringList(rawList: unknown): string[] {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of rawList) {
    if (!isSafeString(item)) continue;
    const trimmed = item.trim();
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

/** 校验并迁移未知输入到规范化 v1 状态，过滤原型污染键并做去重与上限裁剪。 */
export function migrateStudyState(raw: unknown): StudyState {
  let candidate: unknown = raw;
  if (typeof raw === 'string') {
    const parsed = safeJsonParse(raw);
    if (!parsed.ok) return emptyStudyState();
    candidate = parsed.value;
  } else {
    candidate = sanitizeJsonValue(raw);
  }

  if (!isPlainObject(candidate)) return emptyStudyState();
  if (candidate.version !== undefined && candidate.version !== STUDY_SCHEMA_VERSION) {
    return emptyStudyState();
  }

  const now = new Date().toISOString();
  const updatedAt =
    typeof candidate.updatedAt === 'string' && candidate.updatedAt.trim() ? candidate.updatedAt.trim() : now;

  const bookmarkMap = new Map<string, StudyBookmark>();
  if (Array.isArray(candidate.bookmarks)) {
    for (const item of candidate.bookmarks) {
      const normalized = normalizeBookmark(item, updatedAt);
      if (!normalized) continue;
      const key = `${normalized.kind}:${normalized.id}`;
      if (!bookmarkMap.has(key)) {
        bookmarkMap.set(key, normalized);
      }
    }
  }
  const bookmarks = [...bookmarkMap.values()]
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
    .slice(0, MAX_BOOKMARKS);

  const comparisonMap = new Map<string, SavedComparison>();
  if (Array.isArray(candidate.comparisons)) {
    for (const item of candidate.comparisons) {
      const normalized = normalizeComparison(item, updatedAt);
      if (!normalized) continue;
      if (!comparisonMap.has(normalized.id)) {
        comparisonMap.set(normalized.id, normalized);
      }
    }
  }
  const comparisons = [...comparisonMap.values()]
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
    .slice(0, MAX_COMPARISONS);

  const footprints = emptyFootprints();
  if (isPlainObject(candidate.footprints)) {
    for (const bucket of FOOTPRINT_BUCKETS) {
      footprints[bucket] = normalizeStringList(candidate.footprints[bucket]);
    }
  }

  return {
    version: STUDY_SCHEMA_VERSION,
    updatedAt,
    bookmarks,
    comparisons,
    footprints,
  };
}

function persistStudyState(state: StudyState, storage?: StudyStorageLike): StudyState {
  const next: StudyState = {
    ...state,
    version: STUDY_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
  };
  writeRawToStorage(JSON.stringify(next), storage);
  return next;
}

export function loadStudyState(storage?: StudyStorageLike): StudyState {
  const raw = readRawFromStorage(storage);
  if (raw === null) return emptyStudyState();
  return migrateStudyState(raw);
}

export function clearStudyState(storage?: StudyStorageLike): StudyState {
  removeRawFromStorage(storage);
  return emptyStudyState();
}

export function isBookmarked(kind: StudyBookmarkKind, id: string, storage?: StudyStorageLike): boolean {
  if (!BOOKMARK_KINDS.has(kind) || !isSafeString(id)) return false;
  const normalizedId = id.trim();
  const state = loadStudyState(storage);
  return state.bookmarks.some((item) => item.kind === kind && item.id === normalizedId);
}

export function toggleBookmark(
  input: Omit<StudyBookmark, 'savedAt'>,
  storage?: StudyStorageLike,
): { state: StudyState; bookmarked: boolean } {
  const state = loadStudyState(storage);
  if (
    !BOOKMARK_KINDS.has(input.kind) ||
    !isSafeString(input.id) ||
    !isSafeString(input.title) ||
    !isSafeString(input.href)
  ) {
    return { state, bookmarked: false };
  }
  const normalizedId = input.id.trim();
  const existingIdx = state.bookmarks.findIndex((item) => item.kind === input.kind && item.id === normalizedId);
  if (existingIdx >= 0) {
    const bookmarks = state.bookmarks.filter((_, idx) => idx !== existingIdx);
    const next = persistStudyState({ ...state, bookmarks }, storage);
    return { state: next, bookmarked: false };
  }

  if (state.bookmarks.length >= MAX_BOOKMARKS) {
    throw new RangeError(`已达到 ${MAX_BOOKMARKS} 条收藏上限。请先移除不再需要的收藏。`);
  }
  const nextBookmark: StudyBookmark = {
    kind: input.kind,
    id: normalizedId,
    title: input.title.trim(),
    href: input.href.trim(),
    savedAt: new Date().toISOString(),
  };
  if (typeof input.subtitle === 'string' && input.subtitle.trim()) {
    nextBookmark.subtitle = input.subtitle.trim();
  }
  const bookmarks = [nextBookmark, ...state.bookmarks];
  const next = persistStudyState({ ...state, bookmarks }, storage);
  return { state: next, bookmarked: true };
}

export function removeBookmark(kind: StudyBookmarkKind, id: string, storage?: StudyStorageLike): StudyState {
  const state = loadStudyState(storage);
  if (!BOOKMARK_KINDS.has(kind) || !isSafeString(id)) return state;
  const normalizedId = id.trim();
  const bookmarks = state.bookmarks.filter((item) => !(item.kind === kind && item.id === normalizedId));
  if (bookmarks.length === state.bookmarks.length) return state;
  return persistStudyState({ ...state, bookmarks }, storage);
}

export function saveComparison(
  input: { people: string[]; labels: string[]; title?: string },
  storage?: StudyStorageLike,
): { state: StudyState; item: SavedComparison; updated: boolean } {
  const seen = new Set<string>();
  const people: string[] = [];
  const labels: string[] = [];

  for (let i = 0; i < input.people.length && people.length < MAX_COMPARE_PEOPLE; i += 1) {
    const rawId = input.people[i];
    if (!isSafeString(rawId)) continue;
    const id = rawId.trim();
    if (seen.has(id)) continue;
    seen.add(id);
    people.push(id);
    const rawLabel = input.labels[i];
    labels.push(typeof rawLabel === 'string' && rawLabel.trim() ? rawLabel.trim() : id);
  }

  if (people.length < MIN_COMPARE_PEOPLE) {
    throw new Error('保存对比至少需要 2 位有效人物');
  }

  const id = people.join(',');
  const title = typeof input.title === 'string' && input.title.trim() ? input.title.trim() : labels.join(' · ');
  const item: SavedComparison = {
    id,
    title,
    people,
    labels,
    savedAt: new Date().toISOString(),
  };

  const state = loadStudyState(storage);
  const existingIdx = state.comparisons.findIndex((entry) => entry.id === id);
  const updated = existingIdx >= 0;
  if (!updated && state.comparisons.length >= MAX_COMPARISONS) {
    throw new RangeError(`已达到 ${MAX_COMPARISONS} 组对比上限。请先移除不再需要的对比。`);
  }
  const comparisons = [item, ...state.comparisons.filter((entry) => entry.id !== id)];
  const next = persistStudyState({ ...state, comparisons }, storage);
  return { state: next, item, updated };
}

export function removeComparison(id: string, storage?: StudyStorageLike): StudyState {
  const state = loadStudyState(storage);
  if (!isSafeString(id)) return state;
  const normalizedId = id.trim();
  const comparisons = state.comparisons.filter((item) => item.id !== normalizedId);
  if (comparisons.length === state.comparisons.length) return state;
  return persistStudyState({ ...state, comparisons }, storage);
}

export function recordFootprint(bucket: StudyFootprintBucket, id: string, storage?: StudyStorageLike): StudyState {
  const state = loadStudyState(storage);
  if (!FOOTPRINT_BUCKETS.includes(bucket) || !isSafeString(id)) return state;
  const normalizedId = id.trim();
  const current = state.footprints[bucket];
  if (current.includes(normalizedId)) return state;
  const footprints: StudyFootprints = {
    ...state.footprints,
    [bucket]: [...current, normalizedId],
  };
  return persistStudyState({ ...state, footprints }, storage);
}

export function exportStudyBackup(storage?: StudyStorageLike): string {
  const state = loadStudyState(storage);
  return JSON.stringify(
    {
      format: 'lantai-study-backup',
      version: STUDY_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      state,
    },
    null,
    2,
  );
}

export function importStudyBackup(
  rawJson: string,
  mode: 'merge' | 'replace' = 'merge',
  storage?: StudyStorageLike,
): ImportStudyBackupResult {
  if (typeof rawJson !== 'string' || !rawJson.trim()) {
    return { ok: false, error: '备份内容为空，无法导入' };
  }

  const parsed = safeJsonParse(rawJson);
  if (!parsed.ok) {
    return { ok: false, error: '备份文件不是合法的 JSON 格式' };
  }

  const root = parsed.value;
  if (!isPlainObject(root)) {
    return { ok: false, error: '备份结构无效：根节点必须是对象' };
  }

  if (root.format !== undefined && root.format !== 'lantai-study-backup') {
    return { ok: false, error: '不支持的备份文件格式标识' };
  }

  if (root.version !== undefined && root.version !== STUDY_SCHEMA_VERSION) {
    return { ok: false, error: `不支持的备份版本：${String(root.version)}` };
  }

  const hasFormat = root.format === 'lantai-study-backup';
  const hasVersion = root.version === STUDY_SCHEMA_VERSION;
  if (!hasFormat && !hasVersion) {
    return { ok: false, error: '备份缺少有效的格式标识或版本号' };
  }

  if (!isPlainObject(root.state)) {
    return { ok: false, error: '备份结构无效：缺少合法的 state 对象' };
  }

  if (root.state.version !== undefined && root.state.version !== STUDY_SCHEMA_VERSION) {
    return { ok: false, error: `不支持的书房状态版本：${String(root.state.version)}` };
  }

  const hasRecognizedField =
    Array.isArray(root.state.bookmarks) ||
    Array.isArray(root.state.comparisons) ||
    isPlainObject(root.state.footprints);
  if (!hasRecognizedField) {
    return { ok: false, error: '备份结构无效：state 中缺少书房数据字段' };
  }

  const importedState = migrateStudyState(root.state);

  if (mode === 'replace') {
    const saved = persistStudyState(importedState, storage);
    return {
      ok: true,
      state: saved,
      addedBookmarks: saved.bookmarks.length,
      addedComparisons: saved.comparisons.length,
      addedFootprints: FOOTPRINT_BUCKETS.reduce((count, bucket) => count + saved.footprints[bucket].length, 0),
    };
  }

  const current = loadStudyState(storage);
  const bookmarkMap = new Map<string, StudyBookmark>();
  for (const b of current.bookmarks) {
    bookmarkMap.set(`${b.kind}:${b.id}`, b);
  }
  let addedBookmarks = 0;
  for (const b of importedState.bookmarks) {
    const key = `${b.kind}:${b.id}`;
    if (!bookmarkMap.has(key)) {
      bookmarkMap.set(key, b);
      addedBookmarks += 1;
    }
  }
  if (bookmarkMap.size > MAX_BOOKMARKS) {
    return { ok: false, error: `合并后会超过 ${MAX_BOOKMARKS} 条收藏。本机书房未更改；请先整理收藏再导入。` };
  }
  const mergedBookmarks = [...bookmarkMap.values()].sort((a, b) => b.savedAt.localeCompare(a.savedAt));

  const comparisonMap = new Map<string, SavedComparison>();
  for (const c of current.comparisons) {
    comparisonMap.set(c.id, c);
  }
  let addedComparisons = 0;
  for (const c of importedState.comparisons) {
    if (!comparisonMap.has(c.id)) {
      comparisonMap.set(c.id, c);
      addedComparisons += 1;
    }
  }
  if (comparisonMap.size > MAX_COMPARISONS) {
    return { ok: false, error: `合并后会超过 ${MAX_COMPARISONS} 组对比。本机书房未更改；请先整理对比再导入。` };
  }
  const mergedComparisons = [...comparisonMap.values()].sort((a, b) => b.savedAt.localeCompare(a.savedAt));

  const mergedFootprints = emptyFootprints();
  let addedFootprints = 0;
  for (const bucket of FOOTPRINT_BUCKETS) {
    mergedFootprints[bucket] = normalizeStringList([
      ...current.footprints[bucket],
      ...importedState.footprints[bucket],
    ]);
    addedFootprints += mergedFootprints[bucket].length - current.footprints[bucket].length;
  }

  const saved = persistStudyState(
    {
      version: STUDY_SCHEMA_VERSION,
      updatedAt: new Date().toISOString(),
      bookmarks: mergedBookmarks,
      comparisons: mergedComparisons,
      footprints: mergedFootprints,
    },
    storage,
  );

  return {
    ok: true,
    state: saved,
    addedBookmarks,
    addedComparisons,
    addedFootprints,
  };
}
