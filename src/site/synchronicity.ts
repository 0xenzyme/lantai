import type { Accuracy, EventRecord, ReignTitle, RelationGraphEdge, SearchRecord } from '../types';
import { categoryName, eventRecords, type SiteLibrary } from './data';
import { formatYear } from './format';

export const MAX_COMPARE_PEOPLE = 8;
export const COMPARE_MILESTONE_AGES = [20, 30, 40, 50, 60] as const;
export const MAX_RELATION_HOPS = 4;

export interface AgeInYear {
  actual: number;
  sui: number;
  accuracy: Accuracy;
  label: string;
}

export interface ParsedTimeMatch {
  year: number;
  label: string;
  reignTitle?: ReignTitle;
  reignYear?: number;
}

export interface YearReignEntry extends ReignTitle {
  reignYear: number;
}

export interface YearLivingPerson {
  person: SearchRecord;
  categories: string[];
  actualAge: number;
  suiAge: number;
  birthAccuracy: Accuracy;
  deathAccuracy: Accuracy;
  ageAccuracy: Accuracy;
  ageLabel: string;
}

export interface YearCategoryStat {
  id: string;
  name: string;
  count: number;
}

export interface YearSnapshot {
  year: number;
  label: string;
  reigns: YearReignEntry[];
  started: EventRecord[];
  ongoing: EventRecord[];
  livingPeople: YearLivingPerson[];
  categoryStats: YearCategoryStat[];
  prevYear: number;
  nextYear: number;
  prevEventYear?: number;
  nextEventYear?: number;
}

export interface ComparePersonEntry {
  person: SearchRecord;
  birth?: number;
  death?: number;
  birthAccuracy: Accuracy;
  deathAccuracy: Accuracy;
  lifespan?: number;
}

export interface LifeOverlapInterval {
  from: number;
  to: number;
  span: number;
  inclusiveYears: number;
}

export interface PairwiseLifeOverlap {
  aId: string;
  bId: string;
  overlap: LifeOverlapInterval | null;
}

export interface MilestoneAgeCell {
  personId: string;
  age: number;
  year?: number;
  alive: boolean;
  events: EventRecord[];
}

export interface MilestoneAgeRow {
  age: number;
  entries: MilestoneAgeCell[];
}

export interface SharedEventEntry {
  event: EventRecord;
  participantIds: string[];
}

export interface RelationPathStep {
  from: string;
  to: string;
  edge: RelationGraphEdge;
}

export interface RelationPathResult {
  fromId: string;
  toId: string;
  connected: boolean;
  hops: number | null;
  steps: RelationPathStep[];
  reason?: 'no-graph' | 'no-path' | 'exceeds-max-hops';
}

export interface ComparisonResult {
  personIds: string[];
  missingIds: string[];
  people: ComparePersonEntry[];
  timelineRange?: { minYear: number; maxYear: number };
  pairwiseOverlaps: PairwiseLifeOverlap[];
  commonOverlap: LifeOverlapInterval | null;
  milestones: MilestoneAgeRow[];
  sharedParticipatedEvents: SharedEventEntry[];
  sharedLifetimeEvents: EventRecord[];
  relationPaths: RelationPathResult[];
}

function assertValidYear(year: number, label = '年份'): void {
  if (!Number.isInteger(year) || year === 0) {
    throw new Error(`${label}必须是非零整数（不存在公元 0 年），收到：${String(year)}`);
  }
}

/** 连续序数轴：-1 映射到 -1，1 映射到 0，消除公元 0 年断层。 */
function toOrdinalYear(year: number): number {
  assertValidYear(year);
  return year > 0 ? year - 1 : year;
}

function fromOrdinalYear(ord: number): number {
  if (!Number.isInteger(ord)) {
    throw new Error(`序数年份必须是整数，收到：${String(ord)}`);
  }
  return ord >= 0 ? ord + 1 : ord;
}

/** 跨公元前后按实际年数前后移动，自动跳过不存在的公元 0 年。 */
export function shiftYear(year: number, delta: number): number {
  if (!Number.isInteger(delta)) {
    throw new Error(`delta 必须是整数，收到：${String(delta)}`);
  }
  return fromOrdinalYear(toOrdinalYear(year) + delta);
}

/** 计算两个历史年份之间经过的整年数（跳过公元 0 年，满足 shiftYear(start, yearSpan(start, end)) === end）。 */
export function yearSpan(start: number, end: number): number {
  return toOrdinalYear(end) - toOrdinalYear(start);
}

/** 计算指定年份的实岁与虚岁，并附带基于生年精度的可读标签。 */
export function ageInYear(birth: number, year: number, accuracy: Accuracy = 'exact'): AgeInYear {
  assertValidYear(birth, '生年');
  assertValidYear(year, '年份');
  const actual = yearSpan(birth, year);
  const sui = actual + 1;
  let label: string;
  if (accuracy === 'approx') {
    label = `约 ${actual} 岁（虚岁 ${sui}）`;
  } else if (accuracy === 'disputed') {
    label = `${actual} 岁（虚岁 ${sui}，生年异说）`;
  } else if (accuracy === 'unknown') {
    label = `${actual} 岁（虚岁 ${sui}，生年未详）`;
  } else {
    label = `${actual} 岁（虚岁 ${sui}）`;
  }
  return { actual, sui, accuracy, label };
}

const CHINESE_DIGITS: Record<string, number> = {
  零: 0,
  〇: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};

const CHINESE_UNITS: Record<string, number> = {
  十: 10,
  廿: 20,
  卅: 30,
  百: 100,
};

/** 解析年号年数：支持「元」、阿拉伯数字以及中文十/百位数字（返回正整数，失败返回 undefined）。 */
export function parseChineseNumber(raw: string): number | undefined {
  const text = raw.trim();
  if (!text) return undefined;
  if (text === '元') return 1;
  if (/^\d+$/.test(text)) {
    const value = Number(text);
    return Number.isSafeInteger(value) && value >= 1 ? value : undefined;
  }
  if (/^[零〇一二两三四五六七八九]+$/.test(text)) {
    if (text.length === 1) {
      const d = CHINESE_DIGITS[text];
      return d >= 1 ? d : undefined;
    }
    return undefined;
  }

  let total = 0;
  let currentDigit: number | undefined;
  let lastUnit = Number.POSITIVE_INFINITY;
  let sawZero = false;

  for (const ch of text) {
    if (ch in CHINESE_DIGITS) {
      const digit = CHINESE_DIGITS[ch];
      if (digit === 0) {
        if (currentDigit !== undefined || total === 0 || sawZero) return undefined;
        sawZero = true;
        continue;
      }
      if (currentDigit !== undefined) return undefined;
      currentDigit = digit;
      continue;
    }
    if (ch in CHINESE_UNITS) {
      const unit = CHINESE_UNITS[ch];
      if (unit >= lastUnit) return undefined;
      if ((unit === 20 || unit === 30) && currentDigit !== undefined) return undefined;
      if (unit === 100 && currentDigit === undefined) currentDigit = 1;
      const factor = unit === 10 ? (currentDigit ?? 1) : unit === 100 ? currentDigit! : 1;
      total += factor * unit;
      currentDigit = undefined;
      lastUnit = unit;
      sawZero = false;
      continue;
    }
    return undefined;
  }

  if (currentDigit !== undefined) {
    // 如同「一百二」口语省「十」，按百位后直接跟个位仅在有零时合法，或常规「一百二十」
    if (sawZero || lastUnit === 10 || lastUnit === 20 || lastUnit === 30 || lastUnit === Number.POSITIVE_INFINITY) {
      total += currentDigit;
    } else if (lastUnit === 100) {
      total += currentDigit * 10;
    } else {
      return undefined;
    }
  } else if (sawZero) {
    return undefined;
  }

  return total >= 1 ? total : undefined;
}

const YEAR_QUERY_RE = /^(公元前|前|-|公元)?\s*(\d+)\s*年?$/;
const REIGN_REST_RE = /^(元|[0-9]+|[零〇一二两三四五六七八九十廿卅百]+)\s*([年载])?$/;

const CN_DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

/** 年号年数的汉字写法：元、二、十四、二十一；超出两位数时退回阿拉伯数字。 */
export function formatChineseNumber(value: number): string {
  if (!Number.isInteger(value) || value < 1) return String(value);
  if (value === 1) return '元';
  if (value < 10) return CN_DIGITS[value];
  if (value >= 100) return String(value);
  const tens = Math.floor(value / 10);
  const ones = value % 10;
  return `${tens > 1 ? CN_DIGITS[tens] : ''}十${ones ? CN_DIGITS[ones] : ''}`;
}

/** 年号年的完整写法：贞观元年、天宝十四载、至德二载；词表标了 zaiFrom 的年份起改称「载」。 */
export function formatReignYear(reign: Pick<ReignTitle, 'name' | 'zaiFrom'>, reignYear: number): string {
  const unit = reign.zaiFrom !== undefined && reignYear >= reign.zaiFrom ? '载' : '年';
  return `${reign.name}${formatChineseNumber(reignYear)}${unit}`;
}

/** 解析公元年份或「年号 + 年数」的自然意图查询；明确拒绝公元 0 年，支持同名年号歧义。 */
export function parseTimeQuery(query: string, reignTitles: readonly ReignTitle[] = []): ParsedTimeMatch[] {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const yearMatch = YEAR_QUERY_RE.exec(trimmed);
  if (yearMatch) {
    const prefix = yearMatch[1] ?? '';
    const rawNum = Number(yearMatch[2]);
    if (!Number.isSafeInteger(rawNum) || rawNum === 0) return [];
    const isBce = prefix === '公元前' || prefix === '前' || prefix === '-';
    const year = isBce ? -rawNum : rawNum;
    return [{ year, label: formatYear(year) }];
  }

  // 按年号名长度降序，优先匹配更长的年号（如「建武中元」先于「建武」）。
  const candidates = [...reignTitles].sort((a, b) => b.name.length - a.name.length || a.from - b.from);
  const matchedNameLength = candidates.find((rt) => {
    if (!trimmed.startsWith(rt.name)) return false;
    const rest = trimmed.slice(rt.name.length).trim();
    if (!rest) return false;
    const restMatch = REIGN_REST_RE.exec(rest);
    if (!restMatch) return false;
    if (restMatch[1] === '元' && !restMatch[2]) return false;
    return parseChineseNumber(restMatch[1]) !== undefined;
  })?.name.length;

  if (!matchedNameLength) return [];

  const results: ParsedTimeMatch[] = [];
  for (const rt of candidates) {
    if (rt.name.length !== matchedNameLength || !trimmed.startsWith(rt.name)) continue;
    const rest = trimmed.slice(rt.name.length).trim();
    const restMatch = REIGN_REST_RE.exec(rest);
    if (!restMatch) continue;
    if (restMatch[1] === '元' && !restMatch[2]) continue;
    const reignYear = parseChineseNumber(restMatch[1]);
    if (reignYear === undefined || reignYear < 1) continue;
    const year = shiftYear(rt.from, reignYear - 1);
    if (year < rt.from || year > rt.to) continue;
    results.push({
      year,
      label: `${rt.rulerName} ${formatReignYear(rt, reignYear)}（${formatYear(year)}）`,
      reignTitle: rt,
      reignYear,
    });
  }

  return results.sort((a, b) => a.year - b.year || (a.reignTitle?.id ?? '').localeCompare(b.reignTitle?.id ?? ''));
}

function uniquePeopleMap(library: SiteLibrary): Map<string, SearchRecord> {
  const map = new Map<string, SearchRecord>();
  for (const record of library.people) {
    if (record.kind === 'event' || map.has(record.id)) continue;
    map.set(record.id, record);
  }
  return map;
}

function eventParticipants(event: EventRecord): Set<string> {
  const ids = new Set<string>(event.people ?? []);
  for (const commander of event.commanders ?? []) {
    ids.add(commander.id);
  }
  return ids;
}

/** 某年的在位年号：在位者现身于当年事件的排前面（如刘备称帝对应章武而非黄初），其余按起年。 */
function reignsOfYear(
  year: number,
  titles: readonly ReignTitle[],
  events: readonly EventRecord[] = [],
): YearReignEntry[] {
  const actors = new Set(events.flatMap((event) => [...eventParticipants(event)]));
  const rank = (reign: YearReignEntry) => (reign.rulerId && actors.has(reign.rulerId) ? 0 : 1);
  return titles
    .filter((rt) => rt.from <= year && year <= rt.to)
    .map((rt) => ({ ...rt, reignYear: yearSpan(rt.from, year) + 1 }))
    .sort((left, right) => rank(left) - rank(right) || left.from - right.from || left.id.localeCompare(right.id));
}

/** 生成指定年份的「那一年」共时切片。 */
export function buildYearSnapshot(year: number, library: SiteLibrary): YearSnapshot {
  assertValidYear(year);

  const allEvents = eventRecords(library);
  const started = allEvents.filter((event) => event.year === year);
  const reigns = reignsOfYear(year, library.reignTitles ?? [], started);
  const ongoing = allEvents.filter(
    (event) => event.year < year && event.endYear !== undefined && year <= event.endYear,
  );

  let prevEventYear: number | undefined;
  let nextEventYear: number | undefined;
  for (const event of allEvents) {
    if (event.year < year && (prevEventYear === undefined || event.year > prevEventYear)) {
      prevEventYear = event.year;
    }
    if (event.year > year && (nextEventYear === undefined || event.year < nextEventYear)) {
      nextEventYear = event.year;
    }
  }

  const peopleById = uniquePeopleMap(library);
  const livingPeople: YearLivingPerson[] = [];
  const categoryCounts = new Map<string, number>();

  for (const person of peopleById.values()) {
    if (person.birth === undefined || person.death === undefined) continue;
    if (person.birth > year || year > person.death) continue;
    const birthAccuracy = person.birthAccuracy ?? 'exact';
    const deathAccuracy = person.deathAccuracy ?? 'exact';
    const age = ageInYear(person.birth, year, birthAccuracy);
    const categories = [...new Set(person.categories ?? (person.primary ? [person.primary] : []))];
    livingPeople.push({
      person,
      categories,
      actualAge: age.actual,
      suiAge: age.sui,
      birthAccuracy,
      deathAccuracy,
      ageAccuracy: age.accuracy,
      ageLabel: age.label,
    });
    for (const catId of categories) {
      categoryCounts.set(catId, (categoryCounts.get(catId) ?? 0) + 1);
    }
  }

  livingPeople.sort((left, right) => right.actualAge - left.actualAge || left.person.id.localeCompare(right.person.id));

  const categoryStats: YearCategoryStat[] = [...categoryCounts.entries()]
    .map(([id, count]) => ({
      id,
      name: categoryName(library, id),
      count,
    }))
    .sort((left, right) => right.count - left.count || left.id.localeCompare(right.id));

  return {
    year,
    label: formatYear(year),
    reigns,
    started,
    ongoing,
    livingPeople,
    categoryStats,
    prevYear: shiftYear(year, -1),
    nextYear: shiftYear(year, 1),
    prevEventYear,
    nextEventYear,
  };
}

/** 本站事件覆盖的年份范围；超出范围的输入在跳转前就提示，不进空白切片。 */
export function eventYearRange(library: SiteLibrary): { from: number; to: number } | undefined {
  let from: number | undefined;
  let to: number | undefined;
  for (const event of eventRecords(library)) {
    if (from === undefined || event.year < from) from = event.year;
    if (to === undefined || event.year > to) to = event.year;
  }
  return from !== undefined && to !== undefined ? { from, to } : undefined;
}

/** 三星级是编辑推荐的里程碑事件，带它的年份在索引里单独成行。 */
export const MILESTONE_IMPORTANCE = 3;

export interface YearIndexEntry {
  year: number;
  reigns: YearReignEntry[];
  /** 当年的事件里有在位者现身；并立几个年号时，只有这种年份才在索引行里标年号。 */
  reignMatched: boolean;
  events: EventRecord[];
  milestone: boolean;
}

export interface YearIndexGroup {
  id: string;
  label: string;
  years: YearIndexEntry[];
}

/** 年份所在的世纪序号：公元 701—800 年是 8，前 300—前 201 年是 -3；没有第 0 世纪。 */
function centuryOfYear(year: number): number {
  const ordinal = toOrdinalYear(year);
  return ordinal >= 0 ? Math.floor(ordinal / 100) + 1 : -Math.ceil(-ordinal / 100);
}

/** 「那一年」索引：把有事件的年份按世纪归并，供索引页逐行浏览；世纪由早到晚，世纪内按年份升序。 */
export function buildYearIndex(library: SiteLibrary): YearIndexGroup[] {
  const eventsByYear = new Map<number, EventRecord[]>();
  for (const event of eventRecords(library)) {
    eventsByYear.set(event.year, [...(eventsByYear.get(event.year) ?? []), event]);
  }
  const titles = library.reignTitles ?? [];
  const groups = new Map<number, YearIndexEntry[]>();
  for (const [year, events] of eventsByYear) {
    const reigns = reignsOfYear(year, titles, events);
    const actors = new Set(events.flatMap((event) => [...eventParticipants(event)]));
    const entry: YearIndexEntry = {
      year,
      reigns,
      reignMatched: reigns.some((reign) => reign.rulerId && actors.has(reign.rulerId)),
      events,
      milestone: events.some((event) => event.importance >= MILESTONE_IMPORTANCE),
    };
    const century = centuryOfYear(year);
    groups.set(century, [...(groups.get(century) ?? []), entry]);
  }
  return [...groups]
    .sort(([left], [right]) => left - right)
    .map(([century, years]) => ({
      id: century > 0 ? `ce-${century}` : `bce-${-century}`,
      label: century > 0 ? `公元 ${century} 世纪` : `公元前 ${-century} 世纪`,
      years: years.sort((left, right) => left.year - right.year),
    }));
}

function computeOverlap(aBirth: number, aDeath: number, bBirth: number, bDeath: number): LifeOverlapInterval | null {
  const from = Math.max(aBirth, bBirth);
  const to = Math.min(aDeath, bDeath);
  if (from > to) return null;
  const span = yearSpan(from, to);
  return { from, to, span, inclusiveYears: span + 1 };
}

interface GraphNeighbor {
  to: string;
  edge: RelationGraphEdge;
}

function findShortestRelationPath(
  fromId: string,
  toId: string,
  adjacency: Map<string, GraphNeighbor[]>,
  hasGraph: boolean,
): RelationPathResult {
  if (!hasGraph) {
    return { fromId, toId, connected: false, hops: null, steps: [], reason: 'no-graph' };
  }
  if (fromId === toId) {
    return { fromId, toId, connected: true, hops: 0, steps: [] };
  }

  const visited = new Set<string>([fromId]);
  const parent = new Map<string, { prev: string; edge: RelationGraphEdge }>();
  const queue: string[] = [fromId];
  let head = 0;
  let found = false;

  while (head < queue.length) {
    const current = queue[head++];
    if (current === toId) {
      found = true;
      break;
    }
    for (const neighbor of adjacency.get(current) ?? []) {
      if (visited.has(neighbor.to)) continue;
      visited.add(neighbor.to);
      parent.set(neighbor.to, { prev: current, edge: neighbor.edge });
      if (neighbor.to === toId) {
        found = true;
        break;
      }
      queue.push(neighbor.to);
    }
    if (found) break;
  }

  if (!found) {
    return { fromId, toId, connected: false, hops: null, steps: [], reason: 'no-path' };
  }

  const steps: RelationPathStep[] = [];
  let cursor = toId;
  while (cursor !== fromId) {
    const link = parent.get(cursor)!;
    steps.push({ from: link.prev, to: cursor, edge: link.edge });
    cursor = link.prev;
  }
  steps.reverse();

  if (steps.length > MAX_RELATION_HOPS) {
    return { fromId, toId, connected: false, hops: null, steps: [], reason: 'exceeds-max-hops' };
  }

  return {
    fromId,
    toId,
    connected: true,
    hops: steps.length,
    steps,
  };
}

/** 计算「自由对比台」多人物生命重叠、同龄对照、共同事件分区与关系图最短路径。 */
export function buildComparison(
  rawPersonIds: readonly string[],
  library: SiteLibrary,
  options: { milestoneAges?: readonly number[] } = {},
): ComparisonResult {
  const uniqueIds: string[] = [];
  for (const id of rawPersonIds) {
    if (!id || uniqueIds.includes(id)) continue;
    uniqueIds.push(id);
    if (uniqueIds.length >= MAX_COMPARE_PEOPLE) break;
  }

  const peopleById = uniquePeopleMap(library);
  const missingIds: string[] = [];
  const people: ComparePersonEntry[] = [];

  for (const id of uniqueIds) {
    const person = peopleById.get(id);
    if (!person) {
      missingIds.push(id);
      continue;
    }
    const birthAccuracy = person.birthAccuracy ?? 'unknown';
    const deathAccuracy = person.deathAccuracy ?? 'unknown';
    const lifespan =
      person.birth !== undefined && person.death !== undefined ? yearSpan(person.birth, person.death) : undefined;
    people.push({
      person,
      birth: person.birth,
      death: person.death,
      birthAccuracy,
      deathAccuracy,
      lifespan,
    });
  }

  const foundIds = people.map((entry) => entry.person.id);

  let minYear: number | undefined;
  let maxYear: number | undefined;
  for (const entry of people) {
    for (const y of [entry.birth, entry.death]) {
      if (y === undefined) continue;
      if (minYear === undefined || y < minYear) minYear = y;
      if (maxYear === undefined || y > maxYear) maxYear = y;
    }
  }
  const timelineRange = minYear !== undefined && maxYear !== undefined ? { minYear, maxYear } : undefined;

  const pairwiseOverlaps: PairwiseLifeOverlap[] = [];
  for (let i = 0; i < people.length; i += 1) {
    for (let j = i + 1; j < people.length; j += 1) {
      const a = people[i];
      const b = people[j];
      const overlap =
        a.birth !== undefined && a.death !== undefined && b.birth !== undefined && b.death !== undefined
          ? computeOverlap(a.birth, a.death, b.birth, b.death)
          : null;
      pairwiseOverlaps.push({ aId: a.person.id, bId: b.person.id, overlap });
    }
  }

  let commonOverlap: LifeOverlapInterval | null = null;
  if (people.length >= 2 && people.every((entry) => entry.birth !== undefined && entry.death !== undefined)) {
    const from = Math.max(...people.map((entry) => entry.birth!));
    const to = Math.min(...people.map((entry) => entry.death!));
    if (from <= to) {
      const span = yearSpan(from, to);
      commonOverlap = { from, to, span, inclusiveYears: span + 1 };
    }
  }

  const allEvents = eventRecords(library);
  const milestoneAges = options.milestoneAges ?? COMPARE_MILESTONE_AGES;
  const milestones: MilestoneAgeRow[] = milestoneAges.map((age) => ({
    age,
    entries: people.map((entry) => {
      if (entry.birth === undefined) {
        return { personId: entry.person.id, age, alive: false, events: [] };
      }
      const year = shiftYear(entry.birth, age);
      const alive = entry.death === undefined || year <= entry.death;
      const events = alive
        ? allEvents
            .filter(
              (event) =>
                event.year === year || (event.year < year && event.endYear !== undefined && year <= event.endYear),
            )
            .sort(
              (left, right) =>
                right.importance - left.importance || left.year - right.year || left.id.localeCompare(right.id),
            )
        : [];
      return {
        personId: entry.person.id,
        age,
        year,
        alive,
        events,
      };
    }),
  }));

  const sharedParticipatedEvents: SharedEventEntry[] = [];
  const participatedIds = new Set<string>();
  for (const event of allEvents) {
    const participants = eventParticipants(event);
    const matched = foundIds.filter((id) => participants.has(id));
    if (matched.length >= 2) {
      sharedParticipatedEvents.push({ event, participantIds: matched });
      participatedIds.add(event.id);
    }
  }

  const sharedLifetimeEvents: EventRecord[] = commonOverlap
    ? allEvents
        .filter(
          (event) =>
            !participatedIds.has(event.id) &&
            event.year <= commonOverlap.to &&
            (event.endYear ?? event.year) >= commonOverlap.from,
        )
        .sort(
          (left, right) =>
            right.importance - left.importance || left.year - right.year || left.id.localeCompare(right.id),
        )
    : [];

  const edges = library.relationsGraph ?? [];
  const hasGraph = edges.length > 0;
  const adjacency = new Map<string, GraphNeighbor[]>();
  for (const edge of edges) {
    if (!edge.source || !edge.target || edge.source === edge.target) continue;
    const forward = adjacency.get(edge.source) ?? [];
    forward.push({ to: edge.target, edge });
    adjacency.set(edge.source, forward);

    const reverse = adjacency.get(edge.target) ?? [];
    reverse.push({ to: edge.source, edge });
    adjacency.set(edge.target, reverse);
  }
  for (const list of adjacency.values()) {
    list.sort((left, right) => left.to.localeCompare(right.to) || left.edge.type.localeCompare(right.edge.type));
  }

  const relationPaths: RelationPathResult[] = [];
  for (let i = 0; i < people.length; i += 1) {
    for (let j = i + 1; j < people.length; j += 1) {
      relationPaths.push(findShortestRelationPath(people[i].person.id, people[j].person.id, adjacency, hasGraph));
    }
  }

  return {
    personIds: foundIds,
    missingIds,
    people,
    timelineRange,
    pairwiseOverlaps,
    commonOverlap,
    milestones,
    sharedParticipatedEvents,
    sharedLifetimeEvents,
    relationPaths,
  };
}
