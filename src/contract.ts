import {
  COMPARE_PRESET_PEOPLE_MAX,
  COMPARE_PRESET_PEOPLE_MIN,
  CONTRACT_VERSION,
  HOME_PATHS_MAX,
  type Catalog,
  type CollectionDetail,
  type CollectionMember,
  type CollectionMemberGroup,
  type CollectionSummary,
  type CollectionView,
  type ConceptCategory,
  type ConceptDetail,
  type ConceptIndex,
  type EventDetail,
  type EraDetail,
  type EraSummary,
  type EventLineView,
  type PersonDetail,
  type PlaceDetail,
  type PlaceIndex,
  type PlaceKind,
  type PlacePersonRole,
  type ReadingPathDetail,
  type ReadingPathIndex,
  type ReadingPathTargetKind,
  type ReignTitleIndex,
  type RelationGraphIndex,
  type SourceRef,
  type TimelineEventIndex,
  type TimelineActivityIndex,
  type TimelinePeopleIndex,
  type Topic,
  type WorkIndex,
  type WorkKind,
} from './types';

const detailAccuracies = new Set(['exact', 'approx', 'disputed', 'unknown']);
const eventTypes = new Set(['military', 'political', 'rebellion', 'institutional', 'diplomatic', 'cultural']);
const eventAccuracies = new Set(['exact', 'approx', 'disputed', 'unknown']);
const genders = new Set(['female', 'male', 'unknown']);
const eventCatalogs = new Set(['military', 'history']);
const placeKinds = new Set<PlaceKind>(['capital', 'city', 'battlefield', 'pass', 'region']);
const placePersonRoles = new Set<PlacePersonRole>(['event', 'experience', 'active', 'origin']);
const workKinds = new Set<WorkKind>(['poetry', 'prose', 'calligraphy', 'painting', 'music', 'drama', 'book', 'other']);
const collectionViews = new Set<CollectionView>([
  'overview',
  'members',
  'timeline',
  'relations',
  'events',
  'works',
  'route',
]);
const conceptCategories = new Set<ConceptCategory>(['politics', 'economy', 'selection', 'military', 'thought']);
const readingPathTargetKinds = new Set<ReadingPathTargetKind>([
  'person',
  'event',
  'year',
  'place',
  'concept',
  'collection',
  'compare',
]);

function sourceProblems(sources: SourceRef[] | undefined, label: string): string[] {
  if (!Array.isArray(sources) || sources.length === 0) return [`${label} 缺少 sources`];
  return sources
    .filter((source) => !source || typeof source.work !== 'string' || !source.work.trim())
    .map(() => `${label} 的出处缺少 work`);
}

function optionalYearProblems(
  value: {
    year?: number;
    yearAccuracy?: string;
    yearNote?: string;
    endYear?: number;
    endYearAccuracy?: string;
    endYearNote?: string;
  },
  label: string,
): string[] {
  const problems: string[] = [];
  if (value.year !== undefined && (!Number.isInteger(value.year) || value.year === 0))
    problems.push(`${label} year 无效`);
  if (value.yearAccuracy !== undefined && !detailAccuracies.has(value.yearAccuracy))
    problems.push(`${label} yearAccuracy 无效`);
  if ((value.yearAccuracy === 'approx' || value.yearAccuracy === 'disputed') && !value.yearNote?.trim())
    problems.push(`${label} 缺 yearNote`);
  if (value.yearAccuracy === 'unknown' && value.year !== undefined) problems.push(`${label} unknown 不应有 year`);
  if (value.endYear !== undefined) {
    if (
      !Number.isInteger(value.endYear) ||
      value.endYear === 0 ||
      (value.year !== undefined && value.endYear < value.year)
    )
      problems.push(`${label} endYear 无效`);
    if (!detailAccuracies.has(value.endYearAccuracy ?? '') || value.endYearAccuracy === 'unknown')
      problems.push(`${label} endYearAccuracy 无效`);
    if ((value.endYearAccuracy === 'approx' || value.endYearAccuracy === 'disputed') && !value.endYearNote?.trim())
      problems.push(`${label} 缺 endYearNote`);
  }
  return problems;
}

export function bioLinkProblems(
  person: Pick<PersonDetail, 'id' | 'bio' | 'bioLinks'>,
  publishedPeople?: { has(id: string): boolean },
): string[] {
  if (person.bioLinks === undefined) return [];
  if (!Array.isArray(person.bioLinks) || !person.bioLinks.length) return ['bioLinks 必须是非空数组，无内链时应省略'];
  const problems: string[] = [];
  const labels = new Set<string>();
  for (const link of person.bioLinks) {
    if (!link || typeof link.text !== 'string' || !link.text.trim() || link.text !== link.text.trim()) {
      problems.push('bioLinks.text 必须是正文中的非空原文');
      continue;
    }
    if (typeof person.bio !== 'string' || !person.bio.includes(link.text))
      problems.push(`bioLinks.text 未出现在传记正文：${link.text}`);
    if (labels.has(link.text)) problems.push(`bioLinks.text 重复：${link.text}`);
    labels.add(link.text);
    if (typeof link.personId !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(link.personId))
      problems.push(`bioLinks.personId 无效：${link.text}`);
    else if (link.personId === person.id) problems.push(`bioLinks 不得链接人物自身：${link.text}`);
    else if (publishedPeople && !publishedPeople.has(link.personId))
      problems.push(`bioLinks 目标人物不存在或未发布：${link.personId}`);
  }
  return problems;
}

export function validatePersonDetail(detail: PersonDetail, expectedId?: string): string[] {
  const problems: string[] = [];
  if (!detail || detail.contractVersion !== CONTRACT_VERSION)
    problems.push(`人物详情 contractVersion 应为 ${CONTRACT_VERSION}`);
  if (!detail?.id || (expectedId !== undefined && detail.id !== expectedId)) problems.push('人物详情 id 不匹配');
  if (!detail?.name?.trim() || !detail?.display?.trim()) problems.push('人物详情缺 name 或 display');
  if (detail?.profile !== 'brief' && detail?.profile !== 'full') problems.push('人物详情 profile 无效');
  if (
    !Array.isArray(detail?.topics) ||
    !Array.isArray(detail?.relations) ||
    !Array.isArray(detail?.events) ||
    !Array.isArray(detail?.collections)
  )
    problems.push('人物详情派生索引无效');
  if (detail?.familyLinks !== undefined) {
    if (!Array.isArray(detail.familyLinks) || !detail.familyLinks.length) {
      problems.push('familyLinks 必须是非空数组');
    } else {
      const seen = new Set<string>();
      for (const link of detail.familyLinks) {
        if (
          !link ||
          typeof link.collectionId !== 'string' ||
          !Array.isArray(detail.collections) ||
          !detail.collections.includes(link.collectionId) ||
          seen.has(link.collectionId)
        ) {
          problems.push('familyLinks 的群像引用无效或重复');
          continue;
        }
        seen.add(link.collectionId);
        if (link.kind !== 'member' && link.kind !== 'related') problems.push('familyLinks 身份无效');
        if (link.kind === 'related' && (typeof link.role !== 'string' || !link.role.trim()))
          problems.push('familyLinks 关联人物缺少身份说明');
      }
    }
  }
  problems.push(...sourceProblems(detail?.sources, `人物 ${detail?.id}`));
  if (detail) problems.push(...bioLinkProblems(detail));
  if (detail?.works !== undefined && (!Array.isArray(detail.works) || detail.works.length === 0))
    problems.push('works 空数组或类型无效，应省略');
  if (detail?.experiences !== undefined && (!Array.isArray(detail.experiences) || detail.experiences.length === 0))
    problems.push('experiences 空数组或类型无效，应省略');
  const works = Array.isArray(detail?.works) ? detail.works : [];
  const experiences = Array.isArray(detail?.experiences) ? detail.experiences : [];
  for (const [index, work] of works.entries()) {
    const label = `作品 ${work?.id ?? index}`;
    if (!work.id || !work.title?.trim()) problems.push(`${label} 缺 id 或 title`);
    problems.push(...optionalYearProblems(work, label), ...sourceProblems(work.sources, label));
  }
  for (const [index, experience] of experiences.entries()) {
    const label = `经历 ${experience?.id ?? index}`;
    if (!experience.id || !experience.label?.trim() || !experience.note?.trim())
      problems.push(`${label} 缺 id、label 或 note`);
    if (
      experience.personalActivity !== undefined &&
      (experience.personalActivity !== true ||
        (experience.event
          ? !detail.events?.some(
              (ref) =>
                ref.id === experience.event &&
                Number.isInteger(ref.activityDate?.year) &&
                ref.activityDate?.year !== 0 &&
                detailAccuracies.has(ref.activityDate?.yearAccuracy ?? '') &&
                ref.activityDate?.yearAccuracy !== 'unknown',
            )
          : experience.year === undefined || experience.yearAccuracy === 'unknown'))
    )
      problems.push(`${label} 本人活动标记必须为 true 并有可定位年份`);
    if (!detailAccuracies.has(experience.yearAccuracy)) problems.push(`${label} yearAccuracy 无效`);
    problems.push(...optionalYearProblems(experience, label), ...sourceProblems(experience.sources, label));
    if (
      experience.event &&
      (experience.year !== undefined || experience.endYear !== undefined || experience.place !== undefined)
    )
      problems.push(`${label} 不得复制公共事件时间或地点`);
  }
  return problems;
}

export function validateEventDetail(detail: EventDetail, expectedId?: string): string[] {
  const problems: string[] = [];
  if (!detail || detail.contractVersion !== CONTRACT_VERSION)
    problems.push(`事件详情 contractVersion 应为 ${CONTRACT_VERSION}`);
  if (!detail?.id || (expectedId !== undefined && detail.id !== expectedId)) problems.push('事件详情 id 不匹配');
  if (
    !Array.isArray(detail?.children) ||
    !Array.isArray(detail?.components) ||
    !Array.isArray(detail?.personRecords) ||
    !Array.isArray(detail?.collections)
  )
    problems.push('事件详情派生索引无效');
  if (detail?.partOf?.length === 0) problems.push('partOf 空数组应省略');
  const partIds = new Set<string>();
  for (const part of detail?.partOf ?? []) {
    if (!part.id || part.id === detail.id || partIds.has(part.id) || !part.note?.trim())
      problems.push(`事件 ${detail.id} 的 partOf 引用无效`);
    partIds.add(part.id);
    problems.push(...sourceProblems(part.sources, `事件 ${detail.id} 的 partOf/${part.id}`));
  }
  if (new Set(detail?.children ?? []).size !== (detail?.children ?? []).length) problems.push('children 不能重复');
  if (
    new Set((detail?.components ?? []).map((component) => component.event?.id)).size !==
    (detail?.components ?? []).length
  )
    problems.push('components 不能重复');
  for (const component of detail?.components ?? []) {
    if (
      !component.event ||
      !component.note?.trim() ||
      component.event.partOf?.some((part) => part.id === detail.id) !== true
    )
      problems.push(`组成 ${component.event?.id ?? '(空)'} 缺少合法反向引用`);
    problems.push(...sourceProblems(component.sources, `组成 ${component.event?.id}`));
  }
  for (const [field, refs] of [
    ['causes', detail?.causes],
    ['consequences', detail?.consequences],
  ] as const) {
    if (refs === undefined) continue;
    if (!Array.isArray(refs) || refs.length === 0) {
      problems.push(`事件 ${detail.id} 的 ${field} 空数组或类型无效，应省略`);
      continue;
    }
    if (refs.some((ref) => typeof ref !== 'string' || !ref.trim() || ref === detail.id)) {
      problems.push(`事件 ${detail.id} 的 ${field} 引用无效`);
    }
    if (new Set(refs).size !== refs.length) {
      problems.push(`事件 ${detail.id} 的 ${field} 不能重复`);
    }
  }
  return problems;
}

export function validateCollectionIndex(collections: CollectionSummary[]): string[] {
  if (!Array.isArray(collections)) return ['Collection 索引必须是数组'];
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const collection of collections) {
    if (!collection || collection.contractVersion !== CONTRACT_VERSION || !collection.id || ids.has(collection.id)) {
      problems.push(`Collection 索引 id 或版本无效 ${collection?.id}`);
      continue;
    }
    ids.add(collection.id);
    if (
      !collection.name?.trim() ||
      !collection.summary?.trim() ||
      !Number.isInteger(collection.memberCount) ||
      collection.memberCount < 2
    )
      problems.push(`Collection ${collection.id} 的索引内容无效`);
    if (
      collection.memberIds !== undefined &&
      (!Array.isArray(collection.memberIds) || collection.memberIds.some((id) => typeof id !== 'string' || !id.trim()))
    )
      problems.push(`Collection ${collection.id} 的 memberIds 必须是非空字符串组成的数组`);
    // 索引里的 views 决定搜索与地名页是否给出直达入口，出现未知视图会把读者送到不存在的页签。
    if (
      collection.views !== undefined &&
      (!Array.isArray(collection.views) || collection.views.some((view) => !collectionViews.has(view)))
    )
      problems.push(`Collection ${collection.id} 的 views 无效`);
    if (!Array.isArray(collection.featuredMembers)) problems.push(`Collection ${collection.id} 缺代表成员数组`);
  }
  return problems;
}

export function memberGroupReferenceProblems(members: CollectionMember[], groups: CollectionMemberGroup[]): string[] {
  const problems: string[] = [];
  const groupIds = new Set<string>();
  const used = new Set<string>();
  for (const group of groups) {
    if (!group) continue;
    if (groupIds.has(group.id)) problems.push(`重复成员分组 ${group.id}`);
    groupIds.add(group.id);
  }
  for (const member of members) {
    if (member?.groupId === undefined) continue;
    if (!groupIds.has(member.groupId)) problems.push(`成员 ${member.id} 引用不存在的分组 ${member.groupId}`);
    used.add(member.groupId);
  }
  for (const id of groupIds) if (!used.has(id)) problems.push(`成员分组 ${id} 没有成员`);
  return problems;
}

export function validateCollectionDetail(detail: CollectionDetail, expectedId?: string): string[] {
  const problems: string[] = [];
  if (!detail || detail.contractVersion !== CONTRACT_VERSION)
    problems.push(`Collection contractVersion 应为 ${CONTRACT_VERSION}`);
  if (!detail?.id || (expectedId !== undefined && detail.id !== expectedId)) problems.push('Collection id 不匹配');
  if (!detail?.name?.trim() || !detail?.summary?.trim() || !detail?.category?.trim())
    problems.push('Collection 缺名称、简介或分类');
  const members = Array.isArray(detail?.members) ? detail.members : [];
  if (members.length < 2) problems.push('Collection 至少需要两名成员');
  if (!Array.isArray(detail?.people) || detail.people.length !== members.length)
    problems.push('Collection 成员卡与成员引用不一致');
  if (!Array.isArray(detail?.resolvedRelations) || !Array.isArray(detail?.eventRecords))
    problems.push('Collection 派生关系或事件无效');
  if (!Array.isArray(detail?.views) || !detail.views.includes(detail.defaultView))
    problems.push('Collection defaultView 不可用');
  const memberIds = new Set(members.map((member) => member.id));
  if (memberIds.size !== members.length) problems.push('Collection 成员重复');
  const groups = detail?.memberGroups;
  if (groups !== undefined && (!Array.isArray(groups) || groups.length === 0)) {
    problems.push('memberGroups 必须是非空数组');
  } else {
    problems.push(...memberGroupReferenceProblems(members, groups ?? []));
    for (const group of groups ?? []) {
      if (
        !group ||
        typeof group.id !== 'string' ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(group.id) ||
        typeof group.name !== 'string' ||
        !group.name.trim() ||
        typeof group.basis !== 'string' ||
        !group.basis.trim()
      ) {
        problems.push('成员分组缺少有效的 id、name 或 basis');
      }
      problems.push(...sourceProblems(group?.sources, `成员分组 ${group?.id}`));
    }
  }
  const related = detail?.relatedPeople ?? [];
  const records = detail?.relatedPeopleRecords ?? [];
  const relatedIds = new Set(Array.isArray(related) ? related.map((item) => item?.id) : []);
  const recordIds = new Set(Array.isArray(records) ? records.map((person) => person?.id) : []);
  if (
    !Array.isArray(related) ||
    !Array.isArray(records) ||
    relatedIds.size !== related.length ||
    records.length !== related.length ||
    recordIds.size !== relatedIds.size ||
    [...relatedIds].some((id) => !id || memberIds.has(id) || !recordIds.has(id))
  )
    problems.push('Collection 关联人物卡与引用不一致');
  const allPeopleIds = new Set([...memberIds, ...relatedIds]);
  for (const relation of detail?.resolvedRelations ?? []) {
    if (
      !allPeopleIds.has(relation.source) ||
      !allPeopleIds.has(relation.target) ||
      !Array.isArray(relation.notes) ||
      relation.notes.length === 0
    )
      problems.push('Collection 关系无效');
  }
  if (detail?.views?.includes('route') && (detail?.route ?? []).length < 2) {
    problems.push('Collection route 视图需要至少 2 个路线节点');
  }
  if (detail?.route !== undefined) {
    if (!Array.isArray(detail.route)) {
      problems.push('Collection route 必须是数组');
    } else {
      const orders = new Set<number>();
      for (const [idx, step] of detail.route.entries()) {
        const tag = `Collection route[${idx}]`;
        if (!step || typeof step !== 'object') {
          problems.push(`${tag} 不是对象`);
          continue;
        }
        if (!Number.isInteger(step.order)) problems.push(`${tag} order 必须是整数`);
        else if (orders.has(step.order)) problems.push(`${tag} order 重复`);
        else orders.add(step.order);
        if (!step.placeName?.trim() || !step.label?.trim() || !step.note?.trim()) {
          problems.push(`${tag} 缺少 placeName、label 或 note`);
        }
        if (step.year !== undefined && (!Number.isInteger(step.year) || step.year === 0)) {
          problems.push(`${tag} year 无效`);
        }
        if (step.yearAccuracy !== undefined && !detailAccuracies.has(step.yearAccuracy)) {
          problems.push(`${tag} yearAccuracy 无效`);
        }
        if (step.personIds !== undefined) {
          if (!Array.isArray(step.personIds) || step.personIds.some((id) => !allPeopleIds.has(id))) {
            problems.push(`${tag} personIds 引用无效`);
          }
        }
      }
    }
  }
  problems.push(...sourceProblems(detail?.sources, `Collection ${detail?.id}`));
  return problems;
}

export function validateEraIndex(eras: EraSummary[]): string[] {
  if (!Array.isArray(eras)) return ['断代索引必须是数组'];
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const era of eras) {
    if (!era || era.contractVersion !== CONTRACT_VERSION || !era.id || ids.has(era.id)) {
      problems.push(`断代索引 id 或版本无效 ${era?.id}`);
      continue;
    }
    ids.add(era.id);
    if (!era.name?.trim() || !Number.isInteger(era.from) || !Number.isInteger(era.to) || era.to < era.from)
      problems.push(`断代 ${era.id} 的名称或区间无效`);
    if (
      !Number.isInteger(era.personCount) ||
      era.personCount < 0 ||
      !Number.isInteger(era.eventCount) ||
      era.eventCount < 0
    )
      problems.push(`断代 ${era.id} 的计数无效`);
    if (!era.group?.trim()) problems.push(`断代 ${era.id} 缺 group`);
  }
  return problems;
}

function validRelatedPaths(value: unknown): boolean {
  return (
    value === undefined ||
    (Array.isArray(value) &&
      value.every(
        (path) =>
          path && typeof path.id === 'string' && path.id.trim() && typeof path.title === 'string' && path.title.trim(),
      ))
  );
}

export function validateEraDetail(detail: EraDetail, expectedId?: string): string[] {
  const problems = validateEraIndex([detail]);
  if (!validRelatedPaths(detail?.relatedPaths)) problems.push('断代相关导读无效');
  if (expectedId !== undefined && detail?.id !== expectedId) problems.push('断代详情 id 不匹配');
  if (!Array.isArray(detail?.people) || !Array.isArray(detail?.events) || !Array.isArray(detail?.collections))
    problems.push('断代推荐或反查索引无效');
  if (
    !Array.isArray(detail?.topics) ||
    !Array.isArray(detail?.founderRecords) ||
    !Array.isArray(detail?.collectionRecords)
  )
    problems.push('断代入口或人物卡无效');
  if (new Set(detail?.people?.map((person) => person.id)).size !== detail?.people?.length)
    problems.push('断代推荐人物不能重复');
  if (new Set(detail?.events?.map((event) => event.id)).size !== detail?.events?.length)
    problems.push('断代推荐事件不能重复');
  if (new Set(detail?.collections).size !== detail?.collections?.length) problems.push('断代相关群像不能重复');
  for (const event of detail?.events ?? [])
    if (!event.dynasties?.includes(detail.id)) problems.push(`断代推荐事件未命中区间 ${event.id}`);
  if (detail?.sources !== undefined && !Array.isArray(detail.sources)) problems.push('断代出处无效');
  else if (detail?.sources?.some((source) => !source?.work?.trim())) problems.push('断代出处缺 work');
  return problems;
}

export const FILE_PATTERN = /^[A-Za-z0-9_-]+\.json$/;

/**
 * 校验编译后的事件线。事件线是独立 JSON 产物，不能只依赖管线保证；
 * 这里只做结构/引用/时间不变量检查，不把 dynasty 命中当作 polity 归属。
 */
export function validateEventLine(line: EventLineView, expectedId?: string): string[] {
  const problems: string[] = [];
  if (!line || line.contractVersion !== CONTRACT_VERSION) {
    problems.push(`事件线 contractVersion 应为 ${CONTRACT_VERSION}`);
  }
  if (expectedId !== undefined && line?.id !== expectedId) {
    problems.push(`事件线 id 为 ${line?.id}，期望 ${expectedId}`);
  }
  if (line?.id !== 'military' && line?.id !== 'history') problems.push('事件线 id 必须是 military 或 history');
  if (
    !Array.isArray(line?.range) ||
    line.range.length !== 2 ||
    !line.range.every(Number.isFinite) ||
    line.range[0] >= line.range[1]
  ) {
    problems.push('事件线 range 无效');
  }
  if (!Array.isArray(line?.events)) problems.push('事件线 events 不是数组');
  if (!Array.isArray(line?.segments)) problems.push('事件线 segments 不是数组');
  if (!Array.isArray(line?.dynasties)) problems.push('事件线 dynasties 不是数组');

  const eventRows = Array.isArray(line?.events) ? line.events : [];
  const segmentRows = Array.isArray(line?.segments) ? line.segments : [];
  const eventIds = new Set<string>();
  for (const event of eventRows) {
    const tag = `事件 ${event?.id ?? '(空)'}`;
    if (!event || typeof event !== 'object') {
      problems.push(`${tag} 不是对象`);
      continue;
    }
    if (typeof event.id !== 'string' || event.id.length === 0) problems.push(`${tag} 缺少 id`);
    else if (eventIds.has(event.id)) problems.push(`${tag} id 重复`);
    else eventIds.add(event.id);
    if (typeof event.name !== 'string' || event.name.trim() === '') problems.push(`${tag} 缺少 name`);
    if (typeof event.display !== 'string' || event.display.trim() === '') problems.push(`${tag} 缺少 display`);
    if (event.kind !== 'point' && event.kind !== 'span') problems.push(`${tag} kind 无效`);
    if (!Number.isInteger(event.year) || event.year === 0) problems.push(`${tag} year 无效（不能是公元 0 年）`);
    if (eventTypes.has(event.type) === false) problems.push(`${tag} type 无效`);
    if (!eventAccuracies.has(event.yearAccuracy)) problems.push(`${tag} yearAccuracy 无效`);
    if (
      event.endYear !== undefined &&
      (!Number.isInteger(event.endYear) || event.endYear === 0 || event.endYear < event.year)
    ) {
      problems.push(`${tag} endYear 无效`);
    }
    if (event.endYear !== undefined && !eventAccuracies.has(event.endYearAccuracy ?? ''))
      problems.push(`${tag} endYearAccuracy 无效`);
    if (event.kind === 'span' && event.endYear === undefined) problems.push(`${tag} span 缺少 endYear`);
    if (event.kind === 'point' && event.endYear !== undefined) problems.push(`${tag} point 不应有 endYear`);
    if (![1, 2, 3].includes(event.importance)) problems.push(`${tag} importance 无效`);
    if (!Array.isArray(event.sources) || event.sources.length === 0) problems.push(`${tag} 缺少 sources`);
    if (event.catalogs !== undefined) {
      if (
        !Array.isArray(event.catalogs) ||
        event.catalogs.length === 0 ||
        event.catalogs.some((catalog) => catalog !== 'military' && catalog !== 'history')
      ) {
        problems.push(`${tag} catalogs 无效`);
      }
    }
    if (Array.isArray(line.range) && line.range.length === 2) {
      if (event.year < line.range[0] || event.year > line.range[1]) problems.push(`${tag} 超出事件线范围`);
      if (event.endYear !== undefined && (event.endYear < line.range[0] || event.endYear > line.range[1]))
        problems.push(`${tag} endYear 超出事件线范围`);
    }
    for (const [field, refs] of [
      ['causes', event.causes],
      ['consequences', event.consequences],
    ] as const) {
      if (refs === undefined) continue;
      if (!Array.isArray(refs) || refs.length === 0) {
        problems.push(`${tag} ${field} 无效`);
        continue;
      }
      if (refs.some((ref) => typeof ref !== 'string' || !ref.trim() || ref === event.id)) {
        problems.push(`${tag} ${field} 引用无效`);
      }
      if (new Set(refs).size !== refs.length) {
        problems.push(`${tag} ${field} 存在重复引用`);
      }
    }
  }

  const segmentIds = new Set<string>();
  const segmentMembership = new Map<string, number>();
  for (const segment of segmentRows) {
    const tag = `分段 ${segment?.id ?? '(空)'}`;
    if (!segment || typeof segment !== 'object' || typeof segment.id !== 'string' || segment.id.length === 0) {
      problems.push(`${tag} 缺少 id`);
      continue;
    }
    if (segmentIds.has(segment.id)) problems.push(`${tag} id 重复`);
    segmentIds.add(segment.id);
    if (!Number.isFinite(segment.from) || !Number.isFinite(segment.to) || segment.from >= segment.to)
      problems.push(`${tag} 时间范围无效`);
    if (!Array.isArray(segment.events)) {
      problems.push(`${tag} events 不是数组`);
      continue;
    }
    for (const id of segment.events) {
      if (!eventIds.has(id)) problems.push(`${tag} 引用了不存在的事件 ${id}`);
      segmentMembership.set(id, (segmentMembership.get(id) ?? 0) + 1);
    }
  }
  for (const event of eventRows) {
    if (!event || typeof event !== 'object' || typeof event.id !== 'string') continue;
    const membership = segmentMembership.get(event.id) ?? 0;
    if (membership !== 1) problems.push(`事件 ${event.id} 应恰好属于一个分段，实际 ${membership}`);
    const segment = segmentRows.find(
      (candidate) =>
        candidate &&
        typeof candidate === 'object' &&
        Array.isArray(candidate.events) &&
        candidate.events.includes(event.id),
    );
    if (segment && (event.year < segment.from || event.year > segment.to)) {
      problems.push(`事件 ${event.id} 的年份不在所属分段范围内`);
    }
  }
  return problems;
}

function activityPointProblems(points: Topic['people'][number]['activityPoints'], tag: string): string[] {
  const problems: string[] = [];
  if (points !== undefined) {
    if (
      !Array.isArray(points) ||
      !points.length ||
      points.some(
        (point) =>
          !point ||
          typeof point.id !== 'string' ||
          !point.id ||
          typeof point.label !== 'string' ||
          !point.label.trim() ||
          !Number.isInteger(point.year) ||
          point.year === 0 ||
          !detailAccuracies.has(point.yearAccuracy) ||
          point.yearAccuracy === 'unknown',
      )
    ) {
      problems.push(`${tag} 活动点须有经历标识、标题、非零年份和相应精度`);
    }
  }
  return problems;
}

export function validateTimelineActivityIndex(index: TimelineActivityIndex): string[] {
  if (
    index?.contractVersion !== CONTRACT_VERSION ||
    !index.people ||
    typeof index.people !== 'object' ||
    Array.isArray(index.people)
  )
    return ['人物活动索引结构无效'];
  return Object.entries(index.people).flatMap(([id, points]) =>
    id.trim() ? activityPointProblems(points, id) : ['人物活动索引缺少人物 id'],
  );
}

/**
 * 年表人物瘦索引。它只服务首屏检索、深链与生卒显示，
 * 因此必须保留 id、姓名、别名、性别、生卒与专题归属，但不含 bio。
 */
export function validateTimelinePeopleIndex(index: TimelinePeopleIndex): string[] {
  const problems: string[] = [];
  if (!index || index.contractVersion !== CONTRACT_VERSION) {
    problems.push(`年表人物索引 contractVersion 应为 ${CONTRACT_VERSION}`);
  }
  if (!Array.isArray(index?.people)) {
    problems.push('年表人物索引 people 不是数组');
    return problems;
  }
  const ids = new Set<string>();
  for (const record of index.people) {
    const tag = `年表人物 ${record?.id ?? '(空)'}`;
    if (!record || typeof record !== 'object') {
      problems.push(`${tag} 不是对象`);
      continue;
    }
    if (typeof record.id !== 'string' || record.id.length === 0) problems.push(`${tag} 缺少 id`);
    else if (ids.has(record.id)) problems.push(`${tag} id 重复`);
    else ids.add(record.id);
    if (typeof record.name !== 'string' || record.name.trim() === '') problems.push(`${tag} 缺少 name`);
    if (record.display !== undefined && (typeof record.display !== 'string' || record.display.trim() === ''))
      problems.push(`${tag} display 无效`);
    if (typeof record.topicId !== 'string' || record.topicId.trim() === '') problems.push(`${tag} 缺少 topicId`);
    if (typeof record.topicTitle !== 'string' || record.topicTitle.trim() === '')
      problems.push(`${tag} 缺少 topicTitle`);
    if (
      record.activityYears !== undefined &&
      (!Array.isArray(record.activityYears) ||
        !record.activityYears.length ||
        record.activityYears.some((year) => !Number.isInteger(year) || year === 0))
    ) {
      problems.push(`${tag} activityYears 应为非零纪年`);
    }
    problems.push(...activityPointProblems(record.activityPoints, tag));
    if (!detailAccuracies.has(record.birthAccuracy)) problems.push(`${tag} birthAccuracy 无效`);
    if (!detailAccuracies.has(record.deathAccuracy)) problems.push(`${tag} deathAccuracy 无效`);
    if (record.birth !== undefined && (!Number.isInteger(record.birth) || record.birth === 0))
      problems.push(`${tag} birth 无效`);
    if (record.death !== undefined && (!Number.isInteger(record.death) || record.death === 0))
      problems.push(`${tag} death 无效`);
    if (record.birth === undefined && record.birthAccuracy !== 'unknown')
      problems.push(`${tag} 缺少生年，birthAccuracy 应为 unknown`);
    if (record.death === undefined && record.deathAccuracy !== 'unknown')
      problems.push(`${tag} 缺少卒年，deathAccuracy 应为 unknown`);
    if (record.birth !== undefined && record.death !== undefined && record.birth > record.death)
      problems.push(`${tag} 生年晚于卒年`);
    if (record.gender !== undefined && !genders.has(record.gender)) problems.push(`${tag} gender 无效`);
    if (record.aliases !== undefined) {
      if (!Array.isArray(record.aliases) || record.aliases.some((alias) => typeof alias !== 'string' || !alias.trim()))
        problems.push(`${tag} aliases 无效`);
    }
    if (record.tags !== undefined) {
      if (
        !Array.isArray(record.tags) ||
        record.tags.some((tagValue) => typeof tagValue !== 'string' || !tagValue.trim())
      )
        problems.push(`${tag} tags 无效`);
    }
  }
  return problems;
}

/** 年表事件瘦索引。完整事件线按需加载，索引只负责检索和目录归属。 */
export function validateTimelineEventIndex(index: TimelineEventIndex): string[] {
  const problems: string[] = [];
  if (!index || index.contractVersion !== CONTRACT_VERSION) {
    problems.push(`年表事件索引 contractVersion 应为 ${CONTRACT_VERSION}`);
  }
  if (!Array.isArray(index?.events)) {
    problems.push('年表事件索引 events 不是数组');
    return problems;
  }
  const ids = new Set<string>();
  for (const record of index.events) {
    const tag = `年表事件 ${record?.id ?? '(空)'}`;
    if (!record || typeof record !== 'object') {
      problems.push(`${tag} 不是对象`);
      continue;
    }
    if (typeof record.id !== 'string' || record.id.length === 0) problems.push(`${tag} 缺少 id`);
    else if (ids.has(record.id)) problems.push(`${tag} id 重复`);
    else ids.add(record.id);
    if (typeof record.name !== 'string' || record.name.trim() === '') problems.push(`${tag} 缺少 name`);
    if (record.display !== undefined && (typeof record.display !== 'string' || record.display.trim() === ''))
      problems.push(`${tag} display 无效`);
    if (!Number.isInteger(record.year) || record.year === 0) problems.push(`${tag} year 无效（不能是公元 0 年）`);
    if (record.endYear !== undefined) {
      if (!Number.isInteger(record.endYear) || record.endYear === 0 || record.endYear < record.year)
        problems.push(`${tag} endYear 无效`);
    }
    if (!eventTypes.has(record.type)) problems.push(`${tag} type 无效`);
    if (![1, 2, 3].includes(record.importance)) problems.push(`${tag} importance 无效`);
    if (!Array.isArray(record.catalogs) || record.catalogs.length === 0) {
      problems.push(`${tag} catalogs 为空`);
    } else if (record.catalogs.some((catalog) => !eventCatalogs.has(catalog))) {
      problems.push(`${tag} catalogs 无效`);
    }
    if (record.aliases !== undefined) {
      if (!Array.isArray(record.aliases) || record.aliases.some((alias) => typeof alias !== 'string' || !alias.trim()))
        problems.push(`${tag} aliases 无效`);
    }
  }
  return problems;
}

export function validateReignTitleIndex(index: ReignTitleIndex): string[] {
  const problems: string[] = [];
  if (!index || index.contractVersion !== CONTRACT_VERSION) {
    problems.push(`年号索引 contractVersion 应为 ${CONTRACT_VERSION}`);
  }
  if (!Array.isArray(index?.reignTitles)) {
    problems.push('年号索引 reignTitles 不是数组');
    return problems;
  }
  const ids = new Set<string>();
  for (const item of index.reignTitles) {
    const tag = `年号 ${item?.id ?? '(空)'}`;
    if (!item || typeof item !== 'object') {
      problems.push(`${tag} 不是对象`);
      continue;
    }
    if (typeof item.id !== 'string' || item.id.trim() === '') problems.push(`${tag} 缺少 id`);
    else if (ids.has(item.id)) problems.push(`${tag} id 重复`);
    else ids.add(item.id);
    if (typeof item.name !== 'string' || item.name.trim() === '') problems.push(`${tag} 缺少 name`);
    if (typeof item.polity !== 'string' || item.polity.trim() === '') problems.push(`${tag} 缺少 polity`);
    if (typeof item.rulerName !== 'string' || item.rulerName.trim() === '') problems.push(`${tag} 缺少 rulerName`);
    if (item.rulerId !== undefined && (typeof item.rulerId !== 'string' || item.rulerId.trim() === '')) {
      problems.push(`${tag} rulerId 无效`);
    }
    if (!Number.isInteger(item.from) || item.from === 0) problems.push(`${tag} from 无效（不能是公元 0 年）`);
    if (!Number.isInteger(item.to) || item.to === 0) problems.push(`${tag} to 无效（不能是公元 0 年）`);
    if (Number.isInteger(item.from) && Number.isInteger(item.to) && item.from > item.to) {
      problems.push(`${tag} from 晚于 to`);
    }
    if (item.note !== undefined && (typeof item.note !== 'string' || item.note.trim() === '')) {
      problems.push(`${tag} note 无效`);
    }
    if (item.zaiFrom !== undefined && (!Number.isInteger(item.zaiFrom) || item.zaiFrom < 1)) {
      problems.push(`${tag} zaiFrom 无效（应为不小于 1 的年号年数）`);
    }
  }
  return problems;
}

export function validateRelationGraphIndex(index: RelationGraphIndex): string[] {
  const problems: string[] = [];
  if (!index || index.contractVersion !== CONTRACT_VERSION) {
    problems.push(`关系图索引 contractVersion 应为 ${CONTRACT_VERSION}`);
  }
  if (!Array.isArray(index?.edges)) {
    problems.push('关系图索引 edges 不是数组');
    return problems;
  }
  for (const [idx, edge] of index.edges.entries()) {
    const tag = `关系边[${idx}]`;
    if (!edge || typeof edge !== 'object') {
      problems.push(`${tag} 不是对象`);
      continue;
    }
    if (typeof edge.source !== 'string' || edge.source.trim() === '') problems.push(`${tag} 缺少 source`);
    if (typeof edge.target !== 'string' || edge.target.trim() === '') problems.push(`${tag} 缺少 target`);
    if (edge.source && edge.target && edge.source === edge.target) problems.push(`${tag} 指向自身`);
    if (typeof edge.type !== 'string' || edge.type.trim() === '') problems.push(`${tag} 缺少 type`);
    if (typeof edge.directed !== 'boolean') problems.push(`${tag} directed 必须是布尔值`);
    if (edge.since !== undefined && (!Number.isInteger(edge.since) || edge.since === 0)) {
      problems.push(`${tag} since 无效（不能是公元 0 年）`);
    }
    if (edge.note !== undefined && (typeof edge.note !== 'string' || edge.note.trim() === '')) {
      problems.push(`${tag} note 无效`);
    }
  }
  return problems;
}

function validatePlaceSummaryFields(place: PlaceIndex['places'][number], tag: string): string[] {
  const problems: string[] = [];
  if (typeof place.name !== 'string' || place.name.trim() === '') problems.push(`${tag} 缺少 name`);
  if (typeof place.modernName !== 'string' || place.modernName.trim() === '') problems.push(`${tag} 缺少 modernName`);
  if (!Array.isArray(place.aliases) || place.aliases.some((alias) => typeof alias !== 'string' || !alias.trim())) {
    problems.push(`${tag} aliases 无效`);
  }
  if (typeof place.region !== 'string' || place.region.trim() === '') problems.push(`${tag} 缺少 region`);
  if (!placeKinds.has(place.kind)) problems.push(`${tag} kind 无效`);
  if (place.coords !== undefined) {
    if (
      !Array.isArray(place.coords) ||
      place.coords.length !== 2 ||
      !Number.isFinite(place.coords[0]) ||
      !Number.isFinite(place.coords[1]) ||
      place.coords[0] < -180 ||
      place.coords[0] > 180 ||
      place.coords[1] < -90 ||
      place.coords[1] > 90
    ) {
      problems.push(`${tag} coords 无效`);
    }
  }
  if (typeof place.summary !== 'string' || place.summary.trim() === '') problems.push(`${tag} 缺少 summary`);
  if (!Number.isInteger(place.eventCount) || place.eventCount < 0) problems.push(`${tag} eventCount 无效`);
  if (!Number.isInteger(place.personCount) || place.personCount < 0) problems.push(`${tag} personCount 无效`);
  if (!Array.isArray(place.dynasties) || place.dynasties.some((era) => typeof era !== 'string' || !era.trim())) {
    problems.push(`${tag} dynasties 无效`);
  }
  return problems;
}

export function validatePlaceIndex(index: PlaceIndex): string[] {
  const problems: string[] = [];
  if (!index || index.contractVersion !== CONTRACT_VERSION) {
    problems.push(`地点索引 contractVersion 应为 ${CONTRACT_VERSION}`);
  }
  if (!Array.isArray(index?.places)) {
    problems.push('地点索引 places 不是数组');
    return problems;
  }
  const ids = new Set<string>();
  for (const place of index.places) {
    const tag = `地点 ${place?.id ?? '(空)'}`;
    if (!place || typeof place !== 'object') {
      problems.push(`${tag} 不是对象`);
      continue;
    }
    if (typeof place.id !== 'string' || place.id.trim() === '') problems.push(`${tag} 缺少 id`);
    else if (ids.has(place.id)) problems.push(`${tag} id 重复`);
    else ids.add(place.id);
    problems.push(...validatePlaceSummaryFields(place, tag));
  }
  return problems;
}

export function validatePlaceDetail(detail: PlaceDetail, expectedId?: string): string[] {
  const problems: string[] = [];
  if (!detail || detail.contractVersion !== CONTRACT_VERSION) {
    problems.push(`地点详情 contractVersion 应为 ${CONTRACT_VERSION}`);
  }
  if (!detail?.id || (expectedId !== undefined && detail.id !== expectedId)) {
    problems.push('地点详情 id 不匹配');
  }
  if (detail && typeof detail === 'object') {
    problems.push(...validatePlaceSummaryFields(detail, `地点详情 ${detail.id ?? '(空)'}`));
  }
  if (!validRelatedPaths(detail?.relatedPaths)) problems.push('地点相关导读无效');
  if (detail?.eraRoles !== undefined) {
    if (
      !Array.isArray(detail.eraRoles) ||
      detail.eraRoles.some((role) => !role || typeof role.era !== 'string' || !role.era.trim() || !role.label?.trim())
    ) {
      problems.push(`地点详情 ${detail?.id ?? '(空)'} eraRoles 无效`);
    }
  }
  if (!Array.isArray(detail?.eventRecords)) problems.push('地点详情 eventRecords 必须是数组');
  if (!Array.isArray(detail?.people)) {
    problems.push('地点详情 people 必须是数组');
  } else {
    const personIds = new Set<string>();
    for (const [idx, ref] of detail.people.entries()) {
      const tag = `地点详情 people[${idx}]`;
      if (
        !ref ||
        typeof ref !== 'object' ||
        !ref.person ||
        typeof ref.person.id !== 'string' ||
        !ref.person.id.trim()
      ) {
        problems.push(`${tag} 缺少 person`);
        continue;
      }
      if (personIds.has(ref.person.id)) problems.push(`${tag} 人物重复：${ref.person.id}`);
      personIds.add(ref.person.id);
      if (
        ref.eraIds !== undefined &&
        (!Array.isArray(ref.eraIds) || ref.eraIds.some((id) => typeof id !== 'string' || !id.trim()))
      ) {
        problems.push(`${tag} eraIds 无效`);
      }
      if (
        ref.aliases !== undefined &&
        (!Array.isArray(ref.aliases) || ref.aliases.some((alias) => typeof alias !== 'string' || !alias.trim()))
      ) {
        problems.push(`${tag} aliases 无效`);
      }
      if (
        !Array.isArray(ref.roles) ||
        ref.roles.length === 0 ||
        ref.roles.some((role) => !placePersonRoles.has(role))
      ) {
        problems.push(`${tag} roles 无效`);
      }
    }
  }
  if (!Array.isArray(detail?.collections) || !Array.isArray(detail?.collectionRecords)) {
    problems.push('地点详情 collections 无效');
  }
  if (
    !Array.isArray(detail?.eraBreakdown) ||
    detail.eraBreakdown.some(
      (item) =>
        !item ||
        typeof item.eraId !== 'string' ||
        !item.eraId.trim() ||
        typeof item.eraName !== 'string' ||
        !item.eraName.trim() ||
        !Number.isInteger(item.eventCount) ||
        item.eventCount < 0,
    )
  ) {
    problems.push('地点详情 eraBreakdown 无效');
  }
  return problems;
}

export function validateWorkIndex(index: WorkIndex): string[] {
  const problems: string[] = [];
  if (!index || index.contractVersion !== CONTRACT_VERSION) {
    problems.push(`作品索引 contractVersion 应为 ${CONTRACT_VERSION}`);
  }
  if (!Array.isArray(index?.works)) {
    problems.push('作品索引 works 不是数组');
    return problems;
  }
  const seenKeys = new Set<string>();
  for (const [idx, work] of index.works.entries()) {
    const tag = `作品[${idx}] ${work?.id ?? '(空)'}`;
    if (!work || typeof work !== 'object') {
      problems.push(`${tag} 不是对象`);
      continue;
    }
    if (typeof work.id !== 'string' || work.id.trim() === '') problems.push(`${tag} 缺少 id`);
    if (typeof work.title !== 'string' || work.title.trim() === '') problems.push(`${tag} 缺少 title`);
    if (typeof work.authorId !== 'string' || work.authorId.trim() === '') problems.push(`${tag} 缺少 authorId`);
    if (typeof work.authorName !== 'string' || work.authorName.trim() === '') problems.push(`${tag} 缺少 authorName`);
    if (work.id && work.authorId) {
      const key = `${work.authorId}\0${work.id}`;
      if (seenKeys.has(key)) problems.push(`${tag} 同一作者作品 id 重复`);
      seenKeys.add(key);
    }
    if (work.kind !== undefined && !workKinds.has(work.kind)) problems.push(`${tag} kind 无效`);
    if (work.year !== undefined && (!Number.isInteger(work.year) || work.year === 0)) {
      problems.push(`${tag} year 无效`);
    }
    if (work.yearAccuracy !== undefined && !detailAccuracies.has(work.yearAccuracy)) {
      problems.push(`${tag} yearAccuracy 无效`);
    }
    if (!Array.isArray(work.collectionIds) || work.collectionIds.some((id) => typeof id !== 'string' || !id.trim())) {
      problems.push(`${tag} collectionIds 无效`);
    }
  }
  return problems;
}

export function validateConceptIndex(index: ConceptIndex): string[] {
  const problems: string[] = [];
  if (!index || index.contractVersion !== CONTRACT_VERSION) {
    problems.push(`制度概念索引 contractVersion 应为 ${CONTRACT_VERSION}`);
  }
  if (!Array.isArray(index?.concepts)) {
    problems.push('制度概念索引 concepts 不是数组');
    return problems;
  }
  const ids = new Set<string>();
  for (const concept of index.concepts) {
    const tag = `制度概念 ${concept?.id ?? '(空)'}`;
    if (!concept || typeof concept !== 'object') {
      problems.push(`${tag} 不是对象`);
      continue;
    }
    if (typeof concept.id !== 'string' || concept.id.trim() === '') problems.push(`${tag} 缺少 id`);
    else if (ids.has(concept.id)) problems.push(`${tag} id 重复`);
    else ids.add(concept.id);
    if (typeof concept.name !== 'string' || concept.name.trim() === '') problems.push(`${tag} 缺少 name`);
    if (!conceptCategories.has(concept.category)) problems.push(`${tag} category 无效`);
    if (typeof concept.summary !== 'string' || concept.summary.trim() === '') problems.push(`${tag} 缺少 summary`);
    if (!Array.isArray(concept.dynasties) || concept.dynasties.length === 0) problems.push(`${tag} dynasties 无效`);
    if (!Number.isInteger(concept.proponentCount) || concept.proponentCount < 0)
      problems.push(`${tag} proponentCount 无效`);
    if (!Number.isInteger(concept.opponentCount) || concept.opponentCount < 0)
      problems.push(`${tag} opponentCount 无效`);
    if (!Number.isInteger(concept.eventCount) || concept.eventCount < 0) problems.push(`${tag} eventCount 无效`);
  }
  return problems;
}

export function validateConceptDetail(detail: ConceptDetail, expectedId?: string): string[] {
  const problems: string[] = [];
  if (!detail || detail.contractVersion !== CONTRACT_VERSION) {
    problems.push(`制度概念详情 contractVersion 应为 ${CONTRACT_VERSION}`);
  }
  if (!detail?.id || (expectedId !== undefined && detail.id !== expectedId)) {
    problems.push('制度概念详情 id 不匹配');
  }
  if (typeof detail?.name !== 'string' || detail.name.trim() === '') problems.push('制度概念详情缺少 name');
  if (!conceptCategories.has(detail?.category)) problems.push('制度概念详情 category 无效');
  if (typeof detail?.summary !== 'string' || detail.summary.trim() === '') problems.push('制度概念详情缺少 summary');
  if (!Array.isArray(detail?.dynasties) || detail.dynasties.length === 0) problems.push('制度概念详情 dynasties 无效');
  if (!Array.isArray(detail?.proponentRecords)) problems.push('制度概念详情 proponentRecords 必须是数组');
  if (!Array.isArray(detail?.opponentRecords)) problems.push('制度概念详情 opponentRecords 必须是数组');
  if (!Array.isArray(detail?.eventRecords)) problems.push('制度概念详情 eventRecords 必须是数组');
  if (!Array.isArray(detail?.collectionRecords)) problems.push('制度概念详情 collectionRecords 必须是数组');
  if (!validRelatedPaths(detail?.relatedPaths)) problems.push('制度概念相关导读无效');
  const proponents = detail?.proponents ?? [];
  const opponents = detail?.opponents ?? [];
  if (Array.isArray(detail?.proponentRecords) && detail.proponentRecords.length !== proponents.length) {
    problems.push('制度概念详情 proponentRecords 与 proponents 数量不一致');
  }
  if (Array.isArray(detail?.opponentRecords) && detail.opponentRecords.length !== opponents.length) {
    problems.push('制度概念详情 opponentRecords 与 opponents 数量不一致');
  }
  for (const [idx, step] of (detail?.evolution ?? []).entries()) {
    const tag = `制度演进[${idx}]`;
    if (!step || typeof step !== 'object' || !step.era?.trim() || !step.label?.trim() || !step.note?.trim()) {
      problems.push(`${tag} 缺少 era、label 或 note`);
    }
    if (step?.year !== undefined && (!Number.isInteger(step.year) || step.year === 0)) {
      problems.push(`${tag} year 无效`);
    }
  }
  problems.push(...sourceProblems(detail?.sources, `制度概念 ${detail?.id}`));
  return problems;
}

function validatePathSummaryItem(item: ReadingPathIndex['paths'][number], tag: string): string[] {
  const problems: string[] = [];
  if (typeof item.title !== 'string' || item.title.trim() === '') problems.push(`${tag} 缺少 title`);
  if (typeof item.question !== 'string' || item.question.trim() === '') problems.push(`${tag} 缺少 question`);
  if (typeof item.summary !== 'string' || item.summary.trim() === '') problems.push(`${tag} 缺少 summary`);
  if (!Number.isInteger(item.readingMinutes) || item.readingMinutes < 1) problems.push(`${tag} readingMinutes 无效`);
  if (!Number.isInteger(item.stepCount) || item.stepCount < 1) problems.push(`${tag} stepCount 无效`);
  if (
    item.tags !== undefined &&
    (!Array.isArray(item.tags) || item.tags.some((value) => typeof value !== 'string' || !value.trim()))
  ) {
    problems.push(`${tag} tags 无效`);
  }
  return problems;
}

export function validatePathIndex(index: ReadingPathIndex): string[] {
  const problems: string[] = [];
  if (!index || index.contractVersion !== CONTRACT_VERSION) {
    problems.push(`导读索引 contractVersion 应为 ${CONTRACT_VERSION}`);
  }
  if (!Array.isArray(index?.paths)) {
    problems.push('导读索引 paths 不是数组');
    return problems;
  }
  const ids = new Set<string>();
  for (const item of index.paths) {
    const tag = `导读 ${item?.id ?? '(空)'}`;
    if (!item || typeof item !== 'object') {
      problems.push(`${tag} 不是对象`);
      continue;
    }
    if (typeof item.id !== 'string' || item.id.trim() === '') problems.push(`${tag} 缺少 id`);
    else if (ids.has(item.id)) problems.push(`${tag} id 重复`);
    else ids.add(item.id);
    problems.push(...validatePathSummaryItem(item, tag));
  }
  return problems;
}

export function validatePathDetail(detail: ReadingPathDetail, expectedId?: string): string[] {
  const problems: string[] = [];
  if (!detail || detail.contractVersion !== CONTRACT_VERSION) {
    problems.push(`导读详情 contractVersion 应为 ${CONTRACT_VERSION}`);
  }
  if (!detail?.id || (expectedId !== undefined && detail.id !== expectedId)) {
    problems.push('导读详情 id 不匹配');
  }
  if (typeof detail?.title !== 'string' || detail.title.trim() === '') problems.push('导读详情缺少 title');
  if (typeof detail?.question !== 'string' || detail.question.trim() === '') problems.push('导读详情缺少 question');
  if (typeof detail?.summary !== 'string' || detail.summary.trim() === '') problems.push('导读详情缺少 summary');
  if (!Number.isInteger(detail?.readingMinutes) || detail.readingMinutes < 1) {
    problems.push('导读详情 readingMinutes 无效');
  }
  if (!Array.isArray(detail?.steps) || detail.steps.length === 0) {
    problems.push('导读详情 steps 不能为空');
  } else {
    const orders = new Set<number>();
    for (const [idx, step] of detail.steps.entries()) {
      const tag = `导读步骤[${idx}]`;
      if (!step || typeof step !== 'object') {
        problems.push(`${tag} 不是对象`);
        continue;
      }
      if (!Number.isInteger(step.order) || step.order < 1) problems.push(`${tag} order 无效`);
      else if (orders.has(step.order)) problems.push(`${tag} order 重复`);
      else orders.add(step.order);
      if (typeof step.title !== 'string' || step.title.trim() === '') problems.push(`${tag} 缺少 title`);
      if (typeof step.summary !== 'string' || step.summary.trim() === '') problems.push(`${tag} 缺少 summary`);
      const target = step.target;
      if (!target || typeof target !== 'object') {
        problems.push(`${tag} 缺少 target`);
      } else {
        if (!readingPathTargetKinds.has(target.kind)) problems.push(`${tag} target.kind 无效`);
        if (typeof target.label !== 'string' || target.label.trim() === '') problems.push(`${tag} target.label 无效`);
        if (['person', 'event', 'place', 'concept', 'collection'].includes(target.kind) && !target.id?.trim()) {
          problems.push(`${tag} target 缺少 id`);
        }
        if (target.kind === 'year' && (!Number.isInteger(target.year) || target.year === 0)) {
          problems.push(`${tag} target.year 无效`);
        }
        if (
          target.kind === 'compare' &&
          (!Array.isArray(target.people) ||
            target.people.length < 2 ||
            target.people.some((id) => typeof id !== 'string' || !id.trim()))
        ) {
          problems.push(`${tag} target.people 无效`);
        }
      }
    }
  }
  problems.push(...sourceProblems(detail?.sources, `导读 ${detail?.id}`));
  return problems;
}

export function validateTopic(topic: Topic, expectedId?: string): string[] {
  const problems: string[] = [];
  if (topic.contractVersion !== CONTRACT_VERSION) {
    problems.push(`contractVersion 应为 ${CONTRACT_VERSION}，实际为 ${String(topic.contractVersion)}`);
  }

  const personIds = new Set(topic.people.map((person) => person.id));
  const laneIds = new Set(topic.lanes.map((lane) => lane.id));
  const typeIds = new Set(topic.relationTypes.map((item) => item.id));
  const eventIds = new Set(topic.events.map((event) => event.id));

  if (personIds.size !== topic.people.length) problems.push('people 存在重复 id');
  if (eventIds.size !== topic.events.length) problems.push('events 存在重复 id');

  if (!topic.meta?.id) problems.push('meta.id 缺失');
  if (expectedId !== undefined && topic.meta?.id !== expectedId) {
    problems.push(`专题 id 为 ${topic.meta.id}，与目录中的 ${expectedId} 不一致`);
  }

  const range = topic.meta?.range;
  if (!Array.isArray(range) || range.length !== 2 || range[0] >= range[1]) {
    problems.push('meta.range 无效');
  }
  const rangeFrom = range?.[0];
  const rangeTo = range?.[1];

  for (const person of topic.people ?? []) {
    problems.push(...activityPointProblems(person.activityPoints, person.id));
    const tag = `人物 ${person.id}`;
    if (!laneIds.has(person.lane)) problems.push(`${tag} 引用了不存在的泳道 ${person.lane}`);
    // Compiled topic data can contain a source-limited person with both years unknown.
    // Pipeline lint keeps this state restricted to independently confirmed source gaps.
    if (person.birth !== undefined && person.death !== undefined && person.birth > person.death) {
      problems.push(`${tag} 生年晚于卒年`);
    }
    if (person.birth === undefined && person.birthAccuracy !== 'unknown') {
      problems.push(`${tag} 缺少生年，birthAccuracy 应为 unknown`);
    }
    if (person.death === undefined && person.deathAccuracy !== 'unknown') {
      problems.push(`${tag} 缺少卒年，deathAccuracy 应为 unknown`);
    }
    if (rangeFrom !== undefined && rangeTo !== undefined) {
      for (const year of [person.birth, person.death]) {
        if (year !== undefined && (year < rangeFrom - 200 || year > rangeTo + 200)) {
          problems.push(`${tag} 的生卒年 ${year} 远超专题范围`);
        }
      }
    }
  }

  for (const rel of topic.relations ?? []) {
    const tag = `关系 ${rel.source}→${rel.target}`;
    if (!personIds.has(rel.source)) problems.push(`${tag} 的 source 人物不存在`);
    if (!personIds.has(rel.target)) problems.push(`${tag} 的 target 人物不存在`);
    if (!typeIds.has(rel.type)) problems.push(`${tag} 的关系类型 ${rel.type} 不存在`);
    if (rel.source === rel.target) problems.push(`${tag} 指向自身`);
    if (typeof rel.note !== 'string' || rel.note.trim() === '') problems.push(`${tag} 缺少 note`);
  }

  for (const event of topic.events ?? []) {
    const tag = `事件 ${event.id}`;
    if (event.kind === 'span' && event.endYear === undefined) {
      problems.push(`${tag} 为时段型但缺少 endYear`);
    }
    if (event.endYear !== undefined && event.endYear < event.year) {
      problems.push(`${tag} 结束年份早于开始年份`);
    }
    for (const pid of event.people ?? []) {
      if (!personIds.has(pid)) problems.push(`${tag} 引用了不存在的人物 ${pid}`);
    }
  }

  for (const view of topic.views ?? []) {
    const tag = `章节 ${view.id}`;
    if (view.from >= view.to) problems.push(`${tag} 的时间窗无效`);
    if (typeof view.brief !== 'string' || view.brief.trim() === '') problems.push(`${tag} 缺少 brief`);
    if (typeof view.focus !== 'string' || view.focus.trim() === '') problems.push(`${tag} 缺少 focus`);
    if (view.focus !== undefined && !personIds.has(view.focus)) {
      problems.push(`${tag} 的 focus 人物不存在`);
    }
    for (const pid of view.people ?? []) {
      if (!personIds.has(pid)) problems.push(`${tag} 引用了不存在的人物 ${pid}`);
    }
    for (const eid of view.events ?? []) {
      if (!eventIds.has(eid)) problems.push(`${tag} 引用了不存在的事件 ${eid}`);
    }
  }

  return problems;
}

function vocabIds(terms: Catalog['regions'] | undefined, label: string, problems: string[]): Set<string> {
  const ids = new Set<string>();
  if (!Array.isArray(terms) || terms.length === 0) {
    problems.push(`${label} 为空`);
    return ids;
  }
  for (const term of terms) {
    if (!term?.id) {
      problems.push(`${label} 存在缺少 id 的词条`);
      continue;
    }
    if (typeof term.name !== 'string' || term.name.trim() === '') problems.push(`${label} ${term.id} 缺少 name`);
    if (ids.has(term.id)) problems.push(`${label} id 重复：${term.id}`);
    ids.add(term.id);
  }
  return ids;
}

export function validateCatalog(catalog: Catalog): string[] {
  const problems: string[] = [];
  if (catalog.contractVersion !== CONTRACT_VERSION) {
    problems.push(`目录 contractVersion 应为 ${CONTRACT_VERSION}，实际为 ${String(catalog.contractVersion)}`);
  }
  if (!Array.isArray(catalog.topics) || catalog.topics.length === 0) {
    problems.push('topics 为空');
    return problems;
  }

  const regionIds = vocabIds(catalog.regions, 'regions', problems);
  const eraIds = vocabIds(catalog.eras, 'eras', problems);
  const themeIds = vocabIds(catalog.themes, 'themes', problems);
  const polityIds = vocabIds(catalog.polities, 'polities', problems);

  if (!Array.isArray(catalog.categories) || catalog.categories.length === 0) {
    problems.push('categories 为空');
  } else {
    const seen = new Set<string>();
    for (const term of catalog.categories) {
      if (!term?.id) {
        problems.push('categories 存在缺少 id 的词条');
        continue;
      }
      if (typeof term.name !== 'string' || term.name.trim() === '') problems.push(`categories ${term.id} 缺少 name`);
      if (typeof term.rank !== 'number') problems.push(`categories ${term.id} 缺少 rank`);
      if (seen.has(term.id)) problems.push(`categories id 重复：${term.id}`);
      seen.add(term.id);
    }
  }

  const lineIds = new Set<string>();
  const lineFiles = new Set<string>();
  if (!Array.isArray(catalog.lines) || catalog.lines.length === 0) {
    problems.push('lines 为空');
  } else {
    for (const line of catalog.lines) {
      if (!line?.id) problems.push('存在缺少 id 的内容线');
      if (!line?.title) problems.push(`内容线 ${line?.id ?? '(空)'} 缺少 title`);
      if (line?.axis !== 'topic' && line?.axis !== 'time') {
        problems.push(`内容线 ${line?.id ?? '(空)'} 的 axis 无效`);
      }
      if (line?.axis === 'time') {
        if (!line.file || !FILE_PATTERN.test(line.file)) {
          problems.push(`内容线 ${line.id ?? '(空)'} 的 file 非法：${String(line.file ?? '(空)')}`);
        }
        if (!Array.isArray(line.range) || line.range.length !== 2 || line.range[0] >= line.range[1]) {
          problems.push(`内容线 ${line.id ?? '(空)'} 的 range 无效`);
        }
      }
      if (line?.id) {
        if (lineIds.has(line.id)) problems.push(`内容线 id 重复：${line.id}`);
        lineIds.add(line.id);
      }
      if (line?.file) {
        if (lineFiles.has(line.file)) problems.push(`内容线 file 重复：${line.file}`);
        lineFiles.add(line.file);
      }
    }
  }

  if (polityIds.size > 0 && Array.isArray(catalog.polities)) {
    for (const term of catalog.polities) {
      if (!term?.id) continue;
      if (term.name.trim() === '') problems.push(`polities ${term.id} 缺少 name`);
    }
  }

  const ids = new Set<string>();
  const files = new Set<string>();
  for (const item of catalog.topics) {
    if (!item.id) problems.push('存在缺少 id 的专题');
    if (!item.title) problems.push(`专题 ${item.id} 缺少 title`);
    if (!item.file) problems.push(`专题 ${item.id} 缺少 file`);
    else if (!FILE_PATTERN.test(item.file)) {
      problems.push(`专题 ${item.id} 的 file 非法：${item.file}`);
    }
    if (!item.region) problems.push(`专题 ${item.id} 缺少 region`);
    else if (regionIds.size > 0 && !regionIds.has(item.region)) {
      problems.push(`专题 ${item.id} 的 region ${item.region} 不在目录词表中`);
    }
    if (!Array.isArray(item.eras) || item.eras.length === 0) {
      problems.push(`专题 ${item.id} 缺少 eras`);
    } else {
      for (const era of item.eras) {
        if (eraIds.size > 0 && !eraIds.has(era)) {
          problems.push(`专题 ${item.id} 的 era ${era} 不在目录词表中`);
        }
      }
    }
    if (!Array.isArray(item.themes) || item.themes.length === 0) {
      problems.push(`专题 ${item.id} 缺少 themes`);
    } else {
      for (const theme of item.themes) {
        if (themeIds.size > 0 && !themeIds.has(theme)) {
          problems.push(`专题 ${item.id} 的 theme ${theme} 不在目录词表中`);
        }
      }
    }
    if (item.id) {
      if (ids.has(item.id)) problems.push(`专题 id 重复：${item.id}`);
      ids.add(item.id);
    }
    if (item.file) {
      if (files.has(item.file)) problems.push(`专题 file 重复：${item.file}`);
      files.add(item.file);
    }
  }

  if (catalog.dynasties !== undefined) {
    if (!Array.isArray(catalog.dynasties)) {
      problems.push('dynasties 不是数组');
    } else {
      const seenDynasties = new Set<string>();
      for (const dynasty of catalog.dynasties) {
        const tag = `朝代 ${dynasty?.id ?? '(空)'}`;
        if (!dynasty || typeof dynasty !== 'object') {
          problems.push(`${tag} 不是对象`);
          continue;
        }
        if (typeof dynasty.id !== 'string' || dynasty.id.length === 0) problems.push(`${tag} 缺少 id`);
        else if (seenDynasties.has(dynasty.id)) problems.push(`${tag} id 重复`);
        else seenDynasties.add(dynasty.id);
        if (typeof dynasty.name !== 'string' || dynasty.name.trim() === '') problems.push(`${tag} 缺少 name`);
        if (!Number.isInteger(dynasty.from) || !Number.isInteger(dynasty.to) || dynasty.from >= dynasty.to)
          problems.push(`${tag} 年份区间无效`);
      }
    }
  }

  const homeEvents = catalog.homeEvents;
  if (homeEvents !== undefined) {
    if (!Array.isArray(homeEvents) || homeEvents.length > 3) {
      problems.push('homeEvents 应为最多 3 条的事件数组');
    } else {
      const seenHomeIds = new Set<string>();
      for (const event of homeEvents) {
        const tag = `homeEvents ${event?.id ?? '(空)'}`;
        if (typeof event?.id !== 'string' || event.id.length === 0) problems.push(`${tag} 缺少 id`);
        else if (seenHomeIds.has(event.id)) problems.push(`${tag} id 重复`);
        else seenHomeIds.add(event.id);
        if (typeof event?.name !== 'string' || event.name.trim() === '') problems.push(`${tag} 缺少 name`);
        if (typeof event?.display !== 'string' || event.display.trim() === '') problems.push(`${tag} 缺少 display`);
        if (event?.kind !== 'point' && event?.kind !== 'span') problems.push(`${tag} kind 无效`);
        if (!Number.isInteger(event?.year) || event.year === 0) problems.push(`${tag} year 无效（不能是公元 0 年）`);
        if (!eventTypes.has(event?.type)) problems.push(`${tag} type 无效`);
        if (!eventAccuracies.has(event?.yearAccuracy)) problems.push(`${tag} yearAccuracy 无效`);
        if (![1, 2, 3].includes(event?.importance)) problems.push(`${tag} importance 无效`);
        if (
          event?.endYear !== undefined &&
          (!Number.isInteger(event.endYear) || event.endYear === 0 || event.endYear < event.year)
        ) {
          problems.push(`${tag} endYear 无效`);
        }
      }
    }
  }

  const homePaths = catalog.homePaths;
  if (homePaths !== undefined) {
    if (!Array.isArray(homePaths) || homePaths.length > HOME_PATHS_MAX) {
      problems.push(`homePaths 应为最多 ${HOME_PATHS_MAX} 条的导读数组`);
    } else {
      const seenPathIds = new Set<string>();
      for (const item of homePaths) {
        const tag = `homePaths ${item?.id ?? '(空)'}`;
        if (!item || typeof item !== 'object') {
          problems.push(`${tag} 不是对象`);
          continue;
        }
        if (typeof item.id !== 'string' || item.id.trim() === '') problems.push(`${tag} 缺少 id`);
        else if (seenPathIds.has(item.id)) problems.push(`${tag} id 重复`);
        else seenPathIds.add(item.id);
        problems.push(...validatePathSummaryItem(item, tag));
      }
    }
  }

  const comparePresets = catalog.comparePresets;
  if (comparePresets !== undefined) {
    if (!Array.isArray(comparePresets)) {
      problems.push('comparePresets 不是数组');
    } else {
      const seenPresetIds = new Set<string>();
      for (const preset of comparePresets) {
        const tag = `comparePresets ${preset?.id ?? '(空)'}`;
        if (typeof preset?.id !== 'string' || preset.id.trim() === '') problems.push(`${tag} 缺少 id`);
        else if (seenPresetIds.has(preset.id)) problems.push(`${tag} id 重复`);
        else seenPresetIds.add(preset.id);
        if (typeof preset?.title !== 'string' || preset.title.trim() === '') problems.push(`${tag} 缺少 title`);
        if (typeof preset?.subtitle !== 'string' || preset.subtitle.trim() === '') {
          problems.push(`${tag} 缺少 subtitle`);
        }
        if (
          !Array.isArray(preset?.people) ||
          preset.people.length < COMPARE_PRESET_PEOPLE_MIN ||
          preset.people.length > COMPARE_PRESET_PEOPLE_MAX
        ) {
          problems.push(`${tag} 应为 ${COMPARE_PRESET_PEOPLE_MIN}–${COMPARE_PRESET_PEOPLE_MAX} 个人物的数组`);
        } else {
          const seenPeople = new Set<string>();
          for (const id of preset.people) {
            if (typeof id !== 'string' || id.trim() === '') problems.push(`${tag} 的人物编号无效`);
            else if (seenPeople.has(id)) problems.push(`${tag} 人物重复：${id}`);
            else seenPeople.add(id);
          }
        }
      }
    }
  }

  const yearSlices = catalog.yearSlices;
  if (yearSlices !== undefined) {
    if (!Array.isArray(yearSlices)) {
      problems.push('yearSlices 不是数组');
    } else {
      const seenYears = new Set<number>();
      for (const slice of yearSlices) {
        const tag = `yearSlices ${slice?.year ?? '(空)'}`;
        if (!Number.isInteger(slice?.year) || slice.year === 0) problems.push(`${tag} year 无效（不能是公元 0 年）`);
        else if (seenYears.has(slice.year)) problems.push(`${tag} 年份重复`);
        else seenYears.add(slice.year);
        if (typeof slice?.title !== 'string' || slice.title.trim() === '') problems.push(`${tag} 缺少 title`);
        if (typeof slice?.note !== 'string' || slice.note.trim() === '') problems.push(`${tag} 缺少 note`);
      }
    }
  }
  return problems;
}

export function filterTopics(
  catalog: Catalog,
  filters: { region: string | null; era: string | null; theme: string | null },
): Catalog['topics'] {
  return catalog.topics.filter((item) => {
    if (filters.region && item.region !== filters.region) return false;
    if (filters.era && !item.eras.includes(filters.era)) return false;
    if (filters.theme && !item.themes.includes(filters.theme)) return false;
    return true;
  });
}

export function filtersActive(filters: { region: string | null; era: string | null; theme: string | null }): boolean {
  return filters.region !== null || filters.era !== null || filters.theme !== null;
}
