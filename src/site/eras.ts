import type { DynastyGroup, EraDetail, EraSummary } from '../types';
import { timelinePath } from '../timeline-state';
import { pageBanner } from './banner';
import { linkedProse, entityLink, eventDates, lifeDates, relatedReading, sourceList } from './components';
import { collectionCategoryName, loadEra, type SiteLibrary } from './data';
import { collectionCard, personDirectoryCard, eventDirectoryCard } from './directory-cards';
import { directoryFacetRow, directoryFrame } from './directory-frame';
import { formatYear } from './format';
import { parseTimeQuery } from './synchronicity';
import { directoryUrl, invalidNotice, parseDirectoryQuery } from './discovery-state';
import { escapeHtml } from './escape';
import { icon } from './icons';

const GROUPS: Record<DynastyGroup, string> = {
  'pre-qin': '先秦',
  'qin-han': '秦汉',
  'weijin-nanbei': '魏晋南北朝',
  'sui-tang-wudai': '隋唐五代',
  'song-liao-jin-yuan': '宋辽金元',
  'ming-qing': '明清',
  minguo: '民国',
};

function eraRange(era: Pick<EraSummary, 'from' | 'to'>): string {
  return `${formatYear(era.from, 'exact', false)}—${formatYear(era.to)}`;
}

function eraDirectoryEntry(era: EraSummary, query: string, grid: boolean): string {
  const matchedAlias = query && !era.name.includes(query) && era.aliases?.find((alias) => alias.includes(query));
  const counts = [
    era.personCount ? `${era.personCount} 位收录人物` : '',
    era.eventCount ? `${era.eventCount} 条关联纪事` : '',
  ].filter(Boolean);
  const summary = era.summary ? `<p>${linkedProse(era, 'summary', era.summary)}</p>` : '';
  const description =
    summary && !grid
      ? `<details class="lt-era-entry-description" open data-disclosure="era-summary-${escapeHtml(era.id)}"><summary><span>简介</span><span>收起</span><span class="sr-only">：${escapeHtml(era.name)}</span></summary>${summary}</details>`
      : summary;
  return `<article class="lt-era-entry">
    <h3><a href="/eras/${encodeURIComponent(era.id)}" data-site-link data-era-id="${escapeHtml(era.id)}"><strong>${escapeHtml(era.name)}</strong> <span>${eraRange(era)}</span></a></h3>
    ${matchedAlias ? `<span class="lt-era-alias">别名：${escapeHtml(matchedAlias)}</span>` : ''}
    <div class="lt-era-entry-summary">${description}</div>
    ${counts.length ? `<p class="lt-era-entry-counts">${counts.map((count) => `<span>${count}</span>`).join('')}</p>` : ''}
  </article>`;
}

export function erasDirectory(library: SiteLibrary, search: string): string {
  const periods = new Map(library.eras.map((era) => [era.group, GROUPS[era.group] ?? era.group]));
  const state = parseDirectoryQuery(
    search,
    {
      group: { values: [...periods.keys()] },
      sort: { values: ['year'] },
      view: { values: ['list', 'grid'] },
    },
    { sort: 'year', view: 'list' },
  );
  const group = state.values.group as DynastyGroup | undefined;
  const year = parseTimeQuery(state.q)[0]?.year;
  const candidates = library.eras.filter((era) => {
    if (!state.q) return true;
    if (year !== undefined) return era.from <= year && year <= era.to;
    return (
      periods.get(era.group) === state.q || [era.name, ...(era.aliases ?? [])].some((word) => word.includes(state.q))
    );
  });
  const matches = candidates
    .filter((era) => !group || era.group === group)
    .sort((a, b) => a.from - b.from || a.to - b.to);
  const facet = directoryFacetRow({
    path: '/eras',
    key: 'group',
    label: '历史分期',
    state,
    compact: true,
    choices: [
      { id: '', label: '全部分期', count: candidates.length },
      ...[...periods].map(([id, label]) => ({
        id,
        label,
        count: candidates.filter((era) => era.group === id).length,
      })),
    ],
  });
  const sections = [...periods]
    .map(([id, label]) => {
      const eras = matches.filter((era) => era.group === id);
      if (!eras.length) return '';
      return `<section class="lt-era-group lt-era-index-group" aria-labelledby="period-${escapeHtml(id)}"><h2 id="period-${escapeHtml(id)}">${escapeHtml(label)}</h2><div class="lt-era-entries${state.view === 'grid' ? ' is-grid' : ''}">${eras.map((era) => eraDirectoryEntry(era, state.q, state.view === 'grid')).join('')}</div></section>`;
    })
    .join('');
  const widerSearch =
    group && !matches.length && candidates.length
      ? `<section class="lt-empty-results"><h2>${escapeHtml(GROUPS[group])}没有匹配的朝代或时期</h2><a class="lt-button" data-site-link href="${escapeHtml(directoryUrl('/eras', state, { group: undefined, page: undefined }))}">在全部分期查找「${escapeHtml(state.q)}」</a></section>`
      : '';
  return directoryFrame({
    kind: 'eras',
    title: '断代',
    caption: library.eras.length
      ? eraRange({
          from: Math.min(...library.eras.map((era) => era.from)),
          to: Math.max(...library.eras.map((era) => era.to)),
        })
      : '',
    placeholder: '搜朝代、别名、分期或年份，如 1100 年',
    state,
    filters: `<div class="lt-era-index-tools">${facet}<a class="lt-era-full-timeline" data-timeline-link href="/timeline?line=history&from=-2070&to=1949">查看完整年表 ${icon('arrow-right')}</a></div>`,
    active: [group ? GROUPS[group] : '', state.q && (year !== undefined ? formatYear(year) : `“${state.q}”`)].filter(
      Boolean,
    ),
    count: matches.length,
    unit: '个朝代与时期',
    sortOptions: [],
    listLabel: '名录',
    results: state.page === 1 ? sections || widerSearch : '',
    perPage: Math.max(1, library.eras.length),
  });
}

function eraTimelineUrl(era: EraDetail): string {
  return timelinePath({ dynasty: era.id, line: 'people', from: era.from, to: era.to });
}

function eraTimelineAction(era: EraDetail): string {
  return era.topics.length ? '打开人物专题' : '在年表中定位年代';
}

const TABS = [
  ['overview', '概览'],
  ['timeline', '朝代年表'],
  ['people', '关键人物'],
  ['events', '重要事件'],
  ['collections', '相关群像'],
] as const;

function personMonogram(person: EraDetail['people'][number]): string {
  return Array.from((person.name || person.display).trim())[0] ?? person.display.slice(0, 1);
}

function eraHero(era: EraDetail): string {
  const capitals = era.capitals?.map((capital) => escapeHtml(capital.name)).join('、');
  const founders = era.founderRecords.map((person) => escapeHtml(person.display || person.name)).join('、');
  const tags = [
    `<span class="lt-tag">${escapeHtml(GROUPS[era.group] ?? era.group)}</span>`,
    capitals ? `<span class="lt-tag">都城：${capitals}</span>` : '',
    founders ? `<span class="lt-tag">建立者：${founders}</span>` : '',
  ].join('');
  return pageBanner({
    image: 'eras',
    title: era.name,
    breadcrumb: `<div class="lt-detail-breadcrumb"><a class="lt-detail-return" href="/eras" data-return-fallback="/eras">← 返回断代目录</a><nav aria-label="面包屑"><ol><li><a href="/eras" data-site-link>断代</a></li><li aria-current="page">${escapeHtml(era.name)}</li></ol></nav></div>`,
    body: `<div class="lt-era-hero-copy"><p class="lt-detail-era-dates">${eraRange(era)} · 历时约 ${era.to - era.from} 年</p><p class="lt-page-banner-subtitle">${linkedProse(era, 'summary', era.summary ?? '时代资料尚未整理。')}</p><div class="lt-tags">${tags}</div></div>`,
    actions: `<a class="lt-detail-hero-timeline" href="${eraTimelineUrl(era)}" data-timeline-link>${eraTimelineAction(era)} ${icon('arrow-up-right')}</a>`,
  });
}

function eraAxis(era: EraDetail): string {
  const events = era.events.slice().sort((left, right) => left.year - right.year || left.id.localeCompare(right.id));
  return `<ol class="lt-era-axis">${events
    .map(
      (event) =>
        `<li><a class="lt-era-axis-link" href="/events/${encodeURIComponent(event.id)}" data-entity-kind="event" data-entity-id="${escapeHtml(event.id)}"><span class="lt-era-axis-node" aria-hidden="true"></span><span class="lt-era-axis-year">${eventDates(event)}</span><span class="lt-era-axis-name">${escapeHtml(event.display || event.name)}</span></a></li>`,
    )
    .join('')}</ol>`;
}

function eraFacts(era: EraDetail): string {
  // banner 已承载朝代分组、起止与历时，facts 只保留带出处与链接的深化字段。
  return `<dl class="lt-facts">${era.founderRecords.length ? `<div><dt>建立者</dt><dd>${era.founderRecords.map((person) => `<span class="lt-era-fact-value">${entityLink('person', person.id, person.display || person.name)}<small>${lifeDates(person)}</small></span>`).join('')}</dd></div>` : ''}${era.capitals?.length ? `<div><dt>都城</dt><dd>${era.capitals.map((capital) => `<span class="lt-era-fact-value">${escapeHtml(capital.name)}${capital.note ? `<small>${escapeHtml(capital.note)}</small>` : ''}</span>`).join('')}</dd></div>` : ''}</dl>`;
}

function eraRosterLink(era: EraDetail): string {
  if (era.otherPeople)
    return `<a class="lt-era-people-more" href="/eras/${encodeURIComponent(era.id)}?tab=people" data-site-link>查看${escapeHtml(era.name)}全部 ${era.personCount} 位人物 →</a>`;
  const topic = era.topics[0];
  return topic
    ? `<a class="lt-era-people-more" href="/people?dynasty=${encodeURIComponent(topic)}&sort=birth&view=grid" data-site-link>查看本时期列传 →</a>`
    : '';
}

function eraOverview(era: EraDetail): string {
  const people = era.people.length
    ? `<div class="lt-era-people">${era.people
        .map(
          (person) =>
            `<article><span class="lt-era-person-seal" data-person-image="${escapeHtml(person.id)}" data-person-image-size="400" aria-hidden="true">${escapeHtml(personMonogram(person))}</span>${entityLink('person', person.id, person.display || person.name)}</article>`,
        )
        .join('')}</div>`
    : '<p>尚无对应专题人物。</p>';
  const events = era.events.length
    ? `<ol class="lt-era-event-list">${era.events
        .map(
          (event) =>
            `<li>${entityLink('event', event.id, event.display || event.name)}<span class="lt-data">${eventDates(event)}</span></li>`,
        )
        .join('')}</ol>`
    : '<p>尚无区间内事件。</p>';
  return `<div class="lt-era-overview"><div class="lt-era-main"><section class="lt-section lt-era-summary-card" aria-labelledby="era-overview-title"><h2 id="era-overview-title">朝代概览</h2><div class="lt-era-summary-content"><p class="lt-prose">${linkedProse(era, 'body', era.body ?? '时代资料尚未整理。')}</p>${eraFacts(era)}</div>${era.note ? `<details class="lt-year-note"><summary>朝代区间说明</summary><p>${linkedProse(era, 'note', era.note)}</p></details>` : ''}</section>${relatedReading(era.relatedPaths)}${era.events.length ? `<section class="lt-section lt-era-axis-card" aria-labelledby="era-axis-title"><div class="lt-section-heading"><h2 id="era-axis-title">朝代年表</h2><a href="${eraTimelineUrl(era)}" data-timeline-link>${eraTimelineAction(era)} →</a></div><p class="lt-section-note">精选事件按起始年排列；节点链接至事件详情。</p>${eraAxis(era)}</section>` : ''}${era.sources.length ? `<section class="lt-section lt-era-sources-card"><h2>资料出处</h2>${sourceList(era.sources)}</section>` : ''}</div><aside class="lt-era-aside"><section class="lt-section lt-era-people-card" aria-labelledby="era-people-title"><h2 id="era-people-title">关键人物</h2>${people}${eraRosterLink(era)}</section><section class="lt-section lt-era-events-card" aria-labelledby="era-events-title"><h2 id="era-events-title">重要事件</h2>${events}</section></aside></div>`;
}

function eraTab(era: EraDetail, tab: string, library: SiteLibrary): string {
  if (tab === 'timeline')
    return `<section class="lt-section lt-era-tab-section"><h2>朝代年表</h2><p class="lt-section-note">精选事件按起始年排列；完整缩放、平移和人物生命线在年表中查看。</p><a class="lt-button" href="${eraTimelineUrl(era)}" data-timeline-link>${eraTimelineAction(era)}</a><ol class="lt-era-timeline">${era.events.map((event) => `<li><span class="lt-data">${eventDates(event)}</span><div>${entityLink('event', event.id, event.display || event.name)}<p>${linkedProse(event, 'desc', event.desc?.split('\n')[0] ?? '')}</p></div></li>`).join('') || '<li>尚无区间内事件。</li>'}</ol></section>`;
  if (tab === 'people') {
    const others = era.otherPeople?.length
      ? `<h3>更多${escapeHtml(era.name)}人物</h3><div class="lt-era-roster">${era.otherPeople.map((person) => entityLink('person', person.id, person.display)).join('')}</div>`
      : '';
    const topic = era.sharedTopic;
    const more = topic
      ? `<a class="lt-era-people-more" href="/people?dynasty=${encodeURIComponent(topic.id)}&sort=birth&view=grid" data-site-link>浏览「${escapeHtml(topic.title)}」专题全部 ${topic.personCount} 位人物 →</a>`
      : era.otherPeople
        ? ''
        : eraRosterLink(era);
    return `<section class="lt-section lt-era-tab-section"><h2>关键人物</h2><div class="lt-person-directory">${era.people.map((person) => personDirectoryCard({ ...person, topicId: era.topics[0] ?? '', topicTitle: '' }, library)).join('') || '<p>尚无对应专题人物。</p>'}</div>${others}${more}</section>`;
  }
  if (tab === 'events')
    return `<section class="lt-section lt-era-tab-section"><h2>重要事件</h2><p class="lt-section-note">按编辑推荐与年份选取。朝代标签只表示区间相交。</p><div class="lt-event-directory">${era.events.map((event) => eventDirectoryCard(event, library, 'list')).join('') || '<p>尚无区间内事件。</p>'}</div><a href="/events?dynasty=${encodeURIComponent(era.id)}&sort=year&view=list" data-site-link>浏览本时期纪事 →</a></section>`;
  if (tab === 'collections')
    return `<section class="lt-section lt-era-tab-section"><h2>相关群像</h2><p class="lt-section-note">只显示显式朝代引用，不按共同人物自动生成。</p><div class="lt-collection-directory">${era.collectionRecords.map((collection) => collectionCard(collection, collectionCategoryName(library, collection.category))).join('') || '<p>尚无直接相关系列。</p>'}</div></section>`;
  return eraOverview(era);
}

function renderEraDetail(
  era: EraDetail,
  library: SiteLibrary,
  search: string,
  replaceUrl?: (url: string) => void,
): string {
  const state = parseDirectoryQuery(
    search,
    { tab: { values: TABS.map(([id]) => id) } },
    { sort: 'year', view: 'grid' },
  );
  const requested = new URLSearchParams(search).get('tab');
  const tab = typeof state.values.tab === 'string' ? state.values.tab : 'overview';
  const availableTabs = TABS.filter(([id]) => id !== 'collections' || era.collections.length > 0);
  const active = availableTabs.some(([id]) => id === tab) ? tab : 'overview';
  const invalidTab = requested !== null && (requested !== tab || tab !== active);
  if (invalidTab) replaceUrl?.(`/eras/${encodeURIComponent(era.id)}`);
  return `<main class="lt-page lt-era-page" id="main-content" tabindex="-1" data-study-footprint-bucket="eras" data-study-footprint-id="${escapeHtml(era.id)}">${invalidNotice({ ...state, invalid: invalidTab ? ['tab'] : [] })}<div class="lt-era-hero lt-detail-hero">${eraHero(era)}<nav class="lt-era-tabs" aria-label="朝代内容">${availableTabs.map(([id, label]) => `<a href="/eras/${encodeURIComponent(era.id)}${id === 'overview' ? '' : `?tab=${id}`}" data-site-link ${active === id ? 'aria-current="page"' : ''}>${label}</a>`).join('')}</nav></div>${eraTab(era, active, library)}</main>`;
}

export async function eraPage(
  id: string,
  library: SiteLibrary,
  search: string,
  replaceUrl?: (url: string) => void,
): Promise<string> {
  try {
    return renderEraDetail(await loadEra(id), library, search, replaceUrl);
  } catch (error) {
    const notFound = error instanceof Error && error.message.includes('404');
    return `<main class="lt-page lt-state-page" id="main-content" tabindex="-1"><h1 tabindex="-1">${notFound ? '未找到该朝代' : '暂时无法加载该朝代'}</h1><p>${notFound ? `「${escapeHtml(id)}」的链接可能已失效。` : '数据请求未完成，请重试。'}</p><div class="lt-actions">${notFound ? '' : '<button class="lt-button" type="button" data-retry>重试</button>'}<a class="lt-button lt-button-secondary" href="/eras" data-site-link>返回断代</a></div></main>`;
  }
}
