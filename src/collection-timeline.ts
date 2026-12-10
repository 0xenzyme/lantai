import type { CollectionDetail, EventRecord, Topic } from './types';

/** 群像视图携带已选事件；朝代专题仍使用全站事件线。 */
export type TimelineTopic = Topic & { collectionEvents?: EventRecord[] };

export const COLLECTION_TOPIC_PREFIX = 'collection:';
export const LEGACY_CONFUCIAN_COLLECTION = 'rujia-chuancheng';

export function collectionTimelineBounds(collection: CollectionDetail): { from: number; to: number } | null {
  const years = [...collection.people, ...(collection.relatedPeopleRecords ?? [])].flatMap((person) =>
    [person.birth, person.death].filter((year) => year !== undefined),
  );
  if (!years.length) return null;
  const from = Math.min(...years);
  const to = Math.max(...years);
  const padding = Math.max(8, Math.round((to - from) * 0.03));
  return { from: from - padding, to: to + padding };
}

/** 群像只在打开时投影成年表视图，不进入朝代目录或人物索引。 */
export function collectionTimelineTopic(collection: CollectionDetail): Topic & { collectionEvents: EventRecord[] } {
  const bounds = collectionTimelineBounds(collection);
  if (!bounds) throw new Error('群像成员没有可定位的年份');
  const relations = collection.resolvedRelations;
  const related = collection.relatedPeopleRecords ?? [];
  const people = [
    ...collection.people.map((person) => ({ ...person, lane: 'members' })),
    ...related.map((person) => ({ ...person, lane: 'related' })),
  ];
  const peopleIds = new Set(people.map((person) => person.id));
  return {
    collectionEvents: collection.eventRecords,
    contractVersion: collection.contractVersion,
    meta: {
      id: COLLECTION_TOPIC_PREFIX + collection.id,
      title: collection.name,
      subtitle: collection.summary,
      range: [bounds.from, bounds.to],
    },
    lanes: [
      { id: 'members', name: '群像成员', color: '#2f6f9f' },
      ...(related.length ? [{ id: 'related', name: '关联人物', color: '#8a6b4e' }] : []),
    ],
    people,
    relations: relations.map(({ source, target, type, since, notes }) => ({
      source,
      target,
      type,
      since,
      note: notes.join('；'),
    })),
    relationTypes: [
      ...new Map(
        relations.map(({ type, directed }) => [
          type,
          { id: type, name: RELATION_TYPE_NAMES[type] ?? type, color: '#1f7f8f', dash: null, directed },
        ]),
      ).values(),
    ],
    events: collection.eventRecords.map(({ id, name, kind, year, endYear, desc, people }) => ({
      id,
      name,
      kind,
      year,
      endYear,
      desc,
      people: people?.filter((id) => peopleIds.has(id)),
    })),
    views: [
      {
        id: 'overview',
        name: collection.name,
        from: bounds.from,
        to: bounds.to,
        brief: collection.summary,
        focus: collection.people[0].id,
      },
    ],
  };
}

export const RELATION_TYPE_NAMES: Record<string, string> = {
  mentor: '师承',
  peer: '同辈',
  contact: '交往',
  rival: '对手',
  kin: '亲属',
  'ruler-subject': '君臣',
};
