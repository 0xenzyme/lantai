import type { CollectionSummary, EventRecord, PlaceDetail, PlaceKind, PlaceSummary } from '../types';
import { pageBanner } from './banner';
import {
  credibilityBadge,
  detailMeta,
  eventDates,
  linkedProse,
  relatedReading,
  sectionHeading,
  studyBookmarkButton,
} from './components';
import { collectionEntry } from './collections-directory';
import { loadPlace, type SiteLibrary } from './data';
import { eventRow } from './detail-rows';
import { directoryFacetRow, directoryFrame } from './directory-frame';
import { pageRange, parseDirectoryQuery, searchScore } from './discovery-state';
import { referenceDirectoryEntry } from './reference-directory';
import { escapeHtml } from './escape';
import { renderPlaceMap } from './place-map';
import { renderPlaceRoster } from './place-roster';

export const PLACE_KIND_NAMES: Record<PlaceKind, string> = {
  capital: '历代都城',
  city: '文化重镇',
  battlefield: '古战场',
  pass: '关隘要津',
  region: '地理区域',
};

function placeSearchScore(place: PlaceSummary, query: string): number {
  return searchScore(
    query,
    [place.name, place.modernName, place.modernName.replace(/^今/, ''), ...(place.aliases ?? [])],
    [place.region, place.summary],
  );
}

function comparePlaces(left: PlaceSummary, right: PlaceSummary, sort: string): number {
  if (sort === 'people') {
    return (
      right.personCount - left.personCount ||
      right.eventCount - left.eventCount ||
      left.name.localeCompare(right.name, 'zh-CN') ||
      left.id.localeCompare(right.id)
    );
  }
  if (sort === 'name') {
    return left.name.localeCompare(right.name, 'zh-CN') || left.id.localeCompare(right.id);
  }
  return (
    right.eventCount - left.eventCount ||
    right.personCount - left.personCount ||
    left.name.localeCompare(right.name, 'zh-CN') ||
    left.id.localeCompare(right.id)
  );
}

function renderDirectoryMap(places: PlaceSummary[]): string {
  if (places.length < 2) return '';
  const { html } = renderPlaceMap(places);
  return `<details class="lt-place-map-section lt-place-map-directory" data-disclosure="map">
    <summary>在地图上查看地名</summary>
    ${html}
  </details>`;
}

export function placesDirectory(library: SiteLibrary, search: string): string {
  const places = library.places ?? [];
  const allRegions = [...new Set(places.map((place) => place.region))].filter(Boolean);
  const allKinds = Object.keys(PLACE_KIND_NAMES) as PlaceKind[];
  const state = parseDirectoryQuery(
    search,
    {
      region: { values: allRegions },
      kind: { values: allKinds },
      sort: { values: ['events', 'people', 'name'] },
      view: { values: ['grid', 'list'] },
    },
    { sort: 'events', view: 'list' },
  );
  const selectedRegion = typeof state.values.region === 'string' ? state.values.region : '';
  const selectedKind = typeof state.values.kind === 'string' ? (state.values.kind as PlaceKind) : '';

  const regionCounts = new Map<string, number>();
  for (const place of places) {
    if (state.q && placeSearchScore(place, state.q) < 0) continue;
    if (selectedKind && place.kind !== selectedKind) continue;
    regionCounts.set(place.region, (regionCounts.get(place.region) ?? 0) + 1);
  }
  const availableRegions = allRegions
    .filter((region) => (regionCounts.get(region) ?? 0) > 0 || region === selectedRegion)
    .map((region) => ({ id: region, label: region, count: regionCounts.get(region) ?? 0 }));

  const kindCounts = new Map<PlaceKind, number>();
  for (const place of places) {
    if (state.q && placeSearchScore(place, state.q) < 0) continue;
    if (selectedRegion && place.region !== selectedRegion) continue;
    kindCounts.set(place.kind, (kindCounts.get(place.kind) ?? 0) + 1);
  }
  const availableKinds = allKinds
    .filter((kind) => (kindCounts.get(kind) ?? 0) > 0 || kind === selectedKind)
    .map((kind) => ({ id: kind, label: PLACE_KIND_NAMES[kind], count: kindCounts.get(kind) ?? 0 }));

  const filtered = places
    .map((place) => ({ place, score: state.q ? placeSearchScore(place, state.q) : 0 }))
    .filter(
      ({ place, score }) =>
        score >= 0 &&
        (!selectedRegion || place.region === selectedRegion) &&
        (!selectedKind || place.kind === selectedKind),
    )
    .sort((left, right) => {
      if (state.q && left.score !== right.score) return left.score - right.score;
      return comparePlaces(left.place, right.place, state.sort);
    })
    .map(({ place }) => place);

  const perPage = 24;
  const { start, end } = pageRange(filtered.length, state, perPage);
  const pageItems = filtered.slice(start, end);
  const filters =
    directoryFacetRow({
      path: '/places',
      key: 'region',
      label: '地理区域',
      state,
      compact: true,
      choices: [
        { id: '', label: '全部区域', count: availableRegions.reduce((sum, item) => sum + item.count, 0) },
        ...availableRegions,
      ],
    }) +
    directoryFacetRow({
      path: '/places',
      key: 'kind',
      label: '地名类型',
      state,
      compact: true,
      choices: [
        { id: '', label: '全部类型', count: availableKinds.reduce((sum, item) => sum + item.count, 0) },
        ...availableKinds,
      ],
    });
  const entries = pageItems
    .map((place) =>
      referenceDirectoryEntry({
        kind: 'place',
        grid: state.view === 'grid',
        href: `/places/${encodeURIComponent(place.id)}`,
        title: place.name,
        subtitle: place.modernName,
        scope: [place.region, PLACE_KIND_NAMES[place.kind]].join(' · '),
        stats: `${place.eventCount} 条事件 · ${place.personCount} 位人物`,
        aliases: place.aliases,
        summaryHtml: linkedProse(place, 'summary', place.summary),
      }),
    )
    .join('');
  return directoryFrame({
    kind: 'places',
    title: '一城千年',
    caption: `${places.length} 处历史地名 · ${allRegions.length} 个区域`,
    placeholder: '搜索古今地名、别名或区域',
    state,
    filters,
    active: [selectedRegion, selectedKind && PLACE_KIND_NAMES[selectedKind], state.q && `“${state.q}”`].filter(Boolean),
    count: filtered.length,
    unit: '处历史地名',
    sortOptions: [
      ['events', '事件最多'],
      ['people', '人物最多'],
      ['name', '地名拼音'],
    ],
    listLabel: '列表',
    perPage,
    results:
      entries &&
      `${renderDirectoryMap(filtered)}<div class="lt-reference-entries${state.view === 'grid' ? ' is-grid' : ''}">${entries}</div>`,
  });
}

function dynastyLabel(library: SiteLibrary, eraId: string): string {
  return (
    library.catalog?.dynasties?.find((item) => item.id === eraId)?.name ??
    library.eras.find((item) => item.id === eraId)?.name ??
    eraId
  );
}

function renderMapSection(place: PlaceDetail, places: PlaceSummary[]): string {
  const { html, nearby } = renderPlaceMap(places, place.id);
  const nearbyLinks = nearby
    .map(
      (item) =>
        `<a href="/places/${encodeURIComponent(item.id)}" data-site-link>${escapeHtml(item.name)}<span class="lt-data">${escapeHtml(item.modernName)}</span></a>`,
    )
    .join('');
  return `<section class="lt-section lt-place-map-section" aria-labelledby="place-map-title"><h2 id="place-map-title">空间形势</h2>${html}${nearbyLinks ? `<p class="lt-place-nearby"><span>邻近地名</span> ${nearbyLinks}</p>` : ''}</section>`;
}

function renderEraRoles(place: PlaceDetail, library: SiteLibrary): string {
  const roles = place.eraRoles ?? [];
  return `<section class="lt-section lt-place-roles-section" aria-labelledby="place-roles-title"><h2 id="place-roles-title">历代角色</h2>${
    roles.length
      ? `<p class="lt-place-era-roles">${roles
          .map(
            (item, i) =>
              `<span><a href="/eras/${encodeURIComponent(item.era)}" data-site-link data-era-id="${escapeHtml(item.era)}">${escapeHtml(dynastyLabel(library, item.era))}</a>${linkedProse(place, `role:${i}`, item.label)}</span>`,
          )
          .join('<span class="lt-meta-sep" aria-hidden="true">·</span>')}</p>`
      : '<p class="lt-section-note">尚未整理历代角色。</p>'
  }</section>`;
}

function renderEventItem(event: EventRecord): string {
  const yearHref = event.year !== 0 ? `/year/${event.year}` : '/year';
  const dates = escapeHtml(eventDates(event));
  const dateHtml =
    yearHref === '/year'
      ? `<span>${dates}</span>`
      : `<a class="lt-place-year-link" href="${yearHref}" data-site-link>${dates}</a>`;
  // 年份档位跟在年代下面，有注记时档位本身就是展开项。
  const badge = event.yearAccuracy && event.yearAccuracy !== 'unknown' ? credibilityBadge(event.yearAccuracy) : '';
  const note = !event.yearNote
    ? badge
    : `<details class="lt-year-note"><summary>${badge || '年份说明'}</summary><p>${escapeHtml(event.yearNote)}</p></details>`;
  return `<li class="lt-place-event-item">${eventRow(event, {
    dateHtml: `${dateHtml}${note ? `<span class="lt-place-event-accuracy">${note}</span>` : ''}`,
    titleClass: 'lt-place-event-title',
    excerpt: true,
    result: true,
  })}</li>`;
}

const PLACE_EVENTS_PAGE_SIZE = 20;

function renderEventsSection(place: PlaceDetail, activeEra: string): string {
  const filtered = (
    activeEra ? place.eventRecords.filter((event) => event.dynasties?.includes(activeEra)) : place.eventRecords
  )
    .slice()
    .sort(
      (left, right) => left.year - right.year || right.importance - left.importance || left.id.localeCompare(right.id),
    );
  const peopleCounts = new Map<string, number>();
  for (const ref of place.people) {
    for (const id of ref.eraIds ?? []) peopleCounts.set(id, (peopleCounts.get(id) ?? 0) + 1);
  }
  const choice = (href: string, label: string, count: string, current: boolean) =>
    `<a class="lt-facet-choice" href="${href}" data-site-link${current ? ' aria-current="page"' : ''}><span>${escapeHtml(label)}</span> <small>${escapeHtml(count)}</small></a>`;
  const base = `/places/${encodeURIComponent(place.id)}`;
  const chips =
    place.eraBreakdown.length > 0
      ? `<nav class="lt-place-era-chips" aria-label="按时期筛选事件与人物">${choice(
          `${base}#place-events-title`,
          '全部时期',
          `${place.eventRecords.length} 条 · ${place.people.length} 人`,
          !activeEra,
        )}${place.eraBreakdown
          .map((item) =>
            choice(
              `${base}?era=${encodeURIComponent(item.eraId)}#place-events-title`,
              item.eraName,
              `${item.eventCount} 条 · ${peopleCounts.get(item.eraId) ?? 0} 人`,
              activeEra === item.eraId,
            ),
          )
          .join('')}</nav>`
      : '';
  const rows = (events: EventRecord[]) =>
    `<ol class="lt-event-rows lt-place-event-timeline">${events.map(renderEventItem).join('')}</ol>`;
  return `<section class="lt-section lt-place-events-section" data-reading-links aria-labelledby="place-events-title">
    ${sectionHeading('一城千年事件脉络', {
      id: 'place-events-title',
      href: place.people.length ? '#place-people-title' : undefined,
      linkLabel: activeEra ? '查看同期人物' : '查看人物名录',
    })}
    ${chips}
    ${
      filtered.length
        ? `${rows(filtered.slice(0, PLACE_EVENTS_PAGE_SIZE))}${
            filtered.length > PLACE_EVENTS_PAGE_SIZE
              ? `<details class="lt-place-events-more" data-disclosure="more-events"><summary>展开其余 ${filtered.length - PLACE_EVENTS_PAGE_SIZE} 条事件</summary>${rows(filtered.slice(PLACE_EVENTS_PAGE_SIZE))}</details>`
              : ''
          }`
        : '<p class="lt-empty">当前筛选下暂未收录关联事件。</p>'
    }
  </section>`;
}

function renderCollectionsSection(place: PlaceDetail, library: SiteLibrary): string {
  if (!place.collectionRecords.length) return '';
  return `<section class="lt-section lt-place-collections-section" aria-labelledby="place-collections-title"><h2 id="place-collections-title">相关群像</h2><div class="lt-collection-roster lt-collection-roster-list"><div class="lt-collection-roster-columns" aria-hidden="true"><span>群像</span><span>主题与时代</span><span>简介</span></div>${place.collectionRecords
    .map((collection) => {
      const views = (collection as CollectionSummary & { views?: string[] }).views;
      const route = Array.isArray(views) && views.includes('route');
      return collectionEntry(
        collection,
        library,
        undefined,
        route
          ? `<a href="/collections/${encodeURIComponent(collection.id)}?tab=route" data-site-link>历史路线</a>`
          : '',
      );
    })
    .join('')}</div></section>`;
}

export function renderPlaceDetail(place: PlaceDetail, library: SiteLibrary, search: string): string {
  const requestedEra = new URLSearchParams(search).get('era');
  const era = place.eraBreakdown.find((item) => item.eraId === requestedEra);
  const activeEra = era?.eraId ?? '';
  const people = era ? place.people.filter((ref) => ref.eraIds?.includes(era.eraId)) : place.people;
  const invalidEra = requestedEra !== null && requestedEra !== '' && !activeEra;
  const eraLabel = era ? `${era.eraName} · ` : '';
  const hero = pageBanner({
    image: 'places',
    title: place.name,
    subtitle: place.summary,
    subtitleLinks: place.proseLinks?.summary,
    breadcrumb: `<div class="lt-detail-breadcrumb"><a class="lt-detail-return" href="/places" data-return-fallback="/places">← 返回地名目录</a><nav aria-label="面包屑"><ol><li><a href="/" data-site-link>首页</a></li><li><a href="/places" data-site-link>一城千年</a></li><li aria-current="page">${escapeHtml(place.name)}</li></ol></nav></div>`,
    body: detailMeta([
      escapeHtml(place.modernName),
      escapeHtml(PLACE_KIND_NAMES[place.kind]),
      escapeHtml(place.region),
      `<a href="#place-events-title" data-site-link>${escapeHtml(eraLabel)}${era?.eventCount ?? place.eventCount} 条事件</a>`,
      `<a class="lt-place-roster-jump" href="#place-people-title" data-site-link>${escapeHtml(eraLabel)}${people.length} 位人物</a>`,
      place.aliases.length
        ? `<span class="lt-place-hero-aliases">历史别名 ${place.aliases.map(escapeHtml).join('、')}</span>`
        : '',
    ]),
    actions: studyBookmarkButton({
      kind: 'place',
      id: place.id,
      title: place.name,
      href: `/places/${encodeURIComponent(place.id)}`,
      subtitle: [place.modernName, PLACE_KIND_NAMES[place.kind]].filter(Boolean).join(' · '),
    }),
    compact: true,
  });

  return `<main class="lt-page lt-place-detail-page lt-detail-page" id="main-content" tabindex="-1" data-study-footprint-bucket="places" data-study-footprint-id="${escapeHtml(place.id)}">
    ${invalidEra ? '<aside class="lt-notice" role="status">无法识别指定的时期参数，已显示全部时期。</aside>' : ''}
    <div class="lt-place-hero">${hero}</div>
    ${renderMapSection(place, library.places ?? [])}
    ${renderEraRoles(place, library)}
    ${renderEventsSection(place, activeEra)}
    ${relatedReading(place.relatedPaths)}
    ${renderPlaceRoster(people, place, era?.eraName)}
    ${renderCollectionsSection(place, library)}
  </main>`;
}

export async function placePage(id: string, library: SiteLibrary, search: string): Promise<string> {
  try {
    const place = await loadPlace(id);
    return renderPlaceDetail(place, library, search);
  } catch (error) {
    const notFound = error instanceof Error && error.message.includes('404');
    return `<main class="lt-page lt-state-page" id="main-content" tabindex="-1">
      <h1 tabindex="-1">${notFound ? '未找到该历史地名' : '暂时无法加载该历史地名'}</h1>
      <p>${notFound ? `「${escapeHtml(id)}」的链接可能已失效。` : '地名数据请求未完成，请重试。'}</p>
      <div class="lt-actions">
        ${notFound ? '' : `<button class="lt-button" type="button" data-retry-place="${escapeHtml(id)}">重试地名</button>`}
        <a class="lt-button lt-button-secondary" href="/places" data-site-link>返回一城千年</a>
        <a class="lt-button lt-button-secondary" href="/search" data-site-link>全站搜索</a>
      </div>
    </main>`;
  }
}
