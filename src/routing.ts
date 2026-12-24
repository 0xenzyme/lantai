import { COLLECTION_TOPIC_PREFIX, LEGACY_CONFUCIAN_COLLECTION } from './collection-timeline';
import type { Catalog } from './types';

export type LineId = 'military' | 'history';

export interface Route {
  /** topic = 人物专题（按朝代），time = 事件线（按世纪分段） */
  axis: 'topic' | 'time';
  topicId: string;
  viewId: string | null;
  lineId: LineId | null;
  segmentId: string | null;
  eventId: string | null;
  /** 地址里的专题不在目录里，原样保留，不改写成别的专题。 */
  unknownTopic: string | null;
  /** 文档里保留的旧链接，例如 #wudi。 */
  canonicalize: boolean;
}

const LEGACY_VIEWS: Record<string, { topicId: string; viewId: string }> = {
  wudi: { topicId: 'han', viewId: 'wudi' },
};

/**
 * 群像合并后留下的旧 id：地址里的旧 id 改写到右侧的规范群像，如历代女诗人并入历代女性作者。
 * 只登记被合并掉的 id，规范群像自己的地址不进表。
 */
export const COLLECTION_ID_REDIRECTS: Record<string, string> = {
  'lidai-nvshiren': 'lidai-nvzuozhe',
};

function timeLineIds(catalog: Catalog): Set<string> {
  return new Set((catalog.lines ?? []).filter((line) => line.axis === 'time').map((line) => line.id));
}

/** 手工拼或截断的地址里可能有畸形百分号（`#%zz`），解码失败就退回原文，不能让启动崩掉。 */
export function decodeHash(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** 旧 id 沿映射表走到最终的群像，链上的中间 id 一并跳过；不是旧 id 时原样返回。 */
export function canonicalCollectionId(id: string, redirects: Record<string, string> = COLLECTION_ID_REDIRECTS): string {
  const seen = new Set<string>();
  let current = id;
  // 映射表若误写成环，走到重复的 id 就停下，不能让页面启动卡死。
  while (!seen.has(current) && Object.prototype.hasOwnProperty.call(redirects, current)) {
    seen.add(current);
    current = redirects[current];
  }
  return current;
}

function canonicalCollectionTopic(topicId: string): string {
  if (!topicId.startsWith(COLLECTION_TOPIC_PREFIX)) return topicId;
  return COLLECTION_TOPIC_PREFIX + canonicalCollectionId(topicId.slice(COLLECTION_TOPIC_PREFIX.length));
}

/** 只把 `collection` 参数里的旧 id 换成规范 id，其余键值与先后顺序逐字不动；没有旧 id 时返回 null。 */
function canonicalCollectionQuery(search: string): string | null {
  let changed = false;
  const pairs = search
    .replace(/^\?/, '')
    .split('&')
    .map((pair) => {
      const index = pair.indexOf('=');
      const name = index === -1 ? pair : pair.slice(0, index);
      if (decodeHash(name) !== 'collection') return pair;
      const id = decodeHash(index === -1 ? '' : pair.slice(index + 1));
      const canonical = canonicalCollectionId(id);
      if (canonical === id) return pair;
      changed = true;
      return `${name}=${encodeURIComponent(canonical)}`;
    });
  return changed ? `?${pairs.join('&')}` : null;
}

/** 只把旧哈希 `#collection:<旧 id>` 里的 id 换成规范 id，章节段原样保留；没有旧 id 时返回 null。 */
function canonicalCollectionHash(hash: string): string | null {
  const match = /^#collection:([^/]+)(.*)$/.exec(hash);
  if (!match) return null;
  const id = decodeHash(match[1]);
  const canonical = canonicalCollectionId(id);
  return canonical === id ? null : `#${COLLECTION_TOPIC_PREFIX}${encodeURIComponent(canonical)}${match[2]}`;
}

/**
 * 地址带着旧群像 id 时返回规范地址，否则返回 null，由入口决定是否改写地址栏。
 * 只换 id 本身：`/collections/<旧 id>` 换路径段，`/timeline?collection=<旧 id>` 换这一个参数，
 * `/#collection:<旧 id>` 换专题段；其余路径、查询串与 hash 原样保留。
 */
export function redirectLegacyCollection(pathname: string, search: string, hash: string): string | null {
  const path = pathname.replace(/\/+$/, '');
  const detail = /^\/collections\/([^/]+)$/.exec(path);
  if (detail) {
    const id = decodeHash(detail[1]);
    const canonical = canonicalCollectionId(id);
    return canonical === id ? null : `/collections/${encodeURIComponent(canonical)}${search}${hash}`;
  }
  if (path === '/timeline') {
    const query = canonicalCollectionQuery(search);
    return query === null ? null : `${path}${query}${hash}`;
  }
  // 年表从哈希启动时不回写地址，旧哈希链接只能在这里换掉；它可以落在任何承载年表的页面上。
  const topic = canonicalCollectionHash(hash);
  return topic === null ? null : `${pathname}${search}${topic}`;
}

function emptyRoute(catalog: Catalog): Route {
  return {
    axis: 'topic',
    topicId: catalog.topics[0].id,
    viewId: null,
    lineId: null,
    segmentId: null,
    eventId: null,
    unknownTopic: null,
    canonicalize: false,
  };
}

export function parseHash(hash: string, catalog: Catalog): Route {
  const empty = emptyRoute(catalog);
  const raw = decodeHash(hash.replace(/^#/, '')).trim();
  if (!raw) return empty;

  const parts = raw.split('/').filter((part) => part.length > 0);

  // 事件线走在前面：military / history 不是任何专题 id，不会和旧链接冲突
  if (timeLineIds(catalog).has(parts[0])) {
    // 新格式把事件 id 作为稳定主键，segment 仅作为旧链接兼容字段。
    if (parts[1] === 'event' && parts[2]) {
      return {
        axis: 'time',
        topicId: empty.topicId,
        viewId: null,
        lineId: parts[0] as LineId,
        segmentId: null,
        eventId: parts[2],
        unknownTopic: null,
        canonicalize: false,
      };
    }
    return {
      axis: 'time',
      topicId: empty.topicId,
      viewId: null,
      lineId: parts[0] as LineId,
      segmentId: parts[1] ?? null,
      eventId: parts[2] ?? null,
      unknownTopic: null,
      canonicalize: Boolean(parts[2]),
    };
  }

  if (parts[0] === 'rujia' || parts[0].startsWith(COLLECTION_TOPIC_PREFIX)) {
    return {
      ...empty,
      topicId:
        parts[0] === 'rujia'
          ? COLLECTION_TOPIC_PREFIX + LEGACY_CONFUCIAN_COLLECTION
          : canonicalCollectionTopic(parts[0]),
      viewId: 'overview',
      canonicalize: true,
    };
  }
  const known = (id: string) => catalog.topics.some((item) => item.id === id);
  if (parts.length >= 2) {
    if (!known(parts[0])) {
      return { ...empty, topicId: empty.topicId, unknownTopic: parts[0], canonicalize: false };
    }
    return { ...empty, topicId: parts[0], viewId: parts[1], canonicalize: false };
  }

  const token = parts[0];
  const legacy = LEGACY_VIEWS[token];
  if (legacy && known(legacy.topicId)) {
    return { ...empty, topicId: legacy.topicId, viewId: legacy.viewId, canonicalize: true };
  }
  if (known(token)) {
    return { ...empty, topicId: token, canonicalize: true };
  }
  return { ...empty, viewId: token, canonicalize: false };
}

export function formatHash(topicId: string, viewId: string): string {
  return `#${topicId}/${viewId}`;
}

export function formatLineHash(lineId: LineId, segmentId: string, eventId?: string | null): string {
  return eventId ? formatLineEventHash(lineId, eventId) : `#${lineId}/${segmentId}`;
}

/** 稳定事件链接不包含易因稀疏段合并而变化的 segment id。 */
export function formatLineEventHash(lineId: LineId, eventId: string): string {
  return `#${lineId}/event/${eventId}`;
}

export type HistoryMode = 'push' | 'replace' | 'skip';

function commit(next: string, mode: HistoryMode): void {
  if (mode === 'skip') return;
  if (location.pathname === '/timeline') return;
  const current = decodeHash(location.hash);
  if (current === next || location.hash === next) return;
  if (mode === 'push') history.pushState(null, '', next);
  else history.replaceState(null, '', next);
}

export function writeHash(topicId: string, viewId: string, mode: HistoryMode): void {
  commit(formatHash(topicId, viewId), mode);
}

export function writeLineHash(lineId: LineId, segmentId: string, eventId: string | null, mode: HistoryMode): void {
  commit(formatLineHash(lineId, segmentId, eventId), mode);
}

export function topicDataUrl(file: string): string {
  return `./data/${file}`;
}
