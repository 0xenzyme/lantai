import type { EventRecord, EventType, Person, PersonActivityPoint, Topic } from '../types';
import { knownLifeOverlaps } from './period';
import { EVENT_COLORS, TYPE_NAMES } from './skins';
import { hasTimelineDate, personFrom, personTo } from './util';

export const AXIS_H = 48;
export const STRIP_H = 40;
export const BAR_H = 16;
export const ROW_GAP = 4;
export const LANE_TITLE_H = 32;
export const LANE_PAD_B = 12;
export const PAD_X = 28;
export const LARGE_ROW_PITCH = 64;
export const LARGE_ROW_GUTTER = 168;
export const COMPACT_LARGE_ROW_GUTTER = 112;
export const EXPANDED_EVENT_H = 40;

export type LanePresentation = 'dense' | 'large';

export interface PersonItem {
  kind: 'person';
  id: string;
  from: number;
  to: number;
  row: number;
  person: Person;
  activity?: PersonActivityPoint;
  /** 合并人物区仍保留原始专题 lane 色。 */
  color?: string;
}

export interface EventItem {
  kind: 'event';
  id: string;
  from: number;
  to: number;
  row: number;
  event: EventRecord;
}

export type LayoutItem = PersonItem | EventItem;

export interface LaneLayout {
  id: string;
  name: string;
  color: string;
  y: number;
  height: number;
  rows: number;
  /** 行距。密条内容不足一屏时可拉开，大行保持固定行高。 */
  pitch: number;
  presentation?: LanePresentation;
  items: LayoutItem[];
}

/** 一行的密条顶位置。大行的人物信息与生命线共用这一垂直中心。 */
export function barTop(lane: LaneLayout, row: number): number {
  return lane.y + LANE_TITLE_H + row * lane.pitch + (lane.pitch - BAR_H) / 2;
}

export function itemHeight(lane: LaneLayout, item: LayoutItem): number {
  return lane.presentation === 'large' && item.kind === 'event' && item.event.kind === 'span'
    ? EXPANDED_EVENT_H
    : BAR_H;
}

export function itemTop(lane: LaneLayout, item: LayoutItem): number {
  return barTop(lane, item.row) - (itemHeight(lane, item) - BAR_H) / 2;
}

function laneHeight(rows: number, pitch: number): number {
  return LANE_TITLE_H + rows * pitch + LANE_PAD_B;
}

/** 军事 / 历史事件线各自的行定义。行 = 事件 type。 */
export const LINE_TYPES: Record<'military' | 'history', EventType[]> = {
  military: ['military', 'rebellion'],
  history: ['military', 'political', 'rebellion', 'institutional', 'diplomatic', 'cultural'],
};

function pack<T>(
  items: T[],
  from: (item: T) => number,
  to: (item: T) => number,
  gap: number,
  make: (item: T, row: number) => LayoutItem,
): { items: LayoutItem[]; rows: number } {
  const rowEnd: number[] = [];
  const laid: LayoutItem[] = [];
  for (const item of items) {
    let row = rowEnd.findIndex((end) => end + gap < from(item));
    if (row === -1) {
      row = rowEnd.length;
      rowEnd.push(-Infinity);
    }
    rowEnd[row] = to(item);
    laid.push(make(item, row));
  }
  return { items: laid, rows: rowEnd.length };
}

function overlapsDomain(from: number, to: number, domain: [number, number] | undefined): boolean {
  return !domain || (to >= domain[0] && from <= domain[1]);
}

/** 章节 people 是明确的人物编排；没有名单的章节保留专题全量。 */
export function topicPeopleForView(topic: Topic, viewId: string | null | undefined): Person[] {
  const view = topic.views.find((item) => item.id === viewId);
  if (!view?.people) return topic.people;
  const included = new Set(view.people);
  return topic.people.filter((person) => included.has(person.id));
}

function personItems(person: Person, color?: string, domain?: [number, number]): PersonItem[] {
  const base = { kind: 'person' as const, id: person.id, row: 0, person, color };
  const marks: PersonItem[] = [];
  if (hasTimelineDate(person.birth, person.death)) {
    const from = personFrom(person.birth, person.death),
      to = personTo(person.birth, person.death);
    if (overlapsDomain(from, to, domain)) marks.push({ ...base, from, to });
  }
  for (const activity of person.activityPoints ?? []) {
    if (overlapsDomain(activity.year, activity.year, domain))
      marks.push({ ...base, from: activity.year, to: activity.year, activity });
  }
  return marks;
}

function packPeople(items: PersonItem[], largeRows = false): { items: LayoutItem[]; rows: number } {
  items.sort((a, b) => a.from - b.from || (a.person.order ?? 99) - (b.person.order ?? 99));
  if (largeRows) return { items: items.map((item, row) => ({ ...item, row })), rows: items.length };
  return pack(
    items,
    (item) => item.from,
    (item) => item.to,
    2,
    (item, row) => ({ ...item, row }),
  );
}

/** 每项本人活动独立占一个点；两个点之间的年份不占时间窗或绘制一条线。 */
export function buildPeopleLayout(topic: Topic, hiddenLanes: Set<string>, pitch: number): LaneLayout[] {
  const layouts: LaneLayout[] = [];
  let y = 0;
  for (const lane of topic.lanes) {
    if (hiddenLanes.has(lane.id)) continue;
    const packed = packPeople(
      topic.people.filter((person) => person.lane === lane.id).flatMap((person) => personItems(person, lane.color)),
    );
    const height = laneHeight(packed.rows, pitch);
    layouts.push({
      id: lane.id,
      name: lane.name,
      color: lane.color,
      y,
      height,
      rows: packed.rows,
      pitch,
      presentation: 'dense',
      items: packed.items,
    });
    y += height;
  }
  return layouts;
}

/** 事件线：按 type 分行，行内按年份重叠打包。 */
export function buildEventLayout(
  events: EventRecord[],
  line: 'military' | 'history',
  hiddenLanes: Set<string>,
  pitch: number,
): LaneLayout[] {
  const layouts: LaneLayout[] = [];
  let y = 0;
  for (const type of LINE_TYPES[line]) {
    if (hiddenLanes.has(type)) continue;
    const inRow = events.filter((event) => event.type === type).sort((a, b) => a.year - b.year);
    if (inRow.length === 0) continue;
    const packed = pack(
      inRow,
      (event) => event.year,
      (event) => event.endYear ?? event.year,
      1,
      (event, row): LayoutItem => ({
        kind: 'event',
        id: event.id,
        from: event.year,
        to: event.endYear ?? event.year,
        row,
        event,
      }),
    );
    const height = laneHeight(packed.rows, pitch);
    layouts.push({
      id: type,
      name: TYPE_NAMES[type],
      color: EVENT_COLORS[type],
      y,
      height,
      rows: packed.rows,
      pitch,
      presentation: 'dense',
      items: packed.items,
    });
    y += height;
  }
  return layouts;
}

export function layoutHeight(layouts: LaneLayout[]): number {
  return layouts.length === 0 ? 0 : layouts[layouts.length - 1].y + layouts[layouts.length - 1].height;
}

/** 02 同图的三类实体分组：人物（专题泳道）、战事、历史事件。 */
export interface EntityGroups {
  people: boolean;
  war: boolean;
  history: boolean;
}

export interface CombinedLayoutOptions {
  knownDatesOnly?: boolean;
  viewId?: string | null;
  domain?: [number, number];
  selectedPersonId?: string;
  largeRows?: boolean;
  focusIds?: Set<string> | null;
  isComparing?: boolean;
  personResolver?: (id: string) => Person | null;
}

export function eventLayer(type: EventType): 'war' | 'history' {
  return type === 'military' || type === 'rebellion' ? 'war' : 'history';
}

function personOverlapsDomain(person: Person, domain: [number, number] | undefined, knownDatesOnly = false): boolean {
  if (person.activityPoints?.some((point) => overlapsDomain(point.year, point.year, domain))) return true;
  if (!hasTimelineDate(person.birth, person.death)) return false;
  if (knownDatesOnly && domain) return knownLifeOverlaps(person, ...domain);
  return overlapsDomain(personFrom(person.birth, person.death), personTo(person.birth, person.death), domain);
}

/** 选中人物可以越过分类筛选，仍受当前章节和时间窗限制。 */
export function peopleInTimeWindow(
  topic: Topic,
  { viewId, domain, selectedPersonId, knownDatesOnly }: CombinedLayoutOptions,
  isCategoryVisible: (lane: string) => boolean,
): Person[] {
  return topicPeopleForView(topic, viewId).filter(
    (person) =>
      (person.id === selectedPersonId || isCategoryVisible(person.lane)) &&
      personOverlapsDomain(person, domain, knownDatesOnly),
  );
}

/** 合并人物区：原始 lane 只负责筛选和颜色，不再把首屏拆成许多小区块。 */
function buildCombinedPeopleLayout(
  topic: Topic,
  hiddenLanes: Set<string>,
  showPeople: boolean,
  pitch: number,
  options: CombinedLayoutOptions,
): LaneLayout {
  const focusIds = showPeople ? options.focusIds : null;
  let members: Person[];
  if (focusIds?.size) {
    const list: Person[] = [];
    for (const id of focusIds) {
      const inTopic = topic.people.find((person) => person.id === id);
      if (inTopic) {
        list.push(inTopic);
      } else if (options.personResolver) {
        const resolved = options.personResolver(id);
        if (resolved) list.push(resolved);
      }
    }
    members = list.filter((person) => personOverlapsDomain(person, options.domain, options.knownDatesOnly));
  } else {
    members = peopleInTimeWindow(topic, options, (lane) => showPeople && !hiddenLanes.has(lane));
  }

  const laneColors = new Map(topic.lanes.map((lane) => [lane.id, lane.color]));
  const packed = packPeople(
    members.flatMap((person) => personItems(person, laneColors.get(person.lane), options.domain)),
    options.largeRows,
  );
  return {
    id: 'people',
    name: focusIds?.size ? (options.isComparing ? '人物（同屏对比）' : '人物（聚焦关系网）') : '人物（生卒与活动）',
    color: topic.lanes[0]?.color ?? EVENT_COLORS.political,
    y: 0,
    height: laneHeight(packed.rows, pitch),
    rows: packed.rows,
    pitch,
    presentation: options.largeRows ? 'large' : 'dense',
    items: packed.items,
  };
}

/**
 * 人物、战事、历史事件共用当前时间窗。大行一人一行，密条继续按生卒重叠打包。
 * 窗外实体不占行号，也不参与首屏高度与标签避让。
 */
export function buildCombinedLayout(
  topic: Topic,
  events: EventRecord[],
  hiddenLanes: Set<string>,
  groups: EntityGroups,
  pitch: number,
  options: CombinedLayoutOptions = {},
): LaneLayout[] {
  const layouts: LaneLayout[] = [];
  if (groups.people || options.selectedPersonId !== undefined) {
    const people = buildCombinedPeopleLayout(topic, hiddenLanes, groups.people, pitch, options);
    if (people.items.length > 0 || (groups.people && !options.knownDatesOnly)) layouts.push(people);
  }
  const sections: Array<{ key: 'war' | 'history'; name: string; color: string }> = [
    { key: 'war', name: '战事', color: EVENT_COLORS.military },
    { key: 'history', name: '历史事件', color: EVENT_COLORS.political },
  ];
  for (const section of sections) {
    if (!groups[section.key]) continue;
    const inSection = events
      .filter((event) => eventLayer(event.type) === section.key)
      .filter((event) => {
        if (!options.focusIds || options.focusIds.size === 0) return true;
        const matchesPeople = event.people?.some((id) => options.focusIds!.has(id));
        const matchesCommanders = event.commanders?.some((c) => options.focusIds!.has(c.id));
        return Boolean(matchesPeople || matchesCommanders);
      })
      .filter((event) => overlapsDomain(event.year, event.endYear ?? event.year, options.domain))
      .sort((a, b) => a.year - b.year);
    if (inSection.length === 0) continue;
    const packed = pack(
      inSection,
      (event) => event.year,
      (event) => event.endYear ?? event.year,
      1,
      (event, row): LayoutItem => ({
        kind: 'event',
        id: event.id,
        from: event.year,
        to: event.endYear ?? event.year,
        row,
        event,
      }),
    );
    const y = layoutHeight(layouts);
    layouts.push({
      id: section.key,
      name: section.name,
      color: section.color,
      y,
      height: laneHeight(packed.rows, pitch),
      rows: packed.rows,
      pitch,
      presentation: options.largeRows ? 'large' : 'dense',
      items: packed.items,
    });
  }
  return layouts;
}
