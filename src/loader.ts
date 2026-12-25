import {
  validateCatalog,
  validateCollectionDetail,
  validateCollectionIndex,
  validateConceptDetail,
  validateConceptIndex,
  validateEventDetail,
  validateEventLine,
  validateEraDetail,
  validateEraIndex,
  validatePathDetail,
  validatePathIndex,
  validatePersonDetail,
  validatePlaceDetail,
  validatePlaceIndex,
  validateReignTitleIndex,
  validateRelationGraphIndex,
  validateTimelineActivityIndex,
  validateTimelineEventIndex,
  validateTimelinePeopleIndex,
  validateTopic,
  validateWorkIndex,
} from './contract';
import {
  CONTRACT_VERSION,
  type Catalog,
  type CatalogEntry,
  type CenturySegment,
  type CollectionDetail,
  type CollectionSummary,
  type ConceptDetail,
  type ConceptIndex,
  type ConceptSummary,
  type EventDetail,
  type EraDetail,
  type EraSummary,
  type EventLineView,
  type EventRecord,
  type PersonDetail,
  type PlaceDetail,
  type PlaceIndex,
  type PlaceSummary,
  type ReadingPathDetail,
  type ReadingPathIndex,
  type ReadingPathSummary,
  type ReignTitle,
  type ReignTitleIndex,
  type RelationGraphEdge,
  type RelationGraphIndex,
  type SearchRecord,
  type TimelineActivityIndex,
  type TimelineEventIndex,
  type TimelineEventRecord,
  type TimelinePeopleIndex,
  type TimelinePersonRecord,
  type Topic,
  type WorkIndex,
  type WorkSearchRecord,
} from './types';

export { validateEventLine } from './contract';

const EVENT_TYPES = new Set(['military', 'political', 'rebellion', 'institutional', 'diplomatic', 'cultural']);
const EVENT_ACCURACIES = new Set(['exact', 'approx', 'disputed', 'unknown']);

export async function loadCatalog(url: string): Promise<Catalog> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`加载专题目录失败：${res.status} ${res.statusText} — ${url}`);
  }
  const catalog = (await res.json()) as Catalog;
  const problems = validateCatalog(catalog);
  if (problems.length > 0) {
    console.error('[目录校验]', problems);
    throw new Error(`专题目录校验未通过（${problems.length} 项）：\n${problems.join('\n')}`);
  }
  return catalog;
}

export function findCatalogEntry(catalog: Catalog, id: string): CatalogEntry {
  return catalog.topics.find((item) => item.id === id) ?? catalog.topics[0];
}

export async function loadTopic(url: string, expectedId?: string): Promise<Topic> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`加载专题数据失败：${res.status} ${res.statusText} — ${url}`);
  }
  const topic = (await res.json()) as Topic;
  const problems = validateTopic(topic, expectedId);
  if (problems.length > 0) {
    console.error('[数据校验]', problems);
    throw new Error(`数据校验未通过（${problems.length} 项）：\n${problems.join('\n')}`);
  }
  return topic;
}

function eventIsUsable(event: EventRecord): boolean {
  return Boolean(
    event &&
    typeof event.id === 'string' &&
    event.id.length > 0 &&
    typeof event.name === 'string' &&
    typeof event.display === 'string' &&
    (event.kind === 'point' || event.kind === 'span') &&
    Number.isFinite(event.year) &&
    event.year !== 0 &&
    EVENT_TYPES.has(event.type) &&
    EVENT_ACCURACIES.has(event.yearAccuracy) &&
    Number.isInteger(event.importance) &&
    event.importance >= 1 &&
    event.importance <= 3 &&
    (event.endYear === undefined || event.endYear >= event.year) &&
    (event.endYear === undefined || event.endYear !== 0) &&
    Array.isArray(event.sources),
  );
}

/** 事件线的运行时契约检查。返回问题而不是抛异常，调用方可以安全降级。 */
function normalizeEventLine(line: EventLineView, expectedId?: string): EventLineView {
  const source = line ?? ({} as EventLineView);
  const events = (Array.isArray(source.events) ? source.events : []).filter(eventIsUsable);
  const ids = new Set(events.map((event) => event.id));
  const segments = (Array.isArray(source.segments) ? source.segments : [])
    .filter((segment): segment is CenturySegment => Boolean(segment && typeof segment === 'object'))
    .map((segment) => ({
      ...segment,
      events: Array.isArray(segment.events) ? segment.events.filter((id) => ids.has(id)) : [],
    }))
    .filter(
      (segment) =>
        segment.id &&
        typeof segment.label === 'string' &&
        Array.isArray(segment.events) &&
        Number.isFinite(segment.from) &&
        Number.isFinite(segment.to) &&
        segment.from < segment.to,
    );
  const fallbackRange: [number, number] =
    Array.isArray(source.range) &&
    source.range.length === 2 &&
    source.range.every((year) => Number.isFinite(year)) &&
    source.range[0] < source.range[1]
      ? source.range
      : [-2070, 1949];
  const safeSegments: CenturySegment[] =
    segments.length > 0
      ? segments
      : [
          {
            id: 'seg-empty',
            label: '暂无事件',
            from: fallbackRange[0],
            to: fallbackRange[1],
            events: [],
          },
        ];
  return {
    ...source,
    id: expectedId === 'military' || expectedId === 'history' ? expectedId : source.id,
    range: fallbackRange,
    events,
    segments: safeSegments,
    dynasties: Array.isArray(source.dynasties) ? source.dynasties : [],
  };
}

/** 军事 / 历史事件线：校验后过滤坏记录，保留可用数据，避免单条坏事件阻塞整条时间线。 */
export async function loadLine(url: string, expectedId?: string): Promise<EventLineView> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`加载事件线失败：${res.status} ${res.statusText} — ${url}`);
  }
  const line = (await res.json()) as EventLineView;
  const problems = validateEventLine(line, expectedId);
  if (problems.length > 0) console.warn('[事件线校验，已安全降级]', problems);
  return normalizeEventLine(line, expectedId);
}

export async function loadSearchIndex(url: string): Promise<SearchRecord[]> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`加载人物索引失败：${res.status} ${res.statusText} — ${url}`);
  }
  return (await res.json()) as SearchRecord[];
}

function timelinePersonIsUsable(record: TimelinePersonRecord): boolean {
  return validateTimelinePeopleIndex({ contractVersion: CONTRACT_VERSION, people: [record] }).length === 0;
}

function timelineEventIsUsable(record: TimelineEventRecord): boolean {
  return validateTimelineEventIndex({ contractVersion: CONTRACT_VERSION, events: [record] }).length === 0;
}

/** 年表人物瘦索引：坏记录按 loader 既有口径过滤，单条坏数据不阻塞首屏。 */
export async function loadTimelinePeopleIndex(url: string): Promise<TimelinePersonRecord[]> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`加载年表人物索引失败：${res.status} ${res.statusText} — ${url}`);
  }
  const payload = (await res.json()) as TimelinePeopleIndex;
  if (payload?.contractVersion !== CONTRACT_VERSION || !Array.isArray(payload.people)) {
    throw new Error(`年表人物索引结构无效：${url}`);
  }
  const problems = validateTimelinePeopleIndex(payload);
  if (problems.length > 0) console.warn('[年表人物索引，已过滤坏记录]', problems.slice(0, 10));
  const seen = new Set<string>();
  const rows: TimelinePersonRecord[] = [];
  for (const record of payload.people) {
    if (seen.has(record?.id)) continue;
    if (!record || !timelinePersonIsUsable(record)) continue;
    seen.add(record.id);
    rows.push({ ...record, display: record.display ?? record.name });
  }
  return rows;
}

/** 跨专题作图所需活动明细；普通专题自身已包含这些点。 */
export async function loadTimelineActivityIndex(url: string): Promise<TimelineActivityIndex['people']> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`人物活动索引加载失败：${res.status} ${res.statusText} — ${url}`);
  const index = (await res.json()) as TimelineActivityIndex;
  const problems = validateTimelineActivityIndex(index);
  if (problems.length) throw new Error(`人物活动索引校验失败：${problems.join('；')}`);
  return index.people;
}

/** 年表事件瘦索引：坏记录过滤后仍保留其余事件，完整事件线稍后按需加载。 */
export async function loadTimelineEventIndex(url: string): Promise<TimelineEventRecord[]> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`加载年表事件索引失败：${res.status} ${res.statusText} — ${url}`);
  }
  const payload = (await res.json()) as TimelineEventIndex;
  if (payload?.contractVersion !== CONTRACT_VERSION || !Array.isArray(payload.events)) {
    throw new Error(`年表事件索引结构无效：${url}`);
  }
  const problems = validateTimelineEventIndex(payload);
  if (problems.length > 0) console.warn('[年表事件索引，已过滤坏记录]', problems.slice(0, 10));
  const seen = new Set<string>();
  const rows: TimelineEventRecord[] = [];
  for (const record of payload.events) {
    if (seen.has(record?.id)) continue;
    if (!record || !timelineEventIsUsable(record)) continue;
    seen.add(record.id);
    rows.push({ ...record, display: record.display ?? record.name });
  }
  return rows;
}

async function loadDetail<T>(url: string, label: string, validate: (value: T) => string[]): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`加载${label}失败：${res.status} ${res.statusText} — ${url}`);
  const contentType = res.headers.get('content-type');
  if (contentType?.includes('text/html')) {
    throw new Error(`加载${label}失败：404 Not Found — ${url}`);
  }
  const value = (await res.json()) as T;
  const problems = validate(value);
  if (problems.length > 0) throw new Error(`${label}校验未通过（${problems.length} 项）：\n${problems.join('\n')}`);
  return value;
}

export async function loadPersonDetail(url: string, expectedId: string): Promise<PersonDetail> {
  return loadDetail(url, '人物详情', (value) => validatePersonDetail(value, expectedId));
}

export async function loadEventDetail(url: string, expectedId: string): Promise<EventDetail> {
  return loadDetail(url, '事件详情', (value) => validateEventDetail(value, expectedId));
}

export async function loadCollectionIndex(url: string): Promise<CollectionSummary[]> {
  return loadDetail(url, '群像索引', validateCollectionIndex);
}

export async function loadCollectionDetail(url: string, expectedId: string): Promise<CollectionDetail> {
  return loadDetail(url, '群像详情', (value) => validateCollectionDetail(value, expectedId));
}

export async function loadEraIndex(url: string): Promise<EraSummary[]> {
  return loadDetail(url, '断代索引', validateEraIndex);
}

export async function loadEraDetail(url: string, expectedId: string): Promise<EraDetail> {
  return loadDetail(url, '断代详情', (value) => validateEraDetail(value, expectedId));
}

export async function loadReignTitles(url: string): Promise<ReignTitle[]> {
  const payload = await loadDetail<ReignTitleIndex>(url, '年号索引', validateReignTitleIndex);
  return payload.reignTitles;
}

export async function loadRelationsGraph(url: string): Promise<RelationGraphEdge[]> {
  const payload = await loadDetail<RelationGraphIndex>(url, '关系图索引', validateRelationGraphIndex);
  return payload.edges;
}

export async function loadPlaceIndex(url: string): Promise<PlaceSummary[]> {
  const payload = await loadDetail<PlaceIndex>(url, '地点索引', validatePlaceIndex);
  return payload.places;
}

export async function loadPlaceDetail(url: string, expectedId: string): Promise<PlaceDetail> {
  return loadDetail(url, '地点详情', (value) => validatePlaceDetail(value, expectedId));
}

export async function loadWorkIndex(url: string): Promise<WorkSearchRecord[]> {
  const payload = await loadDetail<WorkIndex>(url, '作品索引', validateWorkIndex);
  return payload.works;
}

export async function loadConceptIndex(url: string): Promise<ConceptSummary[]> {
  const payload = await loadDetail<ConceptIndex>(url, '制度概念索引', validateConceptIndex);
  return payload.concepts;
}

export async function loadConceptDetail(url: string, expectedId: string): Promise<ConceptDetail> {
  return loadDetail(url, '制度概念详情', (value) => validateConceptDetail(value, expectedId));
}

export async function loadPathIndex(url: string): Promise<ReadingPathSummary[]> {
  const payload = await loadDetail<ReadingPathIndex>(url, '导读索引', validatePathIndex);
  return payload.paths;
}

export async function loadPathDetail(url: string, expectedId: string): Promise<ReadingPathDetail> {
  return loadDetail(url, '导读详情', (value) => validatePathDetail(value, expectedId));
}
