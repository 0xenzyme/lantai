import type {
  CollectionSummary,
  ConceptSummary,
  EraSummary,
  EventRecord,
  PlaceSummary,
  ReadingPathSummary,
  SearchRecord,
  WorkSearchRecord,
} from '../types';
import { WORK_KIND_NAMES } from './collection';
import { entityLink, eventDates, lifeDates } from './components';
import { CONCEPT_CATEGORY_NAMES } from './concepts';
import { categoryName, eventRecords, type SiteLibrary } from './data';
import { collectionSearchScore, searchScore } from './discovery-state';
import { escapeHtml } from './escape';
import { formatYear } from './format';
import { icon } from './icons';
import { PLACE_KIND_NAMES } from './places';
import { parseTimeQuery, type ParsedTimeMatch } from './synchronicity';

export type SearchKind = 'all' | 'person' | 'event' | 'collection' | 'dynasty' | 'place' | 'concept' | 'work';

type SearchEntity =
  | SearchRecord
  | EventRecord
  | CollectionSummary
  | EraSummary
  | PlaceSummary
  | ConceptSummary
  | WorkSearchRecord
  | ReadingPathSummary;

function searchKey(value: SearchEntity): string {
  if ('authorId' in value) return `${value.authorId}:${value.id}`;
  return value.id;
}

function ranked<T extends SearchEntity>(values: T[], query: string, score: (value: T) => number): T[] {
  if (!query) return [];
  return values
    .map((value) => ({ value, score: score(value) }))
    .filter((item) => item.score >= 0)
    .sort((left, right) => left.score - right.score || searchKey(left.value).localeCompare(searchKey(right.value)))
    .map((item) => item.value);
}

function collectionHasWorksView(collection: CollectionSummary): boolean {
  const views = (collection as CollectionSummary & { views?: string[] }).views;
  if (Array.isArray(views)) return views.includes('works');
  return collection.category === 'literature' || collection.id === 'tang-song-ba-da-jia' || collection.id === 'san-cao';
}

export function searchPage(query: string, type: SearchKind, library: SiteLibrary, invalidType = false): string {
  const needle = query.trim();
  const people =
    type === 'all' || type === 'person'
      ? ranked(
          [
            ...new Map(
              library.people.filter((person) => person.kind !== 'event').map((person) => [person.id, person]),
            ).values(),
          ],
          needle,
          (person) =>
            searchScore(
              needle,
              [person.name, person.display, ...(person.aliases ?? [])],
              [
                ...(person.tags ?? []),
                person.title ?? '',
                person.bio ?? '',
                ...(person.categories ?? []),
                ...(person.categories ?? []).map((id) => categoryName(library, id)),
              ],
            ),
        ).slice(0, 50)
      : [];
  const events =
    type === 'all' || type === 'event'
      ? ranked(eventRecords(library), needle, (event) =>
          searchScore(
            needle,
            [event.name, event.display, ...(event.aliases ?? [])],
            [event.place ?? '', event.placeNow ?? '', event.desc ?? '', ...(event.tags ?? [])],
          ),
        ).slice(0, 50)
      : [];
  const collections =
    type === 'all' || type === 'collection'
      ? ranked(library.collections, needle, (collection) =>
          collectionSearchScore(
            needle,
            [collection.name, ...(collection.aliases ?? [])],
            collection.memberSearchTerms ?? [],
            [collection.summary, ...(collection.tags ?? [])],
          ),
        ).slice(0, 50)
      : [];
  const eras =
    type === 'all' || type === 'dynasty'
      ? ranked(library.eras, needle, (era) =>
          searchScore(needle, [era.name, ...(era.aliases ?? [])], [era.summary ?? '']),
        ).slice(0, 50)
      : [];
  const places =
    type === 'all' || type === 'place'
      ? ranked(library.places ?? [], needle, (place) =>
          searchScore(
            needle,
            [place.name, place.modernName, place.modernName.replace(/^今/, ''), ...(place.aliases ?? [])],
            [place.region, place.summary],
          ),
        ).slice(0, 50)
      : [];
  const concepts =
    type === 'all' || type === 'concept'
      ? ranked(library.concepts ?? [], needle, (concept) =>
          searchScore(needle, [concept.name, ...(concept.aliases ?? [])], [concept.summary]),
        ).slice(0, 50)
      : [];
  const works =
    type === 'all' || type === 'work'
      ? ranked(library.works ?? [], needle, (work) =>
          searchScore(needle, [work.title], [work.authorName, work.note ?? '']),
        ).slice(0, 50)
      : [];
  const paths =
    type === 'all'
      ? ranked(library.paths ?? [], needle, (path) =>
          searchScore(needle, [path.title, path.question], [path.summary, ...(path.tags ?? [])]),
        ).slice(0, 50)
      : [];
  const conceptJumpMatches =
    type === 'all' && needle
      ? ranked(library.concepts ?? [], needle, (concept) =>
          searchScore(needle, [concept.name, ...(concept.aliases ?? [])], []),
        ).slice(0, 6)
      : [];
  const placeJumpMatches =
    type === 'all' && needle
      ? ranked(library.places ?? [], needle, (place) =>
          searchScore(
            needle,
            [place.name, place.modernName, place.modernName.replace(/^今/, ''), ...(place.aliases ?? [])],
            [],
          ),
        ).slice(0, 6)
      : [];
  const timeMatches: ParsedTimeMatch[] =
    type === 'all' && needle ? parseTimeQuery(needle, library.reignTitles ?? []) : [];
  const count =
    timeMatches.length +
    people.length +
    events.length +
    collections.length +
    eras.length +
    places.length +
    concepts.length +
    works.length +
    paths.length;
  const tabs: Array<[SearchKind, string]> = [
    ['all', '全部'],
    ['person', '人物'],
    ['event', '事件'],
    ['collection', '群像'],
    ['dynasty', '朝代'],
    ['place', '地名'],
    ['concept', '制度'],
    ['work', '作品'],
  ];
  const section = (title: string, content: string, length: number) =>
    `<section class="lt-section lt-search-group"><h2>${title} <span>${length}</span></h2>${content}</section>`;
  const timeJumpPanel = timeMatches.length
    ? `<section class="lt-section lt-search-time-jump" aria-labelledby="search-time-jump-title"><h2 id="search-time-jump-title">直达那一年 <span>${timeMatches.length}</span></h2><div class="lt-search-time-jump-list">${timeMatches
        .map((match) => {
          const reignRange = match.reignTitle
            ? `${match.reignTitle.polity ? '' : ''}${formatYear(match.reignTitle.from, 'exact', false)}—${formatYear(match.reignTitle.to)}`
            : '';
          const note = match.reignTitle?.note ? ` · ${match.reignTitle.note}` : '';
          return `<article class="lt-search-time-jump-card"><div class="lt-search-time-jump-copy"><a class="lt-search-time-jump-title" href="/year/${match.year}" data-site-link>${escapeHtml(match.label)}</a><p class="lt-data">${match.reignTitle ? escapeHtml(`年号起止：${reignRange}${note}`) : escapeHtml(`查看 ${formatYear(match.year)} 的政权年号、当年大事与在世人物`)}</p></div><a class="lt-button" href="/year/${match.year}" data-site-link><span>查看 ${escapeHtml(formatYear(match.year))}</span>${icon('arrow-right')}</a></article>`;
        })
        .join('')}</div></section>`
    : '';
  const conceptJumpPanel = conceptJumpMatches.length
    ? `<section class="lt-section lt-search-concept-jump" aria-labelledby="search-concept-jump-title"><h2 id="search-concept-jump-title">制度切片直达 <span>${conceptJumpMatches.length}</span></h2><div class="lt-search-concept-jump-list">${conceptJumpMatches
        .map(
          (concept) =>
            `<article class="lt-search-concept-jump-card"><div class="lt-search-concept-jump-copy"><div class="lt-search-concept-jump-head"><a class="lt-search-concept-jump-title" href="/concepts/${encodeURIComponent(concept.id)}" data-site-link>${escapeHtml(concept.name)}</a><span class="lt-tag">${escapeHtml(CONCEPT_CATEGORY_NAMES[concept.category])}</span></div><p class="lt-data">${concept.aliases?.length ? `别名：${concept.aliases.slice(0, 4).map(escapeHtml).join('、')} · ` : ''}${concept.proponentCount + concept.opponentCount} 位代表人物 · ${concept.eventCount} 条关联事件</p><p class="lt-search-concept-jump-summary">${escapeHtml(concept.summary)}</p></div><a class="lt-button" href="/concepts/${encodeURIComponent(concept.id)}" data-site-link><span>查看制度脉络</span>${icon('arrow-right')}</a></article>`,
        )
        .join('')}</div></section>`
    : '';
  const placeJumpPanel = placeJumpMatches.length
    ? `<section class="lt-section lt-search-place-jump" aria-labelledby="search-place-jump-title"><h2 id="search-place-jump-title">一城千年直达 <span>${placeJumpMatches.length}</span></h2><div class="lt-search-place-jump-list">${placeJumpMatches
        .map(
          (place) =>
            `<article class="lt-search-place-jump-card"><div class="lt-search-place-jump-copy"><div class="lt-search-place-jump-head"><a class="lt-search-place-jump-title" href="/places/${encodeURIComponent(place.id)}" data-site-link>${escapeHtml(place.name)}</a><span class="lt-tag">${escapeHtml(PLACE_KIND_NAMES[place.kind])}</span><span class="lt-tag">${escapeHtml(place.region)}</span></div><p class="lt-data">${escapeHtml(place.modernName)}${place.aliases.length ? ` · 别名：${place.aliases.slice(0, 4).map(escapeHtml).join('、')}` : ''} · ${place.eventCount} 条事件 · ${place.personCount} 位人物</p></div><a class="lt-button" href="/places/${encodeURIComponent(place.id)}" data-site-link><span>查看一城千年</span>${icon('arrow-right')}</a></article>`,
        )
        .join('')}</div></section>`
    : '';
  const renderPersonCard = (person: SearchRecord) => {
    const matchedCollections = library.collections.filter(
      (collection) =>
        collection.memberIds?.includes(person.id) ??
        collection.featuredMembers.some((member) => member.id === person.id),
    );
    return `<article>${entityLink('person', person.id, person.display || person.name)}<p class="lt-data">${lifeDates({ birth: person.birth, birthAccuracy: person.birthAccuracy ?? 'unknown', death: person.death, deathAccuracy: person.deathAccuracy ?? 'unknown' })}</p><p>${escapeHtml(person.title ?? person.bio ?? '')}</p>${matchedCollections.length ? `<div class="lt-search-card-collections">${matchedCollections.map((collection) => `<a class="lt-tag" href="/collections/${encodeURIComponent(collection.id)}" data-site-link>${escapeHtml(collection.name)}</a>`).join('')}</div>` : ''}<div class="lt-search-card-actions"><a class="lt-search-compare-link" href="/compare?people=${encodeURIComponent(person.id)}" data-site-link>加入对比台 ${icon('arrow-right')}</a></div></article>`;
  };
  const renderPlaceCard = (place: PlaceSummary) =>
    `<article><a href="/places/${encodeURIComponent(place.id)}" data-site-link><h3>${escapeHtml(place.name)}</h3></a><p class="lt-data">${escapeHtml(place.modernName)} · ${escapeHtml(PLACE_KIND_NAMES[place.kind])} · ${escapeHtml(place.region)}</p>${place.aliases.length ? `<p class="lt-data">别名：${place.aliases.map(escapeHtml).join('、')}</p>` : ''}<p>${escapeHtml(place.summary)}</p><p class="lt-data">${place.eventCount} 条事件 · ${place.personCount} 位人物</p></article>`;
  const renderConceptCard = (concept: ConceptSummary) =>
    `<article><a href="/concepts/${encodeURIComponent(concept.id)}" data-site-link><h3>${escapeHtml(concept.name)}</h3></a><p class="lt-data">${escapeHtml(CONCEPT_CATEGORY_NAMES[concept.category])}${concept.aliases?.length ? ` · 别名：${concept.aliases.map(escapeHtml).join('、')}` : ''}</p><p>${escapeHtml(concept.summary)}</p><p class="lt-data">${concept.proponentCount + concept.opponentCount} 位代表人物 · ${concept.eventCount} 条关联事件</p></article>`;
  const renderPathCard = (path: ReadingPathSummary) =>
    `<article><a href="/paths/${encodeURIComponent(path.id)}" data-site-link><h3>${escapeHtml(path.title)}</h3></a><p class="lt-data">${escapeHtml(path.question)}</p><p>${escapeHtml(path.summary)}</p><p class="lt-data">${path.stepCount} 步导读 · 约 ${path.readingMinutes} 分钟</p></article>`;
  const collectionsById = new Map(library.collections.map((collection) => [collection.id, collection]));
  const renderWorkCard = (work: WorkSearchRecord) => {
    const kindLabel = work.kind ? (WORK_KIND_NAMES[work.kind] ?? work.kind) : '';
    const yearLabel = work.year !== undefined ? formatYear(work.year, work.yearAccuracy) : '创作年未记录';
    const worksCollections = work.collectionIds
      .map((cid) => collectionsById.get(cid))
      .filter((collection): collection is CollectionSummary =>
        Boolean(collection && collectionHasWorksView(collection)),
      );
    return `<article class="lt-search-work-card"><div class="lt-search-work-head"><h3>${escapeHtml(work.title)}</h3>${kindLabel ? `<span class="lt-tag">${escapeHtml(kindLabel)}</span>` : ''}</div><p class="lt-data">作者：${entityLink('person', work.authorId, work.authorName)} · ${escapeHtml(yearLabel)}</p>${work.note ? `<p>${escapeHtml(work.note)}</p>` : ''}${
      worksCollections.length
        ? `<div class="lt-search-card-collections">${worksCollections
            .map(
              (collection) =>
                `<a class="lt-tag" href="/collections/${encodeURIComponent(collection.id)}?tab=works" data-site-link>${escapeHtml(collection.name)} · 作品导读</a>`,
            )
            .join('')}</div>`
        : ''
    }</article>`;
  };
  return `<main class="lt-page" id="main-content" tabindex="-1">${invalidType ? '<aside class="lt-notice" role="status">已忽略无法识别的搜索类型，当前显示全部结果。</aside>' : ''}<div class="lt-search-heading"><h1 tabindex="-1">搜索</h1><form action="/search" method="get" role="search" data-native-form><label for="search-page-query">全站搜索</label><div><input id="search-page-query" type="search" name="q" value="${escapeHtml(query)}" placeholder="搜索人物、事件、群像、朝代、地名、制度、作品或年份……" required /><input type="hidden" name="type" value="${type}" /><button type="submit" class="lt-button">搜索</button></div></form></div><nav class="lt-search-tabs" aria-label="搜索结果类型">${tabs.map(([id, label]) => `<a href="/search?q=${encodeURIComponent(query)}&type=${id}" data-site-link ${type === id ? 'aria-current="page"' : ''}>${label}</a>`).join('')}</nav>${!needle ? '<p>输入姓名、事件、群像、朝代、古今地名、制度、作品、公元年份或年号（如 755、前221、青苗法、前赤壁赋、长安）开始搜索。</p>' : `<p aria-live="polite">「${escapeHtml(query)}」共找到 ${count} 条结果${count >= 50 ? '（按类型最多显示 50 条）' : ''}。</p>${count === 0 ? '<section class="lt-empty-results"><h2>没有符合当前条件的结果</h2><p>尝试更换关键词，或切换到其他实体类型。</p><a class="lt-button" href="/search" data-site-link>清除搜索</a></section>' : ''}${timeJumpPanel}${conceptJumpPanel}${placeJumpPanel}${(type === 'all' || type === 'concept') && concepts.length ? section('制度与概念', `<div class="lt-search-results">${concepts.map(renderConceptCard).join('')}</div>`, concepts.length) : ''}${(type === 'all' || type === 'work') && works.length ? section('作品', `<div class="lt-search-results">${works.map(renderWorkCard).join('')}</div>`, works.length) : ''}${(type === 'all' || type === 'person') && people.length ? section('人物', `<div class="lt-search-results">${people.map(renderPersonCard).join('')}</div>`, people.length) : ''}${(type === 'all' || type === 'event') && events.length ? section('事件', `<div class="lt-search-results">${events.map((event) => `<article>${entityLink('event', event.id, event.display || event.name)}<p class="lt-data">${eventDates(event)}</p><p>${escapeHtml(event.desc ?? '')}</p></article>`).join('')}</div>`, events.length) : ''}${(type === 'all' || type === 'collection') && collections.length ? section('群像', `<div class="lt-search-results">${collections.map((collection) => `<article><a href="/collections/${encodeURIComponent(collection.id)}"><h3>${escapeHtml(collection.name)}</h3></a><p>${escapeHtml(collection.summary)}</p><p class="lt-data">${collection.memberCount} 位系列人物</p></article>`).join('')}</div>`, collections.length) : ''}${(type === 'all' || type === 'dynasty') && eras.length ? section('朝代', `<div class="lt-search-results">${eras.map((era) => `<article><a href="/eras/${encodeURIComponent(era.id)}" data-era-id="${escapeHtml(era.id)}"><h3>${escapeHtml(era.name)}</h3></a><p class="lt-data">${era.from < 0 ? `前 ${-era.from}` : era.from}—${era.to < 0 ? `前 ${-era.to}` : era.to} 年</p><p>${escapeHtml(era.summary ?? '时代资料尚未整理。')}</p></article>`).join('')}</div>`, eras.length) : ''}${(type === 'all' || type === 'place') && places.length ? section('地名', `<div class="lt-search-results">${places.map(renderPlaceCard).join('')}</div>`, places.length) : ''}${type === 'all' && paths.length ? section('问题切片导读', `<div class="lt-search-results">${paths.map(renderPathCard).join('')}</div>`, paths.length) : ''}`}</main>`;
}
