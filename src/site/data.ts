import {
  loadCatalog,
  loadCollectionDetail,
  loadCollectionIndex,
  loadConceptDetail,
  loadConceptIndex,
  loadEventDetail,
  loadEraDetail,
  loadEraIndex,
  loadLine,
  loadPathDetail,
  loadPathIndex,
  loadPersonDetail,
  loadPlaceDetail,
  loadPlaceIndex,
  loadReignTitles,
  loadRelationsGraph,
  loadSearchIndex,
  loadTimelinePeopleIndex,
  loadWorkIndex,
} from '../loader';
import type {
  Catalog,
  CollectionSummary,
  CollectionDetail,
  ConceptDetail,
  ConceptSummary,
  EraDetail,
  EraSummary,
  EventDetail,
  EventLineView,
  EventRecord,
  PersonDetail,
  PlaceDetail,
  PlaceSummary,
  ReadingPathDetail,
  ReadingPathSummary,
  ReignTitle,
  RelationGraphEdge,
  SearchRecord,
  WorkSearchRecord,
} from '../types';

export interface SiteLibrary {
  catalog?: Catalog;
  people: SearchRecord[];
  events: EventLineView[];
  collections: CollectionSummary[];
  eras: EraSummary[];
  reignTitles?: ReignTitle[];
  relationsGraph?: RelationGraphEdge[];
  places?: PlaceSummary[];
  works?: WorkSearchRecord[];
  concepts?: ConceptSummary[];
  paths?: ReadingPathSummary[];
  failures: string[];
}

export type SiteDataKey =
  | 'catalog'
  | 'people'
  | 'timelinePeople'
  | 'history'
  | 'military'
  | 'collections'
  | 'eras'
  | 'reignTitles'
  | 'relationsGraph'
  | 'places'
  | 'works'
  | 'concepts'
  | 'paths';
export const SITE_DATA_ALL: SiteDataKey[] = ['catalog', 'people', 'history', 'military', 'collections', 'eras'];

let siteLibrary: Promise<SiteLibrary> | undefined;
let siteCatalog: Promise<Catalog> | undefined;
let sitePeople: Promise<SearchRecord[]> | undefined;
let siteTimelinePeople: Promise<SearchRecord[]> | undefined;
const siteEras = new Map<string, Promise<EraSummary[]>>();
const siteCollections = new Map<string, Promise<CollectionSummary[]>>();
const siteLines = new Map<string, Promise<EventLineView>>();
const siteReignTitles = new Map<string, Promise<ReignTitle[]>>();
const siteRelationsGraph = new Map<string, Promise<RelationGraphEdge[]>>();
const sitePlaces = new Map<string, Promise<PlaceSummary[]>>();
const siteWorks = new Map<string, Promise<WorkSearchRecord[]>>();
const siteConcepts = new Map<string, Promise<ConceptSummary[]>>();
const sitePaths = new Map<string, Promise<ReadingPathSummary[]>>();
const placeDetails = new Map<string, Promise<PlaceDetail>>();
const conceptDetails = new Map<string, Promise<ConceptDetail>>();
const pathDetails = new Map<string, Promise<ReadingPathDetail>>();
const collectionDetails = new Map<string, Promise<CollectionDetail>>();
const collectionPeople = new Map<string, Promise<PersonDetail>>();

function reset(): void {
  siteLibrary = undefined;
  siteCatalog = undefined;
  sitePeople = undefined;
  siteTimelinePeople = undefined;
  siteEras.clear();
  siteCollections.clear();
  siteLines.clear();
  siteReignTitles.clear();
  siteRelationsGraph.clear();
  sitePlaces.clear();
  siteWorks.clear();
  siteConcepts.clear();
  sitePaths.clear();
  placeDetails.clear();
  conceptDetails.clear();
  pathDetails.clear();
  collectionDetails.clear();
  collectionPeople.clear();
}

export function retrySiteData(key?: SiteDataKey): void {
  if (!key) {
    reset();
    return;
  }
  siteLibrary = undefined;
  if (key === 'catalog') siteCatalog = undefined;
  if (key === 'people') sitePeople = undefined;
  if (key === 'timelinePeople') siteTimelinePeople = undefined;
  if (key === 'eras') siteEras.clear();
  if (key === 'collections') siteCollections.clear();
  if (key === 'history' || key === 'military') siteLines.delete(key);
  if (key === 'reignTitles') siteReignTitles.clear();
  if (key === 'relationsGraph') siteRelationsGraph.clear();
  if (key === 'places') sitePlaces.clear();
  if (key === 'works') siteWorks.clear();
  if (key === 'concepts') siteConcepts.clear();
  if (key === 'paths') sitePaths.clear();
}

function cached<T>(cache: Map<string, Promise<T>>, key: string, load: () => Promise<T>): Promise<T> {
  let promise = cache.get(key);
  if (!promise) {
    promise = load().catch((error) => {
      cache.delete(key);
      throw error;
    });
    cache.set(key, promise);
  }
  return promise;
}

export function loadSiteLibrary(keys: SiteDataKey[] = SITE_DATA_ALL): Promise<SiteLibrary> {
  const signature = keys.slice().sort().join(',');
  if (!siteLibrary || siteLibrarySignature !== signature) {
    siteLibrarySignature = signature;
    siteLibrary = (async () => {
      const failures: string[] = [];
      const optional = async <T>(key: SiteDataKey, load: () => Promise<T>, fallback: T): Promise<T> => {
        if (!keys.includes(key)) return fallback;
        try {
          return await load();
        } catch (error) {
          console.warn(`[${key} 局部加载失败]`, error);
          failures.push(key);
          return fallback;
        }
      };
      // 全部数据并行加载：catalog 放进同一轮 Promise.all，避免先等一次往返。
      const [
        catalog,
        people,
        history,
        military,
        collections,
        eras,
        reignTitles,
        relationsGraph,
        places,
        works,
        concepts,
        paths,
      ] = await Promise.all([
        keys.includes('catalog')
          ? (siteCatalog ??= loadCatalog('/data/index.json').catch((error) => {
              siteCatalog = undefined;
              throw error;
            }))
          : undefined,
        keys.includes('people')
          ? (sitePeople ??= loadSearchIndex('/data/people.json').catch((error) => {
              sitePeople = undefined;
              throw error;
            }))
          : keys.includes('timelinePeople')
            ? (siteTimelinePeople ??= loadTimelinePeopleIndex('/data/timeline-people.json')
                .then((rows) =>
                  rows.map((record): SearchRecord => ({
                    id: record.id,
                    name: record.name,
                    display: record.display ?? record.name,
                    aliases: record.aliases,
                    tags: record.tags,
                    gender: record.gender,
                    birth: record.birth,
                    death: record.death,
                    birthAccuracy: record.birthAccuracy,
                    deathAccuracy: record.deathAccuracy,
                    topicId: record.topicId,
                    topicTitle: record.topicTitle,
                  })),
                )
                .catch((error) => {
                  siteTimelinePeople = undefined;
                  throw error;
                }))
            : [],
        optional('history', () => cached(siteLines, 'history', () => loadLine('/data/history.json', 'history')), null),
        optional(
          'military',
          () => cached(siteLines, 'military', () => loadLine('/data/military.json', 'military')),
          null,
        ),
        optional(
          'collections',
          () => cached(siteCollections, 'published', () => loadCollectionIndex('/data/collections.json')),
          [],
        ),
        optional('eras', () => cached(siteEras, 'all', () => loadEraIndex('/data/eras.json')), []),
        optional(
          'reignTitles',
          () => cached(siteReignTitles, 'all', () => loadReignTitles('/data/reign-titles.json')),
          undefined,
        ),
        optional(
          'relationsGraph',
          () => cached(siteRelationsGraph, 'all', () => loadRelationsGraph('/data/relations-graph.json')),
          undefined,
        ),
        optional('places', () => cached(sitePlaces, 'all', () => loadPlaceIndex('/data/places.json')), undefined),
        optional('works', () => cached(siteWorks, 'all', () => loadWorkIndex('/data/works.json')), undefined),
        optional(
          'concepts',
          () => cached(siteConcepts, 'all', () => loadConceptIndex('/data/concepts.json')),
          undefined,
        ),
        optional('paths', () => cached(sitePaths, 'all', () => loadPathIndex('/data/paths.json')), undefined),
      ]);
      return {
        catalog,
        people,
        events: [history, military].filter((line): line is EventLineView => line !== null),
        collections,
        eras,
        ...(keys.includes('reignTitles') ? { reignTitles: reignTitles ?? [] } : {}),
        ...(keys.includes('relationsGraph') ? { relationsGraph: relationsGraph ?? [] } : {}),
        ...(keys.includes('places') ? { places: places ?? [] } : {}),
        ...(keys.includes('works') ? { works: works ?? [] } : {}),
        ...(keys.includes('concepts') ? { concepts: concepts ?? [] } : {}),
        ...(keys.includes('paths') ? { paths: paths ?? [] } : {}),
        failures,
      };
    })().catch((error) => {
      siteLibrary = undefined;
      throw error;
    });
  }
  return siteLibrary;
}

let siteLibrarySignature = '';

export function loadEra(id: string): Promise<EraDetail> {
  return loadEraDetail(`/data/eras/${encodeURIComponent(id)}.json`, id);
}

export function loadPlace(id: string): Promise<PlaceDetail> {
  return cached(placeDetails, id, () => loadPlaceDetail(`/data/places/${encodeURIComponent(id)}.json`, id));
}

export function retryPlace(id: string): void {
  placeDetails.delete(id);
}

export function loadConcept(id: string): Promise<ConceptDetail> {
  return cached(conceptDetails, id, () => loadConceptDetail(`/data/concepts/${encodeURIComponent(id)}.json`, id));
}

export function retryConcept(id: string): void {
  conceptDetails.delete(id);
}

export function loadPath(id: string): Promise<ReadingPathDetail> {
  return cached(pathDetails, id, () => loadPathDetail(`/data/paths/${encodeURIComponent(id)}.json`, id));
}

export function retryPath(id: string): void {
  pathDetails.delete(id);
}

export function loadPerson(id: string): Promise<PersonDetail> {
  return loadPersonDetail(`/data/people/${encodeURIComponent(id)}.json`, id);
}

export function loadCollection(id: string): Promise<CollectionDetail> {
  return cached(collectionDetails, id, () =>
    loadCollectionDetail(`/data/collections/${encodeURIComponent(id)}.json`, id),
  );
}

export function retryCollection(id: string): void {
  collectionDetails.delete(id);
}

export async function loadCollectionPeople(ids: string[]): Promise<{ people: PersonDetail[]; failedIds: string[] }> {
  const results = await Promise.all(
    ids.map(async (id) => {
      try {
        const person = await cached(collectionPeople, id, () => loadPerson(id));
        return { person };
      } catch (error) {
        console.warn(`[Collection 成员 ${id} 局部加载失败]`, error);
        return { failedId: id };
      }
    }),
  );
  return {
    people: results.flatMap((result) => ('person' in result && result.person ? [result.person] : [])),
    failedIds: results.flatMap((result) => ('failedId' in result && result.failedId ? [result.failedId] : [])),
  };
}

export function loadEvent(id: string): Promise<EventDetail> {
  return loadEventDetail(`/data/events/${encodeURIComponent(id)}.json`, id);
}

/** 去除两条事件线共享的同一事件，并保留首次出现的完整记录。 */
export function uniqueEvents(events: readonly EventRecord[]): EventRecord[] {
  const unique = new Map<string, EventRecord>();
  for (const event of events) if (!unique.has(event.id)) unique.set(event.id, event);
  return [...unique.values()];
}

/** 按起始年份排序；同年优先展示 importance 高的事件，最后以 id 保证稳定顺序。 */
export function sortEvents(events: readonly EventRecord[]): EventRecord[] {
  return [...events].sort(
    (left, right) => left.year - right.year || right.importance - left.importance || left.id.localeCompare(right.id),
  );
}

export function eventRecords(library: SiteLibrary): EventRecord[] {
  return sortEvents(uniqueEvents(library.events.flatMap((line: EventLineView) => line.events)));
}

export function polityName(library: SiteLibrary, id: string): string {
  return library.catalog?.polities?.find((term) => term.id === id)?.name ?? id;
}

export function categoryName(library: SiteLibrary, id: string): string {
  return library.catalog?.categories.find((term) => term.id === id)?.name ?? id;
}

export function collectionCategoryName(library: SiteLibrary, id: string): string {
  return library.catalog?.collectionCategories?.find((term) => term.id === id)?.name ?? id;
}

export function personName(library: SiteLibrary, id: string): string {
  const person = library.people.find((item) => item.id === id && item.kind !== 'event');
  return person?.display || person?.name || id;
}
