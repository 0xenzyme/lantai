import type {
  CollectionSummary,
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
  accuracyNote,
  credibilityBadge,
  entityLink,
  eventDates,
  eventType,
  lifeDates,
  sectionHeading,
  sourceList,
  studyBookmarkButton,
  type CredibilityTier,
} from './components';
import { collectionCategoryName, loadConcept, type SiteLibrary } from './data';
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

function conceptFilterChips(
  label: string,
  param: 'category' | 'dynasty',
  allLabel: string,
  options: Array<{ value: string; label: string; count: number }>,
  state: DirectoryQuery,
): string {
  const selected = typeof state.values[param] === 'string' ? state.values[param] : '';
  return `<div class="lt-place-chip-group">
    <span class="lt-place-chip-label">${escapeHtml(label)}</span>
    <nav class="lt-collection-chips" aria-label="${escapeHtml(label)}">
      <a href="${escapeHtml(directoryUrl('/concepts', state, { [param]: undefined, page: 1 }))}" data-site-link ${!selected ? 'aria-current="page"' : ''}>${escapeHtml(allLabel)}</a>
      ${options
        .map(
          (item) =>
            `<a href="${escapeHtml(directoryUrl('/concepts', state, { [param]: item.value, page: 1 }))}" data-site-link ${selected === item.value ? 'aria-current="page"' : ''}>${escapeHtml(item.label)} <span class="lt-chip-count">${item.count}</span></a>`,
        )
        .join('')}
    </nav>
  </div>`;
}

function conceptDirectoryCard(concept: ConceptSummary, library: SiteLibrary, view: string): string {
  const href = `/concepts/${encodeURIComponent(concept.id)}`;
  const aliases = concept.aliases?.length
    ? `<p class="lt-concept-aliases"><span>别名：</span>${concept.aliases.map(escapeHtml).join('、')}</p>`
    : '';
  const dynasties = concept.dynasties.map((id) => dynastyLabel(library, id));
  const peopleTotal = concept.proponentCount + concept.opponentCount;
  return `<article class="lt-concept-card ${view === 'list' ? 'lt-concept-card-row' : ''}">
    <div class="lt-concept-card-head">
      <h3><a href="${href}" data-site-link>${escapeHtml(concept.name)}</a></h3>
      <div class="lt-tags">
        <span class="lt-tag">${escapeHtml(CONCEPT_CATEGORY_NAMES[concept.category])}</span>
        ${dynasties.map((name) => `<span class="lt-tag lt-concept-dynasty-tag">${escapeHtml(name)}</span>`).join('')}
      </div>
    </div>
    ${aliases}
    <p class="lt-card-summary">${escapeHtml(concept.summary)}</p>
    <footer class="lt-directory-card-footer lt-concept-card-footer">
      <span class="lt-data">${peopleTotal} 位代表人物 · ${concept.eventCount} 条关联事件</span>
      <a href="${href}" data-site-link>制度脉络 ${icon('arrow-up-right')}</a>
    </footer>
  </article>`;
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
    { sort: 'events', view: 'grid' },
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
      value: category,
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
    .map((item) => ({ value: item.id, label: item.name, count: dynastyCounts.get(item.id) ?? 0 }));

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
  const summary = filterSummary(state, '类别');
  const sortOptions: Array<[string, string]> = [
    ['events', '关联最多'],
    ['name', '名称排序'],
  ];

  const searchFormHtml = `<form class="lt-directory-search" action="/concepts" method="get" role="search" data-native-form>
    <label for="directory-query">检索制度与概念</label>
    <div>
      <input id="directory-query" name="q" type="search" value="${escapeHtml(state.q)}" placeholder="搜索青苗法、科举制、推恩令、三省六部、郡县制……" />
      ${selectedCategory ? `<input type="hidden" name="category" value="${escapeHtml(selectedCategory)}" />` : ''}
      ${selectedDynasty ? `<input type="hidden" name="dynasty" value="${escapeHtml(selectedDynasty)}" />` : ''}
      <input type="hidden" name="sort" value="${escapeHtml(state.sort)}" />
      <input type="hidden" name="view" value="${escapeHtml(state.view)}" />
      <button type="submit" class="lt-button">检索</button>
    </div>
  </form>`;

  const emptyState =
    filtered.length === 0
      ? `<section class="lt-empty-results"><h2>没有符合当前条件的制度与概念</h2><p>可以清除关键词或切换类别与朝代筛选。</p><a class="lt-button" href="/concepts" data-site-link>重置筛选</a></section>`
      : pageItems.length === 0
        ? `<section class="lt-empty-results"><h2>这一页没有结果</h2><p>当前筛选共有 ${filtered.length} 项制度与概念，请求的第 ${state.page} 页超出范围。</p><a class="lt-button" href="${escapeHtml(directoryUrl('/concepts', state, { page: 1 }))}" data-site-link>回到第 1 页</a></section>`
        : '';

  return `<main class="lt-page lt-directory-page lt-concepts-directory-page" id="main-content" tabindex="-1">
    ${pageBanner({
      image: 'collections',
      title: '制度与概念',
      subtitle: '沿政治官制、经济赋役、选官科举、军事防务与学术思潮，对照不同立场的人物与跨朝演变脉络。',
      breadcrumb: `<p class="lt-page-banner-breadcrumb"><a href="/" data-site-link>兰台</a> / 制度与概念</p>`,
      body: searchFormHtml,
    })}
    ${invalidNotice(state)}
    <section class="lt-place-filters lt-concept-filters" aria-label="制度筛选">
      ${conceptFilterChips('制度类别', 'category', '全部类别', availableCategories, state)}
      ${conceptFilterChips('覆盖朝代', 'dynasty', '全部朝代', availableDynasties, state)}
    </section>
    <div class="lt-directory-toolbar">
      <p aria-live="polite"><strong>${filtered.length}</strong> 项制度与概念${summary ? ` · ${summary}` : ''}</p>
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
      <a href="/concepts" data-site-link>重置</a>
    </div>
    ${emptyState || `<div class="lt-concepts-grid ${state.view === 'list' ? 'is-list' : ''}">${pageItems.map((concept) => conceptDirectoryCard(concept, library, state.view)).join('')}</div>`}
    ${pagination('/concepts', state, filtered.length, perPage)}
  </main>`;
}

function renderStanceItem(item: ConceptPersonRole, person: Person | undefined): string {
  const name = person?.display || person?.name || item.id;
  const dates = person ? lifeDates(person) : '';
  return `<li class="lt-concept-stance-item">
    <div class="lt-concept-stance-head">
      ${person ? entityLink('person', person.id, name, 'lt-concept-person-link') : entityLink('person', item.id, name, 'lt-concept-person-link')}
      ${dates ? `<span class="lt-data">${escapeHtml(dates)}</span>` : ''}
    </div>
    <p class="lt-concept-stance-role">${escapeHtml(item.role)}</p>
  </li>`;
}

function renderStanceSection(concept: ConceptDetail): string {
  const proponents = concept.proponents ?? [];
  const opponents = concept.opponents ?? [];
  if (!proponents.length && !opponents.length) return '';
  const peopleMap = new Map<string, Person>(
    [...concept.proponentRecords, ...concept.opponentRecords].map((person) => [person.id, person]),
  );
  return `<section class="lt-section lt-detail-card lt-concept-stance-section" aria-labelledby="concept-stance-title">
    ${sectionHeading('提出与推行 vs 反对与修正', {
      id: 'concept-stance-title',
      description: '对照主持推行者与批评修正者的实际主张，避免以单一党派标签概括制度得失。',
    })}
    <div class="lt-concept-stance-grid">
      <section class="lt-concept-stance-col is-proponent" aria-labelledby="concept-proponents-title">
        <div class="lt-concept-stance-col-head">
          <h3 id="concept-proponents-title">提出与推行</h3>
          <span class="lt-data">${proponents.length} 人</span>
        </div>
        ${
          proponents.length
            ? `<ul class="lt-concept-stance-list">${proponents.map((item) => renderStanceItem(item, peopleMap.get(item.id))).join('')}</ul>`
            : '<p class="lt-empty">本条目暂未单列提出或推行人物。</p>'
        }
      </section>
      <section class="lt-concept-stance-col is-opponent" aria-labelledby="concept-opponents-title">
        <div class="lt-concept-stance-col-head">
          <h3 id="concept-opponents-title">反对与修正</h3>
          <span class="lt-data">${opponents.length} 人</span>
        </div>
        ${
          opponents.length
            ? `<ul class="lt-concept-stance-list">${opponents.map((item) => renderStanceItem(item, peopleMap.get(item.id))).join('')}</ul>`
            : '<p class="lt-empty">史籍记载本制度以沿革推行为主，暂无集中反对阵营记录。</p>'
        }
      </section>
    </div>
  </section>`;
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
  return `<section class="lt-section lt-detail-card lt-concept-evolution-section" aria-labelledby="concept-evolution-title">
    ${sectionHeading('跨朝演变脉络', {
      id: 'concept-evolution-title',
      description: '按历史时期呈示制度定型、转折与废兴节点；带年份节点可进入「那一年」共时切片。',
    })}
    <ol class="lt-concept-evolution-list">
      ${steps
        .map((step) => {
          const yearHtml =
            step.year !== undefined && step.year !== 0
              ? `<a class="lt-concept-year-link" href="/year/${step.year}" data-site-link>${escapeHtml(formatYear(step.year, step.yearAccuracy ?? 'exact'))}</a>`
              : step.year === 0
                ? `<span class="lt-data">${escapeHtml(formatYear(step.year, step.yearAccuracy ?? 'exact'))}</span>`
                : '';
          const tier = evolutionCredibilityTier(step);
          const badgeHtml = tier ? credibilityBadge(tier) : '';
          return `<li class="lt-concept-evolution-item">
            <div class="lt-concept-evolution-meta">
              <span class="lt-concept-evolution-era">${escapeHtml(step.era)}</span>
              ${yearHtml}
              ${badgeHtml}
            </div>
            <div class="lt-concept-evolution-body">
              <h3>${escapeHtml(step.label)}</h3>
              <p>${escapeHtml(step.note)}</p>
            </div>
          </li>`;
        })
        .join('')}
    </ol>
  </section>`;
}

function renderConceptEventItem(event: EventRecord): string {
  const firstParagraph = event.desc?.split('\n')[0]?.trim();
  return `<li class="lt-concept-event-item">
    <div class="lt-concept-event-head">
      ${entityLink('event', event.id, event.display || event.name)}
      ${eventType(event)}
      <span class="lt-data">${escapeHtml(eventDates(event))}</span>
    </div>
    ${accuracyNote(event.yearAccuracy, event.yearNote)}
    ${firstParagraph ? `<p class="lt-concept-event-desc">${escapeHtml(firstParagraph)}</p>` : ''}
  </li>`;
}

function renderConceptEventsSection(concept: ConceptDetail): string {
  if (!concept.eventRecords.length) return '';
  const sorted = concept.eventRecords
    .slice()
    .sort(
      (left, right) => left.year - right.year || right.importance - left.importance || left.id.localeCompare(right.id),
    );
  return `<section class="lt-section lt-detail-card lt-concept-events-section" aria-labelledby="concept-events-title">
    ${sectionHeading('关联事件', {
      id: 'concept-events-title',
      description: '与本制度设立、争论或废罢直接相关的历史纪事。',
    })}
    <ol class="lt-concept-events-list">${sorted.map(renderConceptEventItem).join('')}</ol>
  </section>`;
}

function renderCollectionCard(collection: CollectionSummary, library: SiteLibrary): string {
  const category = collectionCategoryName(library, collection.category);
  return `<article class="lt-place-collection-card">
    <div class="lt-tags"><span class="lt-tag">${escapeHtml(category)}</span><span class="lt-data">${collection.memberCount} 位人物</span></div>
    <h3><a href="/collections/${encodeURIComponent(collection.id)}" data-site-link>${escapeHtml(collection.name)}</a></h3>
    <p>${escapeHtml(collection.summary)}</p>
    <div class="lt-place-collection-actions">
      <a href="/collections/${encodeURIComponent(collection.id)}" data-site-link>进入群像 ${icon('arrow-up-right')}</a>
    </div>
  </article>`;
}

function renderConceptCollectionsSection(concept: ConceptDetail, library: SiteLibrary): string {
  if (!concept.collectionRecords.length) return '';
  return `<section class="lt-section lt-detail-card lt-concept-collections-section" aria-labelledby="concept-collections-title">
    ${sectionHeading('关联群像', {
      id: 'concept-collections-title',
      description: '与本制度或学术脉络相关的专题人物群像。',
    })}
    <div class="lt-place-collections-grid">${concept.collectionRecords
      .map((collection) => renderCollectionCard(collection, library))
      .join('')}</div>
  </section>`;
}

export function renderConceptDetail(concept: ConceptDetail, library: SiteLibrary): string {
  const aliasesLine = concept.aliases?.length
    ? `<p class="lt-concept-hero-aliases"><span>别名 / 通称：</span>${concept.aliases.map(escapeHtml).join('、')}</p>`
    : '';
  const dynastyTags = concept.dynasties
    .map(
      (id) =>
        `<a class="lt-tag" href="/eras/${encodeURIComponent(id)}" data-site-link data-era-id="${escapeHtml(id)}">${escapeHtml(dynastyLabel(library, id))}</a>`,
    )
    .join('');
  const hero = pageBanner({
    image: 'collections',
    title: concept.name,
    subtitle: concept.summary,
    breadcrumb: `<div class="lt-detail-breadcrumb"><a class="lt-detail-return" href="/concepts" data-return-fallback="/concepts">← 返回制度与概念</a><nav aria-label="面包屑"><ol><li><a href="/" data-site-link>首页</a></li><li><a href="/concepts" data-site-link>制度与概念</a></li><li aria-current="page">${escapeHtml(concept.name)}</li></ol></nav></div>`,
    body: `<div class="lt-concept-hero-meta">
      <div class="lt-tags">
        <span class="lt-tag">${escapeHtml(CONCEPT_CATEGORY_NAMES[concept.category])}</span>
        ${dynastyTags}
      </div>
      ${aliasesLine}
      <div class="lt-study-hero-actions">${studyBookmarkButton({
        kind: 'concept',
        id: concept.id,
        title: concept.name,
        href: `/concepts/${encodeURIComponent(concept.id)}`,
        subtitle: [CONCEPT_CATEGORY_NAMES[concept.category], concept.summary].filter(Boolean).join(' · '),
      })}</div>
    </div>`,
    tone: 'paper',
  });

  const bodyParagraphs = (concept.body ?? '')
    .split(/\n\s*\n/)
    .map((text) => text.trim())
    .filter(Boolean);
  const bodySection = bodyParagraphs.length
    ? `<section class="lt-section lt-detail-card lt-concept-body-section" aria-labelledby="concept-body-title">
        ${sectionHeading('制度概要与核心机制', { id: 'concept-body-title' })}
        <div class="lt-concept-prose">${bodyParagraphs.map((p) => `<p class="lt-prose">${escapeHtml(p)}</p>`).join('')}</div>
      </section>`
    : '';

  const sourcesSection = `<section class="lt-section lt-detail-card lt-concept-sources-section" aria-labelledby="concept-sources-title">
    ${sectionHeading('正史出处', { id: 'concept-sources-title' })}
    ${sourceList(concept.sources)}
  </section>`;

  return `<main class="lt-page lt-concept-detail-page" id="main-content" tabindex="-1" data-study-footprint-bucket="concepts" data-study-footprint-id="${escapeHtml(concept.id)}">
    <div class="lt-concept-hero lt-detail-hero">${hero}</div>
    <div class="lt-concept-detail-stack">
      ${bodySection}
      ${renderStanceSection(concept)}
      ${renderEvolutionSection(concept)}
      ${renderConceptEventsSection(concept)}
      ${renderConceptCollectionsSection(concept, library)}
      ${sourcesSection}
    </div>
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
