import { rosterSearchBar } from './person-roster';
import { pageBanner } from './banner';
import {
  accuracyLine,
  linkedProse,
  accuracyNote,
  credibilityBadge,
  entityLink,
  eventDates,
  eventType,
  expandableSources,
  lifeDates,
  sourceList,
  studyBookmarkButton,
} from './components';
import { collectionCategoryName, loadCollection, loadCollectionPeople, polityName, type SiteLibrary } from './data';
import {
  graphEdgeEndpoints,
  NETWORK_RADIUS,
  provisionalNetworkContainer,
  RELATION_COLORS,
  SPARSE_RELATIONS,
} from './person-relation-graph';
import {
  collectionGraphFrame,
  type CollectionGraphNode,
  layoutCollectionGraph,
  relationOffsets,
} from './collection-relation-graph';
import { escapeHtml } from './escape';
import { formatYear } from './format';
import type { CollectionShareCardPayload, ComparisonShareCardPayload } from './share-cards';
import {
  FAMILY_COLLECTION_TAG,
  type CollectionDetail,
  type CollectionPerson,
  type CollectionRouteStep,
  type CollectionView,
  type DynastyTerm,
  type Person,
  type PersonWork,
  type WorkKind,
} from '../types';
import {
  availableCollectionViews,
  COLLECTION_VIEW_NAMES,
  COLLECTION_LIST_TYPE_NAMES,
  collectionRelatedPeople,
  collectionUrl,
  collectionTimelineUrl,
  collectionTimelineBounds,
  featuredCollectionMembers,
  orderedCollectionMembers,
  orderedRouteSteps,
  RELATION_TYPE_NAMES,
  resolveCollectionView,
  timelineMembers,
  type CollectionMemberRecord,
  type CollectionViewState,
  type CollectionWorksResult,
} from './collection-views';

export const WORK_KIND_NAMES: Record<WorkKind, string> = {
  poetry: '诗歌',
  prose: '文章',
  calligraphy: '书法',
  painting: '绘画',
  music: '音乐',
  drama: '戏曲',
  book: '著述',
  other: '其他',
};

function personName(collection: CollectionDetail, id: string): Person | undefined {
  return (
    collection.people.find((person) => person.id === id) ??
    collection.relatedPeopleRecords?.find((person) => person.id === id)
  );
}

function personLink(collection: CollectionDetail, id: string, className = ''): string {
  const person = personName(collection, id);
  return entityLink('person', id, person?.display || person?.name || id, className);
}

function collectionLifeDates(person: Person): string {
  return person.birth === undefined && person.death === undefined ? '生卒年不详' : lifeDates(person);
}

type YearEnd = 'birth' | 'death';

const YEAR_END_LABEL: Record<YearEnd, string> = { birth: '生年', death: '卒年' };

/** 生卒精度并作一行：档位直接可见，注记收进同一个展开项，不再每个成员占两行。 */
function memberYearNote(person: CollectionPerson): string {
  return accuracyLine(
    (['birth', 'death'] as const).map((field) => ({
      label: YEAR_END_LABEL[field],
      accuracy: field === 'birth' ? person.birthAccuracy : person.deathAccuracy,
      note: field === 'birth' ? person.birthNote : person.deathNote,
    })),
    'lt-member-year-note',
  );
}

function memberList(collection: CollectionDetail, members: CollectionMemberRecord[], searchable = false): string {
  return `<ol class="lt-collection-member-list">${members
    .map(({ person, order, role, featured }) => {
      const roster = searchable
        ? ` data-roster-name="${escapeHtml(person.name)}" data-roster-aliases="${escapeHtml(JSON.stringify(person.aliases ?? []))}"`
        : '';
      return `<li id="collection-member-${encodeURIComponent(person.id)}" data-member-id="${escapeHtml(person.id)}"${roster}><span class="lt-data">${String(order).padStart(2, '0')}</span><div class="lt-member-identity"><div class="lt-member-heading">${personLink(collection, person.id)}${featured ? '<span class="lt-member-mark">代表</span>' : ''}</div><span class="lt-data">${collectionLifeDates(person)}</span>${memberYearNote(person)}${searchable ? '<p class="lt-roster-match" hidden></p>' : ''}</div><div class="lt-member-notes">${role ? `<p>${linkedProse(collection, `member:${person.id}`, role)}</p>` : ''}${person.title ? `<p class="lt-section-note">${escapeHtml(person.title)}</p>` : ''}</div></li>`;
    })
    .join('')}</ol>`;
}

function memberRoster(collection: CollectionDetail, members: CollectionMemberRecord[], searchable: boolean): string {
  const groups = collection.memberGroups ?? [];
  if (!groups.length) return memberList(collection, members, searchable);

  // 按编辑顺序逐段渲染：组名出现在该组首位成员处，未分组成员留在原位，序号不会前后倒置。
  let named = false;
  let html = '';
  let run: CollectionMemberRecord[] = [];
  const flush = () => {
    if (!run.length) return;
    const group = groups.find((item) => item.id === run[0].groupId);
    const list = memberList(collection, run, searchable);
    if (group) {
      named = true;
      html += `<section class="lt-member-group" data-roster-group aria-label="${escapeHtml(group.name)}">
      <h3>${escapeHtml(group.name)}</h3><p class="lt-section-note">${escapeHtml(group.basis)}</p>${expandableSources(group.sources)}
      ${list}</section>`;
    } else if (named) {
      html += `<section class="lt-member-group" data-roster-group aria-label="其他成员"><h3>其他成员</h3>${list}</section>`;
    } else html += list;
    run = [];
  };
  for (const member of members) {
    if (run.length && member.groupId !== run[0].groupId) flush();
    run.push(member);
  }
  flush();
  return html;
}

function listBasis(collection: CollectionDetail): string {
  if (!collection.listType && !collection.listBasis) return '';
  return `<div class="lt-collection-basis">${collection.listType ? `<span class="lt-list-type">${escapeHtml(COLLECTION_LIST_TYPE_NAMES[collection.listType])}</span>` : ''}${collection.listBasis ? `<span>${linkedProse(collection, 'listBasis', collection.listBasis)}</span>` : ''}</div>`;
}

function relatedPeopleSection(collection: CollectionDetail): string {
  const related = collectionRelatedPeople(collection);
  if (!related.length) return '';
  return `<section class="lt-section lt-detail-card lt-related-people" aria-labelledby="collection-related-people"><h2 id="collection-related-people">关联人物（不计入正式名单）</h2><ul>${related
    .map(
      ({ person, role }) =>
        `<li id="collection-member-${encodeURIComponent(person.id)}"><div class="lt-member-identity"><div class="lt-member-heading">${personLink(collection, person.id)}</div><span class="lt-data">${escapeHtml(collectionLifeDates(person))}</span>${memberYearNote(person)}</div><p>${linkedProse(collection, `member:${person.id}`, role)}</p></li>`,
    )
    .join('')}</ul></section>`;
}

function buildComparisonSharePayload(
  collection: CollectionDetail,
  item: NonNullable<CollectionDetail['comparisons']>[number],
): ComparisonShareCardPayload {
  const alternateLabel = item.alternateLabel?.trim() || (item.kind === 'variant' ? '异说并存' : '演义与传说');
  const rawSources = item.sources?.length ? item.sources : collection.sources;
  const sources = [...new Set(rawSources.map((s) => (s.part ? `${s.work}·${s.part}` : s.work)))].slice(0, 6);
  return {
    kind: 'comparison',
    collectionTitle: collection.name,
    topic: item.topic,
    historyText: item.history,
    alternateLabel,
    alternateText: item.alternate,
    sources,
    urlPath: `/collections/${encodeURIComponent(collection.id)}`,
  };
}

function comparisonsSection(collection: CollectionDetail): string {
  if (!collection.comparisons?.length) return '';
  return `<section class="lt-section lt-detail-card" aria-labelledby="collection-comparisons"><h2 id="collection-comparisons">正史与异说对照</h2>${collection.comparisons
    .map((item, i) => {
      const payload = buildComparisonSharePayload(collection, item);
      return `<article class="lt-collection-comparison"><div class="lt-study-comparison-head"><h3>${escapeHtml(item.topic)}</h3><button type="button" class="lt-button lt-button-secondary lt-study-comparison-share-btn" data-share-card="comparison" data-share-payload="${escapeHtml(JSON.stringify(payload))}">生成对照卡</button></div><dl><div><dt>${credibilityBadge('exact')}</dt><dd>${linkedProse(collection, `history:${i}`, item.history)}</dd></div><div><dt>${credibilityBadge(item.kind === 'variant' ? 'disputed' : 'folklore', item.alternateLabel)}</dt><dd>${linkedProse(collection, `alternate:${i}`, item.alternate)}</dd></div></dl>${item.sources ? expandableSources(item.sources) : ''}</article>`;
    })
    .join('')}</section>`;
}

/** 概览右栏：相关纪事与完整年表入口；两者都没有时不渲染。 */
function collectionEventSummary(collection: CollectionDetail): string {
  const events = collection.eventRecords
    .slice()
    .sort((left, right) => left.year - right.year || left.id.localeCompare(right.id));
  const timelineUrl = collectionTimelineUrl(collection);
  if (!events.length && !timelineUrl) return '';
  return `<section class="lt-section" aria-labelledby="collection-related-events"><div class="lt-section-heading"><h2 id="collection-related-events">${events.length ? '相关纪事' : '人物年表'}</h2>${timelineUrl ? `<a href="${timelineUrl}" data-timeline-link>在年表中查看 →</a>` : ''}</div>${events.length ? `<ol class="lt-collection-related-event-list">${events.map((event) => `<li>${entityLink('event', event.id, event.display || event.name)}<span class="lt-data">${eventDates(event)}</span></li>`).join('')}</ol>` : '<p class="lt-section-note">尚未收录相关纪事。</p>'}</section>`;
}

/** 相关时期的名称；目录、朝代表、政体名依次兜底，详情页不比列表行少信息。 */
function collectionPeriods(collection: CollectionDetail, library: SiteLibrary): Array<{ id: string; name: string }> {
  return (collection.dynasties ?? []).map((id) => ({
    id,
    name:
      library.catalog?.dynasties?.find((item) => item.id === id)?.name ??
      library.eras.find((item) => item.id === id)?.name ??
      polityName(library, id),
  }));
}

function buildCollectionSharePayload(collection: CollectionDetail, library: SiteLibrary): CollectionShareCardPayload {
  const category = collectionCategoryName(library, collection.category);
  const listTypeLabel = collection.listType ? COLLECTION_LIST_TYPE_NAMES[collection.listType] : category;
  const periodLabel = collection.dynasties?.length
    ? collection.dynasties
        .map(
          (id) =>
            library.catalog?.dynasties?.find((item) => item.id === id)?.name ??
            library.eras.find((item) => item.id === id)?.name ??
            polityName(library, id),
        )
        .join(' · ')
    : collection.tags?.slice(0, 2).join(' · ');
  const bounds = collectionTimelineBounds(collection);
  const stats: CollectionShareCardPayload['stats'] = [
    { label: '正式成员', value: `${collection.members.length} 位` },
    ...(bounds
      ? [
          {
            label: '生卒跨度',
            value: `${formatYear(bounds.from, 'exact', false)}—${formatYear(bounds.to, 'exact', false)}`,
          },
        ]
      : []),
    { label: '相关纪事', value: `${collection.eventRecords.length} 条` },
    { label: '显式关系', value: `${collection.resolvedRelations.length} 条` },
  ].slice(0, 4);

  const featured = featuredCollectionMembers(collection);
  const memberSource = featured.length > 0 ? featured : orderedCollectionMembers(collection);
  const members = memberSource.slice(0, 6).map(({ person, role }) => ({
    name: person.display || person.name,
    lifeText: collectionLifeDates(person),
    role: role || person.title || undefined,
  }));

  const related = collectionRelatedPeople(collection);
  const relatedParts: string[] = [];
  if (related.length > 0) {
    relatedParts.push(`关联人物：${related.map((r) => r.person.display || r.person.name).join('、')}`);
  }
  if (collection.listBasis) {
    relatedParts.push(collection.listBasis);
  }
  const sources = [...new Set(collection.sources.map((s) => (s.part ? `${s.work}·${s.part}` : s.work)))].slice(0, 6);

  return {
    kind: 'collection',
    title: collection.name,
    listTypeLabel,
    periodLabel: periodLabel || undefined,
    summary: collection.summary,
    stats,
    members,
    relatedSummary: relatedParts.join(' · ') || undefined,
    sources,
    urlPath: `/collections/${encodeURIComponent(collection.id)}`,
  };
}

function collectionHero(collection: CollectionDetail, library: SiteLibrary): string {
  const category = collectionCategoryName(library, collection.category);
  const sharePayload = buildCollectionSharePayload(collection, library);
  const bookmarkBtn = studyBookmarkButton({
    kind: 'collection',
    id: collection.id,
    title: collection.name,
    href: `/collections/${encodeURIComponent(collection.id)}`,
    subtitle: `${category} · ${collection.members.length} 位成员`,
  });
  const shareBtn = `<button type="button" class="lt-button lt-button-secondary" data-share-card="collection" data-share-payload="${escapeHtml(JSON.stringify(sharePayload))}">生成群像图谱卡</button>`;
  // 时期与列表行同一口径：三个以内全列并可回到同期的群像，更多时只列前两个。
  const periods = collectionPeriods(collection, library);
  const periodText =
    periods.length > 3
      ? `${periods
          .slice(0, 2)
          .map((item) => item.name)
          .join('、')}等 ${periods.length} 个时期`
      : periods
          .map(
            (item) =>
              `<a href="/collections?dynasty=${encodeURIComponent(item.id)}" data-site-link>${escapeHtml(item.name)}</a>`,
          )
          .join('、');
  const tags = (collection.tags ?? [])
    .map((tag) =>
      tag === FAMILY_COLLECTION_TAG
        ? `<a href="/collections?tag=family" data-site-link>${escapeHtml(tag)}</a>`
        : escapeHtml(tag),
    )
    .join('、');
  const meta = [`${collection.members.length} 位成员`, periodText, tags]
    .filter(Boolean)
    .join('<span class="lt-meta-sep" aria-hidden="true">·</span>');
  return pageBanner({
    image: 'collections',
    // 封面压在装饰横幅的右半幅；窄屏由样式隐藏，加载失败由页面移除，两处都露出下面的通用横幅。
    overlay: collection.cover
      ? `<img class="lt-collection-detail-cover" src="${escapeHtml(collection.cover.src)}" alt="${escapeHtml(collection.cover.alt)}" data-collection-cover decoding="async" />`
      : undefined,
    title: collection.name,
    subtitle: collection.summary,
    subtitleLinks: collection.proseLinks?.summary,
    breadcrumb: `<div class="lt-detail-breadcrumb"><a class="lt-detail-return" href="/collections" data-return-fallback="/collections">← 返回群像</a><nav aria-label="面包屑"><ol><li><a href="/collections" data-site-link>群像</a></li><li><a href="/collections?category=${encodeURIComponent(collection.category)}" data-site-link>${escapeHtml(category)}</a></li><li aria-current="page">${escapeHtml(collection.name)}</li></ol></nav></div>`,
    body: `<p class="lt-collection-meta">${meta}</p>`,
    actions: `${bookmarkBtn}${shareBtn}`,
  });
}

function pathSteps(collection: CollectionDetail, state: CollectionViewState): string {
  return `<ol class="lt-collection-path">${(collection.path ?? [])
    .map((step, index) => {
      const tab =
        step.view && availableCollectionViews(collection).includes(step.view) ? step.view : collection.defaultView;
      const target = step.person ?? step.event;
      return `<li><span class="lt-path-order" aria-hidden="true">${index + 1}</span><div><h3>${escapeHtml(step.label)}</h3>${step.person ? `<p>${personLink(collection, step.person)}</p>` : ''}${step.event ? `<p>${entityLink('event', step.event, collection.eventRecords.find((event) => event.id === step.event)?.display || step.event)}</p>` : ''}${target ? `<a class="lt-path-view" href="${collectionUrl(collection, { ...state, tab, member: tab === 'relations' ? target : undefined })}#${tab === 'relations' ? 'collection-view' : `collection-member-${encodeURIComponent(target)}`}" data-site-link>${tab === 'relations' ? `在人物关系中查看${escapeHtml(personName(collection, target)?.display ?? target)} →` : `在${COLLECTION_VIEW_NAMES[tab]}中查看 →`}</a>` : `<a class="lt-path-view" href="${collectionUrl(collection, { ...state, tab })}#collection-view" data-site-link>查看${COLLECTION_VIEW_NAMES[tab]} →</a>`}</div></li>`;
    })
    .join('')}</ol>`;
}

function overview(collection: CollectionDetail, state: CollectionViewState): string {
  const members = orderedCollectionMembers(collection);
  // 标了 featured 的只列代表；没标的直接列前八位，不必再进页签才见得到主要成员。
  const flagged = members.filter((member) => member.featured);
  const picks = (flagged.length ? flagged : members).slice(0, 8);
  const path = collection.path?.length
    ? `<section class="lt-section lt-detail-card" aria-labelledby="collection-path"><h2 id="collection-path">探索路径</h2>${pathSteps(collection, state)}</section>`
    : '';
  const events = collectionEventSummary(collection);
  return `<div class="lt-collection-overview"><div class="lt-collection-lead${path || events ? ' lt-collection-lead-split' : ''}"><section class="lt-section" aria-labelledby="collection-introduction"><h2 id="collection-introduction" class="sr-only">系列简介</h2><p class="lt-prose">${linkedProse(collection, collection.body === undefined ? 'summary' : 'body', collection.body ?? collection.summary)}</p></section><div class="lt-collection-aside">${path}${events}</div></div><section class="lt-section" aria-labelledby="collection-featured"><div class="lt-section-heading"><h2 id="collection-featured">${flagged.length ? '代表人物' : '人物'}</h2>${picks.length < members.length ? `<a href="${collectionUrl(collection, { tab: 'members' })}" data-site-link>查看全部 ${members.length} 位人物 →</a>` : ''}</div>${memberList(collection, picks)}</section>${relatedPeopleSection(collection)}${comparisonsSection(collection)}<section class="lt-section lt-detail-card" aria-labelledby="collection-sources"><h2 id="collection-sources">${collection.listType || collection.listBasis ? '选录与出处' : '出处'}</h2>${listBasis(collection)}${sourceList(collection.sources)}</section></div>`;
}

/** 取整十或整百的刻度并落在生卒范围内，不出 226、294 这类四等分出来的年份。 */
function timelineTicks(from: number, to: number): number[] {
  if (!(to > from)) return [from];
  const target = (to - from) / 6;
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const step = [10, 20, 25, 50, 100]
    .map((multiplier) => (multiplier * magnitude) / 10)
    .find((candidate) => Number.isInteger(candidate) && candidate >= target)!;
  const ticks: number[] = [];
  for (let year = Math.ceil(from / step) * step; year <= to; year += step) if (year !== 0) ticks.push(year);
  return ticks.length >= 2 ? ticks : [from, to];
}

function timelineChart(collection: CollectionDetail, members: CollectionMemberRecord[], library: SiteLibrary): string {
  const bounds = collectionTimelineBounds(collection);
  if (!bounds) return '<p class="lt-empty">成员缺少可定位的年份。</p>';
  const position = (year: number) => ((year - bounds.from) / (bounds.to - bounds.from || 1)) * 100;
  // 朝代底带和本系列纪事只画在生卒范围以内，生命线才和它们对得上；
  // 范围外的纪事不设图钉也不进图例，仍在「相关纪事」里列出。
  // 朝代索引是可选数据、可能晚一步才到，年份区间优先取随目录一起到的朝代表。
  const eras = (collection.dynasties ?? [])
    .map((id) => library.catalog?.dynasties?.find((era) => era.id === id) ?? library.eras.find((era) => era.id === id))
    .filter((era): era is DynastyTerm => Boolean(era))
    .map((era) => ({ name: era.name, from: Math.max(era.from, bounds.from), to: Math.min(era.to, bounds.to) }))
    .filter((era) => era.to > era.from);
  const marks = collection.eventRecords
    .filter((event) => event.year !== undefined && event.year >= bounds.from && event.year <= bounds.to)
    .slice()
    .sort((left, right) => left.year! - right.year!);
  return `<figure class="lt-member-timeline" aria-labelledby="member-timeline-caption"><figcaption id="member-timeline-caption">生卒年跨 ${formatYear(bounds.from, 'exact', false)}—${formatYear(bounds.to, 'exact', false)} 年；虚线框为约略，点线框为异说。</figcaption><div class="lt-timeline-chart${marks.length ? ' lt-timeline-chart-with-events' : ''}" aria-hidden="true"><div class="lt-timeline-eras">${eras.map((era) => `<span style="left:${position(era.from)}%;width:${position(era.to) - position(era.from)}%">${escapeHtml(era.name)}</span>`).join('')}</div><div class="lt-timeline-axis">${timelineTicks(
    bounds.from,
    bounds.to,
  )
    .map((year) => `<span style="left:${position(year)}%">${formatYear(year, 'exact', false)}</span>`)
    .join('')}</div><ol>${members
    .map(({ person }) => {
      const start = person.birth ?? person.death!;
      const end = person.death ?? person.birth!;
      const left = position(start);
      const width = Math.max(position(end) - left, 0.35);
      const accuracy = [person.birthAccuracy, person.deathAccuracy].includes('disputed')
        ? 'disputed'
        : [person.birthAccuracy, person.deathAccuracy].includes('approx')
          ? 'approx'
          : 'exact';
      return `<li><span class="lt-timeline-name">${escapeHtml(person.display || person.name)}</span><div class="lt-timeline-track"><span class="lt-timeline-life" data-accuracy="${accuracy}" style="left:${left}%;width:${width}%"></span></div></li>`;
    })
    .join(
      '',
    )}</ol><div class="lt-timeline-events">${marks.map((event, index) => `<span style="left:${position(event.year!)}%"><b class="lt-timeline-pin">${index + 1}</b></span>`).join('')}</div></div>${marks.length ? `<ul class="lt-timeline-legend">${marks.map((event, index) => `<li><b class="lt-timeline-pin">${index + 1}</b>${entityLink('event', event.id, event.display || event.name)}<span class="lt-data">${eventDates(event)}</span></li>`).join('')}</ul>` : ''}<ol class="lt-collection-chronology">${members
    .map(
      ({ person }) =>
        `<li id="collection-member-${encodeURIComponent(person.id)}" data-member-id="${escapeHtml(person.id)}"><div>${personLink(collection, person.id)}<span class="lt-data">${collectionLifeDates(person)}</span></div>${memberYearNote(person)}</li>`,
    )
    .join('')}</ol></figure>`;
}

function timeline(collection: CollectionDetail, library: SiteLibrary): string {
  const timelineUrl = collectionTimelineUrl(collection);
  const members = timelineMembers(collection);
  return `<section class="lt-section" aria-labelledby="collection-timeline"><h2 id="collection-timeline" class="sr-only">人物年表</h2>${timelineUrl ? `<p class="lt-tab-actions"><a href="${timelineUrl}" data-timeline-link>在完整年表中查看 →</a></p>` : ''}${timelineChart(collection, members.dated, library)}${members.undated.length ? `<section class="lt-undated-members" data-reading-links><h3>年份待考</h3>${memberList(collection, members.undated)}</section>` : ''}</section>`;
}

/** 点线后在图下读的注记：两个人名与类型打头，年份、注记、出处专题接在后面。 */
function relationReading(
  relation: CollectionDetail['resolvedRelations'][number],
  library: SiteLibrary,
  nameOf: (id: string) => string,
): string {
  const topics = relation.topicIds.map((id) => library.catalog?.topics.find((topic) => topic.id === id)?.title ?? id);
  const title = `${nameOf(relation.source)}${relation.directed ? ' → ' : ' 与 '}${nameOf(relation.target)} · ${RELATION_TYPE_NAMES[relation.type] ?? relation.type}`;
  return `<strong>${escapeHtml(title)}</strong>${relation.since !== undefined ? `<span class="lt-data">${formatYear(relation.since)}</span>` : ''}${relation.notes.length ? `<span>${relation.notes.map(escapeHtml).join('；')}</span>` : ''}${topics.length ? `<small>来源专题：${topics.map(escapeHtml).join('、')}</small>` : ''}`;
}

function relationList(collection: CollectionDetail, state: CollectionViewState, library: SiteLibrary): string {
  const relations = state.member
    ? collection.resolvedRelations.filter(
        (relation) => relation.source === state.member || relation.target === state.member,
      )
    : collection.resolvedRelations;
  if (!relations.length) {
    const related = collection.relatedPeople?.some((item) => item.id === state.member);
    return `<div class="lt-empty-results"><h3>该${related ? '关联人物' : '成员'}没有系列内直接关系</h3><button class="lt-button" type="button" data-collection-member-filter="" data-collection-url="${collectionUrl(collection, { ...state, member: undefined })}">查看全部关系</button></div>`;
  }
  // 两个人名在行首已连着读，不再复述「甲 → 乙」；注记的出处专题合并成表尾一行。
  const topics = [
    ...new Set(
      relations.flatMap((relation) =>
        relation.topicIds.map((id) => library.catalog?.topics.find((topic) => topic.id === id)?.title ?? id),
      ),
    ),
  ];
  return `<ul class="lt-relation-list lt-collection-relation-list">${relations
    .map((relation) => {
      const located = (id: string) => (state.member === id ? 'is-located' : '');
      const notes = [
        ...relation.notes.map(escapeHtml),
        ...(relation.since !== undefined ? [formatYear(relation.since)] : []),
      ];
      return `<li data-relation-source="${escapeHtml(relation.source)}" data-relation-target="${escapeHtml(relation.target)}"><div class="lt-relation-endpoints">${personLink(collection, relation.source, located(relation.source))}${relation.directed ? '<span aria-label="指向">→</span>' : '<span>与</span>'}${personLink(collection, relation.target, located(relation.target))}</div><p><strong>${RELATION_TYPE_NAMES[relation.type] ?? escapeHtml(relation.type)}</strong>${notes.length ? `<span>${notes.join('，')}</span>` : ''}</p></li>`;
    })
    .join(
      '',
    )}</ul>${topics.length ? `<p class="lt-section-note">注记出处专题：${topics.map(escapeHtml).join('、')}</p>` : ''}`;
}

/** 关系图与列传页是同一种画法：圆点加姓名，连线按关系类型着色；选中的成员站在中央。 */
function relationGraph(collection: CollectionDetail, state: CollectionViewState, library: SiteLibrary): string {
  const nodes: CollectionGraphNode[] = [
    ...orderedCollectionMembers(collection),
    ...collectionRelatedPeople(collection),
  ].map(({ id, person }) => ({ id, display: person.display || person.name, isCenter: state.member === id }));
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const relations = collection.resolvedRelations.filter(
    (relation) => nodeById.has(relation.source) && nodeById.has(relation.target),
  );
  const nameOf = (id: string) => nodeById.get(id)!.display;
  const radiusOf = (id: string) => (nodeById.get(id)!.isCenter ? NETWORK_RADIUS.center : NETWORK_RADIUS.other);
  const offsets = relationOffsets(relations, radiusOf);
  const frame = collectionGraphFrame(nodes.length, provisionalNetworkContainer());
  const points = layoutCollectionGraph(nodes, relations, frame.width, frame.height);
  const spot = new Map(nodes.map((node, index) => [node.id, points[index]]));
  const geometry = (id: string) => ({ ...spot.get(id)!, radius: radiusOf(id) });

  const types = new Map<string, number>();
  const nodeTypes = new Map<string, Set<string>>();
  const adjacent = new Set<string>();
  for (const relation of relations) {
    types.set(relation.type, (types.get(relation.type) ?? 0) + 1);
    for (const [one, other] of [
      [relation.source, relation.target],
      [relation.target, relation.source],
    ]) {
      const known = nodeTypes.get(one) ?? new Set<string>();
      known.add(relation.type);
      nodeTypes.set(one, known);
      if (one === state.member) adjacent.add(other);
    }
  }
  const typeEntries = [...types.entries()].sort((a, b) => b[1] - a[1]);

  const markers = typeEntries
    .map(([type]) => {
      const color = RELATION_COLORS[type];
      return color
        ? `<marker id="collection-relation-arrow-${escapeHtml(type)}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="${color.stroke}"></path></marker>`
        : '';
    })
    .join('');

  // 同一对人物的多条关系各走一条平行线。
  const edges = relations
    .map((relation, index) => {
      const [x1, y1, x2, y2] = graphEdgeEndpoints(
        geometry(relation.source),
        geometry(relation.target),
        offsets[index],
        relation.directed,
      );
      const coords = `x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"`;
      const color = RELATION_COLORS[relation.type]?.stroke ?? '#5e4b8b';
      const label = `${nameOf(relation.source)}${relation.directed ? ' → ' : ' 与 '}${nameOf(relation.target)} · ${RELATION_TYPE_NAMES[relation.type] ?? relation.type}`;
      const selected = state.member === relation.source || state.member === relation.target;
      const notes = relation.notes.map(escapeHtml).join('；');
      return `<g class="lt-relation-edge lt-local-graph-edge${selected ? ' is-selected' : ''}" data-relation-source="${escapeHtml(relation.source)}" data-relation-target="${escapeHtml(relation.target)}" data-edge-type="${escapeHtml(relation.type)}" data-edge-offset="${offsets[index].toFixed(2)}" data-collection-edge="${index}" data-network-wire role="button" tabindex="0" aria-label="${escapeHtml(label)}" aria-pressed="false" aria-controls="collection-edge-note"><line class="lt-collection-stroke" ${coords} stroke="${color}" stroke-linecap="round"${relation.directed && RELATION_COLORS[relation.type] ? ` marker-end="url(#collection-relation-arrow-${escapeHtml(relation.type)})"` : ''}></line><line class="lt-collection-hit lt-network-wire-hit" ${coords}></line><title>${escapeHtml(label)}${notes ? `：${notes}` : ''}</title></g>`;
    })
    .join('');

  const renderedNodes = nodes
    .map((node) => {
      const { x, y, radius } = geometry(node.id);
      const left = x.toFixed(1);
      const classes = [
        'lt-relation-node',
        'lt-local-graph-node',
        ...(node.isCenter ? ['is-selected', 'is-center'] : []),
        ...(adjacent.has(node.id) ? ['is-adjacent'] : []),
      ].join(' ');
      const role = collection.relatedPeople?.some((item) => item.id === node.id) ? ' data-person-role="related"' : '';
      return `<g class="${classes}" data-member-id="${escapeHtml(node.id)}"${role} data-node-id="${escapeHtml(node.id)}" data-node-types="${escapeHtml([...(nodeTypes.get(node.id) ?? [])].join(' '))}" role="button" tabindex="0" aria-label="查看${escapeHtml(node.display)}的关系" aria-pressed="${node.isCenter}"><circle class="lt-graph-node-circle" cx="${left}" cy="${y.toFixed(1)}" r="${radius}"></circle><text class="lt-graph-node-name" x="${left}" y="${(y + radius + 15).toFixed(1)}" text-anchor="middle">${escapeHtml(node.display)}</text></g>`;
    })
    .join('');

  // 关系多的图给分类筛选；几条关系的图只留图例，说明连线的颜色。
  const filterable = relations.length > SPARSE_RELATIONS;
  const legend = typeEntries
    .map(([type, count]) => {
      const color = RELATION_COLORS[type]?.stroke ?? '#5e4b8b';
      const text = `<span class="lt-pill-dot" style="background-color: ${color}"></span>${escapeHtml(RELATION_TYPE_NAMES[type] ?? type)} <span class="lt-pill-count">${count}</span>`;
      return filterable
        ? `<button type="button" class="lt-graph-filter-pill" data-graph-filter="${escapeHtml(type)}" aria-pressed="false">${text}</button>`
        : `<span class="lt-graph-legend-item">${text}</span>`;
    })
    .join('');
  const filters =
    types.size && filterable
      ? `<div class="lt-graph-filters" role="group" aria-label="关系类型">${`<button type="button" class="lt-graph-filter-pill is-active" data-graph-filter="all" aria-pressed="true">全部 <span class="lt-pill-count">${relations.length}</span></button>`}${legend}</div>`
      : types.size
        ? `<div class="lt-graph-filters lt-graph-legend">${legend}</div>`
        : '';

  const readings = relations
    .map(
      (relation, index) =>
        `<template data-collection-edge-note="${index}">${relationReading(relation, library, nameOf)}</template>`,
    )
    .join('');

  return `<div class="lt-local-relation-graph-wrapper">
      <div class="lt-local-graph-header">
        <div class="lt-graph-header-top"><span class="lt-graph-stat"><strong>${nodes.length}</strong> 位人物 · <strong>${relations.length}</strong> 条关系</span><div class="lt-explore-viewport-tools" data-collection-zoom></div></div>${filters}
      </div>
      <div class="lt-local-graph-svg-box" style="--lt-network-width:${frame.boxWidth}px"><svg viewBox="0 0 ${frame.width} ${frame.height}" class="lt-local-graph-svg" role="group" aria-labelledby="collection-relation-title collection-relation-description"><title id="collection-relation-title">系列内人物关系</title><desc id="collection-relation-description">选择人物筛选关系，选择连线阅读关系注记。</desc><defs>${markers}</defs><g class="lt-edges-group"${state.member ? ' data-focus' : ''}>${edges}</g><g class="lt-nodes-group">${renderedNodes}</g></svg></div>
      <div id="collection-edge-note" class="lt-network-reading" aria-live="polite"></div>${readings}
      <p class="lt-graph-hint">点人物筛选关系，点线读注记。</p>
  </div>`;
}

/** 图与列表是同一份关系的两种读法：宽屏先看图，窄屏先读列表。 */
function relations(collection: CollectionDetail, state: CollectionViewState, library: SiteLibrary): string {
  const choices = [...orderedCollectionMembers(collection), ...collectionRelatedPeople(collection)]
    .map(
      ({ id, person }) =>
        `<button type="button" data-collection-member-filter="${escapeHtml(id)}" data-collection-url="${collectionUrl(collection, { ...state, member: id })}#collection-view" aria-pressed="${state.member === id}" data-person-name="${escapeHtml(person.name)}" data-person-display="${escapeHtml(person.display)}" data-person-aliases="${escapeHtml(JSON.stringify(person.aliases ?? []))}"${state.member === id ? ' class="is-selected"' : ''}>${escapeHtml(person.display || person.name)}<small data-match-label hidden></small></button>`,
    )
    .join('');
  const list = state.relationMode === 'list';
  const people = [...orderedCollectionMembers(collection), ...collectionRelatedPeople(collection)];
  const stat = `<span class="lt-graph-stat"><strong>${people.length}</strong> 位人物 · <strong>${collection.resolvedRelations.length}</strong> 条关系</span>`;
  const current = state.member
    ? `<p class="lt-relation-selection">${collection.relatedPeople?.some((item) => item.id === state.member) ? '当前关联人物' : '当前成员'}：<strong>${escapeHtml(personName(collection, state.member)?.display ?? state.member)}</strong></p>`
    : '';
  return `<section class="lt-section" aria-labelledby="collection-relations" data-collection-relations><h2 id="collection-relations" class="sr-only">人物关系</h2><div class="lt-collection-toolbar"><div class="lt-collection-find"><label for="collection-person-query">查找人物</label><input id="collection-person-query" type="search" placeholder="输入姓名或别名" autocomplete="off"><button type="button" class="lt-button lt-button-secondary" data-collection-search-clear hidden>清空</button></div><div class="lt-segmented" aria-label="关系呈现方式"><button type="button" data-collection-view-mode="graph" aria-pressed="${!list}">关系图</button><button type="button" data-collection-view-mode="list" aria-pressed="${list}">关系列表</button></div></div><div class="lt-relation-members" aria-label="${collection.relatedPeople?.length ? '按人物筛选关系' : '按成员筛选关系'}"><button type="button" data-collection-member-filter="" data-collection-url="${collectionUrl(collection, { ...state, member: undefined })}#collection-view" aria-pressed="${!state.member}"${!state.member ? ' class="is-selected"' : ''}>${collection.relatedPeople?.length ? '全部人物' : '全部成员'}</button>${choices}</div><p class="lt-section-note" data-collection-match-message aria-live="polite" hidden></p><div class="lt-relation-graph-container"${list ? ' hidden' : ''}>${relationGraph(collection, state, library)}</div><div class="lt-relation-list-container"${list ? '' : ' hidden'}><div class="lt-local-graph-header lt-list-graph-header"><div class="lt-graph-header-top">${stat}</div></div>${current}${relationList(collection, state, library)}</div></section>`;
}

function events(collection: CollectionDetail): string {
  return `<section class="lt-section" aria-labelledby="collection-events"><h2 id="collection-events" class="sr-only">相关纪事</h2><ol class="lt-collection-event-list">${collection.eventRecords
    .slice()
    .sort((left, right) => left.year - right.year || left.id.localeCompare(right.id))
    .map(
      (event) =>
        `<li id="collection-member-${encodeURIComponent(event.id)}"><div class="lt-event-heading">${entityLink('event', event.id, event.display || event.name)}${eventType(event)}</div><span class="lt-data">${eventDates(event)}</span>${event.place ? `<p class="lt-data">${escapeHtml(event.place)}</p>` : ''}${event.desc ? `<p>${linkedProse(event, 'desc', event.desc.split('\n')[0])}</p>` : ''}${accuracyNote(event.yearAccuracy, event.yearNote)}${expandableSources(event.sources)}</li>`,
    )
    .join('')}</ol></section>`;
}

function workItem(work: PersonWork): string {
  // 作品排成一行：标题与体裁、创作年与精度、说明与出处各占一栏。
  return `<article class="lt-collection-work"><div class="lt-work-heading"><h3>${escapeHtml(work.title)}</h3>${work.kind ? `<span class="lt-tag">${escapeHtml(WORK_KIND_NAMES[work.kind] ?? work.kind)}</span>` : ''}</div><div class="lt-work-meta"><span class="lt-data">${work.year === undefined ? '创作年未记录' : formatYear(work.year, work.yearAccuracy)}</span>${accuracyNote(work.yearAccuracy, work.yearNote, '创作')}</div><div class="lt-work-body">${work.note ? `<p>${linkedProse(work, 'note', work.note)}</p>` : ''}${expandableSources(work.sources)}</div></article>`;
}

function works(collection: CollectionDetail, result: CollectionWorksResult): string {
  const members = orderedCollectionMembers(collection);
  const loaded = new Map(result.people.map((person) => [person.id, person]));
  const failed = new Set(result.failedIds);
  const withWorks: Array<{ id: string; role?: string; person: Person; works: PersonWork[] }> = [];
  const withoutWorks: Array<{ id: string; person: Person }> = [];
  for (const member of members) {
    if (failed.has(member.id)) continue;
    const detail = loaded.get(member.id);
    if (detail?.works?.length) {
      withWorks.push({ id: member.id, role: member.role, person: member.person, works: detail.works });
    } else if (detail) {
      withoutWorks.push({ id: member.id, person: member.person });
    }
  }
  const totalWorks = withWorks.reduce((sum, item) => sum + item.works.length, 0);
  const summaryBar =
    totalWorks > 0
      ? `<div class="lt-collection-works-summary">
          <p class="lt-data">已收录 <strong>${withWorks.length}</strong> / ${members.length} 位成员 · 共 <strong>${totalWorks}</strong> 篇/部作品</p>
          ${
            withWorks.length >= 2
              ? `<nav class="lt-collection-works-nav" aria-label="按成员定位作品">${withWorks
                  .map(
                    ({ id, person, works: memberWorks }) =>
                      `<a href="#collection-member-${encodeURIComponent(id)}">${escapeHtml(person.display || person.name)} <span>${memberWorks.length}</span></a>`,
                  )
                  .join('')}</nav>`
              : ''
          }
        </div>`
      : '';
  const groups = withWorks
    .map(
      ({ id, role, person, works: memberWorks }) =>
        `<section class="lt-collection-work-group" id="collection-member-${encodeURIComponent(id)}" aria-labelledby="collection-work-${escapeHtml(id)}"><div class="lt-collection-work-group-head"><div><h3 id="collection-work-${escapeHtml(id)}">${personLink(collection, id)}</h3><span class="lt-data">${escapeHtml(collectionLifeDates(person))}</span></div><span class="lt-tag">${memberWorks.length} 篇/部</span></div>${role ? `<p class="lt-section-note">${linkedProse(collection, `member:${person.id}`, role)}</p>` : ''}<div class="lt-collection-work-list">${memberWorks.map(workItem).join('')}</div></section>`,
    )
    .join('');
  // 未整理的成员并作一句，不再逐个重复同一句提示。
  const unlisted =
    totalWorks > 0 && withoutWorks.length > 0
      ? `<aside class="lt-collection-work-unlisted" aria-label="尚未整理作品条目"><p>尚未整理作品条目：${withoutWorks.map(({ id }) => personLink(collection, id)).join('、')}</p></aside>`
      : '';
  const failures = result.failedIds.length
    ? `<div class="lt-module-error" role="status"><h3>部分人物作品暂时无法加载</h3><p>未能读取：${result.failedIds.map((id) => escapeHtml(personName(collection, id)?.display ?? id)).join('、')}。其他人物作品仍可浏览。</p><button class="lt-button" type="button" data-collection-retry="works">重试作品</button></div>`
    : '';
  return `<section class="lt-section" aria-labelledby="collection-works"><h2 id="collection-works" class="sr-only">成员作品</h2>${failures}${summaryBar}${groups || (!result.failedIds.length ? '<p class="lt-empty">成员作品尚未整理。</p>' : '')}${unlisted}</section>`;
}

interface ProjectedRouteNode {
  step: CollectionRouteStep;
  x: number;
  y: number;
}

function projectRouteNodes(
  steps: CollectionRouteStep[],
  library: SiteLibrary,
): { nodes: ProjectedRouteNode[]; mode: 'geo' | 'sequence' } {
  const placeById = new Map((library.places ?? []).map((place) => [place.id, place]));
  const stepCoords = steps.map((step) => (step.placeId ? placeById.get(step.placeId)?.coords : undefined));
  const validCoords = stepCoords.filter(
    (coords): coords is [number, number] => Array.isArray(coords) && coords.length === 2,
  );
  if (validCoords.length >= 2 && validCoords.length === steps.length) {
    const lngs = validCoords.map(([lng]) => lng);
    const lats = validCoords.map(([, lat]) => lat);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    if (maxLng > minLng || maxLat > minLat) {
      const padX = 110;
      const padY = 58;
      const innerW = 800 - padX * 2;
      const innerH = 320 - padY * 2;
      const midLng = (minLng + maxLng) / 2;
      const midLat = (minLat + maxLat) / 2;
      const cosLat = Math.max(0.4, Math.cos((midLat * Math.PI) / 180));
      const spanLng = Math.max(maxLng - minLng, 2);
      const spanLat = Math.max(maxLat - minLat, 1.5);
      const scale = Math.min(innerW / (spanLng * cosLat), innerH / spanLat);
      return {
        mode: 'geo',
        nodes: steps.map((step, index) => {
          const [lng, lat] = stepCoords[index]!;
          return {
            step,
            x: Math.round((400 + (lng - midLng) * cosLat * scale) * 10) / 10,
            y: Math.round((160 - (lat - midLat) * scale) * 10) / 10,
          };
        }),
      };
    }
  }
  const cols = Math.min(steps.length, 4);
  const rows = Math.ceil(steps.length / cols);
  return {
    mode: 'sequence',
    nodes: steps.map((step, index) => {
      const row = Math.floor(index / cols);
      const colInRow = index % cols;
      const col = row % 2 === 0 ? colInRow : cols - 1 - colInRow;
      const x = cols === 1 ? 400 : 120 + (col / (cols - 1)) * 560;
      const baseY = rows === 1 ? 160 : 88 + (row / (rows - 1)) * 144;
      const wave = rows === 1 ? (index % 2 === 0 ? -24 : 24) : 0;
      return {
        step,
        x: Math.round(x * 10) / 10,
        y: Math.round((baseY + wave) * 10) / 10,
      };
    }),
  };
}

function routeLabelPlacement(
  node: ProjectedRouteNode,
  allNodes: ProjectedRouteNode[],
  placedLabels: Array<{ x: number; y: number }>,
): { x: number; y: number; anchor: 'middle' | 'start' | 'end' } {
  const candidates: Array<{ dx: number; dy: number; anchor: 'middle' | 'start' | 'end' }> = [
    { dx: 0, dy: -22, anchor: 'middle' },
    { dx: 0, dy: 30, anchor: 'middle' },
    { dx: 22, dy: 4, anchor: 'start' },
    { dx: -22, dy: 4, anchor: 'end' },
    { dx: 20, dy: -18, anchor: 'start' },
    { dx: -20, dy: -18, anchor: 'end' },
    { dx: 20, dy: 24, anchor: 'start' },
    { dx: -20, dy: 24, anchor: 'end' },
  ];
  let best = { x: node.x, y: node.y - 22, anchor: 'middle' as 'middle' | 'start' | 'end', score: -Infinity };
  for (const cand of candidates) {
    const lx = node.x + cand.dx;
    const ly = node.y + cand.dy;
    const outOfBounds = lx < 48 || lx > 752 || ly < 22 || ly > 304 ? 1000 : 0;
    let minNodeDist = Infinity;
    for (const other of allNodes) {
      if (other === node) continue;
      minNodeDist = Math.min(minNodeDist, Math.hypot(lx - other.x, ly - other.y));
    }
    let minLabelDist = Infinity;
    for (const prev of placedLabels) {
      minLabelDist = Math.min(minLabelDist, Math.hypot(lx - prev.x, ly - prev.y));
    }
    const score = Math.min(minNodeDist, minLabelDist * 0.9) - outOfBounds;
    if (score > best.score) best = { x: lx, y: ly, anchor: cand.anchor, score };
  }
  placedLabels.push({ x: best.x, y: best.y });
  return { x: best.x, y: best.y, anchor: best.anchor };
}

function routeSvgMap(collection: CollectionDetail, steps: CollectionRouteStep[], library: SiteLibrary): string {
  const { nodes, mode } = projectRouteNodes(steps, library);
  const gridX = [120, 260, 400, 540, 680].map((x) => `<line x1="${x}" y1="20" x2="${x}" y2="300"></line>`).join('');
  const gridY = [60, 130, 200, 270].map((y) => `<line x1="24" y1="${y}" x2="776" y2="${y}"></line>`).join('');
  const edges = nodes
    .slice(0, -1)
    .map((from, index) => {
      const to = nodes[index + 1]!;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 1) return '';
      const ux = dx / dist;
      const uy = dy / dist;
      const x1 = from.x + ux * 18;
      const y1 = from.y + uy * 18;
      const x2 = to.x - ux * 20;
      const y2 = to.y - uy * 20;
      const bend = Math.min(20, dist * 0.12) * (index % 2 === 0 ? 1 : -1);
      const cx = (x1 + x2) / 2 - uy * bend;
      const cy = (y1 + y2) / 2 + ux * bend;
      return `<path class="lt-route-edge" d="M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" marker-end="url(#collection-route-arrow)"><title>${escapeHtml(from.step.placeName)} → ${escapeHtml(to.step.placeName)}</title></path>`;
    })
    .join('');
  const placedLabels: Array<{ x: number; y: number }> = [];
  const nodeElements = nodes
    .map((node, index) => {
      const { step, x, y } = node;
      const pos = routeLabelPlacement(node, nodes, placedLabels);
      const yearLabel =
        step.year !== undefined ? ` (${formatYear(step.year, step.yearAccuracy ?? 'exact', false)})` : '';
      const roleClass = `${index === 0 ? ' is-start' : ''}${index === nodes.length - 1 ? ' is-end' : ''}`;
      return `<g class="lt-route-node${roleClass}" data-route-order="${step.order}"${step.placeId ? ` data-place-id="${escapeHtml(step.placeId)}"` : ''}><circle cx="${x}" cy="${y}" r="15"></circle><text class="lt-route-node-order" x="${x}" y="${y + 5}" text-anchor="middle">${step.order}</text><text class="lt-route-node-label" x="${pos.x.toFixed(1)}" y="${pos.y.toFixed(1)}" text-anchor="${pos.anchor}">${escapeHtml(step.placeName)}${escapeHtml(yearLabel)}</text><title>${escapeHtml(`${step.order}. ${step.placeName}：${step.label}`)}</title></g>`;
    })
    .join('');

  return `<figure class="lt-route-map" data-route-layout="${mode}">
    <svg viewBox="0 0 800 320" role="img" aria-labelledby="collection-route-map-title collection-route-map-desc">
      <title id="collection-route-map-title">${escapeHtml(collection.name)}历史路线空间示意</title>
      <desc id="collection-route-map-desc">${mode === 'geo' ? '依据节点古今坐标投影绘制路线拓扑，按序号依次推进。' : '按路线节点顺序绘制序列拓扑图。'}</desc>
      <defs>
        <marker id="collection-route-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z"></path>
        </marker>
      </defs>
      <g class="lt-route-grid" aria-hidden="true">${gridX}${gridY}</g>
      <g class="lt-route-edges">${edges}</g>
      <g class="lt-route-nodes">${nodeElements}</g>
    </svg>
    <figcaption>${mode === 'geo' ? '空间路线拓扑：依据节点坐标投影，序号标示行进次序；点击下方节点卡片可进入对应「一城千年」与纪事详情。' : '序列路线拓扑：当前节点缺少完整坐标，已自动按顺序展开。'}</figcaption>
  </figure>`;
}

function routeView(collection: CollectionDetail, library: SiteLibrary): string {
  const steps = orderedRouteSteps(collection);
  if (!steps.length) {
    return `<section class="lt-section" aria-labelledby="collection-route"><h2 id="collection-route">历史路线</h2><p class="lt-empty">本群像尚未整理空间路线节点。</p></section>`;
  }
  const eventById = new Map(collection.eventRecords.map((event) => [event.id, event]));
  const items = steps
    .map((step) => {
      const yearHtml =
        step.year !== undefined
          ? step.year !== 0
            ? `<a class="lt-route-step-year" href="/year/${step.year}" data-site-link>${escapeHtml(formatYear(step.year, step.yearAccuracy ?? 'exact'))}</a>`
            : `<span class="lt-data">${escapeHtml(formatYear(step.year, step.yearAccuracy ?? 'exact'))}</span>`
          : '';
      const placeEntry = step.placeId ? library.places?.find((item) => item.id === step.placeId) : undefined;
      const modernName = step.modernName ?? placeEntry?.modernName;
      const placeLink = step.placeId
        ? `<a class="lt-route-place-link" href="/places/${encodeURIComponent(step.placeId)}" data-site-link>查看一城千年 →</a>`
        : '';
      const peopleLinks = (step.personIds ?? []).map((id) => personLink(collection, id)).join('、');
      const eventRecord = step.eventId ? eventById.get(step.eventId) : undefined;
      const eventHtml = step.eventId
        ? entityLink('event', step.eventId, eventRecord?.display || eventRecord?.name || step.eventId)
        : '';
      return `<li class="lt-route-step" id="route-step-${step.order}" data-route-order="${step.order}">
        <span class="lt-route-step-order" aria-hidden="true">${String(step.order).padStart(2, '0')}</span>
        <div class="lt-route-step-body">
          <div class="lt-route-step-head">
            <h3>${escapeHtml(step.label)}</h3>
            ${yearHtml}
          </div>
          <div class="lt-route-step-place">
            <strong>${escapeHtml(step.placeName)}</strong>
            ${modernName ? `<span class="lt-data">${escapeHtml(modernName)}</span>` : ''}
            ${placeLink}
          </div>
          <p class="lt-route-step-note">${linkedProse(collection, `route:${step.order}`, step.note)}</p>
          ${
            peopleLinks || eventHtml
              ? `<div class="lt-route-step-links">${peopleLinks ? `<span>人物：${peopleLinks}</span>` : ''}${eventHtml ? `<span>纪事：${eventHtml}</span>` : ''}</div>`
              : ''
          }
        </div>
      </li>`;
    })
    .join('');

  return `<section class="lt-section lt-collection-route-section" aria-labelledby="collection-route">
    <div class="lt-section-heading">
      <h2 id="collection-route">历史路线 <span class="lt-data">${steps.length} 站</span></h2>
    </div>
    <p class="lt-section-note">沿时空行迹依次展现重要节点；关联地名可进入「一城千年」纵向脉络。</p>
    ${routeSvgMap(collection, steps, library)}
    <ol class="lt-route-list">${items}</ol>
  </section>`;
}

export function renderCollectionDetail(
  collection: CollectionDetail,
  library: SiteLibrary,
  state: CollectionViewState,
  worksResult?: CollectionWorksResult,
): string {
  const views = availableCollectionViews(collection);
  const content: Record<CollectionView, () => string> = {
    overview: () => overview(collection, state),
    members: () => {
      const members = orderedCollectionMembers(collection);
      const searchable = members.length >= 10;
      return `<section class="lt-section" aria-labelledby="collection-members"${searchable ? ' data-person-roster="collection"' : ''}><h2 id="collection-members" class="sr-only">系列人物</h2>${listBasis(collection)}${searchable ? rosterSearchBar('collection-roster-list', '群像成员名录', '成员', members.length) : ''}<div id="collection-roster-list" data-reading-links>${memberRoster(collection, members, searchable)}</div></section>${relatedPeopleSection(collection)}`;
    },
    timeline: () => timeline(collection, library),
    relations: () => relations(collection, state, library),
    events: () => events(collection),
    works: () => works(collection, worksResult ?? { people: [], failedIds: [] }),
    route: () => routeView(collection, library),
  };
  const notice = state.invalid.length
    ? `<aside class="lt-notice" role="status">无法识别页内参数：${state.invalid.map(escapeHtml).join('、')}。已保留系列内容，并使用可用视图。</aside>`
    : '';
  const tabs = views
    .map(
      (view) =>
        `<a id="collection-tab-${view}" role="tab" href="${collectionUrl(collection, { tab: view })}" data-site-link data-collection-tab="${view}" aria-controls="collection-view" aria-selected="${state.tab === view}" tabindex="${state.tab === view ? '0' : '-1'}">${COLLECTION_VIEW_NAMES[view]}</a>`,
    )
    .join('');
  return `<main class="lt-page lt-collection-page" id="main-content" tabindex="-1" data-study-footprint-bucket="collections" data-study-footprint-id="${escapeHtml(collection.id)}">${collectionHero(collection, library)}${notice}<div class="lt-era-tabs lt-collection-tabs" role="tablist" aria-label="系列内容" data-collection-tabs>${tabs}</div><div class="lt-collection-view" id="collection-view" role="tabpanel" aria-labelledby="collection-tab-${state.tab}" tabindex="-1">${content[state.tab]()}</div></main>`;
}

export async function collectionPage(
  id: string,
  library: SiteLibrary,
  {
    search,
    defaultRelationMode,
    replaceUrl,
  }: {
    search: string;
    defaultRelationMode?: CollectionViewState['relationMode'];
    replaceUrl?: (url: string) => void;
  },
): Promise<string> {
  try {
    const collection = await loadCollection(id);
    const state = resolveCollectionView(collection, search, defaultRelationMode);
    if (state.invalid.length) {
      replaceUrl?.(
        collectionUrl(collection, {
          tab: state.tab,
          member: state.member,
          relationMode: state.invalid.includes('relation') ? undefined : state.relationMode,
        }),
      );
    }
    const worksResult =
      state.tab === 'works' ? await loadCollectionPeople(collection.members.map((member) => member.id)) : undefined;
    return renderCollectionDetail(collection, library, state, worksResult);
  } catch (error) {
    const notFound = error instanceof Error && error.message.includes('404');
    return `<main class="lt-page lt-state-page" id="main-content" tabindex="-1"><h1 tabindex="-1">${notFound ? '未找到该群像系列' : '暂时无法加载该群像系列'}</h1><p>${notFound ? `「${escapeHtml(id)}」的链接可能已失效。` : '系列数据请求未完成，请重试。'}</p><div class="lt-actions">${notFound ? '' : `<button class="lt-button" type="button" data-retry-collection="${escapeHtml(id)}">重试系列</button>`}<a class="lt-button lt-button-secondary" href="/collections" data-site-link>返回群像</a><a class="lt-button lt-button-secondary" href="/search" data-site-link>全站搜索</a></div></main>`;
  }
}
