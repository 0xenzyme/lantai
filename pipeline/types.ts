import type {
  Accuracy,
  BioLink,
  CollectionTagVocabulary,
  ComparePreset,
  DynastyTerm,
  EventCommander,
  EventPartRef,
  EventCatalog,
  EventImportance,
  EventScale,
  EventType,
  DynastyProfile,
  Gender,
  HomeEditorial,
  Lane,
  PersonExperience,
  PersonWork,
  PlaceRecord,
  RegistryCollection,
  RegistryConcept,
  RegistryReadingPath,
  ReignTitle,
  Relation,
  RelationType,
  SourceRef,
  TimelineEvent,
  View,
  YearSlice,
} from '../src/types';

export type { DynastyTerm, EventCatalog, SourceRef };
export type { RegistryCollection, RegistryConcept, RegistryReadingPath } from '../src/types';

/** 事件登记。kind 由 endYear 推导，不录入；desc 只从 Markdown 正文来。 */
export interface RegistryEvent {
  id: string;
  /** 新记录显式标记生命周期；缺省按 published 兼容存量。 */
  status?: 'draft' | 'published';
  name: string;
  /** 轴上短标签。name 过长时必填 */
  display?: string;
  type: EventType;
  /** 目录视图，至少一条；缺省时按旧规则推导并发出提醒。 */
  catalogs?: EventCatalog[];
  /** 仅 type=military 时有值 */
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
  /** 父事件 id，只允许两层：战争 → 其下战役 */
  parent?: string;
  /** 事件组成，成员指向组合；每项独立记录组成说明与出处。 */
  partOf?: EventPartRef[];
  /** 前因事件 id 列表（向后兼容可选字段）。 */
  causes?: string[];
  /** 后续事件 id 列表（向后兼容可选字段）。 */
  consequences?: string[];
  aliases?: string[];
  tags?: string[];
  sources: SourceRef[];
  desc?: string;
}

export interface RegistryPerson {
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
  tags?: string[];
  aliases?: string[];
  /** 受控分类，取自 vocab/categories.json。多值无序，一人兼具几重身份就写几个 */
  categories?: string[];
  /** 主分类，用于跨专题展示与配色；缺省时按词表 rank 取最高者 */
  primary?: string;
  /** 政权归属，取自 vocab/polities.json，可多值（如伍子胥 = chu + wu-guo） */
  polity?: string[];
  gender?: Gender;
  birthPlaceId?: string;
  activePlaces?: string[];
  /**
   * 简表 brief：只够上轴。详表 full：已写 bio，并应补关系。
   * 缺省时，有 bio 视为 full，否则视为 brief。
   */
  profile?: 'brief' | 'full';
  sources: SourceRef[];
  works?: PersonWork[];
  experiences?: PersonExperience[];
}

/** 专题待收台账。只放还没进简表的人，以及明确不收的人。 */
export interface CandidateEntry {
  id: string;
  name: string;
  display?: string;
  /** 该专题 topic.json 里已有的泳道 id */
  seat: string;
  status: 'pending' | 'rejected';
  /** 待核年份依据。pending 必填 */
  anchor?: string;
  /** 不收的原因。rejected 必填 */
  reason?: string;
  sources?: SourceRef[];
}

export interface CandidateFile {
  people: CandidateEntry[];
}

export interface PersonOverlay {
  id: string;
  lane: string;
  display?: string;
  title?: string;
  bio?: string;
  tags?: string[];
  order?: number;
}

export interface VocabFile {
  id: string;
  name: string;
}

/** 受控分类词条，rank 用于在未显式指定 primary 时推导主分类，越大越优先 */
export interface CategoryFile {
  id: string;
  name: string;
  rank: number;
}

export interface TopicDraft {
  meta: {
    id: string;
    title: string;
    subtitle: string;
    range: [number, number];
  };
  catalog: {
    subtitle?: string;
    region: string;
    eras: string[];
    themes: string[];
  };
  lanes: Lane[];
  people: PersonOverlay[];
  relationTypes: RelationType[];
  relations: Relation[];
  events: TimelineEvent[];
  /** 从统一纪事库选入专题；events 仅保留已冻结的旧内联记录。 */
  eventIds?: string[];
  views: View[];
}

/** 分属不同时间轴的亲缘；不为担任关系端点而虚增任何专题的成员。 */
export interface CrossTopicKin {
  source: string;
  target: string;
  note: string;
  citation: string;
}

export interface PipelineData {
  crossTopicKin?: CrossTopicKin[];
  order: string[];
  regions: VocabFile[];
  eras: VocabFile[];
  themes: VocabFile[];
  categories: CategoryFile[];
  polities: VocabFile[];
  /** 朝代年份区间表。只用于筛选与分段标签，不用于推导归属。 */
  dynasties: DynastyTerm[];
  /** 年号—公元换算词表。 */
  reignTitles?: ReignTitle[];
  /** 历史地理词表。 */
  places?: PlaceRecord[];
  dynastyProfiles: Map<string, DynastyProfile>;
  dynastyProfilePaths: Map<string, string>;
  homeEditorial: HomeEditorial;
  /** 对比台预设与「那一年」精选切片：loadPipeline 从 pipeline/editorial/ 读入；文件缺席与手写夹具都可缺省。 */
  comparePresets?: ComparePreset[];
  yearSlices?: YearSlice[];
  collectionCategories: VocabFile[];
  /** 群像受控标签词表，正本 pipeline/vocab/collection-tags.json。文件缺席与手写夹具可缺省，此时不做标签门禁。 */
  collectionTags?: CollectionTagVocabulary;
  people: Map<string, RegistryPerson>;
  /** 人物 id → 相对仓库根的源文件。存量 JSON 与新 Markdown 各一条。 */
  personPaths: Map<string, string>;
  /** 事件实体库。全局唯一 id，可被军事与历史事件两条目录引用。 */
  events: Map<string, RegistryEvent>;
  /** 事件 id → 相对仓库根的源文件。 */
  eventPaths: Map<string, string>;
  collections: Map<string, RegistryCollection>;
  collectionPaths: Map<string, string>;
  /** draft 只参与完整校验，不进入目录、反查或运行时产物。 */
  draftCollections: Map<string, RegistryCollection>;
  draftCollectionPaths: Map<string, string>;
  concepts?: Map<string, RegistryConcept>;
  conceptPaths?: Map<string, string>;
  draftConcepts?: Map<string, RegistryConcept>;
  draftConceptPaths?: Map<string, string>;
  paths?: Map<string, RegistryReadingPath>;
  pathPaths?: Map<string, string>;
  draftPaths?: Map<string, RegistryReadingPath>;
  draftPathPaths?: Map<string, string>;
  topics: TopicDraft[];
  /** 键是专题 id */
  candidates: Map<string, CandidateEntry[]>;
}

export interface LintMessage {
  level: 'error' | 'warning';
  path: string;
  message: string;
}
