import { collectionTimelineBounds } from '../collection-timeline';
import { SPARSE_RELATIONS } from './person-relation-graph';
export { collectionTimelineBounds, RELATION_TYPE_NAMES } from '../collection-timeline';
import type {
  CollectionDetail,
  CollectionListType,
  CollectionRelatedPerson,
  CollectionMember,
  CollectionRouteStep,
  CollectionView,
  CollectionPerson,
  PersonDetail,
} from '../types';

export const COLLECTION_LIST_TYPE_NAMES: Record<CollectionListType, string> = {
  roster: '原始名册',
  traditional: '后世合称',
  curated: '编者选录',
};

export const COLLECTION_VIEW_NAMES: Record<CollectionView, string> = {
  overview: '概览',
  members: '系列人物',
  timeline: '人物年表',
  relations: '人物关系',
  events: '相关纪事',
  works: '成员作品',
  route: '历史路线',
};

export interface CollectionViewState {
  tab: CollectionView;
  member?: string;
  relationMode: 'graph' | 'list';
  invalid: string[];
}

export interface CollectionWorksResult {
  people: PersonDetail[];
  failedIds: string[];
}

export interface CollectionMemberRecord extends CollectionMember {
  person: CollectionPerson;
}

export function availableCollectionViews(collection: CollectionDetail): CollectionView[] {
  return collection.views.filter(
    (view) =>
      ['overview', 'members', 'timeline'].includes(view) ||
      (view === 'relations' && collection.resolvedRelations.length > 0) ||
      (view === 'events' && collection.eventRecords.length > 0) ||
      (view === 'works' && collection.members.length > 0) ||
      (view === 'route' && (collection.route ?? []).length >= 2),
  );
}

export function collectionUrl(
  collection: Pick<CollectionDetail, 'id' | 'defaultView'>,
  state: { tab?: CollectionView; member?: string; relationMode?: 'graph' | 'list' },
): string {
  const query = new URLSearchParams();
  if (state.tab && state.tab !== collection.defaultView) query.set('tab', state.tab);
  if (state.member) query.set('member', state.member);
  if (state.tab === 'relations' && state.relationMode) query.set('relation', state.relationMode);
  const suffix = query.toString();
  return `/collections/${encodeURIComponent(collection.id)}${suffix ? `?${suffix}` : ''}`;
}

export function resolveCollectionView(
  collection: CollectionDetail,
  search: string,
  defaultRelationMode: 'graph' | 'list' = 'graph',
): CollectionViewState {
  const query = new URLSearchParams(search);
  const views = availableCollectionViews(collection);
  const requested = query.get('tab');
  const tab = views.includes(requested as CollectionView)
    ? (requested as CollectionView)
    : views.includes(collection.defaultView)
      ? collection.defaultView
      : 'overview';
  const member = query.get('member');
  const validMember =
    member !== null &&
    (collection.members.some((item) => item.id === member) ||
      collection.relatedPeople?.some((item) => item.id === member));
  const relationMode = query.get('relation');
  // 几条关系直接用列表读，与列传页同一口径；关系多才先看图。窄屏一律先读列表。
  const sparse = collection.resolvedRelations.length <= SPARSE_RELATIONS;
  return {
    tab,
    member: validMember ? member : undefined,
    relationMode:
      relationMode === 'list' || relationMode === 'graph'
        ? relationMode
        : sparse || defaultRelationMode === 'list'
          ? 'list'
          : 'graph',
    invalid: [
      ...(requested !== null && requested !== tab ? ['tab'] : []),
      ...(member !== null && !validMember ? ['member'] : []),
      ...(relationMode !== null && !['graph', 'list'].includes(relationMode) ? ['relation'] : []),
    ],
  };
}

export function orderedCollectionMembers(collection: CollectionDetail): CollectionMemberRecord[] {
  const people = new Map(collection.people.map((person) => [person.id, person]));
  return collection.members
    .slice()
    .sort((left, right) => left.order - right.order)
    .flatMap((member) => {
      const person = people.get(member.id);
      return person ? [{ ...member, person }] : [];
    });
}

export function orderedRouteSteps(collection: CollectionDetail): CollectionRouteStep[] {
  return (collection.route ?? []).slice().sort((left, right) => left.order - right.order);
}

export interface CollectionRelatedPersonRecord extends CollectionRelatedPerson {
  person: CollectionPerson;
}

export function collectionRelatedPeople(collection: CollectionDetail): CollectionRelatedPersonRecord[] {
  const people = new Map(collection.relatedPeopleRecords?.map((person) => [person.id, person]));
  return (collection.relatedPeople ?? []).flatMap((item) => {
    const person = people.get(item.id);
    return person ? [{ ...item, person }] : [];
  });
}

export function featuredCollectionMembers(collection: CollectionDetail): CollectionMemberRecord[] {
  const members = orderedCollectionMembers(collection);
  const featured = members.filter((member) => member.featured);
  return (featured.length ? featured : members.slice(0, 3)).sort((left, right) => left.order - right.order);
}

export function collectionTimelineUrl(collection: CollectionDetail): string | null {
  const bounds = collectionTimelineBounds(collection);
  if (!bounds) return null;
  return `/timeline?collection=${encodeURIComponent(collection.id)}&from=${bounds.from}&to=${bounds.to}`;
}

export function timelineMembers(collection: CollectionDetail): {
  dated: CollectionMemberRecord[];
  undated: CollectionMemberRecord[];
} {
  const members = orderedCollectionMembers(collection);
  return {
    dated: members
      .filter(({ person }) => person.birth !== undefined || person.death !== undefined)
      .sort(
        (left, right) =>
          (left.person.birth ?? left.person.death!) - (right.person.birth ?? right.person.death!) ||
          left.order - right.order,
      ),
    undated: members.filter(({ person }) => person.birth === undefined && person.death === undefined),
  };
}
