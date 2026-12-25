import type { DynastyTerm, TimelinePersonRecord, Topic } from '../types';
import { CONTRACT_VERSION } from '../types';
import { EVENT_COLORS } from './skins';

/** 归入年代只看已知年份；缺失的一端不能用画生命线的估计长度补。 */
export function knownLifeOverlaps(person: { birth?: number; death?: number }, from: number, to: number): boolean {
  const first = person.birth ?? person.death;
  const last = person.death ?? person.birth;
  return first !== undefined && last !== undefined && first <= to && last >= from;
}

/** 布局复用专题的绘制输入；年代窗口本身不加入专题目录，也没有专属章节。 */
export function periodTimeline(dynasty: DynastyTerm, index: TimelinePersonRecord[]): Topic {
  const people = index
    .filter(
      (record) =>
        knownLifeOverlaps(record, dynasty.from, dynasty.to) ||
        record.activityPoints?.some((point) => point.year >= dynasty.from && point.year <= dynasty.to),
    )
    .map((record) => ({ ...record, display: record.display ?? record.name, lane: 'contemporaries' }));
  return {
    contractVersion: CONTRACT_VERSION,
    meta: { id: dynasty.id, title: dynasty.name, subtitle: '', range: [dynasty.from, dynasty.to] },
    people,
    lanes: people.length ? [{ id: 'contemporaries', name: '同期人物', color: EVENT_COLORS.cultural }] : [],
    relations: [],
    relationTypes: [],
    events: [],
    views: [],
  };
}
