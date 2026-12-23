import type {
  ConceptCategory,
  ConceptDetail,
  ConceptEvolutionStep,
  ConceptPersonRole,
  ConceptSummary,
  EventRecord,
  Person,
} from '../types';
import { pageBanner } from './banner';
import {
  credibilityBadge,
  detailMeta,
  entityLink,
  lifeDates,
  linkedParagraphs,
  linkedProse,
  relatedReading,
  sourceList,
  studyBookmarkButton,
  type CredibilityTier,
} from './components';
import { collectionEntry } from './collections-directory';
import { loadConcept, type SiteLibrary } from './data';
import { eventRow } from './detail-rows';
import { directoryFacetRow, directoryFrame } from './directory-frame';
import { pageRange, parseDirectoryQuery, searchScore } from './discovery-state';
import { referenceDirectoryEntry } from './reference-directory';
import { escapeHtml } from './escape';
import { formatYear } from './format';

export const CONCEPT_CATEGORY_NAMES: Record<ConceptCategory, string> = {
  politics: '政治制度',
  economy: '经济赋役',
  selection: '选官科举',
  military: '军事制度',
  thought: '思想学术',
};

function dynastyOptions(library: SiteLibrary, concepts: ConceptSummary[]): Array<{ id: string; name: string }> {
  const ordered: Array<{ id: string; name: string }> = [];
  const seen = new Set<string>();
  const add = (id: string, name: string) => {
    if (!id || seen.has(id)) return;
    seen.add(id);
    ordered.push({ id, name });
  };
  for (const era of library.eras) add(era.id, era.name);
  for (const dynasty of library.catalog?.dynasties ?? []) add(dynasty.id, dynasty.name);
  for (const concept of concepts) {
    for (const id of concept.dynasties) add(id, id);
  }
  return ordered;
}

function dynastyLabel(library: SiteLibrary, eraId: string): string {
  return (
    library.eras.find((item) => item.id === eraId)?.name ??
    library.catalog?.dynasties?.find((item) => item.id === eraId)?.name ??
    eraId
  );
}

function conceptSearchScore(concept: ConceptSummary, query: string): number {
  return searchScore(query, [concept.name, ...(concept.aliases ?? [])], [concept.summary]);
}

function compareConcepts(left: ConceptSummary, right: ConceptSummary, sort: string): number {
  if (sort === 'name') {
    return left.name.localeCompare(right.name, 'zh-CN') || left.id.localeCompare(right.id);
  }
  const leftPeople = left.proponentCount + left.opponentCount;
  const rightPeople = right.proponentCount + right.opponentCount;
  return (
    right.eventCount - left.eventCount ||
    rightPeople - leftPeople ||
    left.name.localeCompare(right.name, 'zh-CN') ||
    left.id.localeCompare(right.id)
  );
}

export function conceptsDirectory(library: SiteLibrary, search: string): string {
  const concepts = library.concepts ?? [];
  const allCategories = Object.keys(CONCEPT_CATEGORY_NAMES) as ConceptCategory[];
  const allDynasties = dynastyOptions(library, concepts);
  const state = parseDirectoryQuery(
    search,
    {
      category: { values: allCategories },
      dynasty: { values: allDynasties.map((item) => item.id) },
      sort: { values: ['events', 'name'] },
      view: { values: ['grid', 'list'] },
    },
    { sort: 'events', view: 'list' },
  );
  const selectedCategory = typeof state.values.category === 'string' ? (state.values.category as ConceptCategory) : '';
  const selectedDynasty = typeof state.values.dynasty === 'string' ? state.values.dynasty : '';

  const categoryCounts = new Map<ConceptCategory, number>();
  for (const concept of concepts) {
    if (state.q && conceptSearchScore(concept, state.q) < 0) continue;
    if (selectedDynasty && !concept.dynasties.includes(selectedDynasty)) continue;
    categoryCounts.set(concept.category, (categoryCounts.get(concept.category) ?? 0) + 1);
  }
  const availableCategories = allCategories
    .filter((category) => (categoryCounts.get(category) ?? 0) > 0 || category === selectedCategory)
    .map((category) => ({
      id: category,
      label: CONCEPT_CATEGORY_NAMES[category],
      count: categoryCounts.get(category) ?? 0,
    }));

  const dynastyCounts = new Map<string, number>();
  for (const concept of concepts) {
    if (state.q && conceptSearchScore(concept, state.q) < 0) continue;
    if (selectedCategory && concept.category !== selectedCategory) continue;
    for (const id of concept.dynasties) {
      dynastyCounts.set(id, (dynastyCounts.get(id) ?? 0) + 1);
    }
  }
  const availableDynasties = allDynasties
    .filter((item) => (dynastyCounts.get(item.id) ?? 0) > 0 || item.id === selectedDynasty)
    .map((item) => ({ id: item.id, label: item.name, count: dynastyCounts.get(item.id) ?? 0 }));

  const filtered = concepts
    .map((concept) => ({ concept, score: state.q ? conceptSearchScore(concept, state.q) : 0 }))
    .filter(
      ({ concept, score }) =>
        score >= 0 &&
        (!selectedCategory || concept.category === selectedCategory) &&
        (!selectedDynasty || concept.dynasties.includes(selectedDynasty)),
    )
    .sort((left, right) => {
      if (state.q && left.score !== right.score) return left.score - right.score;
      return compareConcepts(left.concept, right.concept, state.sort);
    })
    .map(({ concept }) => concept);

  const perPage = 24;
  const { start, end } = pageRange(filtered.length, state, perPage);
  const pageItems = filtered.slice(start, end);
  const allDynastyCount = concepts.filter(
    (concept) =>
      (!selectedCategory || concept.category === selectedCategory) && conceptSearchScore(concept, state.q) >= 0,
  ).length;
  const filters =
    directoryFacetRow({
      path: '/concepts',
      key: 'dynasty',
      label: '覆盖朝代',
      state,
      compact: true,
      choices: [{ id: '', label: '全部朝代', count: allDynastyCount }, ...availableDynasties],
    }) +
    directoryFacetRow({
      path: '/concepts',
      key: 'category',
      label: '制度类别',
      state,
      compact: true,
      choices: [
        { id: '', label: '全部类别', count: availableCategories.reduce((sum, item) => sum + item.count, 0) },
        ...availableCategories,
      ],
    });
  const entries = pageItems
    .map((concept) =>
      referenceDirectoryEntry({
        kind: 'concept',
        grid: state.view === 'grid',
        href: `/concepts/${encodeURIComponent(concept.id)}`,
        title: concept.name,
        subtitle: CONCEPT_CATEGORY_NAMES[concept.category],
        scope: concept.dynasties.map((id) => dynastyLabel(library, id)).join('、'),
        stats: `${concept.eventCount} 条关联事件 · ${concept.proponentCount + concept.opponentCount} 位代表人物`,
        aliases: concept.aliases,
        summaryHtml: linkedProse(concept, 'summary', concept.summary),
      }),
    )
    .join('');
  return directoryFrame({
    kind: 'concepts',
    title: '制度与概念',
    caption: `${concepts.length} 项制度与概念 · ${allCategories.length} 个类别`,
    placeholder: '搜索制度、概念或别名',
    state,
    filters,
    active: [
      selectedDynasty && dynastyLabel(library, selectedDynasty),
      selectedCategory && CONCEPT_CATEGORY_NAMES[selectedCategory],
      state.q && `“${state.q}”`,
    ].filter(Boolean),
    count: filtered.length,
    unit: '项制度与概念',
    sortOptions: [
      ['events', '关联最多'],
      ['name', '名称排序'],
    ],
    listLabel: '列表',
    perPage,
    results: entries && `<div class="lt-reference-entries${state.view === 'grid' ? ' is-grid' : ''}">${entries}</div>`,
  });
}

function renderStanceItem(concept: ConceptDetail, item: ConceptPersonRole, person: Person | undefined): string {
  const name = person?.display || person?.name || item.id;
  const dates = person ? lifeDates(person) : '';
  return `<li class="lt-concept-stance-item">
    <div class="lt-concept-stance-head">
      ${entityLink('person', item.id, name, 'lt-concept-person-link')}
      ${dates ? `<span class="lt-data">${escapeHtml(dates)}</span>` : ''}
    </div>
    <p class="lt-concept-stance-role">${linkedProse(concept, `stance:${item.id}`, item.role)}</p>
  </li>`;
}

function renderStanceSection(concept: ConceptDetail): string {
  const proponents = concept.proponents ?? [];
  const opponents = concept.opponents ?? [];
  if (!proponents.length && !opponents.length) return '';
  const peopleMap = new Map<string, Person>(
    [...concept.proponentRecords, ...concept.opponentRecords].map((person) => [person.id, person]),
  );
  const column = (side: 'proponent' | 'opponent', title: string, items: ConceptPersonRole[], empty: string) =>
    `<section class="lt-concept-stance-col is-${side}" aria-labelledby="concept-${side}s-title"><h3 id="concept-${side}s-title">${title}<span class="lt-data">${items.length} 人</span></h3>${
      items.length
        ? `<ul class="lt-concept-stance-list">${items.map((item) => renderStanceItem(concept, item, peopleMap.get(item.id))).join('')}</ul>`
        : `<p class="lt-empty">${empty}</p>`
    }</section>`;
  return `<section class="lt-section lt-concept-stance-section" aria-labelledby="concept-stance-title"><h2 id="concept-stance-title">提出与推行 vs 反对与修正</h2><div class="lt-concept-stance-grid">${[
    ['proponent', '提出与推行', proponents, '尚无提出或推行的人物。'],
    ['opponent', '反对与修正', opponents, '尚无反对或修正的人物。'],
  ]
    .map(([side, title, items, empty]) =>
      column(side as 'proponent' | 'opponent', title as string, items as ConceptPersonRole[], empty as string),
    )
    .join('')}</div></section>`;
}

function evolutionCredibilityTier(step: ConceptEvolutionStep): CredibilityTier | null {
  if (step.yearAccuracy === 'approx') return 'approx';
  if (step.yearAccuracy === 'disputed') return 'disputed';
  if (step.yearAccuracy === 'exact' || step.year !== undefined) return 'exact';
  return null;
}

function renderEvolutionSection(concept: ConceptDetail): string {
  const steps = concept.evolution ?? [];
  if (!steps.length) return '';
  return `<section class="lt-section lt-concept-evolution-section" aria-labelledby="concept-evolution-title"><h2 id="concept-evolution-title">跨朝演变脉络</h2><ol class="lt-concept-evolution-list">${steps
    .map((step, i) => {
      const year = (value: number) => escapeHtml(formatYear(value, step.yearAccuracy ?? 'exact'));
      const yearHtml =
        step.year !== undefined && step.year !== 0
          ? `<a class="lt-concept-year-link" href="/year/${step.year}" data-site-link>${year(step.year)}</a>`
          : step.year === 0
            ? `<span class="lt-data">${year(0)}</span>`
            : '';
      const tier = evolutionCredibilityTier(step);
      return `<li class="lt-concept-evolution-item">
        <div class="lt-concept-evolution-meta"><span class="lt-concept-evolution-era">${escapeHtml(step.era)}</span>${yearHtml}${tier ? credibilityBadge(tier) : ''}</div>
        <div class="lt-concept-evolution-body"><h3>${escapeHtml(step.label)}</h3><p>${linkedProse(concept, `step:${i}`, step.note)}</p></div>
      </li>`;
    })
    .join('')}</ol></section>`;
}

function renderConceptEventItem(event: EventRecord): string {
  return `<li class="lt-concept-event-item">${eventRow(event, { excerpt: true })}</li>`;
}

function renderConceptEventsSection(concept: ConceptDetail): string {
  if (!concept.eventRecords.length) return '';
  const sorted = concept.eventRecords
    .slice()
    .sort(
      (left, right) => left.year - right.year || right.importance - left.importance || left.id.localeCompare(right.id),
    );
  return `<section class="lt-section lt-concept-events-section" aria-labelledby="concept-events-title"><h2 id="concept-events-title">关联事件</h2><ol class="lt-event-rows">${sorted.map(renderConceptEventItem).join('')}</ol></section>`;
}

function renderConceptCollectionsSection(concept: ConceptDetail, library: SiteLibrary): string {
  if (!concept.collectionRecords.length) return '';
  return `<section class="lt-section lt-concept-collections-section" aria-labelledby="concept-collections-title"><h2 id="concept-collections-title">关联群像</h2><div class="lt-collection-roster lt-collection-roster-list"><div class="lt-collection-roster-columns" aria-hidden="true"><span>群像</span><span>主题与时代</span><span>简介</span></div>${concept.collectionRecords.map((collection) => collectionEntry(collection, library)).join('')}</div></section>`;
}

export function renderConceptDetail(concept: ConceptDetail, library: SiteLibrary): string {
  const dynastyLinks = concept.dynasties
    .map(
      (id) =>
        `<a href="/concepts?dynasty=${encodeURIComponent(id)}" data-site-link>${escapeHtml(dynastyLabel(library, id))}</a>`,
    )
    .join('、');
  const hero = pageBanner({
    image: 'concepts',
    title: concept.name,
    subtitle: concept.summary,
    subtitleLinks: concept.proseLinks?.summary,
    breadcrumb: `<div class="lt-detail-breadcrumb"><a class="lt-detail-return" href="/concepts" data-return-fallback="/concepts">← 返回制度与概念目录</a><nav aria-label="面包屑"><ol><li><a href="/" data-site-link>首页</a></li><li><a href="/concepts" data-site-link>制度与概念</a></li><li aria-current="page">${escapeHtml(concept.name)}</li></ol></nav></div>`,
    body: detailMeta([
      `<a href="/concepts?category=${encodeURIComponent(concept.category)}" data-site-link>${escapeHtml(CONCEPT_CATEGORY_NAMES[concept.category])}</a>`,
      dynastyLinks,
      concept.aliases?.length
        ? `<span class="lt-concept-hero-aliases">别名 ${concept.aliases.map(escapeHtml).join('、')}</span>`
        : '',
    ]),
    actions: studyBookmarkButton({
      kind: 'concept',
      id: concept.id,
      title: concept.name,
      href: `/concepts/${encodeURIComponent(concept.id)}`,
      subtitle: [CONCEPT_CATEGORY_NAMES[concept.category], concept.summary].filter(Boolean).join(' · '),
    }),
    compact: true,
  });

  const bodyParagraphs = (concept.body ?? '')
    .split(/\n\s*\n/)
    .map((text) => text.trim())
    .filter(Boolean);
  const bodySection = bodyParagraphs.length
    ? `<section class="lt-section lt-concept-body-section" aria-labelledby="concept-body-title"><h2 id="concept-body-title">制度概要与核心机制</h2>${linkedParagraphs(
        bodyParagraphs,
        concept.proseLinks?.body,
      )
        .map((paragraph) => `<p class="lt-prose">${paragraph}</p>`)
        .join('')}</section>`
    : '';

  const sourcesSection = `<section class="lt-section lt-concept-sources-section" aria-labelledby="concept-sources-title"><h2 id="concept-sources-title">正史出处</h2>${sourceList(concept.sources)}</section>`;

  return `<main class="lt-page lt-concept-detail-page lt-detail-page" id="main-content" tabindex="-1" data-study-footprint-bucket="concepts" data-study-footprint-id="${escapeHtml(concept.id)}">
    <div class="lt-concept-hero">${hero}</div>
    ${bodySection}
    ${renderStanceSection(concept)}
    ${renderEvolutionSection(concept)}
    ${renderConceptEventsSection(concept)}
    ${renderConceptCollectionsSection(concept, library)}
    ${relatedReading(concept.relatedPaths)}
    ${sourcesSection}
  </main>`;
}

export async function conceptPage(id: string, library: SiteLibrary): Promise<string> {
  try {
    const concept = await loadConcept(id);
    return renderConceptDetail(concept, library);
  } catch (error) {
    const notFound = error instanceof Error && error.message.includes('404');
    return `<main class="lt-page lt-state-page" id="main-content" tabindex="-1">
      <h1 tabindex="-1">${notFound ? '未找到该制度与概念' : '暂时无法加载该制度与概念'}</h1>
      <p>${notFound ? `「${escapeHtml(id)}」的链接可能已失效。` : '制度数据请求未完成，请重试。'}</p>
      <div class="lt-actions">
        ${notFound ? '' : `<button class="lt-button" type="button" data-retry-concept="${escapeHtml(id)}">重试制度</button>`}
        <a class="lt-button lt-button-secondary" href="/concepts" data-site-link>返回制度与概念</a>
        <a class="lt-button lt-button-secondary" href="/search" data-site-link>全站搜索</a>
      </div>
    </main>`;
  }
}
