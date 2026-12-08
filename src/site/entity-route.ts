import type { PageMention } from '../types';

export type EntityKind = 'person' | PageMention['kind'];

const directories: Record<EntityKind, string> = {
  person: 'people',
  event: 'events',
  place: 'places',
  concept: 'concepts',
  collection: 'collections',
  era: 'eras',
  path: 'paths',
};

export function isEntityKind(kind: string | undefined): kind is EntityKind {
  return kind !== undefined && Object.prototype.hasOwnProperty.call(directories, kind);
}

export function entityPath(kind: EntityKind, id: string): string {
  return `/${directories[kind]}/${encodeURIComponent(id)}`;
}
