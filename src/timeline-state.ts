import { COLLECTION_TOPIC_PREFIX, LEGACY_CONFUCIAN_COLLECTION } from './collection-timeline';
import type { EntityGroups } from './app/layout';

const layerKeys = ['people', 'war', 'history'] as const;
export const DEFAULT_TIMELINE_LAYERS: Readonly<EntityGroups> = { people: true, war: true, history: true };

export interface TimelineState {
  topic?: string;
  dynasty?: string;
  view?: string;
  line?: 'people' | 'military' | 'history';
  person?: string;
  event?: string;
  from?: number;
  to?: number;
  chip?: string;
  hidden?: string[];
  layers?: EntityGroups;
  strip?: boolean;
  scroll?: number;
  /** 同屏对比：首位是主人物，其余是对比目标；至少两人才成立。 */
  compare?: string[];
}

function viewportNumber(value: string | null): number | undefined {
  if (value === null || !/^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value)) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function viewportYear(value: string | null): number | undefined {
  const year = viewportNumber(value);
  // 旧地址的整数 0 是无效历史年份；0.0 则明确表示拖动后的轴坐标。
  return year === 0 && value !== '0.0' ? undefined : year;
}

/** 对比名单去空、去重，保持主人物在先的顺序；人数上限由年表自己把关，地址只负责原样往返。 */
export function compareIds(value: string | null): string[] {
  return [
    ...new Set(
      (value ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
    ),
  ];
}

export function parseTimelineState(search: string): TimelineState {
  const query = new URLSearchParams(search);
  const line = query.get('line');
  const state: TimelineState = {};
  if (query.get('topic')) state.topic = query.get('topic')!;
  if (query.get('dynasty')) state.dynasty = query.get('dynasty')!;
  const collection = query.get('collection') || (state.topic === 'rujia' ? LEGACY_CONFUCIAN_COLLECTION : null);
  if (collection) state.topic = COLLECTION_TOPIC_PREFIX + collection;
  if (query.get('view')) state.view = query.get('view')!;
  if (line === 'people' || line === 'military' || line === 'history') state.line = line;
  if (query.get('person')) state.person = query.get('person')!;
  if (query.get('event')) state.event = query.get('event')!;
  const compare = compareIds(query.get('compare'));
  if (compare.length > 0) state.compare = compare;
  const from = viewportYear(query.get('from'));
  const to = viewportYear(query.get('to'));
  if (from !== undefined) state.from = from;
  if (to !== undefined) state.to = to;
  if (query.get('chip')) state.chip = query.get('chip')!;
  if (query.get('hide')) state.hidden = query.get('hide')!.split(',').filter(Boolean);
  const layers = query.get('layers');
  if (layers === 'none') state.layers = { people: false, war: false, history: false };
  else if (layers) {
    const keys = layers.split(',');
    if (keys.every((key) => layerKeys.some((known) => known === key))) {
      state.layers = { people: keys.includes('people'), war: keys.includes('war'), history: keys.includes('history') };
    }
  }
  if (query.get('strip') === '1') state.strip = true;
  const scroll = viewportNumber(query.get('scroll'));
  if (scroll !== undefined && scroll >= 0) state.scroll = scroll;
  return state;
}

export function timelinePath(state: TimelineState): string {
  const query = new URLSearchParams();
  if (state.topic?.startsWith(COLLECTION_TOPIC_PREFIX))
    query.set('collection', state.topic.slice(COLLECTION_TOPIC_PREFIX.length));
  else if (state.topic) query.set('topic', state.topic);
  if (state.dynasty) query.set('dynasty', state.dynasty);
  if (state.view) query.set('view', state.view);
  if (state.line) query.set('line', state.line);
  if (state.person) query.set('person', state.person);
  if (state.event) query.set('event', state.event);
  if (state.compare?.length) query.set('compare', state.compare.join(','));
  if (state.from !== undefined) query.set('from', state.from === 0 ? '0.0' : String(state.from));
  if (state.to !== undefined) query.set('to', state.to === 0 ? '0.0' : String(state.to));
  if (state.chip && state.chip !== 'all') query.set('chip', state.chip);
  if (state.hidden?.length) query.set('hide', state.hidden.join(','));
  const layers = state.layers;
  if (layers) {
    const visible = layerKeys.filter((key) => layers[key]);
    query.set('layers', visible.join(',') || 'none');
  }
  if (state.strip) query.set('strip', '1');
  // 旧的人物深链缺少 scroll 时会自动定位人物；显式零值保留读者已滚回顶部的视窗。
  if (state.scroll !== undefined && (state.scroll > 0 || state.person)) query.set('scroll', String(state.scroll));
  return `/timeline?${query.toString()}`;
}

export function writeTimelineState(state: TimelineState, mode: 'push' | 'replace' = 'replace'): void {
  if (location.pathname !== '/timeline' && location.pathname !== '/timeline.html') return;
  const next = timelinePath(state);
  if (`${location.pathname}${location.search}` === next) return;
  history[mode === 'push' ? 'pushState' : 'replaceState'](history.state, '', next);
}
