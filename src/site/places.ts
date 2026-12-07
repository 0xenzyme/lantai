import type {
  CollectionSummary,
  EventRecord,
  PlaceDetail,
  PlaceKind,
  PlacePersonRef,
  PlacePersonRole,
  PlaceSummary,
} from '../types';
import { pageBanner } from './banner';
import {
  accuracyNote,
  entityLink,
  eventDates,
  eventType,
  lifeDates,
  sectionHeading,
  studyBookmarkButton,
} from './components';
import { collectionCategoryName, loadPlace, type SiteLibrary } from './data';
import {
  directoryUrl,
  filterSummary,
  invalidNotice,
  pageRange,
  pagination,
  parseDirectoryQuery,
  searchScore,
  type DirectoryQuery,
} from './discovery-state';
import { escapeHtml } from './escape';
import { formatYear } from './format';
import { icon } from './icons';

export const PLACE_KIND_NAMES: Record<PlaceKind, string> = {
  capital: '历代都城',
  city: '文化重镇',
  battlefield: '古战场',
  pass: '关隘要津',
  region: '地理区域',
};

const PLACE_PERSON_ROLE_NAMES: Record<PlacePersonRole, string> = {
  event: '事件参与',
  experience: '个人经历',
  active: '主要活动',
  origin: '籍贯出身',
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

function placeDirectoryCard(place: PlaceSummary, view: string): string {
  const href = `/places/${encodeURIComponent(place.id)}`;
  const aliases = place.aliases.length
    ? `<p class="lt-place-aliases"><span>别名：</span>${place.aliases.map(escapeHtml).join('、')}</p>`
    : '';
  return `<article class="lt-place-card ${view === 'list' ? 'lt-place-card-row' : ''}">
    <div class="lt-place-card-head">
      <div class="lt-place-card-titles">
        <h3><a href="${href}" data-site-link>${escapeHtml(place.name)}</a></h3>
        <p class="lt-place-modern">${escapeHtml(place.modernName)}</p>
      </div>
      <div class="lt-tags">
        <span class="lt-tag">${escapeHtml(PLACE_KIND_NAMES[place.kind])}</span>
        <span class="lt-tag">${escapeHtml(place.region)}</span>
      </div>
    </div>
    ${aliases}
    <p class="lt-card-summary">${escapeHtml(place.summary)}</p>
    <footer class="lt-directory-card-footer lt-place-card-footer">
      <span class="lt-data">${place.eventCount} 条事件 · ${place.personCount} 位人物</span>
      <a href="${href}" data-site-link>一城千年 ${icon('arrow-up-right')}</a>
    </footer>
  </article>`;
}

function filterChips(
  label: string,
  param: 'region' | 'kind',
  allLabel: string,
  options: Array<{ value: string; label: string; count: number }>,
  state: DirectoryQuery,
): string {
  const selected = typeof state.values[param] === 'string' ? state.values[param] : '';
  return `<div class="lt-place-chip-group">
    <span class="lt-place-chip-label">${escapeHtml(label)}</span>
    <nav class="lt-collection-chips" aria-label="${escapeHtml(label)}">
      <a href="${escapeHtml(directoryUrl('/places', state, { [param]: undefined, page: 1 }))}" data-site-link ${!selected ? 'aria-current="page"' : ''}>${escapeHtml(allLabel)}</a>
      ${options
        .map(
          (item) =>
            `<a href="${escapeHtml(directoryUrl('/places', state, { [param]: item.value, page: 1 }))}" data-site-link ${selected === item.value ? 'aria-current="page"' : ''}>${escapeHtml(item.label)} <span class="lt-chip-count">${item.count}</span></a>`,
        )
        .join('')}
    </nav>
  </div>`;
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
    { sort: 'events', view: 'grid' },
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
    .map((region) => ({ value: region, label: region, count: regionCounts.get(region) ?? 0 }));

  const kindCounts = new Map<PlaceKind, number>();
  for (const place of places) {
    if (state.q && placeSearchScore(place, state.q) < 0) continue;
    if (selectedRegion && place.region !== selectedRegion) continue;
    kindCounts.set(place.kind, (kindCounts.get(place.kind) ?? 0) + 1);
  }
  const availableKinds = allKinds
    .filter((kind) => (kindCounts.get(kind) ?? 0) > 0 || kind === selectedKind)
    .map((kind) => ({ value: kind, label: PLACE_KIND_NAMES[kind], count: kindCounts.get(kind) ?? 0 }));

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
  const summary = filterSummary(state);
  const sortOptions: Array<[string, string]> = [
    ['events', '事件最多'],
    ['people', '人物最多'],
    ['name', '地名拼音'],
  ];

  const searchFormHtml = `<form class="lt-directory-search" action="/places" method="get" role="search" data-native-form>
    <label for="directory-query">检索古今地名</label>
    <div>
      <input id="directory-query" name="q" type="search" value="${escapeHtml(state.q)}" placeholder="搜索长安、汴京、开封、关中、古战场……" />
      ${selectedRegion ? `<input type="hidden" name="region" value="${escapeHtml(selectedRegion)}" />` : ''}
      ${selectedKind ? `<input type="hidden" name="kind" value="${escapeHtml(selectedKind)}" />` : ''}
      <input type="hidden" name="sort" value="${escapeHtml(state.sort)}" />
      <input type="hidden" name="view" value="${escapeHtml(state.view)}" />
      <button type="submit" class="lt-button">检索</button>
    </div>
  </form>`;

  const emptyState =
    filtered.length === 0
      ? `<section class="lt-empty-results"><h2>没有符合当前条件的历史地名</h2><p>可以清除关键词或切换区域与类型筛选。</p><a class="lt-button" href="/places" data-site-link>重置筛选</a></section>`
      : pageItems.length === 0
        ? `<section class="lt-empty-results"><h2>这一页没有结果</h2><p>当前筛选共有 ${filtered.length} 个地名，请求的第 ${state.page} 页超出范围。</p><a class="lt-button" href="${escapeHtml(directoryUrl('/places', state, { page: 1 }))}" data-site-link>回到第 1 页</a></section>`
        : '';

  return `<main class="lt-page lt-directory-page lt-places-directory-page" id="main-content" tabindex="-1">
    ${pageBanner({
      image: 'eras',
      title: '一城千年',
      subtitle: '以历史都城、文化重镇、关隘要津与古战场为坐标，纵览同一方水土上历朝兴替、战事转折与人物行迹。',
      breadcrumb: `<p class="lt-page-banner-breadcrumb"><a href="/" data-site-link>兰台</a> / 一城千年</p>`,
      body: searchFormHtml,
    })}
    ${invalidNotice(state)}
    <section class="lt-place-filters" aria-label="地名筛选">
      ${filterChips('地理区域', 'region', '全部区域', availableRegions, state)}
      ${filterChips('地名类型', 'kind', '全部类型', availableKinds, state)}
    </section>
    <div class="lt-directory-toolbar">
      <p aria-live="polite"><strong>${filtered.length}</strong> 处历史地名${summary ? ` · ${summary}` : ''}</p>
      <label>排序<select data-directory-param="sort">${sortOptions
        .map(
          ([value, label]) =>
            `<option value="${escapeHtml(value)}" ${state.sort === value ? 'selected' : ''}>${escapeHtml(label)}</option>`,
        )
        .join('')}</select></label>
      <label>视图<select data-directory-param="view">
        <option value="grid" ${state.view === 'grid' ? 'selected' : ''}>卡片</option>
        <option value="list" ${state.view === 'list' ? 'selected' : ''}>列表</option>
      </select></label>
      <a href="/places" data-site-link>重置</a>
    </div>
    ${emptyState || `<div class="lt-places-grid ${state.view === 'list' ? 'is-list' : ''}">${pageItems.map((place) => placeDirectoryCard(place, state.view)).join('')}</div>`}
    ${pagination('/places', state, filtered.length, perPage)}
  </main>`;
}

function dynastyLabel(library: SiteLibrary, eraId: string): string {
  return (
    library.catalog?.dynasties?.find((item) => item.id === eraId)?.name ??
    library.eras.find((item) => item.id === eraId)?.name ??
    eraId
  );
}

function renderEraRoles(place: PlaceDetail, library: SiteLibrary): string {
  const roles = place.eraRoles ?? [];
  return `<section class="lt-section lt-detail-card lt-place-roles-section" aria-labelledby="place-roles-title">
    ${sectionHeading('历代角色与简介', { id: 'place-roles-title' })}
    <p class="lt-prose">${escapeHtml(place.summary)}</p>
    ${
      roles.length
        ? `<ol class="lt-place-era-roles">${roles
            .map(
              (item) =>
                `<li><a class="lt-tag" href="/eras/${encodeURIComponent(item.era)}" data-site-link data-era-id="${escapeHtml(item.era)}">${escapeHtml(dynastyLabel(library, item.era))}</a><span>${escapeHtml(item.label)}</span></li>`,
            )
            .join('')}</ol>`
        : ''
    }
  </section>`;
}

function renderEventItem(event: EventRecord): string {
  const firstParagraph = event.desc?.split('\n')[0]?.trim();
  const yearHref = event.year !== 0 ? `/year/${event.year}` : '/year';
  return `<li class="lt-place-event-item">
    <div class="lt-place-event-year-col">
      <a class="lt-place-year-link" href="${yearHref}" data-site-link>${escapeHtml(eventDates(event))}</a>
    </div>
    <div class="lt-place-event-body">
      <div class="lt-place-event-heading">
        ${entityLink('event', event.id, event.display || event.name, 'lt-place-event-title')}
        ${eventType(event)}
        ${event.place ? `<span class="lt-data lt-place-event-spot">${escapeHtml(event.place)}</span>` : ''}
      </div>
      ${accuracyNote(event.yearAccuracy, event.yearNote)}
      ${firstParagraph ? `<p class="lt-place-event-desc">${escapeHtml(firstParagraph)}</p>` : ''}
      ${event.result ? `<p class="lt-place-event-result"><strong>结果：</strong>${escapeHtml(event.result)}</p>` : ''}
    </div>
  </li>`;
}

function renderEventsSection(place: PlaceDetail, activeEra: string): string {
  const filtered = (
    activeEra ? place.eventRecords.filter((event) => event.dynasties?.includes(activeEra)) : place.eventRecords
  )
    .slice()
    .sort(
      (left, right) => left.year - right.year || right.importance - left.importance || left.id.localeCompare(right.id),
    );
  const chips =
    place.eraBreakdown.length > 0
      ? `<nav class="lt-collection-chips lt-place-era-chips" aria-label="按朝代筛选事件">
          <a href="/places/${encodeURIComponent(place.id)}" data-site-link ${!activeEra ? 'aria-current="page"' : ''}>全部时期 <span class="lt-chip-count">${place.eventRecords.length}</span></a>
          ${place.eraBreakdown
            .map(
              (item) =>
                `<a href="/places/${encodeURIComponent(place.id)}?era=${encodeURIComponent(item.eraId)}" data-site-link ${activeEra === item.eraId ? 'aria-current="page"' : ''}>${escapeHtml(item.eraName)} <span class="lt-chip-count">${item.eventCount}</span></a>`,
            )
            .join('')}
        </nav>`
      : '';
  return `<section class="lt-section lt-detail-card lt-place-events-section" aria-labelledby="place-events-title">
    ${sectionHeading('一城千年事件脉络', {
      id: 'place-events-title',
      description: '按起始年份排列站内关联至此地的重要战事与历史事件，年份可直达当年共时切片。',
    })}
    ${chips}
    ${
      filtered.length
        ? `<ol class="lt-place-event-timeline">${filtered.map(renderEventItem).join('')}</ol>`
        : '<p class="lt-empty">当前筛选下暂未收录关联事件。</p>'
    }
  </section>`;
}

function renderPlacePersonCard(ref: PlacePersonRef): string {
  const { person } = ref;
  const name = person.display || person.name;
  const roleBadges = ref.roles
    .map(
      (role) =>
        `<span class="lt-tag lt-place-role-tag" data-place-person-role="${escapeHtml(role)}">${escapeHtml(PLACE_PERSON_ROLE_NAMES[role])}</span>`,
    )
    .join('');
  const sampleYear =
    ref.sampleYear !== undefined && ref.sampleYear !== 0
      ? `<a class="lt-place-sample-year" href="/year/${ref.sampleYear}" data-site-link>${escapeHtml(formatYear(ref.sampleYear))}</a>`
      : ref.sampleYear !== undefined
        ? `<span class="lt-data">${escapeHtml(formatYear(ref.sampleYear))}</span>`
        : '';
  return `<article class="lt-place-person-card">
    <div class="lt-place-person-head">
      <div>
        <h3>${entityLink('person', person.id, name)}</h3>
        <p class="lt-data">${lifeDates(person)}</p>
      </div>
      <div class="lt-tags">${roleBadges}</div>
    </div>
    ${person.title ? `<p class="lt-place-person-title">${escapeHtml(person.title)}</p>` : ''}
    ${
      sampleYear || ref.sampleNote
        ? `<p class="lt-place-person-sample">${sampleYear}${sampleYear && ref.sampleNote ? ' · ' : ''}${ref.sampleNote ? escapeHtml(ref.sampleNote) : ''}</p>`
        : ''
    }
    <div class="lt-place-person-actions">
      <a class="lt-place-compare-link" href="/compare?people=${encodeURIComponent(person.id)}" data-site-link>加入对比台 ${icon('arrow-right')}</a>
    </div>
  </article>`;
}

function renderPeopleSection(place: PlaceDetail): string {
  const comparePreset =
    place.people.length >= 2
      ? `/compare?people=${place.people
          .slice(0, 4)
          .map((item) => encodeURIComponent(item.person.id))
          .join(',')}`
      : undefined;
  return `<section class="lt-section lt-detail-card lt-place-people-section" aria-labelledby="place-people-title">
    ${sectionHeading('走过此城的人物', {
      id: 'place-people-title',
      description: '依据籍贯、个人经历与事件参与聚合，同一人物可在此地留下多重印记。',
      href: comparePreset,
      linkLabel: comparePreset ? '对比前几位人物' : undefined,
    })}
    ${
      place.people.length
        ? `<div class="lt-place-people-grid">${place.people.map(renderPlacePersonCard).join('')}</div>`
        : '<p class="lt-empty">暂未收录与此地直接关联的人物。</p>'
    }
  </section>`;
}

function renderCollectionCard(collection: CollectionSummary, library: SiteLibrary): string {
  const category = collectionCategoryName(library, collection.category);
  const views = (collection as CollectionSummary & { views?: string[] }).views;
  const hasRoute = Array.isArray(views) && views.includes('route');
  return `<article class="lt-place-collection-card">
    <div class="lt-tags"><span class="lt-tag">${escapeHtml(category)}</span><span class="lt-data">${collection.memberCount} 位人物</span></div>
    <h3><a href="/collections/${encodeURIComponent(collection.id)}" data-site-link>${escapeHtml(collection.name)}</a></h3>
    <p>${escapeHtml(collection.summary)}</p>
    <div class="lt-place-collection-actions">
      <a href="/collections/${encodeURIComponent(collection.id)}" data-site-link>进入群像 ${icon('arrow-up-right')}</a>
      ${hasRoute ? `<a href="/collections/${encodeURIComponent(collection.id)}?tab=route" data-site-link>直达历史路线 ${icon('arrow-right')}</a>` : ''}
    </div>
  </article>`;
}

function renderCollectionsSection(place: PlaceDetail, library: SiteLibrary): string {
  if (!place.collectionRecords.length) return '';
  return `<section class="lt-section lt-detail-card lt-place-collections-section" aria-labelledby="place-collections-title">
    ${sectionHeading('相关群像', {
      id: 'place-collections-title',
      description: '包含此地历史路线节点或关联事件的专题群像。',
    })}
    <div class="lt-place-collections-grid">${place.collectionRecords
      .map((collection) => renderCollectionCard(collection, library))
      .join('')}</div>
  </section>`;
}

export function renderPlaceDetail(place: PlaceDetail, library: SiteLibrary, search: string): string {
  const requestedEra = new URLSearchParams(search).get('era');
  const validEraIds = new Set(place.eraBreakdown.map((item) => item.eraId));
  const activeEra = requestedEra && validEraIds.has(requestedEra) ? requestedEra : '';
  const invalidEra = requestedEra !== null && requestedEra !== '' && !activeEra;
  const aliasesLine = place.aliases.length
    ? `<p class="lt-place-hero-aliases"><span>历史别名：</span>${place.aliases.map(escapeHtml).join('、')}</p>`
    : '';
  const hero = pageBanner({
    image: 'eras',
    title: place.name,
    subtitle: place.modernName,
    breadcrumb: `<div class="lt-detail-breadcrumb"><a class="lt-detail-return" href="/places" data-return-fallback="/places">← 返回一城千年</a><nav aria-label="面包屑"><ol><li><a href="/" data-site-link>首页</a></li><li><a href="/places" data-site-link>一城千年</a></li><li aria-current="page">${escapeHtml(place.name)}</li></ol></nav></div>`,
    body: `<div class="lt-place-hero-meta">
      <div class="lt-tags">
        <span class="lt-tag">${escapeHtml(PLACE_KIND_NAMES[place.kind])}</span>
        <span class="lt-tag">${escapeHtml(place.region)}</span>
        <span class="lt-tag lt-place-stat-tag">${place.eventCount} 条事件</span>
        <span class="lt-tag lt-place-stat-tag">${place.personCount} 位人物</span>
      </div>
      ${aliasesLine}
      <div class="lt-study-hero-actions">${studyBookmarkButton({
        kind: 'place',
        id: place.id,
        title: place.name,
        href: `/places/${encodeURIComponent(place.id)}`,
        subtitle: [place.modernName, PLACE_KIND_NAMES[place.kind]].filter(Boolean).join(' · '),
      })}</div>
    </div>`,
    tone: 'paper',
  });

  return `<main class="lt-page lt-place-detail-page" id="main-content" tabindex="-1" data-study-footprint-bucket="places" data-study-footprint-id="${escapeHtml(place.id)}">
    ${invalidEra ? '<aside class="lt-notice" role="status">无法识别指定的时期参数，已显示全部时期事件。</aside>' : ''}
    <div class="lt-place-hero lt-detail-hero">${hero}</div>
    <div class="lt-place-detail-stack">
      ${renderEraRoles(place, library)}
      ${renderEventsSection(place, activeEra)}
      ${renderPeopleSection(place)}
      ${renderCollectionsSection(place, library)}
    </div>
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
