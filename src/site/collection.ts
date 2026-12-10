import { rosterSearchBar } from './person-roster';
import { pageBanner } from './banner';
import {
  linkedBiography,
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
import { escapeHtml } from './escape';
import { formatYear } from './format';
import { icon } from './icons';
import type { CollectionShareCardPayload, ComparisonShareCardPayload } from './share-cards';
import type { CollectionDetail, CollectionRouteStep, CollectionView, Person, PersonWork, WorkKind } from '../types';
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

function memberList(collection: CollectionDetail, members: CollectionMemberRecord[], searchable = false): string {
  return `<ol class="lt-collection-member-list">${members
    .map(
      ({ person, order, role, featured }) =>
        `<li id="collection-member-${encodeURIComponent(person.id)}" data-member-id="${escapeHtml(person.id)}"${searchable ? ` data-roster-name="${escapeHtml(person.name)}" data-roster-aliases="${escapeHtml(JSON.stringify(person.aliases ?? []))}"` : ''}><span class="lt-data">${String(order).padStart(2, '0')}</span><div><div class="lt-member-heading">${personLink(collection, person.id)}${featured ? '<span class="lt-tag">代表成员</span>' : ''}</div>${searchable ? '<p class="lt-roster-match" hidden></p>' : ''}<span class="lt-data">${collectionLifeDates(person)}</span>${role ? `<p>${linkedProse(collection, `member:${person.id}`, role)}</p>` : ''}${person.title ? `<p class="lt-section-note">${escapeHtml(person.title)}</p>` : ''}${accuracyNote(person.birthAccuracy, person.birthNote, '生')}${accuracyNote(person.deathAccuracy, person.deathNote, '卒')}</div></li>`,
    )
    .join('')}</ol>`;
}

function memberRoster(collection: CollectionDetail, members: CollectionMemberRecord[], searchable: boolean): string {
  if (!collection.memberGroups?.length) return memberList(collection, members, searchable);

  const groups = collection.memberGroups.map((group) => {
    const people = members.filter((member) => member.groupId === group.id);
    return `<section class="lt-member-group" data-roster-group aria-label="${escapeHtml(group.name)}">
      <h3>${escapeHtml(group.name)}</h3><p class="lt-section-note">${escapeHtml(group.basis)}</p>${expandableSources(group.sources)}
      ${memberList(collection, people, searchable)}</section>`;
  });
  const others = members.filter((member) => !member.groupId);
  if (others.length) {
    groups.push(
      `<section class="lt-member-group" data-roster-group aria-label="其他成员"><h3>其他成员</h3>${memberList(collection, others, searchable)}</section>`,
    );
  }
  return groups.join('');
}

function featuredMemberList(collection: CollectionDetail, members: CollectionMemberRecord[]): string {
  return `<ol class="lt-collection-member-list lt-collection-featured-list">${members
    .map(({ person, role }) => {
      const monogram = Array.from((person.name || person.display).trim())[0] ?? person.display.slice(0, 1);
      return `<li id="collection-member-${encodeURIComponent(person.id)}" data-member-id="${escapeHtml(person.id)}"><span class="lt-collection-member-seal" data-person-image="${escapeHtml(person.id)}" data-person-image-size="400" aria-hidden="true">${escapeHtml(monogram)}</span><div class="lt-collection-featured-body"><div class="lt-member-heading">${personLink(collection, person.id)}</div><span class="lt-data">${collectionLifeDates(person)}</span>${role ? `<p class="lt-collection-member-role">${linkedProse(collection, `member:${person.id}`, role)}</p>` : person.bio ? `<p class="lt-collection-member-role">${linkedBiography(person, [person.bio])[0]}</p>` : ''}${person.title ? `<p class="lt-section-note">${escapeHtml(person.title)}</p>` : ''}${accuracyNote(person.birthAccuracy, person.birthNote, '生')}${accuracyNote(person.deathAccuracy, person.deathNote, '卒')}</div></li>`;
    })
    .join('')}</ol>`;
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
        `<li id="collection-member-${encodeURIComponent(person.id)}"><div class="lt-member-heading">${personLink(collection, person.id)}<span class="lt-data">${escapeHtml(collectionLifeDates(person))}</span></div><p>${linkedProse(collection, `member:${person.id}`, role)}</p>${accuracyNote(person.birthAccuracy, person.birthNote, '生')}${accuracyNote(person.deathAccuracy, person.deathNote, '卒')}</li>`,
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

function collectionEventSummary(collection: CollectionDetail): string {
  if (!collection.eventRecords.length) return '';
  return `<section class="lt-section lt-detail-card" aria-labelledby="collection-related-events"><h2 id="collection-related-events">相关纪事</h2><ol class="lt-collection-related-event-list">${collection.eventRecords
    .slice()
    .sort((left, right) => left.year - right.year || left.id.localeCompare(right.id))
    .map(
      (event) =>
        `<li>${entityLink('event', event.id, event.display || event.name)}<span class="lt-data">${eventDates(event)}</span></li>`,
    )
    .join('')}</ol></section>`;
}

function collectionOverviewAction(collection: CollectionDetail): string {
  const url = collectionTimelineUrl(collection);
  return url
    ? `<a class="lt-button lt-detail-primary lt-collection-overview-timeline" href="${url}" data-timeline-link>${icon('timeline')}<span>在年表中查看</span>${icon('arrow-right')}</a>`
    : '<p class="lt-section-note">成员缺少可定位的年份，暂时无法进入对应年表。</p>';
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
  return pageBanner({
    image: 'collections',
    title: collection.name,
    subtitle: collection.summary,
    subtitleLinks: collection.proseLinks?.summary,
    breadcrumb: `<div class="lt-detail-breadcrumb"><a class="lt-detail-return" href="/collections" data-return-fallback="/collections">← 返回群像</a><nav aria-label="面包屑"><ol><li><a href="/collections" data-site-link>群像</a></li><li><a href="/collections?category=${encodeURIComponent(collection.category)}" data-site-link>${escapeHtml(category)}</a></li><li aria-current="page">${escapeHtml(collection.name)}</li></ol></nav></div>`,
    body: `<div class="lt-detail-hero-meta"><p class="lt-data">${collection.members.length} 位成员${collection.dynasties?.length ? ` · ${collection.dynasties.length} 个相关时期` : ''}</p><div class="lt-tags"><span class="lt-tag">${escapeHtml(category)}</span>${(collection.tags ?? []).map((tag) => `<span class="lt-tag">${escapeHtml(tag)}</span>`).join('')}</div>${listBasis(collection)}<div class="lt-study-hero-actions">${bookmarkBtn}${shareBtn}</div></div>`,
    actions: collection.cover
      ? `<img class="lt-collection-detail-cover" src="${escapeHtml(collection.cover.src)}" alt="${escapeHtml(collection.cover.alt)}" width="320" height="180" data-collection-cover /><span class="lt-collection-mark lt-collection-cover-fallback" data-collection-cover-fallback aria-hidden="true" hidden>${escapeHtml(category.slice(0, 1))}</span>`
      : undefined,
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
  return `<div class="lt-collection-layout lt-collection-overview"><div class="lt-collection-main"><section class="lt-section lt-detail-card" aria-labelledby="collection-introduction"><h2 id="collection-introduction">系列简介</h2><p class="lt-prose">${linkedProse(collection, collection.body === undefined ? 'summary' : 'body', collection.body ?? collection.summary)}</p></section><section class="lt-section lt-detail-card" aria-labelledby="collection-featured"><div class="lt-section-heading"><h2 id="collection-featured">代表人物</h2><a href="${collectionUrl(collection, { tab: 'members' })}" data-site-link>查看全部 ${collection.members.length} 位人物 →</a></div>${featuredMemberList(collection, featuredCollectionMembers(collection))}</section>${relatedPeopleSection(collection)}${comparisonsSection(collection)}</div><aside class="lt-collection-aside">${collection.path?.length ? `<section class="lt-section lt-detail-card" aria-labelledby="collection-path"><h2 id="collection-path">探索路径</h2><p class="lt-section-note">按编辑路径阅读；步骤顺序不表示人物之间的直接关系。</p>${pathSteps(collection, state)}</section>` : ''}${collectionEventSummary(collection)}<div class="lt-collection-overview-action">${collectionOverviewAction(collection)}</div><section class="lt-section lt-detail-card" aria-labelledby="collection-sources"><h2 id="collection-sources">策展出处</h2><p class="lt-section-note">出处支撑本系列的策展说明与成员范围。</p>${sourceList(collection.sources)}</section></aside></div>`;
}

function timelineTicks(from: number, to: number): number[] {
  return Array.from({ length: 5 }, (_, index) => Math.round(from + ((to - from) * index) / 4));
}

function timelineChart(collection: CollectionDetail, members: CollectionMemberRecord[]): string {
  const bounds = collectionTimelineBounds(collection);
  if (!bounds) return '<p class="lt-empty">成员缺少可定位的年份。</p>';
  const position = (year: number) => ((year - bounds.from) / (bounds.to - bounds.from)) * 100;
  return `<figure class="lt-member-timeline" aria-labelledby="member-timeline-caption"><figcaption id="member-timeline-caption">以${collection.relatedPeopleRecords?.length ? '成员与关联人物' : '全体成员'}的实际生卒年为范围；线段长度不表示关系或影响程度。</figcaption><div class="lt-timeline-chart" aria-hidden="true"><div class="lt-timeline-axis">${timelineTicks(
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
    .join('')}</ol></div><ol class="lt-collection-chronology">${members
    .map(
      ({ person }) =>
        `<li id="collection-member-${encodeURIComponent(person.id)}" data-member-id="${escapeHtml(person.id)}"><div>${personLink(collection, person.id)}<span class="lt-data">${collectionLifeDates(person)}</span></div>${accuracyNote(person.birthAccuracy, person.birthNote, '生')}${accuracyNote(person.deathAccuracy, person.deathNote, '卒')}</li>`,
    )
    .join('')}</ol></figure>`;
}

function timeline(collection: CollectionDetail): string {
  const timelineUrl = collectionTimelineUrl(collection);
  const members = timelineMembers(collection);
  return `<section class="lt-section" aria-labelledby="collection-timeline"><div class="lt-section-heading"><h2 id="collection-timeline">人物年表</h2>${timelineUrl ? `<a class="lt-button" href="${timelineUrl}" data-timeline-link>在完整年表中查看 →</a>` : ''}</div><p class="lt-section-note">按生年排列；缺生年时使用已有卒年定位。约略、异说和不详保留原有精度。</p>${timelineChart(collection, members.dated)}${members.undated.length ? `<section class="lt-undated-members" data-reading-links><h3>年份待考</h3><p class="lt-section-note">以下成员没有可定位的生卒年，不绘制生命线。</p>${memberList(collection, members.undated)}</section>` : ''}</section>`;
}

function relationEvidence(relation: CollectionDetail['resolvedRelations'][number], library: SiteLibrary): string {
  const sources = relation.topicIds.map((id) => library.catalog?.topics.find((topic) => topic.id === id)?.title ?? id);
  return `${relation.since !== undefined ? `<span class="lt-data">${formatYear(relation.since)}</span>` : ''}${relation.notes.map((note) => `<p>${escapeHtml(note)}</p>`).join('')}${sources.length ? `<small>来源专题：${sources.map(escapeHtml).join('、')}</small>` : ''}`;
}

function relationList(collection: CollectionDetail, state: CollectionViewState, library: SiteLibrary): string {
  const relations = state.member
    ? collection.resolvedRelations.filter(
        (relation) => relation.source === state.member || relation.target === state.member,
      )
    : collection.resolvedRelations;
  return relations.length
    ? `<ul class="lt-relation-list lt-collection-relation-list">${relations
        .map((relation) => {
          const direction = relation.directed
            ? `${personName(collection, relation.source)?.display ?? relation.source} → ${personName(collection, relation.target)?.display ?? relation.target}`
            : `${personName(collection, relation.source)?.display ?? relation.source} 与 ${personName(collection, relation.target)?.display ?? relation.target}`;
          return `<li data-relation-source="${escapeHtml(relation.source)}" data-relation-target="${escapeHtml(relation.target)}"><div class="lt-relation-endpoints">${personLink(collection, relation.source, state.member === relation.source ? 'is-located' : '')}${relation.directed ? '<span aria-label="指向">→</span>' : '<span>与</span>'}${personLink(collection, relation.target, state.member === relation.target ? 'is-located' : '')}</div><p><strong>${RELATION_TYPE_NAMES[relation.type] ?? escapeHtml(relation.type)}</strong> · ${escapeHtml(direction)}</p>${relationEvidence(relation, library)}</li>`;
        })
        .join('')}</ul>`
    : `<div class="lt-empty-results"><h3>${collection.relatedPeople?.some((item) => item.id === state.member) ? '该关联人物' : '该成员'}没有系列内直接关系</h3><p>仅显示系列显式收录的关系，不从成员顺序或共同时代推断。</p><button class="lt-button" type="button" data-collection-member-filter="" data-collection-url="${collectionUrl(collection, { ...state, member: undefined })}">查看全部关系</button></div>`;
}

interface RelationPosition {
  id: string;
  x: number;
  y: number;
}

function nodeHalfWidth(collection: CollectionDetail, id: string): number {
  return Math.max(32, personName(collection, id)!.display.length * 8.5 + 12);
}

function relationPositions(collection: CollectionDetail) {
  const remaining = new Set([...collection.members, ...(collection.relatedPeople ?? [])].map((item) => item.id));
  const groups: string[][] = [];
  while (remaining.size) {
    const group = [remaining.values().next().value as string];
    remaining.delete(group[0]);
    for (const id of group) {
      for (const { source, target } of collection.resolvedRelations) {
        const other = source === id ? target : target === id ? source : undefined;
        if (other && remaining.delete(other)) group.push(other);
      }
    }
    groups.push(group);
  }
  groups.sort((a, b) => b.length - a.length);
  const positions: RelationPosition[] = [];
  let x = 0,
    y = 0,
    rowHeight = 0,
    width = 0;
  for (const group of groups) {
    const padding = Math.max(...group.map((id) => nodeHalfWidth(collection, id))) + 16;
    const degrees = new Map(
      group.map((id) => [id, collection.resolvedRelations.filter((r) => r.source === id || r.target === id).length]),
    );
    const hub =
      group.length >= 4
        ? group.reduce((leader, id) => (degrees.get(id)! > degrees.get(leader)! ? id : leader))
        : undefined;
    const central = hub && degrees.get(hub)! >= 3 ? hub : undefined;
    const rim = group.filter((id) => id !== central);
    const radius =
      group.length === 1
        ? 0
        : group.length === 2
          ? padding + 36
          : Math.max(104, padding * 2 + 16, (rim.length * (padding * 2 + 28)) / (2 * Math.PI));
    const cellWidth = (radius + padding) * 2;
    const cellHeight = (group.length <= 2 ? 0 : radius * 2) + 76;
    if (x > 0 && x + cellWidth > 740) {
      x = 0;
      y += rowHeight;
      rowHeight = 0;
    }
    const centerX = x + padding + radius;
    const centerY = y + cellHeight / 2;
    if (central) positions.push({ id: central, x: centerX, y: centerY });
    rim.forEach((id, index) => {
      const angle = (index / rim.length) * 2 * Math.PI + (rim.length === 2 ? Math.PI : -Math.PI / 2);
      positions.push({ id, x: centerX + Math.cos(angle) * radius, y: centerY + Math.sin(angle) * radius });
    });
    x += cellWidth;
    width = Math.max(width, x);
    rowHeight = Math.max(rowHeight, cellHeight);
  }
  return { positions, width: Math.ceil(width), height: Math.ceil(y + rowHeight) };
}

function relationGraph(collection: CollectionDetail, state: CollectionViewState, library: SiteLibrary): string {
  const { positions, width, height } = relationPositions(collection);
  const position = new Map(positions.map((item) => [item.id, item]));
  const edges = collection.resolvedRelations
    .map((relation, index) => {
      const from = position.get(relation.source)!;
      const to = position.get(relation.target)!;
      const deltaX = to.x - from.x;
      const deltaY = to.y - from.y;
      const length = Math.hypot(deltaX, deltaY);
      const scale = (id: string) =>
        Math.min(nodeHalfWidth(collection, id) / Math.abs(deltaX), 22 / Math.abs(deltaY)) + 3 / length;
      const start = scale(from.id);
      const end = scale(to.id);
      const stroke = `x1="${from.x + deltaX * start}" y1="${from.y + deltaY * start}" x2="${to.x - deltaX * end}" y2="${to.y - deltaY * end}"`;
      const selected = state.member === relation.source || state.member === relation.target;
      const label = `${personName(collection, relation.source)!.display}${relation.directed ? ' → ' : ' 与 '}${personName(collection, relation.target)!.display} · ${RELATION_TYPE_NAMES[relation.type] ?? relation.type}`;
      return `<g class="lt-relation-edge${selected ? ' is-selected' : ''}" data-relation-source="${escapeHtml(relation.source)}" data-relation-target="${escapeHtml(relation.target)}" data-collection-edge="${index}" role="button" tabindex="0" aria-label="${escapeHtml(label)}" aria-pressed="false" aria-controls="collection-edge-note"><line class="lt-collection-stroke" ${stroke}${relation.directed ? ' marker-end="url(#collection-relation-arrow)"' : ''}></line><line class="lt-collection-hit" ${stroke}></line><title>${escapeHtml(label)}</title></g>`;
    })
    .join('');
  const nodes = positions
    .map(({ id, x, y }) => {
      const person = personName(collection, id)!;
      const half = nodeHalfWidth(collection, id);
      return `<g class="lt-relation-node${state.member === id ? ' is-selected' : ''}" data-member-id="${escapeHtml(id)}"${collection.relatedPeople?.some((item) => item.id === id) ? ' data-person-role="related"' : ''} role="button" tabindex="0" aria-label="查看${escapeHtml(person.display)}的关系" aria-pressed="${state.member === id}"><rect x="${x - half}" y="${y - 22}" width="${half * 2}" height="44" rx="16"></rect><text class="lt-relation-node-name" x="${x}" y="${y + 6}" text-anchor="middle">${escapeHtml(person.display)}</text></g>`;
    })
    .join('');
  const notes = collection.resolvedRelations
    .map(
      (relation, index) =>
        `<article data-collection-edge-note="${index}" hidden><strong>${escapeHtml(personName(collection, relation.source)!.display)}${relation.directed ? ' → ' : ' 与 '}${escapeHtml(personName(collection, relation.target)!.display)} · ${escapeHtml(RELATION_TYPE_NAMES[relation.type] ?? relation.type)}</strong>${relationEvidence(relation, library)}</article>`,
    )
    .join('');
  return `<div class="lt-relation-graph" style="--collection-graph-width:${width}px;--collection-graph-height:${height}px"><svg viewBox="0 0 ${width} ${height}" role="group" aria-labelledby="collection-relation-title collection-relation-description"><title id="collection-relation-title">系列内显式人物关系</title><desc id="collection-relation-description">选择人物筛选关系，选择连线阅读关系注记。</desc><defs><marker id="collection-relation-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z"></path></marker></defs>${edges}${nodes}</svg></div><div id="collection-edge-note" aria-live="polite">${notes}</div>`;
}

function relations(collection: CollectionDetail, state: CollectionViewState, library: SiteLibrary): string {
  const choices = [...orderedCollectionMembers(collection), ...collectionRelatedPeople(collection)]
    .map(
      ({ id, person }) =>
        `<button type="button" data-collection-member-filter="${escapeHtml(id)}" data-collection-url="${collectionUrl(collection, { ...state, member: id })}#collection-view" aria-pressed="${state.member === id}" data-person-name="${escapeHtml(person.name)}" data-person-display="${escapeHtml(person.display)}" data-person-aliases="${escapeHtml(JSON.stringify(person.aliases ?? []))}"${state.member === id ? ' class="is-selected"' : ''}>${escapeHtml(person.display || person.name)}<small data-match-label hidden></small></button>`,
    )
    .join('');
  return `<section class="lt-section" aria-labelledby="collection-relations" data-collection-relations><div class="lt-section-heading"><h2 id="collection-relations">人物关系</h2><div class="lt-segmented" aria-label="关系呈现方式"><button type="button" data-collection-view-mode="graph" aria-pressed="${state.relationMode === 'graph'}">关系图</button><button type="button" data-collection-view-mode="list" aria-pressed="${state.relationMode === 'list'}">关系列表</button></div></div><p class="lt-section-note">只收录本系列注明的直接关系。选择图中连线可读注记。</p><div class="lt-collection-find"><label for="collection-person-query">查找人物</label><input id="collection-person-query" type="search" placeholder="输入姓名或别名" autocomplete="off"><button type="button" class="lt-button lt-button-secondary" data-collection-search-clear hidden>清空</button></div><div class="lt-relation-members" aria-label="${collection.relatedPeople?.length ? '按人物筛选关系' : '按成员筛选关系'}"><button type="button" data-collection-member-filter="" data-collection-url="${collectionUrl(collection, { ...state, member: undefined })}#collection-view" aria-pressed="${!state.member}"${!state.member ? ' class="is-selected"' : ''}>${collection.relatedPeople?.length ? '全部人物' : '全部成员'}</button>${choices}</div><p class="lt-section-note" data-collection-match-message aria-live="polite" hidden></p>${state.member ? `<p class="lt-relation-selection">${collection.relatedPeople?.length ? '当前人物' : '当前成员'}：<strong>${escapeHtml(personName(collection, state.member)?.display ?? state.member)}</strong></p>` : ''}<div class="lt-relation-graph-container"${state.relationMode === 'list' ? ' hidden' : ''}>${relationGraph(collection, state, library)}</div>${relationList(collection, state, library)}</section>`;
}

function events(collection: CollectionDetail): string {
  return `<section class="lt-section" aria-labelledby="collection-events"><h2 id="collection-events">相关纪事</h2><p class="lt-section-note">只显示系列显式收录的事件，不从成员生卒年或共同朝代自动补充。</p><ol class="lt-collection-event-list">${collection.eventRecords
    .slice()
    .sort((left, right) => left.year - right.year || left.id.localeCompare(right.id))
    .map(
      (event) =>
        `<li id="collection-member-${encodeURIComponent(event.id)}"><div class="lt-event-heading">${entityLink('event', event.id, event.display || event.name)}${eventType(event)}</div><span class="lt-data">${eventDates(event)}</span>${event.place ? `<p class="lt-data">${escapeHtml(event.place)}</p>` : ''}${event.desc ? `<p>${linkedProse(event, 'desc', event.desc.split('\n')[0])}</p>` : ''}${accuracyNote(event.yearAccuracy, event.yearNote)}${expandableSources(event.sources)}</li>`,
    )
    .join('')}</ol></section>`;
}

function workItem(work: PersonWork): string {
  return `<article class="lt-collection-work"><div class="lt-work-heading"><h3>${escapeHtml(work.title)}</h3>${work.kind ? `<span class="lt-tag">${escapeHtml(WORK_KIND_NAMES[work.kind] ?? work.kind)}</span>` : ''}</div><p class="lt-data">${work.year === undefined ? '创作年未记录' : formatYear(work.year, work.yearAccuracy)}</p>${work.note ? `<p>${linkedProse(work, 'note', work.note)}</p>` : ''}${accuracyNote(work.yearAccuracy, work.yearNote, '创作')}${expandableSources(work.sources)}</article>`;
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
  const unlisted =
    totalWorks > 0 && withoutWorks.length > 0
      ? `<aside class="lt-collection-work-unlisted" aria-label="尚未整理作品条目"><h3>尚未整理作品条目</h3><ul>${withoutWorks
          .map(({ id }) => `<li>${personLink(collection, id)}<span>尚未整理作品条目</span></li>`)
          .join('')}</ul></aside>`
      : '';
  const failures = result.failedIds.length
    ? `<div class="lt-module-error" role="status"><h3>部分人物作品暂时无法加载</h3><p>未能读取：${result.failedIds.map((id) => escapeHtml(personName(collection, id)?.display ?? id)).join('、')}。其他人物作品仍可浏览。</p><button class="lt-button" type="button" data-collection-retry="works">重试作品</button></div>`
    : '';
  return `<section class="lt-section" aria-labelledby="collection-works"><h2 id="collection-works">成员作品</h2><p class="lt-section-note">按成员编辑顺序聚合已整理作品；没有创作年时明确保留缺省。</p>${failures}${summaryBar}${groups || (!result.failedIds.length ? '<p class="lt-empty">成员作品尚未整理。</p>' : '')}${unlisted}</section>`;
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
      return `<section class="lt-section" aria-labelledby="collection-members"${searchable ? ' data-person-roster="collection"' : ''}><h2 id="collection-members">系列人物 <span class="lt-data">${members.length} 位</span></h2>${listBasis(collection)}${collection.memberGroups?.length ? '' : '<p class="lt-section-note">按编辑阅读顺序排列；成员顺序不表示连续师承或影响关系。</p>'}${searchable ? rosterSearchBar('collection-roster-list', '群像成员名录', '成员', members.length) : ''}<div id="collection-roster-list" data-reading-links>${memberRoster(collection, members, searchable)}</div></section>${relatedPeopleSection(collection)}`;
    },
    timeline: () => timeline(collection),
    relations: () => relations(collection, state, library),
    events: () => events(collection),
    works: () => works(collection, worksResult ?? { people: [], failedIds: [] }),
    route: () => routeView(collection, library),
  };
  return `<main class="lt-page lt-collection-page" id="main-content" tabindex="-1" data-study-footprint-bucket="collections" data-study-footprint-id="${escapeHtml(collection.id)}">${state.invalid.length ? `<aside class="lt-notice" role="status">无法识别页内参数：${state.invalid.map(escapeHtml).join('、')}。已保留系列内容，并使用可用视图。</aside>` : ''}<div class="lt-collection-hero lt-detail-hero">${collectionHero(collection, library)}<div class="lt-era-tabs lt-collection-tabs" role="tablist" aria-label="系列内容" data-collection-tabs>${views.map((view) => `<a id="collection-tab-${view}" role="tab" href="${collectionUrl(collection, { tab: view })}" data-site-link data-collection-tab="${view}" aria-controls="collection-view" aria-selected="${state.tab === view}" tabindex="${state.tab === view ? '0' : '-1'}">${COLLECTION_VIEW_NAMES[view]}</a>`).join('')}</div></div><div class="lt-collection-view" id="collection-view" role="tabpanel" aria-labelledby="collection-tab-${state.tab}" tabindex="-1">${content[state.tab]()}</div></main>`;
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
