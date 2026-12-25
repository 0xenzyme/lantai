import { personActivityPoints } from './person-activity';
import { datedPersonExperiences } from '../src/activity-dates';
import {
  CONTRACT_VERSION,
  FAMILY_COLLECTION_TAG,
  HOME_PATHS_MAX,
  type Catalog,
  type CatalogLine,
  type DynastyTerm,
  type EraDetail,
  type EraSummary,
  type EventLineView,
  type EventRecord,
  type EventDetail,
  type Person,
  type PersonDetail,
  type PersonFamilyLink,
  type PlaceDetail,
  type PlaceIndex,
  type PlacePersonRef,
  type PlacePersonRole,
  type PlaceRecord,
  type PlaceSummary,
  type ReignTitleIndex,
  type RelationGraphEdge,
  type RelationGraphIndex,
  type RegistryCollection,
  type CollectionDetail,
  type CollectionSummary,
  type CollectionTagVocabulary,
  type CompiledCollectionTagGroup,
  type ConceptDetail,
  type ConceptIndex,
  type ConceptSummary,
  type HomeEditorial,
  type ReadingPathDetail,
  type ReadingPathIndex,
  type ReadingPathSummary,
  type SearchRecord,
  type TimelineEvent,
  type TimelineEventIndex,
  type TimelineEventRecord,
  type TimelinePeopleIndex,
  type TimelinePersonRecord,
  type Topic,
  type WorkIndex,
  type WorkSearchRecord,
} from '../src/types';
import {
  validateCatalog,
  validateConceptIndex,
  validateEventLine,
  validatePathIndex,
  validatePlaceIndex,
  validateReignTitleIndex,
  validateRelationGraphIndex,
  validateTimelineEventIndex,
  validateTimelinePeopleIndex,
  validateTopic,
  validateWorkIndex,
} from '../src/contract';
import { catalogueMentionIndex } from './person-mentions';
import { pageMentionIndex } from './page-mentions';
import { proseAnnotator } from './prose-links';
import { buildSegments } from './segments';
import { dynastyTopics, eraPersonIds } from './era-people';
import type { PersonOverlay, PipelineData, RegistryEvent, RegistryPerson } from './types';
import { profileOf, mergeTopicRelations, resolveCollectionRelationKey } from './lint';

/** 两条时间线的收录范围。含夏，止于民国结束。起点跟 vocab/dynasties.json 的 xia 对齐。 */
export const EVENT_RANGE: [number, number] = [-2070, 1949];

const LINES: CatalogLine[] = [
  { id: 'people', title: '人物', subtitle: '按朝代专题编排', axis: 'topic' },
  {
    id: 'military',
    title: '军事',
    subtitle: '战争 · 战役 · 会战',
    axis: 'time',
    file: 'military.json',
    range: EVENT_RANGE,
  },
  {
    id: 'history',
    title: '历史事件',
    subtitle: '政变 · 变法 · 盟约 · 文化',
    axis: 'time',
    file: 'history.json',
    range: EVENT_RANGE,
  },
];

function lineTitle(id: 'military' | 'history'): string {
  return id === 'military' ? '军事' : '历史事件';
}

/**
 * 目录是实体的过滤视图。显式 catalogs 是目录成员资格的唯一来源；
 * importance 只影响绘制与排序。缺省 catalogs 时保留旧规则，便于存量记录兼容。
 */
export function inLine(event: EventRecord, line: 'military' | 'history'): boolean {
  if (event.catalogs && event.catalogs.length > 0) return event.catalogs.includes(line);
  if (line === 'military') return event.type === 'military';
  return event.type !== 'military' || event.importance >= 2;
}

/** 父事件是子事件的结构上下文；即使父事件本身不满足目录筛选，也必须随子事件进入该目录。 */
function eventsForLine(events: EventRecord[], line: 'military' | 'history'): EventRecord[] {
  const byId = new Map(events.map((event) => [event.id, event]));
  const selected = new Map(events.filter((event) => inLine(event, line)).map((event) => [event.id, event]));
  for (const event of [...selected.values()]) {
    let parent = event.parent ? byId.get(event.parent) : undefined;
    while (parent && !selected.has(parent.id)) {
      selected.set(parent.id, parent);
      parent = parent.parent ? byId.get(parent.parent) : undefined;
    }
  }
  return events.filter((event) => selected.has(event.id));
}

/** 事件的年份区间与朝代区间有交集即命中。只是筛选标签，不是归属判定。 */
export function dynastyHits(dynasties: DynastyTerm[], year: number, endYear?: number): string[] {
  const to = endYear ?? year;
  return dynasties.filter((item) => item.from <= to && item.to >= year).map((item) => item.id);
}

/** 未显式指定 primary 时，按词表 rank 取最高的分类作为主分类 */
export function primaryOf(categories: string[], ranks: Map<string, number>): string | undefined {
  let best: string | undefined;
  let bestRank = Number.NEGATIVE_INFINITY;
  for (const id of categories) {
    const rank = ranks.get(id) ?? 0;
    if (rank > bestRank) {
      bestRank = rank;
      best = id;
    }
  }
  return best;
}

function mergePerson(registry: RegistryPerson, overlay: PersonOverlay, ranks: Map<string, number>): Person {
  const person: Person = {
    id: registry.id,
    name: registry.name,
    display: overlay.display ?? registry.display,
    lane: overlay.lane,
    birthAccuracy: registry.birthAccuracy,
    deathAccuracy: registry.deathAccuracy,
  };
  if (registry.birth !== undefined) person.birth = registry.birth;
  if (registry.death !== undefined) person.death = registry.death;
  // 与传记正文一样，生卒年说明只在人物详情中下发，年表卡片打开时按需读取。
  const title = overlay.title ?? registry.title;
  if (title) person.title = title;
  const tags = overlay.tags ?? registry.tags;
  if (tags && tags.length > 0) person.tags = tags;
  if (registry.categories && registry.categories.length > 0) person.categories = registry.categories;
  if (registry.primary) person.primary = registry.primary;
  else if (registry.categories && registry.categories.length > 0) {
    person.primary = primaryOf(registry.categories, ranks);
  }
  if (registry.polity && registry.polity.length > 0) person.polity = registry.polity;
  if (registry.gender) person.gender = registry.gender;
  if (overlay.order !== undefined) person.order = overlay.order;
  return person;
}

export function compileTopic(data: PipelineData, topicId: string): Topic {
  const draft = data.topics.find((item) => item.meta.id === topicId);
  if (!draft) throw new Error(`找不到专题 ${topicId}`);

  const ranks = new Map(data.categories.map((item) => [item.id, item.rank]));
  const people = draft.people.map((overlay) => {
    const registry = data.people.get(overlay.id);
    if (!registry) throw new Error(`专题 ${topicId} 引用了未登记人物 ${overlay.id}`);
    const person = mergePerson(registry, overlay, ranks);
    if (registry.birth === undefined || registry.death === undefined) {
      const points = personActivityPoints(registry, data);
      if (points?.length) person.activityPoints = points;
    }
    return person;
  });

  return {
    contractVersion: CONTRACT_VERSION,
    meta: draft.meta,
    lanes: draft.lanes,
    people,
    relationTypes: draft.relationTypes,
    relations: draft.relations,
    events: [
      ...draft.events,
      ...(draft.eventIds ?? []).map((id): TimelineEvent => {
        const event = data.events.get(id);
        if (!event || event.status === 'draft') throw new Error(`专题 ${topicId} 引用了未刊纪事 ${id}`);
        const peopleIds = new Set([
          ...(event.people ?? []),
          ...(event.commanders ?? []).map((commander) => commander.id),
        ]);
        const dateLabel =
          event.yearAccuracy === 'approx' ? '（约年）' : event.yearAccuracy === 'disputed' ? '（纪年有异说）' : '';
        return {
          id,
          name: (event.display ?? event.name) + dateLabel,
          kind: event.endYear === undefined ? 'point' : 'span',
          year: event.year,
          ...(event.endYear === undefined ? {} : { endYear: event.endYear }),
          people: people.filter((person) => peopleIds.has(person.id)).map((person) => person.id),
          desc: event.desc,
        };
      }),
    ],
    views: draft.views,
  };
}

/**
 * 目录筛选只认词条的 id 与 name，给编辑看的 note 不进首包；体系组（世家大族）由目录的一级切换承担，也不下发。
 * 首包里只多出这一小段，N9 的首包红线见 tests/n9-first-package.test.ts。
 */
function compileCollectionTags(vocabulary: CollectionTagVocabulary): CompiledCollectionTagGroup[] {
  return vocabulary
    .filter((group) => group.id !== 'system')
    .map(({ id, name, tags }) => ({ id, name, tags: tags.map(({ id, name }) => ({ id, name })) }));
}

export function compileCatalog(data: PipelineData): Catalog {
  return {
    contractVersion: CONTRACT_VERSION,
    regions: data.regions,
    eras: data.eras,
    themes: data.themes,
    categories: data.categories,
    polities: data.polities,
    dynasties: data.dynasties,
    topics: data.topics.map((draft) => ({
      id: draft.meta.id,
      title: draft.meta.title,
      subtitle: draft.catalog.subtitle ?? draft.meta.subtitle,
      file: `${draft.meta.id}.json`,
      region: draft.catalog.region,
      eras: draft.catalog.eras,
      themes: draft.catalog.themes,
    })),
    lines: LINES,
    collectionCategories: data.collectionCategories,
    ...(data.collectionTags && { collectionTags: compileCollectionTags(data.collectionTags) }),
    editorial: data.homeEditorial,
  };
}

/**
 * 首页纪事记录：把 editorial 配置解析为完整事件并按展示顺序排列，
 * 首页因此不需要下载两条完整事件线。语义与原运行时 selectHomeEvents 一致：
 * 配置态按 year 升序、importance 降序展示；未配置时回退到 importance 最高的事件。
 */
export function compileHomeEvents(editorial: HomeEditorial | undefined, events: EventRecord[]): EventRecord[] {
  const byId = new Map(events.map((event) => [event.id, event]));
  const configured = editorial?.events ?? [];
  if (configured.length > 0) {
    const selected: EventRecord[] = [];
    for (const id of configured) {
      const event = byId.get(id);
      if (event && !selected.some((item) => item.id === id)) selected.push(event);
    }
    return selected
      .sort(
        (left, right) =>
          left.year - right.year || right.importance - left.importance || left.id.localeCompare(right.id),
      )
      .slice(0, 3);
  }
  return [...events]
    .sort(
      (left, right) => right.importance - left.importance || left.year - right.year || left.id.localeCompare(right.id),
    )
    .slice(0, 3);
}

/**
 * 首页问题导读：home.json 的 paths 按配置顺序解析成精简卡片；
 * 未配置时沿用导读推荐序（featuredOrder）取前 HOME_PATHS_MAX 篇。
 * proseLinks 只服务详情页，不带进首页首包。
 */
export function compileHomePaths(
  editorial: HomeEditorial | undefined,
  paths: readonly ReadingPathSummary[],
): ReadingPathSummary[] {
  const strip = ({ proseLinks: _links, ...card }: ReadingPathSummary): ReadingPathSummary => card;
  const configured = editorial?.paths ?? [];
  if (configured.length === 0) return paths.slice(0, HOME_PATHS_MAX).map(strip);
  const byId = new Map(paths.map((path) => [path.id, path]));
  const selected = new Set<string>();
  const resolved: ReadingPathSummary[] = [];
  for (const id of configured) {
    const path = byId.get(id);
    // 不存在的 id 由 editorial-check 在 home.json 上报；这里只保证不带出重复或空的卡片。
    if (!path || selected.has(id)) continue;
    selected.add(id);
    resolved.push(path);
  }
  return resolved.map(strip);
}

/** 对比台预设与「那一年」精选切片原样进目录；两页都只读 index.json，改策展不必再动 src/。 */
export function compileCuration(data: PipelineData): Pick<Catalog, 'comparePresets' | 'yearSlices'> {
  return {
    ...(data.comparePresets && {
      comparePresets: data.comparePresets.map(({ id, title, subtitle, people }) => ({
        id,
        title,
        subtitle,
        people: [...people],
      })),
    }),
    ...(data.yearSlices && {
      yearSlices: data.yearSlices.map(({ year, title, note }) => ({ year, title, note })),
    }),
  };
}

const DYNASTY_GROUPS: Record<string, EraSummary['group']> = {
  xia: 'pre-qin',
  shang: 'pre-qin',
  'western-zhou': 'pre-qin',
  'spring-autumn': 'pre-qin',
  'warring-states': 'pre-qin',
  qin: 'qin-han',
  'western-han': 'qin-han',
  xin: 'qin-han',
  'eastern-han': 'qin-han',
  'three-kingdoms': 'weijin-nanbei',
  'western-jin': 'weijin-nanbei',
  'eastern-jin': 'weijin-nanbei',
  shiliuguo: 'weijin-nanbei',
  'northern-southern': 'weijin-nanbei',
  sui: 'sui-tang-wudai',
  tang: 'sui-tang-wudai',
  wudai: 'sui-tang-wudai',
  liao: 'song-liao-jin-yuan',
  song: 'song-liao-jin-yuan',
  xixia: 'song-liao-jin-yuan',
  'jin-chao': 'song-liao-jin-yuan',
  mongol: 'song-liao-jin-yuan',
  yuan: 'song-liao-jin-yuan',
  ming: 'ming-qing',
  qing: 'ming-qing',
  minguo: 'minguo',
};

function eraPeople(data: PipelineData, topics: Topic[], dynastyId: string): Person[] {
  return eraPersonIds(data, topics, dynastyId).map((id) => personCard(data.people.get(id)!));
}

export function compileEraSummaries(data: PipelineData, topics: Topic[], events: EventRecord[]): EraSummary[] {
  const annotate = proseAnnotator(data);
  return data.dynasties.map((dynasty) => {
    const profile = data.dynastyProfiles.get(dynasty.id);
    const people = eraPeople(data, topics, dynasty.id);
    return {
      ...annotate(
        { kind: 'era', id: dynasty.id, eventIds: profile?.featuredEvents },
        [...people.map((p) => p.id), ...(profile?.founders ?? []).map((p) => p.id)],
        { summary: profile?.summary },
      ),
      ...dynasty,
      contractVersion: CONTRACT_VERSION,
      aliases: profile?.aliases,
      summary: profile?.summary,
      group: profile?.group ?? DYNASTY_GROUPS[dynasty.id] ?? 'ming-qing',
      personCount: people.length,
      eventCount: events.filter((event) => event.dynasties?.includes(dynasty.id)).length,
    };
  });
}

/** 导读一步的分量；next 链接同价。 */
const READING_STEP_WEIGHT = 2;
/** 导读与页面相关的门槛：至少有一步过半落在该页。 */
const RELATED_PATH_MIN_SCORE = 1;

/**
 * 一篇导读反向挂到哪些页面。next 链接直达的页面，加上各步骤目标的归属：
 * 人物按断代名录与制度立场；事件按年份命中的朝代（声明了政权时只认政权所在朝代）与制度关联；
 * 群像、制度取自带的 dynasties；年份落在哪个朝代区间。
 * 一步 2 分，落到几个页面就均分，跨十几朝的群像、制度不会把导读刷到每个断代页。
 * 地名只回挂地名页，不向断代扩散。
 */
interface ReadingPathReach {
  id: string;
  title: string;
  hrefs: Set<string>;
  eras: Map<string, number>;
  concepts: Map<string, number>;
  places: Set<string>;
}

/** 一步的分量落到几个页面就均分；人物立场这类点对点关系不均分，见 addWhole。 */
function addShare(scores: Map<string, number>, keys: Iterable<string>): void {
  const unique = [...new Set(keys)];
  for (const key of unique) scores.set(key, (scores.get(key) ?? 0) + READING_STEP_WEIGHT / unique.length);
}

function addWhole(scores: Map<string, number>, keys: Iterable<string>): void {
  for (const key of new Set(keys)) scores.set(key, (scores.get(key) ?? 0) + READING_STEP_WEIGHT);
}

/** 事件归属的朝代：年份命中的朝代里只留事件自己声明的政权与交战方，一个都对不上时退回年份命中。 */
function eventEras(event: EventRecord | undefined): string[] {
  const hits = event?.dynasties ?? [];
  const owners = new Set([...(event?.polity ?? []), ...(event?.belligerents ?? [])]);
  const owned = hits.filter((id) => owners.has(id));
  return owned.length > 0 ? owned : hits;
}

function readingPathReach(data: PipelineData, events: EventRecord[]): ReadingPathReach[] {
  const add = (index: Map<string, string[]>, key: string, value: string) => {
    const list = index.get(key);
    if (list) list.push(value);
    else index.set(key, [value]);
  };
  // 与断代页的 personCount 同一份名录，导读才不会挂到页面上其实列不出该人物的断代。
  const erasOfPerson = new Map<string, string[]>();
  for (const dynasty of data.dynasties) {
    for (const id of eraPersonIds(data, data.topics, dynasty.id)) add(erasOfPerson, id, dynasty.id);
  }
  const eventById = new Map(events.map((event) => [event.id, event]));
  const conceptsOfPerson = new Map<string, string[]>();
  const conceptsOfEvent = new Map<string, string[]>();
  const conceptsOfCollection = new Map<string, string[]>();
  for (const concept of data.concepts?.values() ?? []) {
    for (const { id } of [...(concept.proponents ?? []), ...(concept.opponents ?? [])]) {
      add(conceptsOfPerson, id, concept.id);
    }
    for (const id of concept.events ?? []) add(conceptsOfEvent, id, concept.id);
    for (const id of concept.collections ?? []) add(conceptsOfCollection, id, concept.id);
  }
  return [...(data.paths?.values() ?? [])].map((path) => {
    const reach: ReadingPathReach = {
      id: path.id,
      title: path.title,
      hrefs: new Set((path.next ?? []).map((link) => link.href.split(/[?#]/, 1)[0])),
      eras: new Map(),
      concepts: new Map(),
      places: new Set(),
    };
    for (const { target } of path.steps) {
      const id = target.id ?? '';
      if (target.kind === 'person' || target.kind === 'compare') {
        for (const personId of target.kind === 'compare' ? (target.people ?? []) : [id]) {
          addWhole(reach.eras, erasOfPerson.get(personId) ?? []);
          addWhole(reach.concepts, conceptsOfPerson.get(personId) ?? []);
        }
      } else if (target.kind === 'event') {
        addShare(reach.eras, eventEras(eventById.get(id)));
        addWhole(reach.concepts, conceptsOfEvent.get(id) ?? []);
      } else if (target.kind === 'collection') {
        addShare(reach.eras, data.collections.get(id)?.dynasties ?? []);
        addShare(reach.concepts, conceptsOfCollection.get(id) ?? []);
      } else if (target.kind === 'concept') {
        addShare(reach.eras, data.concepts?.get(id)?.dynasties ?? []);
        addWhole(reach.concepts, data.concepts?.has(id) ? [id] : []);
      } else if (target.kind === 'year' && target.year !== undefined) {
        addShare(reach.eras, dynastyHits(data.dynasties, target.year));
      } else if (target.kind === 'place' && id) reach.places.add(id);
    }
    return reach;
  });
}

/** 相关导读按相关度降序，同分保持导读的收录顺序。 */
function relatedReadingPaths(paths: readonly ReadingPathReach[], kind: 'eras' | 'places' | 'concepts', id: string) {
  const href = `/${kind}/${id}`;
  const score = (path: ReadingPathReach): number =>
    (path.hrefs.has(href) ? READING_STEP_WEIGHT : 0) +
    (kind === 'eras'
      ? (path.eras.get(id) ?? 0)
      : kind === 'concepts'
        ? (path.concepts.get(id) ?? 0)
        : path.places.has(id)
          ? READING_STEP_WEIGHT
          : 0);
  const refs = paths
    .flatMap((path, index) => {
      const value = score(path);
      return value >= RELATED_PATH_MIN_SCORE ? [{ index, value, id: path.id, title: path.title }] : [];
    })
    .sort((left, right) => right.value - left.value || left.index - right.index)
    .map(({ id, title }) => ({ id, title }));
  return refs.length ? { relatedPaths: refs } : {};
}

export function compileEraDetails(data: PipelineData, topics: Topic[], events: EventRecord[]): EraDetail[] {
  const annotate = proseAnnotator(data);
  const summaries = new Map(compileEraSummaries(data, topics, events).map((summary) => [summary.id, summary]));
  const collectionSummaries = compileCollectionSummaries(data);
  const readingPaths = readingPathReach(data, events);
  return data.dynasties.map((dynasty) => {
    const profile = data.dynastyProfiles.get(dynasty.id);
    const allPeople = eraPeople(data, topics, dynasty.id);
    const peopleById = new Map(allPeople.map((person) => [person.id, person]));
    const matchingEvents = events.filter((event) => event.dynasties?.includes(dynasty.id));
    const eventsById = new Map(matchingEvents.map((event) => [event.id, event]));
    const people = (
      profile?.featuredPeople?.length
        ? profile.featuredPeople.flatMap((id) => {
            const person = peopleById.get(id);
            return person ? [person] : [];
          })
        : allPeople.slice(0, 6)
    ).slice(0, 6);
    const sharedTopic = profile?.peopleLane ? topics.find((topic) => topic.meta.id === profile.topics?.[0]) : undefined;
    const eraTopics = dynastyTopics(data, dynasty.id);
    const rest = allPeople
      .filter((person) => !people.some((featured) => featured.id === person.id))
      .map(({ id, display }) => ({ id, display }));
    // 有专题的断代把其余人物交给专题目录；没有专题可跳时，其余人物只能列在本页的人物页签。
    const otherPeople =
      profile?.peopleLane || profile?.additionalPeople
        ? rest
        : eraTopics.length === 0 && rest.length > 0
          ? rest
          : undefined;
    const eraEvents = (
      profile?.featuredEvents?.length
        ? profile.featuredEvents.flatMap((id) => {
            const event = eventsById.get(id);
            return event ? [event] : [];
          })
        : matchingEvents
            .slice()
            .sort(
              (left, right) =>
                right.importance - left.importance || left.year - right.year || left.id.localeCompare(right.id),
            )
            .slice(0, 6)
    ).sort(
      (left, right) => left.year - right.year || right.importance - left.importance || left.id.localeCompare(right.id),
    );
    const collectionIds = [
      ...new Set([
        ...(profile?.collections ?? []),
        ...[...data.collections.values()]
          .filter((collection) => (collection.dynasties ?? []).includes(dynasty.id))
          .map((collection) => collection.id),
      ]),
    ];
    // 断代详情页不加载人物库，事件相关人物的姓名随详情一起下发，页面上才不会露出编号。
    const eventPeople = [
      ...new Set(
        eraEvents.flatMap((event) => [
          ...(event.people ?? []),
          ...(event.commanders ?? []).map((commander) => commander.id),
        ]),
      ),
    ].flatMap((id) => {
      const person = data.people.get(id);
      return person ? [{ id, display: person.display || person.name }] : [];
    });
    return {
      ...summaries.get(dynasty.id)!,
      ...annotate(
        { kind: 'era', id: dynasty.id, eventIds: profile?.featuredEvents },
        [...peopleById.keys(), ...(profile?.founders ?? []).map((person) => person.id)],
        {
          summary: profile?.summary,
          body: profile?.body,
          note: profile?.note,
        },
      ),
      body: profile?.body,
      note: profile?.note,
      capitals: profile?.capitals,
      founderRecords: (profile?.founders ?? []).flatMap((founder) => {
        const person = data.people.get(founder.id);
        return person ? [personCard(person)] : [];
      }),
      topics: eraTopics,
      sharedTopic: sharedTopic
        ? { id: sharedTopic.meta.id, title: sharedTopic.meta.title, personCount: sharedTopic.people.length }
        : undefined,
      otherPeople,
      people,
      events: eraEvents,
      eventPeople,
      ...relatedReadingPaths(readingPaths, 'eras', dynasty.id),
      collections: collectionIds,
      collectionRecords: collectionSummaries.filter((collection) => collectionIds.includes(collection.id)),
      cover: profile?.cover,
      sources: profile?.sources ?? [],
    };
  });
}

const AMBIGUOUS_PLACE_TERMS = new Set([
  '京师',
  '东都',
  '西京',
  '东京',
  '行在',
  '天下',
  '江南',
  '中原',
  '关中',
  '河西',
  '河南',
  '江东',
  '淮南',
  '山东',
  '河北',
  '岭南',
  '塞北',
  '西南',
  '东南',
  '东北',
  '西北',
  '中国',
  '朝廷',
  '京城',
  '都城',
  '行宫',
  '京畿',
  '上京',
  '中京',
  '西都',
  '北都',
  '陪都',
  '皇都',
  '帝都',
  '边塞',
  '塞外',
  '关外',
  '关内',
]);

function matchesPlaceTerm(text: string, term: string): boolean {
  const trimmed = term.trim();
  if (trimmed.length < 2 || AMBIGUOUS_PLACE_TERMS.has(trimmed)) return false;
  if (trimmed === '北平') return /(?<!右)北平/.test(text);
  if (trimmed === '大都') return /大都(?!(?:督|市))/.test(text);
  if (trimmed === '大理') return /大理(?!(?:寺|少卿|评事|卿|正))/.test(text);
  if (trimmed === '大同') return /大同(?!(?:江|世界))/.test(text);
  if (trimmed === '西安') return /西安(?!定)/.test(text);
  if (trimmed === '天津') return /(?<!洛阳)天津(?!桥)/.test(text);
  if (trimmed === '兴庆') return /兴庆(?!宫)/.test(text);
  if (trimmed === '长平') return /长平(?!公主|侯)/.test(text);
  if (trimmed === '会宁') return /(?<!甘肃)会宁/.test(text);
  return text.includes(trimmed);
}

/** 仅按明确无歧义专名与别名匹配地点，排除单字简称及「京师」「东都」「天下」「江南」等泛称。 */
export function resolvePlaceIdsForText(
  text: string | undefined,
  places: readonly PlaceRecord[],
  year?: number,
): string[] {
  if (!text || !text.trim() || places.length === 0) return [];
  const normalized = text.trim();
  const matched: string[] = [];
  for (const place of places) {
    const modernStripped = place.modernName.startsWith('今') ? place.modernName.slice(1) : place.modernName;
    // 元代以后「武昌」多指今武汉（江夏），古武昌（今鄂州）仅按现代名或「鄂州」「鄂县」匹配。
    const skipAncientWuchangName = place.id === 'wuchang' && year !== undefined && year >= 1277;
    const candidates = [
      ...(skipAncientWuchangName ? [] : [place.name]),
      place.modernName,
      modernStripped,
      ...(place.aliases ?? []),
    ];
    if (candidates.some((term) => matchesPlaceTerm(normalized, term))) {
      matched.push(place.id);
    }
  }
  return matched;
}

/** 事件实体编译。kind 由 endYear 推导，display 回退 name，placeIds 合并显式配置与文本识别。 */
export function compileEvent(
  registry: RegistryEvent,
  dynasties: DynastyTerm[],
  places: readonly PlaceRecord[] = [],
): EventRecord {
  const explicitPlaceIds = registry.placeIds ?? [];
  const resolvedPlaceIds =
    places.length > 0
      ? [
          ...resolvePlaceIdsForText(registry.place, places, registry.year),
          ...resolvePlaceIdsForText(registry.placeNow, places, registry.year),
        ]
      : [];
  const placeIds = [...new Set([...explicitPlaceIds, ...resolvedPlaceIds])];
  return {
    id: registry.id,
    name: registry.name,
    display: registry.display ?? registry.name,
    kind: registry.endYear === undefined ? 'point' : 'span',
    type: registry.type,
    catalogs: registry.catalogs,
    scale: registry.scale,
    importance: registry.importance,
    year: registry.year,
    yearAccuracy: registry.yearAccuracy,
    yearNote: registry.yearNote,
    endYear: registry.endYear,
    endYearAccuracy: registry.endYearAccuracy,
    endYearNote: registry.endYearNote,
    place: registry.place,
    placeNow: registry.placeNow,
    ...(placeIds.length > 0 ? { placeIds } : {}),
    belligerents: registry.belligerents,
    polity: registry.polity,
    commanders: registry.commanders,
    people: registry.people,
    result: registry.result,
    parent: registry.parent,
    partOf: registry.partOf,
    causes: registry.causes,
    consequences: registry.consequences,
    aliases: registry.aliases,
    tags: registry.tags,
    dynasties: dynastyHits(dynasties, registry.year, registry.endYear),
    desc: registry.desc,
    sources: registry.sources,
  };
}

/** 全量实体，按 id 排序，保证产物确定。 */
export function compileEvents(data: PipelineData): EventRecord[] {
  const annotate = proseAnnotator(data);
  const places = data.places ?? [];
  return [...data.events.values()]
    .sort((left, right) => left.id.localeCompare(right.id))
    .map((registry) => {
      const event = compileEvent(registry, data.dynasties, places);
      return {
        ...event,
        ...annotate(
          {
            kind: 'event',
            id: registry.id,
            year: registry.year,
            placeIds: event.placeIds,
            eventIds: [
              ...(registry.causes ?? []),
              ...(registry.consequences ?? []),
              ...(registry.partOf ?? []).map((p) => p.id),
              ...(registry.parent ? [registry.parent] : []),
            ],
          },
          [...(registry.people ?? []), ...(registry.commanders ?? []).map((p) => p.id)],
          {
            desc: registry.desc,
            result: registry.result,
          },
        ),
      };
    });
}

export function compileLine(data: PipelineData, line: 'military' | 'history'): EventLineView {
  const meta = LINES.find((item) => item.id === line);
  if (!meta) throw new Error(`没有这条内容线：${line}`);
  const events = eventsForLine(compileEvents(data), line);
  return {
    contractVersion: CONTRACT_VERSION,
    id: line,
    title: meta.title,
    subtitle: meta.subtitle,
    range: EVENT_RANGE,
    segments: buildSegments(events, EVENT_RANGE),
    dynasties: data.dynasties,
    events,
  };
}

/** 人物瘦索引：卡片与搜索共用字段，但不含事件行，供首屏加载。 */
export function compilePeopleIndex(topics: Topic[]): SearchRecord[] {
  return compileSearch(topics, []).filter((row) => row.kind !== 'event');
}

export function compilePeopleSearch(
  data: {
    people: ReadonlyMap<
      string,
      Pick<PersonDetail, 'bio' | 'bioLinks' | 'proseLinks' | 'aliases' | 'experiences'> &
        Partial<Pick<PersonDetail, 'events'>>
    >;
  },
  topics: Topic[],
): SearchRecord[] {
  const rows = compilePeopleIndex(topics);
  for (const row of rows) {
    const registry = data.people.get(row.id);
    if (!registry) continue;
    if (registry.aliases?.length) row.aliases = registry.aliases;
    const points = datedPersonExperiences(registry).flatMap(({ id, label, year, yearAccuracy, personalActivity }) =>
      personalActivity && year !== undefined && yearAccuracy !== 'unknown' ? [{ id, label, year, yearAccuracy }] : [],
    );
    if (points?.length) row.activityPoints = points;
    if (registry.bio) {
      // 目录与检索只展示/高亮首段摘录，裁去后续段落可把 people.json 压小约 70%。
      const firstParagraph = registry.bio.split('\n', 1)[0];
      row.bio = firstParagraph;
      const bioLinks = registry.bioLinks?.filter((link) => firstParagraph.includes(link.text));
      if (bioLinks?.length) row.bioLinks = bioLinks;
      const proseBioLinks = registry.proseLinks?.bio?.filter((link) => {
        const target = 'occurrence' in link ? (link.occurrence ?? 0) : 0;
        let seen = 0;
        let from = 0;
        while (seen <= target) {
          const idx = firstParagraph.indexOf(link.text, from);
          if (idx === -1) return false;
          seen += 1;
          from = idx + link.text.length;
        }
        return true;
      });
      if (proseBioLinks?.length) row.proseLinks = { bio: proseBioLinks };
    }
  }
  return rows;
}

/**
 * 去重首包瘦索引里的别称与标签：与正名、显示名或专题名相同的条目不再重复写入，
 * 检索端已把 name、display、topicTitle 一并纳入关键词比对。
 */
function uniqueNames(values: string[], redundant: Array<string | undefined>): string[] {
  const seen = new Set(redundant.filter((value): value is string => Boolean(value)));
  const kept: string[] = [];
  for (const value of values) {
    if (!value || seen.has(value)) continue;
    seen.add(value);
    kept.push(value);
  }
  return kept;
}

/**
 * 年表首包人物瘦索引：保留检索、深链、生卒显示和人物卡身份字段，去掉 bio。
 * 同一个人跨专题出现时只保留首次出现，与年表 personById 的既有口径一致。
 * 姓名、别称、标签与专题名重复时只保留一份，余下由检索与卡片回落到 name 或 topicTitle。
 */
export function compileTimelinePeopleIndex(data: PipelineData, topics: Topic[]): TimelinePersonRecord[] {
  const seen = new Set<string>();
  const rows: TimelinePersonRecord[] = [];
  for (const topic of topics) {
    for (const person of topic.people) {
      if (seen.has(person.id)) continue;
      seen.add(person.id);
      const registry = data.people.get(person.id);
      const row: TimelinePersonRecord = {
        id: person.id,
        name: person.name,
        ...(person.display !== person.name ? { display: person.display } : {}),
        birthAccuracy: person.birthAccuracy,
        deathAccuracy: person.deathAccuracy,
        topicId: topic.meta.id,
        topicTitle: topic.meta.title,
      };
      if (registry?.aliases?.length) {
        const aliases = uniqueNames(registry.aliases, [person.name, person.display, topic.meta.title]);
        if (aliases.length > 0) row.aliases = aliases;
      }
      if (person.tags && person.tags.length > 0) {
        const tags = uniqueNames(person.tags, [person.name, person.display, topic.meta.title]);
        if (tags.length > 0) row.tags = tags;
      }
      if (person.activityPoints?.length) row.activityYears = person.activityPoints.map((point) => point.year);
      if (person.gender && person.gender !== 'unknown') row.gender = person.gender;
      if (person.birth !== undefined) row.birth = person.birth;
      if (person.death !== undefined) row.death = person.death;
      rows.push(row);
    }
  }
  return rows;
}

/**
 * 年表首包事件瘦索引：按实际目录成员资格记录 catalogs，供检索与按需加载。
 * 完整事件记录仍只存在于 military.json / history.json。
 */
export function compileTimelineEventIndex(events: EventRecord[]): TimelineEventRecord[] {
  const memberships = new Map<string, Array<'military' | 'history'>>();
  for (const line of ['military', 'history'] as const) {
    for (const event of eventsForLine(events, line)) {
      const catalogs = memberships.get(event.id);
      if (catalogs) catalogs.push(line);
      else memberships.set(event.id, [line]);
    }
  }
  const rows: TimelineEventRecord[] = [];
  for (const event of events) {
    const catalogs = memberships.get(event.id);
    if (!catalogs || catalogs.length === 0) continue;
    const row: TimelineEventRecord = {
      id: event.id,
      name: event.name,
      ...(event.display !== event.name ? { display: event.display } : {}),
      year: event.year,
      type: event.type,
      importance: event.importance,
      catalogs,
    };
    if (event.endYear !== undefined) row.endYear = event.endYear;
    if (event.aliases && event.aliases.length > 0) {
      const aliases = uniqueNames(event.aliases, [event.name, event.display]);
      if (aliases.length > 0) row.aliases = aliases;
    }
    rows.push(row);
  }
  return rows.sort(
    (left, right) => left.year - right.year || right.importance - left.importance || left.id.localeCompare(right.id),
  );
}

function personBase(registry: RegistryPerson): Omit<Person, 'lane'> {
  return {
    id: registry.id,
    name: registry.name,
    display: registry.display,
    birth: registry.birth,
    birthAccuracy: registry.birthAccuracy,
    death: registry.death,
    deathAccuracy: registry.deathAccuracy,
    birthNote: registry.birthNote,
    deathNote: registry.deathNote,
    title: registry.title,
    bio: registry.bio,
    ...(registry.bioLinks?.length ? { bioLinks: registry.bioLinks } : {}),
    tags: registry.tags,
    categories: registry.categories,
    primary: registry.primary,
    polity: registry.polity,
    gender: registry.gender,
    ...(registry.birthPlaceId ? { birthPlaceId: registry.birthPlaceId } : {}),
    ...(registry.activePlaces?.length ? { activePlaces: registry.activePlaces } : {}),
  };
}

function personCard(registry: RegistryPerson): Person {
  return { ...personBase(registry), lane: '' };
}

/** 列表/摘要嵌套用的人物瘦卡：去掉 bio、bioLinks、生卒考订注记与冗余标签，保留展示与筛选字段。 */
function personSummaryCard(registry: RegistryPerson): Person {
  return {
    id: registry.id,
    name: registry.name,
    display: registry.display,
    lane: '',
    ...(registry.birth !== undefined ? { birth: registry.birth } : {}),
    birthAccuracy: registry.birthAccuracy,
    ...(registry.death !== undefined ? { death: registry.death } : {}),
    deathAccuracy: registry.deathAccuracy,
    ...(registry.title ? { title: registry.title } : {}),
    ...(registry.categories?.length ? { categories: registry.categories } : {}),
    ...(registry.primary ? { primary: registry.primary } : {}),
    ...(registry.polity?.length ? { polity: registry.polity } : {}),
    ...(registry.gender ? { gender: registry.gender } : {}),
  };
}

/** 事件/断代人物行卡：在瘦卡基础上保留生卒精度注记（供 lifeAccuracy 展示），不含长传记正文。 */
function personRowCard(registry: RegistryPerson): Person {
  return {
    ...personSummaryCard(registry),
    ...(registry.birthNote ? { birthNote: registry.birthNote } : {}),
    ...(registry.deathNote ? { deathNote: registry.deathNote } : {}),
  };
}

function collectionRefMap(
  data: PipelineData,
): Map<string, Pick<CollectionSummary, 'id' | 'name' | 'summary' | 'proseLinks'>> {
  const summaries = compileCollectionSummaries(data);
  return new Map(
    summaries.map((item) => [
      item.id,
      {
        id: item.id,
        name: item.name,
        summary: item.summary,
        ...(item.proseLinks ? { proseLinks: item.proseLinks } : {}),
      },
    ]),
  );
}

function collectionIds(data: PipelineData, predicate: (collection: RegistryCollection) => boolean): string[] {
  return [...data.collections.values()]
    .filter(predicate)
    .sort(
      (left, right) =>
        (left.featuredOrder ?? Number.MAX_SAFE_INTEGER) - (right.featuredOrder ?? Number.MAX_SAFE_INTEGER) ||
        left.id.localeCompare(right.id),
    )
    .map((collection) => collection.id);
}

export function compilePersonDetails(data: PipelineData, events: EventRecord[]): PersonDetail[] {
  const mergedRelations = mergeTopicRelations(data.topics, data.crossTopicKin).relations;
  const mentions = catalogueMentionIndex(data);
  const pages = pageMentionIndex(data);
  const eventsById = new Map(events.map((event) => [event.id, event]));
  const collectionsById = collectionRefMap(data);
  const placeNameById = new Map((data.places ?? []).map((place) => [place.id, place.name]));
  const participants = new Map(
    events.map((event) => [
      event.id,
      [...new Set([...(event.people ?? []), ...(event.commanders ?? []).map((commander) => commander.id)])],
    ]),
  );
  return [...data.people.values()]
    .sort((left, right) => left.id.localeCompare(right.id))
    .map((registry) => {
      const activityEvents = new Set(
        registry.experiences?.flatMap((item) => (item.personalActivity && item.event ? [item.event] : [])),
      );
      const detail: PersonDetail = {
        ...personBase(registry),
        contractVersion: CONTRACT_VERSION,
        id: registry.id,
        profile: profileOf(registry),
        topics: data.topics
          .filter((topic) => topic.people.some((person) => person.id === registry.id))
          .map((topic) => ({
            id: topic.meta.id,
            title: topic.meta.title,
            lane: topic.people.find((person) => person.id === registry.id)!.lane,
          })),
        relations: mergedRelations
          .filter((relation) => relation.source === registry.id || relation.target === registry.id)
          .map((relation) => ({
            source: relation.source,
            target: relation.target,
            type: relation.type,
            directed: relation.directed,
            since: relation.since,
            notes: relation.notes,
            topicIds: relation.topicIds,
          })),
        events: events
          .filter(
            (event) =>
              (event.people ?? []).includes(registry.id) ||
              (event.commanders ?? []).some((commander) => commander.id === registry.id),
          )
          .map((event) => ({
            id: event.id,
            ...(activityEvents.has(event.id)
              ? {
                  activityDate: {
                    year: event.year,
                    yearAccuracy: event.yearAccuracy,
                    yearNote: event.yearNote,
                    endYear: event.endYear,
                    endYearAccuracy: event.endYearAccuracy,
                    endYearNote: event.endYearNote,
                  },
                }
              : {}),
            roles: [
              ...((event.people ?? []).includes(registry.id) ? (['person'] as const) : []),
              ...((event.commanders ?? []).some((commander) => commander.id === registry.id)
                ? (['commander'] as const)
                : []),
            ],
          })),
        collections: collectionIds(
          data,
          (collection) =>
            collection.members.some((member) => member.id === registry.id) ||
            (collection.relatedPeople ?? []).some((item) => item.id === registry.id),
        ),
        aliases: registry.aliases,
        works: registry.works,
        experiences: registry.experiences,
        sources: registry.sources,
      };
      const familyLinks: PersonFamilyLink[] = [];
      for (const collectionId of detail.collections) {
        const collection = data.collections.get(collectionId)!;
        if (!collection.tags?.includes(FAMILY_COLLECTION_TAG)) continue;
        const related = collection.relatedPeople?.find((item) => item.id === registry.id);
        familyLinks.push(
          related ? { collectionId, kind: 'related', role: related.role } : { collectionId, kind: 'member' },
        );
      }
      if (familyLinks.length) detail.familyLinks = familyLinks;
      const peers = new Set(detail.relations.map((edge) => (edge.source === detail.id ? edge.target : edge.source)));
      const relationPeople = [...peers]
        .sort((left, right) => left.localeCompare(right))
        .flatMap((id) => {
          const peer = data.people.get(id);
          return peer
            ? [
                {
                  id: peer.id,
                  name: peer.name,
                  display: peer.display,
                  ...(peer.aliases?.length ? { aliases: peer.aliases } : {}),
                },
              ]
            : [];
        });
      if (relationPeople.length) detail.relationPeople = relationPeople;
      const referencedEventIds = [
        ...new Set([
          ...detail.events.map((e) => e.id),
          ...(detail.experiences ?? []).flatMap((e) => (e.event ? [e.event] : [])),
        ]),
      ];
      const eventRecords = referencedEventIds.flatMap((id) => {
        const record = eventsById.get(id);
        return record ? [record] : [];
      });
      if (eventRecords.length) detail.eventRecords = eventRecords;
      const collectionRecords = detail.collections.flatMap((id) => {
        const ref = collectionsById.get(id);
        return ref ? [ref] : [];
      });
      if (collectionRecords.length) detail.collectionRecords = collectionRecords;
      const placeIds = [
        ...new Set([...(detail.birthPlaceId ? [detail.birthPlaceId] : []), ...(detail.activePlaces ?? [])]),
      ];
      const placeNames: Record<string, string> = {};
      for (const placeId of placeIds) {
        const name = placeNameById.get(placeId);
        if (name) placeNames[placeId] = name;
      }
      if (Object.keys(placeNames).length) detail.placeNames = placeNames;
      const source = {
        kind: 'person' as const,
        id: detail.id,
        year: detail.death ?? detail.birth,
        eventIds: referencedEventIds,
        placeIds: [...(detail.activePlaces ?? []), ...(detail.birthPlaceId ? [detail.birthPlaceId] : [])],
      };
      const annotateNote = <T extends { note?: string; year?: number }>(item: T, ids: ReadonlySet<string>): T => {
        if (!item.note) return item;
        const links = [
          ...mentions.links(item.note, ids, [], detail.id, { skipQuotes: true }),
          ...pages(item.note, { ...source, year: item.year ?? source.year }),
        ];
        return links.length ? { ...item, proseLinks: { note: links } } : item;
      };
      if (detail.works) detail.works = detail.works.map((work) => annotateNote(work, peers));
      if (detail.experiences) {
        detail.experiences = detail.experiences.map((item) =>
          annotateNote(item, item.event ? new Set([...peers, ...(participants.get(item.event) ?? [])]) : peers),
        );
      }
      if (detail.bio) {
        const context = new Set(peers);
        for (const { id } of detail.events) for (const peer of participants.get(id) ?? []) context.add(peer);
        const links = mentions.links(detail.bio, context, registry.bioLinks, detail.id);
        if (links.length) detail.bioLinks = links;
        const pageLinks = pages(detail.bio, source, registry.bioLinks);
        if (pageLinks.length) detail.proseLinks = { bio: pageLinks };
      }
      return detail;
    });
}

export function compileEventDetails(data: PipelineData, events: EventRecord[]): EventDetail[] {
  const eventsById = new Map(events.map((event) => [event.id, event]));
  const collectionsById = collectionRefMap(data);
  const placeNameById = new Map((data.places ?? []).map((place) => [place.id, place.name]));
  const dynastyNameById = new Map(data.dynasties.map((dynasty) => [dynasty.id, dynasty.name]));
  return events.map((event) => {
    const children = events
      .filter((candidate) => candidate.parent === event.id)
      .sort(
        (left, right) =>
          left.year - right.year || right.importance - left.importance || left.id.localeCompare(right.id),
      )
      .map((candidate) => candidate.id);
    const collections = collectionIds(data, (collection) => (collection.events ?? []).includes(event.id));
    const relatedIds = [
      ...new Set([
        ...(event.parent ? [event.parent] : []),
        ...children,
        ...(event.partOf ?? []).map((part) => part.id),
        ...(event.causes ?? []),
        ...(event.consequences ?? []),
      ]),
    ];
    const relatedEvents = relatedIds.flatMap((id) => {
      const record = eventsById.get(id);
      return record ? [record] : [];
    });
    const collectionRecords = collections.flatMap((id) => {
      const ref = collectionsById.get(id);
      return ref ? [ref] : [];
    });
    const placeNames: Record<string, string> = {};
    for (const placeId of event.placeIds ?? []) {
      const name = placeNameById.get(placeId);
      if (name) placeNames[placeId] = name;
    }
    const dynastyNames: Record<string, string> = {};
    for (const dynastyId of event.dynasties ?? []) {
      const name = dynastyNameById.get(dynastyId);
      if (name) dynastyNames[dynastyId] = name;
    }
    return {
      ...event,
      contractVersion: CONTRACT_VERSION,
      children,
      components: events
        .flatMap((candidate) =>
          (candidate.partOf ?? [])
            .filter((part) => part.id === event.id)
            .map((part) => ({ ...part, event: candidate })),
        )
        .sort((left, right) => left.event.year - right.event.year || left.event.id.localeCompare(right.event.id)),
      personRecords: [
        ...new Set([...(event.people ?? []), ...(event.commanders ?? []).map((commander) => commander.id)]),
      ]
        .map((id) => data.people.get(id))
        .filter((person): person is RegistryPerson => person !== undefined)
        .map(personRowCard),
      collections,
      ...(relatedEvents.length ? { relatedEvents } : {}),
      ...(collectionRecords.length ? { collectionRecords } : {}),
      ...(Object.keys(placeNames).length ? { placeNames } : {}),
      ...(Object.keys(dynastyNames).length ? { dynastyNames } : {}),
    };
  });
}

export function compileCollectionSummaries(data: PipelineData): CollectionSummary[] {
  const annotate = proseAnnotator(data);
  return [...data.collections.values()].map((collection) => {
    const terms = new Set<string>();
    for (const item of [...collection.members, ...(collection.relatedPeople ?? [])]) {
      const person = data.people.get(item.id);
      if (!person) throw new Error(`Collection ${collection.id} 引用的人物不存在 ${item.id}`);
      for (const term of [person.name, person.display, ...(person.aliases ?? [])]) terms.add(term);
    }
    for (const term of [collection.name, ...(collection.aliases ?? [])]) terms.delete(term);
    return {
      ...annotate(
        { kind: 'collection', id: collection.id, eventIds: collection.events },
        [...collection.members, ...(collection.relatedPeople ?? [])].map((p) => p.id),
        { summary: collection.summary },
      ),
      contractVersion: CONTRACT_VERSION,
      id: collection.id,
      name: collection.name,
      aliases: collection.aliases,
      category: collection.category,
      summary: collection.summary,
      tags: collection.tags,
      featuredOrder: collection.featuredOrder,
      cover: collection.cover,
      // 搜索的作品导读与地名页的历史路线都只认 views；索引缺了它，前端只能按分类猜。
      views: collection.views,
      ...(collection.listType && { listType: collection.listType }),
      ...(collection.dynasties && { dynasties: collection.dynasties }),
      ...(terms.size > 0 && { memberSearchTerms: [...terms] }),
      memberIds: [...new Set(collection.members.map((member) => member.id))],
      memberCount: collection.members.length,
      featuredMembers: collection.members
        .filter((member) => member.featured)
        .sort((left, right) => left.order - right.order)
        .map((member) => personSummaryCard(data.people.get(member.id)!)),
    };
  });
}

export function compileCollectionDetails(
  data: PipelineData,
  events: EventRecord[],
  biographies: ReadonlyMap<string, Pick<Person, 'bioLinks' | 'proseLinks'>> = data.people,
): CollectionDetail[] {
  const annotate = proseAnnotator(data);
  const collectionPerson = (id: string) => {
    const registry = data.people.get(id)!;
    const compiled = biographies.get(id);
    const bioLinks = compiled?.bioLinks;
    return {
      ...personCard(registry),
      ...(bioLinks?.length && { bioLinks }),
      ...(compiled?.proseLinks?.bio && { proseLinks: { bio: compiled.proseLinks.bio } }),
      ...(registry.aliases?.length && { aliases: registry.aliases }),
    };
  };
  const relations = mergeTopicRelations(data.topics, data.crossTopicKin).relations;
  const relationByKey = new Map(relations.map((relation) => [relation.key, relation]));
  return [...data.collections.values()].map((collection) => {
    const selectedRelations = new Set(
      (collection.relations ?? []).map((ref) => resolveCollectionRelationKey(relationByKey, ref)),
    );
    for (const member of collection.members) {
      if (!data.people.has(member.id)) throw new Error(`Collection ${collection.id} 的成员不存在 ${member.id}`);
    }
    for (const eventId of collection.events ?? []) {
      if (!events.some((event) => event.id === eventId))
        throw new Error(`Collection ${collection.id} 的事件不存在 ${eventId}`);
    }
    const allPeopleIds = new Set(collection.members.map((member) => member.id));
    for (const item of collection.relatedPeople ?? []) {
      if (!data.people.has(item.id)) throw new Error(`Collection ${collection.id} 的关联人物不存在 ${item.id}`);
      allPeopleIds.add(item.id);
    }
    const eventIds = new Set(collection.events ?? []);
    return {
      ...annotate({ kind: 'collection', id: collection.id, eventIds: collection.events }, allPeopleIds, {
        body: collection.body,
        summary: collection.summary,
        listBasis: collection.listBasis,
        ...Object.fromEntries(
          [...collection.members, ...(collection.relatedPeople ?? [])].map((p) => [`member:${p.id}`, p.role]),
        ),
        ...Object.fromEntries((collection.route ?? []).map((step) => [`route:${step.order}`, step.note])),
        ...Object.fromEntries(
          (collection.comparisons ?? []).flatMap((item, i) => [
            [`history:${i}`, item.history],
            [`alternate:${i}`, item.alternate],
          ]),
        ),
      }),
      ...collection,
      contractVersion: CONTRACT_VERSION,
      people: collection.members
        .slice()
        .sort((left, right) => left.order - right.order)
        .map((member) => collectionPerson(member.id)),
      ...(collection.relatedPeople?.length && {
        relatedPeopleRecords: collection.relatedPeople.map((item) => collectionPerson(item.id)),
      }),
      resolvedRelations: relations
        .filter((relation) => allPeopleIds.has(relation.source) && allPeopleIds.has(relation.target))
        .filter((relation) => selectedRelations.has(relation.key))
        .map((relation) => ({
          source: relation.source,
          target: relation.target,
          type: relation.type,
          directed: relation.directed,
          since: relation.since,
          notes: relation.notes,
          topicIds: relation.topicIds,
        })),
      eventRecords: events.filter((event) => eventIds.has(event.id)),
    };
  });
}

export function compileSearch(topics: Topic[], events: EventRecord[]): SearchRecord[] {
  const rows: SearchRecord[] = [];
  for (const topic of topics) {
    for (const person of topic.people) {
      const row: SearchRecord = {
        id: person.id,
        name: person.name,
        display: person.display,
        birthAccuracy: person.birthAccuracy,
        deathAccuracy: person.deathAccuracy,
        topicId: topic.meta.id,
        topicTitle: topic.meta.title,
      };
      if (person.title) row.title = person.title;
      if (person.tags && person.tags.length > 0) row.tags = person.tags;
      if (person.categories && person.categories.length > 0) row.categories = person.categories;
      if (person.primary) row.primary = person.primary;
      if (person.polity && person.polity.length > 0) row.polity = person.polity;
      if (person.gender) row.gender = person.gender;
      if (person.birth !== undefined) row.birth = person.birth;
      if (person.death !== undefined) row.death = person.death;
      rows.push(row);
    }
  }
  // 搜索索引与两条目录使用同一套父事件闭包。一个事件可能同时出现在
  // military 与 history（例如高重要度军事事件），因此保留两条可跳转记录。
  for (const line of ['military', 'history'] as const) {
    for (const event of eventsForLine(events, line)) {
      const row: SearchRecord = {
        id: event.id,
        name: event.name,
        display: event.display,
        kind: 'event',
        year: event.year,
        yearAccuracy: event.yearAccuracy,
        type: event.type,
        catalogs: event.catalogs,
        importance: event.importance,
        topicId: line,
        topicTitle: lineTitle(line),
      };
      if (event.endYear !== undefined) row.endYear = event.endYear;
      rows.push(row);
    }
  }
  return rows;
}

const PLACE_ROLE_ORDER: PlacePersonRole[] = ['event', 'experience', 'active', 'origin'];

function placePersonEraIds(person: RegistryPerson, localEventYears: number[], eras: DynastyTerm[]): string[] {
  const years = [
    person.birth,
    person.death,
    ...(person.experiences ?? []).flatMap((exp) => [exp.year, exp.endYear]),
    ...localEventYears,
  ].filter((year): year is number => year !== undefined);
  if (!years.length) return [];
  // 身后追谥等也可能记为经历，不能用这些年份延长已知的生卒区间。
  return dynastyHits(eras, person.birth ?? Math.min(...years), person.death ?? Math.max(...years));
}

function buildPlaceDetails(data: PipelineData, events: EventRecord[]): PlaceDetail[] {
  const annotate = proseAnnotator(data);
  const places = data.places ?? [];
  if (places.length === 0) return [];
  const collectionSummaries = compileCollectionSummaries(data);
  const collectionSummaryMap = new Map(collectionSummaries.map((item) => [item.id, item]));
  const readingPaths = readingPathReach(data, events);
  const dynastyOrder = new Map(data.dynasties.map((dynasty, index) => [dynasty.id, index]));

  // 预索引人物经历中的地点命中，避免对每座城重复扫 3591 个人物。
  const expHitsByPlace = new Map<
    string,
    Array<{ person: RegistryPerson; exp: NonNullable<RegistryPerson['experiences']>[number] }>
  >();
  const originHitsByPlace = new Map<string, RegistryPerson[]>();
  const activeHitsByPlace = new Map<string, RegistryPerson[]>();
  const eventExpHitsByEvent = new Map<
    string,
    Array<{ person: RegistryPerson; exp: NonNullable<RegistryPerson['experiences']>[number] }>
  >();
  for (const person of data.people.values()) {
    if (person.birthPlaceId) {
      const list = originHitsByPlace.get(person.birthPlaceId) ?? [];
      list.push(person);
      originHitsByPlace.set(person.birthPlaceId, list);
    }
    for (const placeId of new Set(person.activePlaces ?? [])) {
      const list = activeHitsByPlace.get(placeId) ?? [];
      list.push(person);
      activeHitsByPlace.set(placeId, list);
    }
    for (const exp of person.experiences ?? []) {
      if (exp.event) {
        const list = eventExpHitsByEvent.get(exp.event) ?? [];
        list.push({ person, exp });
        eventExpHitsByEvent.set(exp.event, list);
      }
      if (!exp.place) continue;
      for (const placeId of resolvePlaceIdsForText(exp.place, places)) {
        const list = expHitsByPlace.get(placeId) ?? [];
        list.push({ person, exp });
        expHitsByPlace.set(placeId, list);
      }
    }
  }

  return places.map((place) => {
    const placeEvents = events
      .filter((event) => (event.placeIds ?? []).includes(place.id))
      .slice()
      .sort(
        (left, right) =>
          left.year - right.year || right.importance - left.importance || left.id.localeCompare(right.id),
      );
    const placeEventIds = new Set(placeEvents.map((event) => event.id));

    // 地名索引的叙事时期仍由当地事件和历代角色决定；人物同期筛选另按生平年代计算。
    const dynastySet = new Set([
      ...placeEvents.flatMap((event) => event.dynasties ?? []),
      ...(place.eraRoles ?? []).map((role) => role.era),
    ]);
    const dynasties = [...dynastySet].sort(
      (left, right) =>
        (dynastyOrder.get(left) ?? Number.MAX_SAFE_INTEGER) - (dynastyOrder.get(right) ?? Number.MAX_SAFE_INTEGER),
    );

    const peopleMap = new Map<
      string,
      {
        registry: RegistryPerson;
        localEventYears: number[];
        roles: Set<PlacePersonRole>;
        sampleNote?: string;
        sampleYear?: number;
        hasExpSample: boolean;
      }
    >();
    const ensureEntry = (registry: RegistryPerson) => {
      let entry = peopleMap.get(registry.id);
      if (!entry) {
        entry = { registry, localEventYears: [], roles: new Set<PlacePersonRole>(), hasExpSample: false };
        peopleMap.set(registry.id, entry);
      }
      return entry;
    };

    for (const event of placeEvents) {
      const eventPeopleIds = new Set<string>([
        ...(event.people ?? []),
        ...(event.commanders ?? []).map((commander) => commander.id),
      ]);
      for (const personId of eventPeopleIds) {
        const registry = data.people.get(personId);
        if (!registry) continue;
        const entry = ensureEntry(registry);
        entry.localEventYears.push(event.year);
        entry.roles.add('event');
        if (entry.sampleNote === undefined) {
          entry.sampleNote = event.display || event.name;
          entry.sampleYear = event.year;
        }
      }
      for (const { person, exp } of eventExpHitsByEvent.get(event.id) ?? []) {
        const entry = ensureEntry(person);
        if (exp.year === undefined) entry.localEventYears.push(event.year);
        entry.roles.add('experience');
        if (!entry.hasExpSample) {
          entry.sampleNote = exp.label;
          entry.sampleYear = exp.year ?? event.year;
          entry.hasExpSample = true;
        }
      }
    }

    for (const { person, exp } of expHitsByPlace.get(place.id) ?? []) {
      const entry = ensureEntry(person);
      entry.roles.add('experience');
      if (!entry.hasExpSample) {
        entry.sampleNote = exp.label;
        entry.sampleYear = exp.year;
        entry.hasExpSample = true;
      }
    }

    for (const person of activeHitsByPlace.get(place.id) ?? []) {
      const entry = ensureEntry(person);
      entry.roles.add('active');
    }

    for (const person of originHitsByPlace.get(place.id) ?? []) {
      const entry = ensureEntry(person);
      entry.roles.add('origin');
      if (entry.sampleNote === undefined && person.birthNote) {
        entry.sampleNote = person.birthNote;
      }
      if (entry.sampleYear === undefined && person.birth !== undefined) {
        entry.sampleYear = person.birth;
      }
    }

    const people: PlacePersonRef[] = [...peopleMap.values()]
      .map((entry) => ({
        person: personSummaryCard(entry.registry),
        eraIds: placePersonEraIds(entry.registry, entry.localEventYears, data.dynasties),
        ...(entry.registry.aliases?.length ? { aliases: entry.registry.aliases } : {}),
        roles: PLACE_ROLE_ORDER.filter((role) => entry.roles.has(role)),
        ...(entry.sampleNote ? { sampleNote: entry.sampleNote } : {}),
        ...(entry.sampleYear !== undefined ? { sampleYear: entry.sampleYear } : {}),
      }))
      .sort(
        (left, right) =>
          (left.sampleYear ?? left.person.birth ?? left.person.death ?? Number.MAX_SAFE_INTEGER) -
            (right.sampleYear ?? right.person.birth ?? right.person.death ?? Number.MAX_SAFE_INTEGER) ||
          left.person.id.localeCompare(right.person.id),
      );

    const peopleEras = new Set(people.flatMap((ref) => ref.eraIds ?? []));
    const eraBreakdown = data.dynasties
      .map((dynasty) => ({
        eraId: dynasty.id,
        eraName: dynasty.name,
        eventCount: placeEvents.filter((event) => event.dynasties?.includes(dynasty.id)).length,
      }))
      .filter((item) => item.eventCount > 0 || peopleEras.has(item.eraId));

    const collections = collectionIds(
      data,
      (collection) =>
        (collection.route ?? []).some((step) => step.placeId === place.id) ||
        (collection.events ?? []).some((eventId) => placeEventIds.has(eventId)),
    );
    const collectionRecords = collections
      .map((id) => collectionSummaryMap.get(id))
      .filter((item): item is CollectionSummary => item !== undefined);

    const summary: PlaceSummary = {
      id: place.id,
      name: place.name,
      modernName: place.modernName,
      aliases: place.aliases,
      region: place.region,
      kind: place.kind,
      ...(place.coords ? { coords: place.coords } : {}),
      summary: place.summary,
      eventCount: placeEvents.length,
      personCount: people.length,
      dynasties,
    };

    return {
      ...summary,
      ...annotate({ kind: 'place', id: place.id }, peopleMap.keys(), {
        summary: place.summary,
        ...Object.fromEntries((place.eraRoles ?? []).map((item, i) => [`role:${i}`, item.label])),
      }),
      contractVersion: CONTRACT_VERSION,
      ...(place.eraRoles?.length ? { eraRoles: place.eraRoles } : {}),
      eventRecords: placeEvents,
      ...relatedReadingPaths(readingPaths, 'places', place.id),
      people,
      collections,
      collectionRecords,
      eraBreakdown,
    };
  });
}

export function compilePlaceIndex(data: PipelineData, events: EventRecord[]): PlaceIndex {
  const details = buildPlaceDetails(data, events);
  return {
    contractVersion: CONTRACT_VERSION,
    places: details.map(
      ({
        contractVersion: _cv,
        proseLinks: _pl,
        eraRoles: _er,
        eventRecords: _ev,
        people: _pp,
        collections: _co,
        collectionRecords: _cr,
        eraBreakdown: _eb,
        relatedPaths: _rp,
        ...summary
      }) => ({ ...summary, ...(_pl?.summary && { proseLinks: { summary: _pl.summary } }) }),
    ),
  };
}

export function compilePlaceDetails(data: PipelineData, events: EventRecord[]): PlaceDetail[] {
  return buildPlaceDetails(data, events);
}

export function compileReignTitles(data: PipelineData): ReignTitleIndex {
  return {
    contractVersion: CONTRACT_VERSION,
    reignTitles: [...(data.reignTitles ?? [])],
  };
}

export function compileRelationsGraph(data: PipelineData): RelationGraphIndex {
  const merged = mergeTopicRelations(data.topics, data.crossTopicKin).relations;
  const edges: RelationGraphEdge[] = merged
    .map((relation) => {
      const edge: RelationGraphEdge = {
        source: relation.source,
        target: relation.target,
        type: relation.type,
        directed: relation.directed,
      };
      if (relation.since !== undefined) edge.since = relation.since;
      if (relation.notes.length > 0) edge.note = relation.notes.join('；');
      return edge;
    })
    .sort(
      (left, right) =>
        left.source.localeCompare(right.source) ||
        left.target.localeCompare(right.target) ||
        left.type.localeCompare(right.type),
    );
  return {
    contractVersion: CONTRACT_VERSION,
    edges,
  };
}

export function compileWorkIndex(
  data: PipelineData,
  biographies: PersonDetail[] = compilePersonDetails(data, compileEvents(data)),
): WorkIndex {
  const works: WorkSearchRecord[] = [];
  for (const registry of biographies) {
    if (!registry.works || registry.works.length === 0) continue;
    const personCollections = collectionIds(
      data,
      (collection) =>
        collection.members.some((member) => member.id === registry.id) ||
        (collection.relatedPeople ?? []).some((item) => item.id === registry.id),
    );
    for (const work of registry.works) {
      works.push({
        id: work.id,
        title: work.title,
        ...(work.kind ? { kind: work.kind } : {}),
        authorId: registry.id,
        authorName: registry.name,
        ...(work.year !== undefined ? { year: work.year } : {}),
        ...(work.yearAccuracy ? { yearAccuracy: work.yearAccuracy } : {}),
        ...(work.note ? { note: work.note } : {}),
        ...(work.proseLinks ? { proseLinks: work.proseLinks } : {}),
        collectionIds: personCollections,
      });
    }
  }
  works.sort(
    (left, right) =>
      (left.year ?? Number.MAX_SAFE_INTEGER) - (right.year ?? Number.MAX_SAFE_INTEGER) ||
      left.authorId.localeCompare(right.authorId) ||
      left.id.localeCompare(right.id),
  );
  return {
    contractVersion: CONTRACT_VERSION,
    works,
  };
}

export function compileConceptDetails(data: PipelineData, events: EventRecord[]): ConceptDetail[] {
  const annotate = proseAnnotator(data);
  const published = [...(data.concepts?.values() ?? [])].sort((left, right) => left.id.localeCompare(right.id));
  if (published.length === 0) return [];
  const eventMap = new Map(events.map((event) => [event.id, event]));
  const collectionMap = new Map(compileCollectionSummaries(data).map((item) => [item.id, item]));
  const readingPaths = readingPathReach(data, events);
  return published.map((concept) => {
    const proponentRecords = (concept.proponents ?? []).map((item) => {
      const person = data.people.get(item.id);
      if (!person) throw new Error(`Concept ${concept.id} 的推行者不存在 ${item.id}`);
      return personCard(person);
    });
    const opponentRecords = (concept.opponents ?? []).map((item) => {
      const person = data.people.get(item.id);
      if (!person) throw new Error(`Concept ${concept.id} 的反对/调整者不存在 ${item.id}`);
      return personCard(person);
    });
    const eventRecords = (concept.events ?? []).map((eventId) => {
      const event = eventMap.get(eventId);
      if (!event) throw new Error(`Concept ${concept.id} 的关联事件不存在 ${eventId}`);
      return event;
    });
    const collectionRecords = (concept.collections ?? []).map((collectionId) => {
      const collection = collectionMap.get(collectionId);
      if (!collection) throw new Error(`Concept ${concept.id} 的关联群像不存在 ${collectionId}`);
      return collection;
    });
    return {
      ...annotate(
        { kind: 'concept', id: concept.id, eventIds: concept.events },
        [...proponentRecords, ...opponentRecords].map((p) => p.id),
        {
          ...Object.fromEntries(
            [...(concept.proponents ?? []), ...(concept.opponents ?? [])].map((p) => [`stance:${p.id}`, p.role]),
          ),
          body: concept.body,
          summary: concept.summary,
          ...Object.fromEntries((concept.evolution ?? []).map((step, i) => [`step:${i}`, step.note])),
        },
      ),
      ...concept,
      contractVersion: CONTRACT_VERSION,
      ...relatedReadingPaths(readingPaths, 'concepts', concept.id),
      proponentRecords,
      opponentRecords,
      eventRecords,
      collectionRecords,
    };
  });
}

export function compileConceptSummaries(data: PipelineData): ConceptIndex {
  const annotate = proseAnnotator(data);
  const concepts: ConceptSummary[] = [...(data.concepts?.values() ?? [])]
    .sort((left, right) => left.id.localeCompare(right.id))
    .map((concept) => ({
      ...annotate(
        { kind: 'concept', id: concept.id, eventIds: concept.events },
        [...(concept.proponents ?? []), ...(concept.opponents ?? [])].map((p) => p.id),
        { summary: concept.summary },
      ),
      id: concept.id,
      name: concept.name,
      ...(concept.aliases?.length ? { aliases: concept.aliases } : {}),
      category: concept.category,
      summary: concept.summary,
      dynasties: concept.dynasties,
      proponentCount: concept.proponents?.length ?? 0,
      opponentCount: concept.opponents?.length ?? 0,
      eventCount: concept.events?.length ?? 0,
    }));
  return {
    contractVersion: CONTRACT_VERSION,
    concepts,
  };
}

export function compilePathDetails(data: PipelineData): ReadingPathDetail[] {
  const annotate = proseAnnotator(data);
  return [...(data.paths?.values() ?? [])]
    .sort(
      (left, right) =>
        (left.featuredOrder ?? Number.MAX_SAFE_INTEGER) - (right.featuredOrder ?? Number.MAX_SAFE_INTEGER) ||
        left.id.localeCompare(right.id),
    )
    .map((readingPath) => ({
      ...annotate(
        {
          kind: 'path',
          id: readingPath.id,
          eventIds: readingPath.steps.flatMap(({ target }) =>
            target.kind === 'event' && target.id ? [target.id] : [],
          ),
        },
        readingPath.steps.flatMap(({ target }) =>
          target.kind === 'person' && target.id ? [target.id] : target.kind === 'compare' ? (target.people ?? []) : [],
        ),
        {
          body: readingPath.body,
          summary: readingPath.summary,
          ...Object.fromEntries(readingPath.steps.map((step) => [`step:${step.order}`, step.summary])),
        },
      ),
      ...readingPath,
      contractVersion: CONTRACT_VERSION,
      steps: readingPath.steps.slice().sort((left, right) => left.order - right.order),
    }));
}

export function compilePathSummaries(data: PipelineData): ReadingPathIndex {
  const paths: ReadingPathSummary[] = compilePathDetails(data).map((readingPath) => ({
    id: readingPath.id,
    title: readingPath.title,
    question: readingPath.question,
    summary: readingPath.summary,
    ...(readingPath.proseLinks?.summary && { proseLinks: { summary: readingPath.proseLinks.summary } }),
    ...(readingPath.tags?.length ? { tags: readingPath.tags } : {}),
    ...(readingPath.featuredOrder !== undefined ? { featuredOrder: readingPath.featuredOrder } : {}),
    readingMinutes: readingPath.readingMinutes,
    stepCount: readingPath.steps.length,
  }));
  return {
    contractVersion: CONTRACT_VERSION,
    paths,
  };
}

export function compileAll(data: PipelineData): {
  catalog: Catalog;
  topics: Topic[];
  events: EventRecord[];
  lines: EventLineView[];
  timelinePeople: TimelinePersonRecord[];
  timelineEvents: TimelineEventRecord[];
  personDetails: PersonDetail[];
  reignTitles: ReignTitleIndex;
  relationsGraph: RelationGraphIndex;
  places: PlaceIndex;
  works: WorkIndex;
  concepts: ConceptIndex;
  paths: ReadingPathIndex;
} {
  const events = compileEvents(data);
  const paths = compilePathSummaries(data);
  const catalog: Catalog = {
    ...compileCatalog(data),
    ...compileCuration(data),
    homeEvents: compileHomeEvents(data.homeEditorial, events),
    ...(paths.paths.length > 0 ? { homePaths: compileHomePaths(data.homeEditorial, paths.paths) } : {}),
  };
  const topics = data.topics.map((draft) => compileTopic(data, draft.meta.id));
  const lines = [compileLine(data, 'military'), compileLine(data, 'history')];
  const timelinePeople = compileTimelinePeopleIndex(data, topics);
  const timelineEvents = compileTimelineEventIndex(events);
  const peopleIndex: TimelinePeopleIndex = { contractVersion: CONTRACT_VERSION, people: timelinePeople };
  const eventIndex: TimelineEventIndex = { contractVersion: CONTRACT_VERSION, events: timelineEvents };
  const reignTitles = compileReignTitles(data);
  const relationsGraph = compileRelationsGraph(data);
  const places = compilePlaceIndex(data, events);
  const personDetails = compilePersonDetails(data, events);
  const works = compileWorkIndex(data, personDetails);
  const concepts = compileConceptSummaries(data);
  const problems = [
    ...validateCatalog(catalog).map((item) => `目录：${item}`),
    ...topics.flatMap((topic) => validateTopic(topic, topic.meta.id).map((item) => `${topic.meta.id}：${item}`)),
    // 事件线产物是前端直接读取的独立 JSON，不能只靠运行时 loader 把关。
    ...lines.flatMap((line) => validateEventLine(line, line.id).map((item) => `${line.id}：${item}`)),
    ...validateTimelinePeopleIndex(peopleIndex).map((item) => `timeline-people：${item}`),
    ...validateTimelineEventIndex(eventIndex).map((item) => `timeline-events：${item}`),
    ...validateReignTitleIndex(reignTitles).map((item) => `reign-titles：${item}`),
    ...validateRelationGraphIndex(relationsGraph).map((item) => `relations-graph：${item}`),
    ...validatePlaceIndex(places).map((item) => `places：${item}`),
    ...validateWorkIndex(works).map((item) => `works：${item}`),
    ...validateConceptIndex(concepts).map((item) => `concepts：${item}`),
    ...validatePathIndex(paths).map((item) => `paths：${item}`),
  ];
  if (problems.length > 0) {
    throw new Error(`编译校验未通过（${problems.length} 项）：\n${problems.join('\n')}`);
  }
  return {
    catalog,
    topics,
    events,
    lines,
    timelinePeople,
    timelineEvents,
    personDetails,
    reignTitles,
    relationsGraph,
    places,
    works,
    concepts,
    paths,
  };
}

export function toPrettyJson(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}
