import type { DynastyGroup, EraDetail, EraSummary } from '../types';
import { timelinePath } from '../timeline-state';
import { pageBanner } from './banner';
import { detailMeta, linkedProse, entityLink, relatedReading, sourceList } from './components';
import { loadEra, personName, type SiteLibrary } from './data';
import { collectionEntry } from './collections-directory';
import { eventRow, personRows, relatedPeople } from './detail-rows';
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

function eraHero(era: EraDetail): string {
  const capitals = (era.capitals ?? [])
    .map((capital) => `${escapeHtml(capital.name)}${capital.note ? `（${escapeHtml(capital.note)}）` : ''}`)
    .join('、');
  const founders = era.founderRecords
    .map((person) => entityLink('person', person.id, person.display || person.name))
    .join('、');
  return pageBanner({
    image: 'eras',
    title: era.name,
    subtitle: era.summary,
    subtitleLinks: era.proseLinks?.summary,
    breadcrumb: `<div class="lt-detail-breadcrumb"><a class="lt-detail-return" href="/eras" data-return-fallback="/eras">← 返回断代目录</a><nav aria-label="面包屑"><ol><li><a href="/" data-site-link>首页</a></li><li><a href="/eras" data-site-link>断代</a></li><li aria-current="page">${escapeHtml(era.name)}</li></ol></nav></div>`,
    body: detailMeta([
      `<span>${eraRange(era)} · 历时约 ${era.to - era.from} 年</span>`,
      escapeHtml(GROUPS[era.group] ?? era.group),
      capitals ? `都城 ${capitals}` : '',
      founders ? `建立者 ${founders}` : '',
    ]),
    actions: `<a class="lt-button lt-button-secondary" href="${eraTimelineUrl(era)}" data-timeline-link>${icon('timeline')}<span>${eraTimelineAction(era)}</span></a>`,
    compact: true,
  });
}

/** 断代详情不加载人物库：事件相关人物的姓名取随详情下发的人物表，查不到的编号不输出。 */
function eventPersonNames(era: EraDetail, library: SiteLibrary): (id: string) => string | undefined {
  const known = new Map<string, string>();
  for (const person of era.eventPeople ?? []) known.set(person.id, person.display);
  for (const person of era.people) known.set(person.id, person.display || person.name);
  for (const person of era.founderRecords) known.set(person.id, person.display || person.name);
  for (const person of era.otherPeople ?? []) known.set(person.id, person.display);
  return (id) => {
    const name = known.get(id);
    if (name) return name;
    const found = personName(library, id);
    return found === id ? undefined : found;
  };
}

function eraEventRows(era: EraDetail, library: SiteLibrary): string {
  const nameOf = eventPersonNames(era, library);
  return `<ol class="lt-event-rows">${era.events
    .map((event) => {
      const ids = [...new Set([...(event.people ?? []), ...(event.commanders ?? []).map((commander) => commander.id)])];
      return `<li>${eventRow(event, { people: relatedPeople(ids, nameOf) })}</li>`;
    })
    .join('')}</ol>`;
}

/** 更多人物的入口：先指向本页的人物页签，没有页签可列时退到专题列传。 */
function peopleMoreLink(era: EraDetail, tabLabel: string): string {
  const topic = era.sharedTopic;
  const href = era.otherPeople
    ? `/eras/${encodeURIComponent(era.id)}?tab=people`
    : topic
      ? `/people?dynasty=${encodeURIComponent(topic.id)}&sort=birth&view=grid`
      : era.topics[0]
        ? `/people?dynasty=${encodeURIComponent(era.topics[0])}&sort=birth&view=grid`
        : '';
  if (!href) return '';
  const label = era.otherPeople
    ? tabLabel
    : topic
      ? `浏览「${topic.title}」专题全部 ${topic.personCount} 位人物 →`
      : '查看本时期列传 →';
  return `<a class="lt-era-more" href="${escapeHtml(href)}" data-site-link>${escapeHtml(label)}</a>`;
}

function eraPeople(era: EraDetail): string {
  return era.people.length ? personRows(era.people) : '<p class="lt-section-note">尚无收录人物。</p>';
}

function eraOverview(era: EraDetail, library: SiteLibrary): string {
  const eventsMore = `<a href="/events?dynasty=${encodeURIComponent(era.id)}&sort=year&view=list" data-site-link>浏览本时期纪事 →</a>`;
  return `<div class="lt-era-overview">
    <section class="lt-section" aria-labelledby="era-overview-title"><h2 id="era-overview-title" class="sr-only">朝代概览</h2><p class="lt-prose">${linkedProse(era, 'body', era.body ?? '时代资料尚未整理。')}</p>${era.note ? `<details class="lt-year-note"><summary>朝代区间说明</summary><p>${linkedProse(era, 'note', era.note)}</p></details>` : ''}</section>
    <section class="lt-section" aria-labelledby="era-people-title"><div class="lt-section-heading"><h2 id="era-people-title">关键人物</h2>${peopleMoreLink(era, `查看${era.name}全部 ${era.personCount} 位人物 →`)}</div>${eraPeople(era)}</section>
    ${era.events.length ? `<section class="lt-section" aria-labelledby="era-events-title"><div class="lt-section-heading"><h2 id="era-events-title">重要事件</h2>${eventsMore}</div>${eraEventRows(era, library)}</section>` : ''}
    ${relatedReading(era.relatedPaths)}
    ${era.sources.length ? `<section class="lt-section" aria-labelledby="era-sources-title"><h2 id="era-sources-title">资料出处</h2>${sourceList(era.sources)}</section>` : ''}
  </div>`;
}

function eraTab(era: EraDetail, tab: string, library: SiteLibrary): string {
  if (tab === 'timeline')
    return `<section class="lt-section" aria-labelledby="era-timeline-title"><div class="lt-section-heading"><h2 id="era-timeline-title">朝代年表</h2><a href="${eraTimelineUrl(era)}" data-timeline-link>${eraTimelineAction(era)} →</a></div>${eraEventRows(era, library)}</section>`;
  if (tab === 'people')
    return `<section class="lt-section" aria-labelledby="era-tab-people-title"><div class="lt-section-heading"><h2 id="era-tab-people-title">关键人物</h2>${era.sharedTopic ? peopleMoreLink(era, '') : ''}</div>${eraPeople(era)}${era.otherPeople?.length ? `<h3 class="lt-era-roster-title">更多${escapeHtml(era.name)}人物</h3><p class="lt-era-roster">${era.otherPeople.map((person) => entityLink('person', person.id, person.display)).join('')}</p>` : ''}${era.otherPeople ? '' : peopleMoreLink(era, '')}</section>`;
  if (tab === 'events')
    return `<section class="lt-section" aria-labelledby="era-tab-events-title"><div class="lt-section-heading"><h2 id="era-tab-events-title">重要事件</h2><a href="/events?dynasty=${encodeURIComponent(era.id)}&sort=year&view=list" data-site-link>浏览本时期纪事 →</a></div>${eraEventRows(era, library)}</section>`;
  if (tab === 'collections')
    return `<section class="lt-section" aria-labelledby="era-tab-collections-title"><h2 id="era-tab-collections-title">相关群像</h2>${era.collectionRecords.length ? `<div class="lt-collection-roster lt-collection-roster-list"><div class="lt-collection-roster-columns" aria-hidden="true"><span>群像</span><span>主题与时代</span><span>简介</span></div>${era.collectionRecords.map((collection) => collectionEntry(collection, library, era.id)).join('')}</div>` : '<p class="lt-section-note">尚无直接相关系列。</p>'}</section>`;
  return eraOverview(era, library);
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
  return `<main class="lt-page lt-era-page lt-detail-page" id="main-content" tabindex="-1" data-study-footprint-bucket="eras" data-study-footprint-id="${escapeHtml(era.id)}"><div class="lt-era-hero">${eraHero(era)}</div>${invalidNotice({ ...state, invalid: invalidTab ? ['tab'] : [] })}<nav class="lt-era-tabs" aria-label="朝代内容">${availableTabs.map(([id, label]) => `<a href="/eras/${encodeURIComponent(era.id)}${id === 'overview' ? '' : `?tab=${id}`}" data-site-link ${active === id ? 'aria-current="page"' : ''}>${label}</a>`).join('')}</nav>${eraTab(era, active, library)}</main>`;
}

export async function eraPage(
  id: string,
  library: SiteLibrary,
  search: string,
  replaceUrl?: (url: string) => void,
  prefetched?: Promise<EraDetail>,
): Promise<string> {
  try {
    return renderEraDetail(await (prefetched ?? loadEra(id)), library, search, replaceUrl);
  } catch (error) {
    const notFound = error instanceof Error && error.message.includes('404');
    return `<main class="lt-page lt-state-page" id="main-content" tabindex="-1"><h1 tabindex="-1">${notFound ? '未找到该朝代' : '暂时无法加载该朝代'}</h1><p>${notFound ? `「${escapeHtml(id)}」的链接可能已失效。` : '数据请求未完成，请重试。'}</p><div class="lt-actions">${notFound ? '' : '<button class="lt-button" type="button" data-retry>重试</button>'}<a class="lt-button lt-button-secondary" href="/eras" data-site-link>返回断代</a></div></main>`;
  }
}
