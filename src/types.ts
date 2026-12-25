export const CONTRACT_VERSION = 1;

/** 首页问题导读的条数上限；home.json 的 paths 与目录里的 homePaths 都以它为准。 */
export const HOME_PATHS_MAX = 8;
/** 一组对比预设的人数区间：少于两人不成对比。 */
export const COMPARE_PRESET_PEOPLE_MIN = 2;
export const COMPARE_PRESET_PEOPLE_MAX = 4;

export type Accuracy = 'exact' | 'approx' | 'disputed' | 'unknown';

export type Gender = 'female' | 'male' | 'unknown';

export interface Lane {
  id: string;
  name: string;
  color: string;
}

export interface BioLink {
  text: string;
  personId: string;
}

export interface PageMention {
  text: string;
  kind: 'place' | 'event' | 'concept' | 'collection' | 'era' | 'path';
  /** 该字段中同一原词的第几次出现，从零起；首次提及时省略。 */
  occurrence?: number;
  id: string;
}

export type ProseLink = BioLink | PageMention;

/** 正文内链按编辑字段保存，避免同一称谓在其它段落或书名中误链。 */
export interface LinkedProse {
  proseLinks?: Record<string, ProseLink[]>;
}

export interface PersonActivityPoint {
  id: string;
  label: string;
  year: number;
  yearAccuracy: Accuracy;
}

export interface Person extends LinkedProse {
  activityPoints?: PersonActivityPoint[];
  id: string;
  name: string;
  display: string;
  lane: string;
  birth?: number;
  birthAccuracy: Accuracy;
  death?: number;
  deathAccuracy: Accuracy;
  birthNote?: string;
  deathNote?: string;
  title?: string;
  bio?: string;
  bioLinks?: BioLink[];
  tags?: string[];
  /** 受控分类，取自 vocab/categories.json。多值无序，一人兼具几重身份就写几个（褚遂良 = official + calligraphy） */
  categories?: string[];
  /** 主分类，用于跨专题展示与配色；缺省时按词表 rank 取最高者 */
  primary?: string;
  /** 政权归属，取自 vocab/polities.json */
  polity?: string[];
  gender?: Gender;
  birthPlaceId?: string;
  activePlaces?: string[];
  /** 同一泳道内生年相同时的排序优先级，越小越靠前 */
  order?: number;
}

/** 出处。人物详情、事件、作品、个人经历与 Collection 共用同一书目结构。 */
export interface SourceRef {
  work: string;
  part?: string;
  note?: string;
  /** 出处类型：典籍 / 现代考证 / 外部数据库（只作候选）。省略按 classic 处理 */
  kind?: 'classic' | 'modern' | 'database';
}

export type WorkKind = 'poetry' | 'prose' | 'calligraphy' | 'painting' | 'music' | 'drama' | 'book' | 'other';

export interface PersonWork extends LinkedProse {
  id: string;
  title: string;
  kind?: WorkKind;
  year?: number;
  yearAccuracy?: Accuracy;
  yearNote?: string;
  note?: string;
  sources: SourceRef[];
}

export interface PersonExperience extends LinkedProse {
  /** 有明文可定位到当年的本人活动；追谥、后人记述不标。 */
  personalActivity?: true;
  id: string;
  label: string;
  year?: number;
  yearAccuracy: Accuracy;
  yearNote?: string;
  endYear?: number;
  endYearAccuracy?: Accuracy;
  endYearNote?: string;
  place?: string;
  note: string;
  event?: string;
  sources: SourceRef[];
}

export interface EventPartRef {
  id: string;
  note: string;
  sources: SourceRef[];
}

export interface PersonEventRef {
  id: string;
  /** 只为本人经历实际引用的事件投影纪年；编辑源仍只有公共事件一份。 */
  activityDate?: Pick<
    EventRecord,
    'year' | 'yearAccuracy' | 'yearNote' | 'endYear' | 'endYearAccuracy' | 'endYearNote'
  >;
  roles: Array<'person' | 'commander'>;
}

export interface PersonRelation extends Relation {
  directed: boolean;
  notes: string[];
  topicIds: string[];
}

export type PersonFamilyLink =
  { collectionId: string; kind: 'member' } | { collectionId: string; kind: 'related'; role: string };

export interface PersonRelationPeer {
  id: string;
  name: string;
  display: string;
  aliases?: string[];
}

export interface EntityCollectionRef extends LinkedProse {
  id: string;
  name: string;
  summary: string;
}

export interface PersonDetail extends LinkedProse {
  contractVersion: number;
  id: string;
  name: string;
  display: string;
  birth?: number;
  birthAccuracy: Accuracy;
  death?: number;
  deathAccuracy: Accuracy;
  birthNote?: string;
  deathNote?: string;
  title?: string;
  bio?: string;
  bioLinks?: BioLink[];
  profile: 'brief' | 'full';
  tags?: string[];
  aliases?: string[];
  categories?: string[];
  primary?: string;
  polity?: string[];
  gender?: Gender;
  birthPlaceId?: string;
  activePlaces?: string[];
  topics: Array<{ id: string; title: string; lane: string }>;
  relations: PersonRelation[];
  /** 直接关系人物的姓名与别称，编译期注入，避免详情页下载全站 people.json。旧版数据可缺省。 */
  relationPeople?: PersonRelationPeer[];
  events: PersonEventRef[];
  /** 人物相关事件与经历引用事件的完整记录，编译期注入，避免详情页下载完整事件线。旧版数据可缺省。 */
  eventRecords?: EventRecord[];
  collections: string[];
  /** 所属群像摘要，编译期注入，避免详情页下载全站 collections.json。旧版数据可缺省。 */
  collectionRecords?: EntityCollectionRef[];
  /** 籍贯与活动地名称表，编译期注入，避免详情页下载全站 places.json。旧版数据可缺省。 */
  placeNames?: Record<string, string>;
  familyLinks?: PersonFamilyLink[];
  works?: PersonWork[];
  experiences?: PersonExperience[];
  sources: SourceRef[];
}

export type CollectionView = 'overview' | 'members' | 'timeline' | 'relations' | 'events' | 'works' | 'route';

export const FAMILY_COLLECTION_TAG = '世家大族';
/** 世家在受控词表体系组里的词条 id，也是群像目录一级切换的取值：世家视图的规范地址是 /collections?tag=family。 */
export const FAMILY_COLLECTION_TAG_ID = 'family';

/** 受控群像标签词表的一个词条。群像 tags 里写的就是词条的 name。 */
export interface CollectionTagTerm {
  id: string;
  name: string;
  /** 取值口径，只给编辑看，不随目录下发。 */
  note?: string;
}

/** 词表的一组。正本在 pipeline/vocab/collection-tags.json；组 id 兼作目录筛选的 query 参数名。 */
export interface CollectionTagGroup {
  id: string;
  name: string;
  note?: string;
  tags: CollectionTagTerm[];
}

export type CollectionTagVocabulary = CollectionTagGroup[];

/** 编译进 index.json 的词表词条：只带目录筛选要用的 id 与 name。 */
export type CompiledCollectionTagTerm = Pick<CollectionTagTerm, 'id' | 'name'>;

/** 编译进 index.json 的词表：一组词条，不带口径说明。 */
export interface CompiledCollectionTagGroup {
  id: string;
  name: string;
  tags: CompiledCollectionTagTerm[];
}

export interface CollectionRouteStep {
  order: number;
  placeId?: string;
  placeName: string;
  modernName?: string;
  year?: number;
  yearAccuracy?: Accuracy;
  label: string;
  note: string;
  personIds?: string[];
  eventId?: string;
}

export type CollectionListType = 'roster' | 'traditional' | 'curated';

export interface CollectionRelatedPerson {
  id: string;
  role: string;
  featured?: boolean;
}

export type CollectionComparisonKind = 'history-vs-folklore' | 'variant';

export interface CollectionComparison {
  topic: string;
  kind: CollectionComparisonKind;
  history: string;
  alternate: string;
  alternateLabel?: string;
  sources?: SourceRef[];
}

export interface CollectionMember {
  id: string;
  order: number;
  groupId?: string;
  featured?: boolean;
  role?: string;
}

export interface CollectionMemberGroup {
  id: string;
  name: string;
  basis: string;
  sources: SourceRef[];
}

export interface CollectionRelationRef {
  source: string;
  target: string;
  type: string;
}

export interface CollectionStep {
  label: string;
  person?: string;
  event?: string;
  view?: CollectionView;
}

export interface RegistryCollection {
  id: string;
  status: 'draft' | 'published';
  name: string;
  aliases?: string[];
  category: string;
  listType?: CollectionListType;
  listBasis?: string;
  summary: string;
  body?: string;
  tags?: string[];
  featuredOrder?: number;
  cover?: MediaRef;
  memberGroups?: CollectionMemberGroup[];
  members: CollectionMember[];
  relatedPeople?: CollectionRelatedPerson[];
  relations?: CollectionRelationRef[];
  events?: string[];
  dynasties?: string[];
  views: CollectionView[];
  defaultView: CollectionView;
  path?: CollectionStep[];
  route?: CollectionRouteStep[];
  comparisons?: CollectionComparison[];
  sources: SourceRef[];
}

export interface MediaRef {
  src: string;
  alt: string;
  credit?: string;
  license?: string;
}

export type DynastyGroup =
  'pre-qin' | 'qin-han' | 'weijin-nanbei' | 'sui-tang-wudai' | 'song-liao-jin-yuan' | 'ming-qing' | 'minguo';

export interface DynastyProfile {
  id: string;
  aliases?: string[];
  summary?: string;
  body?: string;
  note?: string;
  capitals?: Array<{ name: string; note?: string }>;
  founders?: Array<{ id: string; note?: string }>;
  topics?: string[];
  group: DynastyGroup;
  /** 单一共用专题中属于本断代的泳道。 */
  peopleLane?: string;
  /** 跨泳道或跨专题收录的人物。 */
  additionalPeople?: string[];
  featuredPeople?: string[];
  featuredEvents?: string[];
  collections?: string[];
  cover?: MediaRef;
  sources: SourceRef[];
}

export interface EraSummary extends DynastyTerm, LinkedProse {
  contractVersion: number;
  aliases?: string[];
  summary?: string;
  group: DynastyGroup;
  personCount: number;
  eventCount: number;
}

export interface EraDetail extends EraSummary, LinkedProse {
  /**
   * next 链接直达本断代，或任一步骤的人物、事件、群像、制度、年份落在本断代的导读，按相关度降序。
   * 地名步骤只回挂地名页。旧版数据可缺省。
   */
  relatedPaths?: ReadingPathRef[];
  body?: string;
  note?: string;
  capitals?: DynastyProfile['capitals'];
  founderRecords: Person[];
  otherPeople?: Pick<Person, 'id' | 'display'>[];
  sharedTopic?: { id: string; title: string; personCount: number };
  topics: string[];
  people: Person[];
  events: EventRecord[];
  /** 推荐事件相关人物的姓名；详情页不加载人物库，旧版数据可缺省。 */
  eventPeople?: Pick<Person, 'id' | 'display'>[];
  collections: string[];
  collectionRecords: CollectionSummary[];
  cover?: MediaRef;
  sources: SourceRef[];
}

export interface HomeEditorial {
  dynasties: string[];
  collections: string[];
  /** schema 要求正式配置提供；旧版运行时目录允许缺省以便安全降级。 */
  events?: string[];
  /** 首页问题导读，按展示顺序；缺省时按导读推荐序（featuredOrder）取前 HOME_PATHS_MAX 篇。 */
  paths?: string[];
}

/** 「自由对比台」的一组预设；正本是 pipeline/editorial/compare-presets.json。 */
export interface ComparePreset {
  id: string;
  title: string;
  subtitle: string;
  people: string[];
}

/** 「那一年」的一页精选切片；正本是 pipeline/editorial/year-slices.json。 */
export interface YearSlice {
  /** 非零公元年，必须命中库内事件。 */
  year: number;
  title: string;
  note: string;
}

export interface CollectionSummary extends LinkedProse {
  contractVersion: number;
  id: string;
  name: string;
  aliases?: string[];
  category: string;
  listType?: CollectionListType;
  summary: string;
  tags?: string[];
  featuredOrder?: number;
  cover?: MediaRef;
  dynasties?: string[];
  /** 群像启用的视图，与详情一致；搜索与地名页据此决定是否给出作品导读、历史路线直达。旧版索引缺省。 */
  views?: CollectionView[];
  memberSearchTerms?: string[];
  /** 全部正式成员的去重 ID，用于搜索与反查；可选以兼容旧版 fixture。 */
  memberIds?: string[];
  memberCount: number;
  featuredMembers: Person[];
}

export interface CollectionPerson extends Person {
  aliases?: string[];
}

export interface CollectionDetail extends RegistryCollection, LinkedProse {
  contractVersion: number;
  people: CollectionPerson[];
  relatedPeopleRecords?: CollectionPerson[];
  resolvedRelations: PersonRelation[];
  eventRecords: EventRecord[];
}

export type EventType = 'military' | 'political' | 'rebellion' | 'institutional' | 'diplomatic' | 'cultural';

/** 军事事件的规模。仅 type=military 时有值。 */
export type EventScale = 'war' | 'campaign' | 'battle' | 'engagement';

export type EventImportance = 1 | 2 | 3;

/** 事件可以被一个或两个目录引用；目录归属不改变事件事实分类。 */
export type EventCatalog = 'military' | 'history';

/** 主将。side 取 belligerents 中的政权 id，可省略。 */
export interface EventCommander {
  id: string;
  side?: string;
}

/** 朝代年份区间。只用于筛选与分段标签，不用于推导事件归属。区间可重叠。 */
export interface DynastyTerm {
  id: string;
  name: string;
  from: number;
  to: number;
}

/** 编译后的事件实体。kind 由 endYear 推导，不录入。 */
export interface EventRecord extends LinkedProse {
  id: string;
  name: string;
  display: string;
  kind: EventKind;
  type: EventType;
  catalogs?: EventCatalog[];
  scale?: EventScale;
  importance: EventImportance;
  year: number;
  yearAccuracy: Accuracy;
  yearNote?: string;
  endYear?: number;
  endYearAccuracy?: Accuracy;
  endYearNote?: string;
  place?: string;
  placeNow?: string;
  placeIds?: string[];
  belligerents?: string[];
  polity?: string[];
  commanders?: EventCommander[];
  people?: string[];
  result?: string;
  parent?: string;
  partOf?: EventPartRef[];
  causes?: string[];
  consequences?: string[];
  aliases?: string[];
  tags?: string[];
  /** 年份落在哪些朝代区间内，仅筛选用 */
  dynasties?: string[];
  desc?: string;
  sources: SourceRef[];
}

export interface EventComponent extends EventPartRef {
  event: EventRecord;
}

export interface EventDetail extends EventRecord {
  contractVersion: number;
  children: string[];
  components: EventComponent[];
  personRecords: Person[];
  collections: string[];
  /** 上下级、所属组合与因果关联事件的记录，编译期注入，避免详情页下载完整事件线。旧版数据可缺省。 */
  relatedEvents?: EventRecord[];
  /** 所属群像摘要，编译期注入，避免详情页下载全站 collections.json。旧版数据可缺省。 */
  collectionRecords?: EntityCollectionRef[];
  /** 事件关联地点名称表，编译期注入，避免详情页下载全站 places.json。旧版数据可缺省。 */
  placeNames?: Record<string, string>;
  /** 事件关联朝代名称表，编译期注入。旧版数据可缺省。 */
  dynastyNames?: Record<string, string>;
}

/** 世纪分段。稀疏段会与相邻段合并，label 取首尾。 */
export interface CenturySegment {
  id: string;
  label: string;
  from: number;
  to: number;
  /** 段内事件 id，按 year 升序、同年报 importance 降序 */
  events: string[];
}

/** 军事目录 / 历史事件目录的编译视图。两者共用一套 EventRecord。 */
export interface EventLineView {
  contractVersion: number;
  id: 'military' | 'history';
  title: string;
  subtitle?: string;
  range: [number, number];
  segments: CenturySegment[];
  dynasties: DynastyTerm[];
  events: EventRecord[];
}

/** 顶层内容线。people 按朝代专题组织，另两条按时间组织。 */
export interface CatalogLine {
  id: 'people' | 'military' | 'history';
  title: string;
  subtitle?: string;
  axis: 'topic' | 'time';
  file?: string;
  range?: [number, number];
}

export interface RelationType {
  id: string;
  name: string;
  color: string;
  dash: string | null;
  directed: boolean;
}

export interface Relation {
  source: string;
  target: string;
  type: string;
  since?: number;
  note?: string;
}

export type EventKind = 'point' | 'span';

export interface TimelineEvent {
  id: string;
  name: string;
  kind: EventKind;
  year: number;
  endYear?: number;
  people?: string[];
  desc?: string;
}

export interface View {
  id: string;
  name: string;
  from: number;
  to: number;
  brief?: string;
  focus?: string;
  people?: string[];
  events?: string[];
}

export interface Topic {
  contractVersion: number;
  meta: {
    id: string;
    title: string;
    subtitle: string;
    range: [number, number];
  };
  lanes: Lane[];
  people: Person[];
  relationTypes: RelationType[];
  relations: Relation[];
  events: TimelineEvent[];
  views: View[];
}

export interface VocabTerm {
  id: string;
  name: string;
}

/** 受控分类词条，rank 用于在未显式指定 primary 时推导主分类，越大越优先 */
export interface CategoryTerm {
  id: string;
  name: string;
  rank: number;
}

export interface CatalogEntry {
  id: string;
  title: string;
  subtitle: string;
  file: string;
  region: string;
  eras: string[];
  themes: string[];
}

export interface Catalog {
  contractVersion: number;
  regions: VocabTerm[];
  eras: VocabTerm[];
  themes: VocabTerm[];
  categories: CategoryTerm[];
  topics: CatalogEntry[];
  /** 年表首屏用的朝代区间表。事件线未加载时，底部朝代带与专题区间仍需要它。 */
  dynasties?: DynastyTerm[];
  /** 政权词表。事件卡要用它把 belligerents 的 id 翻成中文名。 */
  polities?: VocabTerm[];
  /** 三条内容线。人物按专题组织，军事与历史事件按时间组织。 */
  lines?: CatalogLine[];
  collectionCategories?: VocabTerm[];
  /** 群像目录的受控标签词表（身份、主题、郡望地域），编译期自 pipeline/vocab/ 带入；体系组由一级切换承担，不下发。旧版目录可缺省。 */
  collectionTags?: CompiledCollectionTagGroup[];
  editorial?: HomeEditorial;
  /** 首页纪事的完整事件记录（编译期解析 editorial.events，按展示顺序排列），首页因此无需下载两条事件线。 */
  homeEvents?: EventRecord[];
  /** 首页精选问题导读切片（编译期嵌入精简摘要，至多 HOME_PATHS_MAX 条），避免首页额外请求 paths.json。 */
  homePaths?: ReadingPathSummary[];
  /**
   * 对比台预设与「那一年」精选切片，编译期自 pipeline/editorial/ 带入，两页只读 index.json。
   * 旧版目录可缺省，页面用迁移前的内置清单兜底。
   */
  comparePresets?: ComparePreset[];
  yearSlices?: YearSlice[];
}

export interface TopicFilters {
  region: string | null;
  era: string | null;
  theme: string | null;
  /** 事件线按朝代区间筛选。只用于两条时间线。 */
  dynasty: string | null;
}

/** 跨专题搜索用的瘦索引，由管线编译，不含简介。人物与事件共用，用 kind 区分。 */
export interface SearchRecord extends LinkedProse {
  activityPoints?: PersonActivityPoint[];
  id: string;
  name: string;
  display: string;
  title?: string;
  tags?: string[];
  categories?: string[];
  primary?: string;
  polity?: string[];
  gender?: Gender;
  birth?: number;
  death?: number;
  birthAccuracy?: Accuracy;
  deathAccuracy?: Accuracy;
  aliases?: string[];
  bio?: string;
  bioLinks?: BioLink[];
  /** 人物省略此字段，即视为 person。事件行填 event。 */
  kind?: 'person' | 'event';
  year?: number;
  endYear?: number;
  yearAccuracy?: Accuracy;
  type?: EventType;
  catalogs?: EventCatalog[];
  importance?: EventImportance;
  topicId: string;
  topicTitle: string;
}

/**
 * 年表首包的人物瘦记录：只保留检索、深链、生卒显示和人物卡身份所需的字段。
 * 不含 bio、title、categories、polity；专题正文仍由 loadTopic 按需加载。
 */
export interface TimelinePersonRecord {
  /** 首包仅放每次亲历活动的纪年；需要跨专题作图时再读取题名、标识与精度。 */
  activityYears?: number[];
  activityPoints?: PersonActivityPoint[];
  id: string;
  name: string;
  /** 与 name 相同时在首包 JSON 中省略，加载期回退为 name。 */
  display?: string;
  aliases?: string[];
  tags?: string[];
  gender?: Gender;
  birth?: number;
  death?: number;
  birthAccuracy: Accuracy;
  deathAccuracy: Accuracy;
  topicId: string;
  topicTitle: string;
}

/**
 * 年表首包的事件瘦记录：只保留检索、排序和决定该加载哪条事件线所需的字段。
 * 完整事件（简介、来源、人物、父子关系）仍在 military.json / history.json 中按需加载。
 */
export interface TimelineEventRecord {
  id: string;
  name: string;
  /** 与 name 相同时在首包 JSON 中省略，加载期回退为 name。 */
  display?: string;
  aliases?: string[];
  year: number;
  endYear?: number;
  type: EventType;
  importance: EventImportance;
  /** 事件实际进入的目录，用于按需加载对应事件线。 */
  catalogs: EventCatalog[];
}

export interface TimelineActivityIndex {
  contractVersion: typeof CONTRACT_VERSION;
  people: Record<string, PersonActivityPoint[]>;
}

export interface TimelinePeopleIndex {
  contractVersion: number;
  people: TimelinePersonRecord[];
}

export interface TimelineEventIndex {
  contractVersion: number;
  events: TimelineEventRecord[];
}

export interface ReignTitle {
  id: string;
  name: string;
  polity: string;
  rulerName: string;
  rulerId?: string;
  from: number;
  to: number;
  note?: string;
  /** 从这一年起（按年号纪年计，含）改称「载」，如天宝三载；缺省一律称「年」。 */
  zaiFrom?: number;
}

export interface ReignTitleIndex {
  contractVersion: number;
  reignTitles: ReignTitle[];
}

export interface RelationGraphEdge {
  source: string;
  target: string;
  type: string;
  directed: boolean;
  since?: number;
  note?: string;
}

export interface RelationGraphIndex {
  contractVersion: number;
  edges: RelationGraphEdge[];
}

export type PlaceKind = 'capital' | 'city' | 'battlefield' | 'pass' | 'region';

export interface PlaceEraRole {
  era: string;
  label: string;
}

export interface PlaceRecord {
  id: string;
  name: string;
  modernName: string;
  aliases: string[];
  region: string;
  kind: PlaceKind;
  coords?: [number, number];
  summary: string;
  eraRoles?: PlaceEraRole[];
}

export interface PlaceSummary extends LinkedProse {
  id: string;
  name: string;
  modernName: string;
  aliases: string[];
  region: string;
  kind: PlaceKind;
  coords?: [number, number];
  summary: string;
  eventCount: number;
  personCount: number;
  dynasties: string[];
}

export type PlacePersonRole = 'event' | 'experience' | 'active' | 'origin';

export interface PlacePersonRef {
  person: Person;
  /** 已知生平年份覆盖的本地可选朝代，不代表政权归属或在该地的活动年代。 */
  eraIds?: string[];
  aliases?: string[];
  roles: PlacePersonRole[];
  sampleNote?: string;
  sampleYear?: number;
}

export interface PlaceDetail extends PlaceSummary, LinkedProse {
  relatedPaths?: ReadingPathRef[];
  contractVersion: number;
  eraRoles?: PlaceEraRole[];
  eventRecords: EventRecord[];
  people: PlacePersonRef[];
  collections: string[];
  collectionRecords: CollectionSummary[];
  eraBreakdown: Array<{ eraId: string; eraName: string; eventCount: number }>;
}

export interface PlaceIndex {
  contractVersion: number;
  places: PlaceSummary[];
}

export interface WorkSearchRecord extends LinkedProse {
  id: string;
  title: string;
  kind?: WorkKind;
  authorId: string;
  authorName: string;
  year?: number;
  yearAccuracy?: Accuracy;
  note?: string;
  collectionIds: string[];
}

export interface WorkIndex {
  contractVersion: number;
  works: WorkSearchRecord[];
}

export type ConceptCategory = 'politics' | 'economy' | 'selection' | 'military' | 'thought';

export interface ConceptPersonRole {
  id: string;
  role: string;
}

export interface ConceptEvolutionStep {
  era: string;
  year?: number;
  yearAccuracy?: Accuracy;
  label: string;
  note: string;
}

export interface RegistryConcept {
  id: string;
  status: 'draft' | 'published';
  name: string;
  aliases?: string[];
  category: ConceptCategory;
  summary: string;
  body?: string;
  dynasties: string[];
  proponents?: ConceptPersonRole[];
  opponents?: ConceptPersonRole[];
  evolution?: ConceptEvolutionStep[];
  events?: string[];
  collections?: string[];
  sources: SourceRef[];
}

export interface ConceptSummary extends LinkedProse {
  id: string;
  name: string;
  aliases?: string[];
  category: ConceptCategory;
  summary: string;
  dynasties: string[];
  proponentCount: number;
  opponentCount: number;
  eventCount: number;
}

export interface ConceptDetail extends RegistryConcept, LinkedProse {
  contractVersion: number;
  /**
   * next 链接直达本制度，或任一步骤的目标是本制度、其人物立场、事件、关联群像的导读，按相关度降序。
   * 旧版数据可缺省。
   */
  relatedPaths?: ReadingPathRef[];
  proponentRecords: Person[];
  opponentRecords: Person[];
  eventRecords: EventRecord[];
  collectionRecords: CollectionSummary[];
}

export interface ConceptIndex {
  contractVersion: number;
  concepts: ConceptSummary[];
}

export type ReadingPathTargetKind = 'person' | 'event' | 'year' | 'place' | 'concept' | 'collection' | 'compare';

export interface ReadingPathStepTarget {
  kind: ReadingPathTargetKind;
  id?: string;
  year?: number;
  people?: string[];
  label: string;
}

export interface ReadingPathStep {
  order: number;
  title: string;
  summary: string;
  quote?: string;
  quoteSource?: string;
  target: ReadingPathStepTarget;
}

export interface ReadingPathNextLink {
  label: string;
  href: string;
}

export interface RegistryReadingPath {
  id: string;
  status: 'draft' | 'published';
  title: string;
  question: string;
  summary: string;
  body?: string;
  tags?: string[];
  featuredOrder?: number;
  readingMinutes: number;
  steps: ReadingPathStep[];
  next?: ReadingPathNextLink[];
  sources: SourceRef[];
}

export interface ReadingPathSummary extends LinkedProse {
  id: string;
  title: string;
  question: string;
  summary: string;
  tags?: string[];
  featuredOrder?: number;
  readingMinutes: number;
  stepCount: number;
}

export type ReadingPathRef = Pick<ReadingPathSummary, 'id' | 'title'>;

export interface ReadingPathDetail extends RegistryReadingPath, LinkedProse {
  contractVersion: number;
}

export interface ReadingPathIndex {
  contractVersion: number;
  paths: ReadingPathSummary[];
}
