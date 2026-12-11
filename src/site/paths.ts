import type { ReadingPathDetail, ReadingPathStep, ReadingPathStepTarget, ReadingPathSummary } from '../types';
import { pageBanner } from './banner';
import { detailMeta, linkedParagraphs, linkedProse, sourceList, studyBookmarkButton } from './components';
import { loadPath, type SiteLibrary } from './data';
import { directoryFacetRow, directoryFrame } from './directory-frame';
import { pageRange, parseDirectoryQuery, searchScore } from './discovery-state';
import { escapeHtml } from './escape';
import { icon } from './icons';

function pathSearchScore(path: ReadingPathSummary, query: string): number {
  return searchScore(query, [path.title, path.question], [path.summary, ...(path.tags ?? [])]);
}

function comparePaths(left: ReadingPathSummary, right: ReadingPathSummary, sort: string): number {
  if (sort === 'minutes') {
    return (
      left.readingMinutes - right.readingMinutes ||
      left.stepCount - right.stepCount ||
      left.title.localeCompare(right.title, 'zh-CN') ||
      left.id.localeCompare(right.id)
    );
  }
  if (sort === 'name') {
    return left.title.localeCompare(right.title, 'zh-CN') || left.id.localeCompare(right.id);
  }
  return (
    (left.featuredOrder ?? Number.MAX_SAFE_INTEGER) - (right.featuredOrder ?? Number.MAX_SAFE_INTEGER) ||
    left.title.localeCompare(right.title, 'zh-CN') ||
    left.id.localeCompare(right.id)
  );
}

/** 一条导读一行：标题下跟篇幅与标签，切入问题、内容概要各占一栏；卡片视图下折成一栏。目录页与首页共用。 */
export function pathEntry(path: ReadingPathSummary): string {
  const href = `/paths/${encodeURIComponent(path.id)}`;
  const tags = (path.tags ?? []).join('、');
  return `<article class="lt-path-entry">
    <div class="lt-path-entry-title"><h3><a href="${href}" data-site-link>${escapeHtml(path.title)}</a></h3><p>${path.stepCount} 步导读 · 约 ${path.readingMinutes} 分钟${tags ? ` · ${escapeHtml(tags)}` : ''}</p></div>
    <p class="lt-path-entry-question">${escapeHtml(path.question)}</p>
    <p class="lt-path-entry-intro">${linkedProse(path, 'summary', path.summary)}</p>
  </article>`;
}

export function pathsDirectory(library: SiteLibrary, search: string): string {
  const paths = library.paths ?? [];
  const stepOptions = [...new Set(paths.map((path) => path.stepCount))].sort((left, right) => left - right);
  const state = parseDirectoryQuery(
    search,
    {
      steps: { values: stepOptions.map(String) },
      sort: { values: ['featured', 'minutes', 'name'] },
      view: { values: ['grid', 'list'] },
    },
    { sort: 'featured', view: 'list' },
  );
  const steps = state.values.steps ? Number(state.values.steps) : undefined;
  const searched = paths
    .map((path) => ({ path, score: pathSearchScore(path, state.q) }))
    .filter(({ score }) => score >= 0);
  // 步数的计数取自已命中关键词的导读：换了关键词，各档的数字跟着变。
  const stepCounts = new Map<number, number>();
  for (const { path } of searched) stepCounts.set(path.stepCount, (stepCounts.get(path.stepCount) ?? 0) + 1);
  const filtered = searched
    .filter(({ path }) => !steps || path.stepCount === steps)
    .sort((left, right) => {
      if (state.q && left.score !== right.score) return left.score - right.score;
      return comparePaths(left.path, right.path, state.sort);
    })
    .map(({ path }) => path);

  const perPage = 24;
  const { start, end } = pageRange(filtered.length, state, perPage);
  const pageItems = filtered.slice(start, end);
  const grid = state.view === 'grid';
  const results = pageItems.length
    ? `<div class="lt-path-roster ${grid ? 'lt-path-roster-grid' : 'lt-path-roster-list'}">${grid ? '' : '<div class="lt-path-roster-columns" aria-hidden="true"><span>问题切片</span><span>切入问题</span><span>内容概要</span></div>'}${pageItems.map(pathEntry).join('')}</div>`
    : '';
  return directoryFrame({
    kind: 'paths',
    title: '问题切片导读',
    caption: `${paths.length} 条问题切片 · 每条 3 至 5 步`,
    placeholder: '搜索历史问题、人物、制度或时代关键词',
    state,
    filters: directoryFacetRow({
      path: '/paths',
      key: 'steps',
      label: '步数',
      state,
      compact: true,
      choices: [
        { id: '', label: '全部', count: searched.length },
        ...stepOptions.map((count) => ({ id: String(count), label: `${count} 步`, count: stepCounts.get(count) ?? 0 })),
      ],
    }),
    active: [steps ? `${steps} 步` : '', state.q && `“${state.q}”`].filter((label): label is string => Boolean(label)),
    count: filtered.length,
    unit: '条问题切片',
    sortOptions: [
      ['featured', '编辑推荐'],
      ['minutes', '阅读时长'],
      ['name', '标题排序'],
    ],
    listLabel: '导读',
    results,
    perPage,
  });
}

const TARGET_KIND_LABELS: Record<ReadingPathStepTarget['kind'], string> = {
  person: '人物列传',
  event: '历史纪事',
  year: '那一年切片',
  place: '一城千年',
  concept: '制度切片',
  collection: '专题群像',
  compare: '自由对比台',
};

function stepTargetLink(target: ReadingPathStepTarget): string {
  const label = escapeHtml(target.label);
  const kindLabel = TARGET_KIND_LABELS[target.kind];
  if (target.kind === 'person') {
    const id = target.id ?? '';
    return `<a class="lt-path-step-target" href="/people/${encodeURIComponent(id)}" data-entity-kind="person" data-entity-id="${escapeHtml(id)}"><span>${label}</span>${icon('arrow-right')}</a>`;
  }
  if (target.kind === 'event') {
    const id = target.id ?? '';
    return `<a class="lt-path-step-target" href="/events/${encodeURIComponent(id)}" data-entity-kind="event" data-entity-id="${escapeHtml(id)}"><span>${label}</span>${icon('arrow-right')}</a>`;
  }
  let href = '/';
  if (target.kind === 'year') {
    href = target.year !== undefined && target.year !== 0 ? `/year/${target.year}` : '/year';
  } else if (target.kind === 'place') {
    href = `/places/${encodeURIComponent(target.id ?? '')}`;
  } else if (target.kind === 'concept') {
    href = `/concepts/${encodeURIComponent(target.id ?? '')}`;
  } else if (target.kind === 'collection') {
    href = `/collections/${encodeURIComponent(target.id ?? '')}`;
  } else if (target.kind === 'compare') {
    const people = (target.people ?? []).filter(Boolean).map((id) => encodeURIComponent(id));
    href = people.length ? `/compare?people=${people.join(',')}` : '/compare';
  }
  return `<a class="lt-path-step-target" href="${href}" data-site-link aria-label="${escapeHtml(`${kindLabel}：${target.label}`)}"><span>${label}</span>${icon('arrow-right')}</a>`;
}

function renderPathStep(step: ReadingPathStep, path: ReadingPathDetail): string {
  const quoteHtml = step.quote
    ? `<blockquote class="lt-path-quote"><p>${escapeHtml(step.quote)}</p>${step.quoteSource ? `<cite>${escapeHtml(step.quoteSource)}</cite>` : ''}</blockquote>`
    : '';
  return `<li class="lt-path-step-card" id="path-step-${step.order}" data-step-order="${step.order}">
    <p class="lt-path-step-rail"><span class="lt-path-step-order" aria-hidden="true">${String(step.order).padStart(2, '0')}</span><span class="lt-path-step-kind">${escapeHtml(TARGET_KIND_LABELS[step.target.kind])}</span></p>
    <div class="lt-path-step-body">
      <h3>${escapeHtml(step.title)}</h3>
      <p class="lt-path-step-summary">${linkedProse(path, `step:${step.order}`, step.summary)}</p>
      ${quoteHtml}
      <p class="lt-path-step-actions">${stepTargetLink(step.target)}</p>
    </div>
  </li>`;
}

export function renderPathDetail(path: ReadingPathDetail, _library: SiteLibrary): string {
  const steps = path.steps.slice().sort((left, right) => left.order - right.order);
  const tags = (path.tags ?? []).join('、');
  const hero = pageBanner({
    image: 'paths',
    title: path.title,
    subtitle: path.question,
    breadcrumb: `<div class="lt-detail-breadcrumb"><a class="lt-detail-return" href="/paths" data-return-fallback="/paths">← 返回问题切片</a><nav aria-label="面包屑"><ol><li><a href="/" data-site-link>首页</a></li><li><a href="/paths" data-site-link>问题切片</a></li><li aria-current="page">${escapeHtml(path.title)}</li></ol></nav></div>`,
    body: detailMeta([`${steps.length} 步导读`, `约 ${path.readingMinutes} 分钟`, tags]),
    actions: studyBookmarkButton({
      kind: 'path',
      id: path.id,
      title: path.title,
      href: `/paths/${encodeURIComponent(path.id)}`,
      subtitle: path.question,
    }),
    compact: true,
  });

  const bodyParagraphs = (path.body ?? '')
    .split(/\n\s*\n/)
    .map((text) => text.trim())
    .filter(Boolean);

  return `<main class="lt-page lt-path-detail-page lt-detail-page" id="main-content" tabindex="-1" data-study-footprint-bucket="paths" data-study-footprint-id="${escapeHtml(path.id)}">
    <div class="lt-path-hero">${hero}</div>
    <section class="lt-section lt-path-overview-section" aria-labelledby="path-overview-title"><h2 id="path-overview-title" class="sr-only">导读概览</h2><p class="lt-prose lt-path-lead">${linkedProse(path, 'summary', path.summary)}</p>${linkedParagraphs(
      bodyParagraphs,
      path.proseLinks?.body,
    )
      .map((paragraph) => `<p class="lt-prose">${paragraph}</p>`)
      .join('')}</section>
    <section class="lt-section lt-path-steps-section" aria-labelledby="path-steps-title"><h2 id="path-steps-title">分步精读</h2><nav class="lt-path-toc" aria-label="导读步骤进度"><span class="lt-path-toc-label">路线</span><ol class="lt-path-toc-list">${steps
      .map(
        (step) =>
          `<li><a href="#path-step-${step.order}"><span class="lt-path-toc-order">${String(step.order).padStart(2, '0')}</span><span>${escapeHtml(step.title)}</span></a></li>`,
      )
      .join(
        '',
      )}</ol></nav><ol class="lt-path-steps">${steps.map((step) => renderPathStep(step, path)).join('')}</ol></section>
    ${path.next?.length ? `<section class="lt-section lt-path-next-section" aria-labelledby="path-next-title"><h2 id="path-next-title">延伸阅读</h2><p class="lt-path-next-list">${path.next.map((item) => `<a class="lt-path-next-link" href="${escapeHtml(item.href)}" data-site-link><span>${escapeHtml(item.label)}</span>${icon('arrow-up-right')}</a>`).join('')}</p></section>` : ''}
    <section class="lt-section lt-path-sources-section" aria-labelledby="path-sources-title"><h2 id="path-sources-title">正史出处</h2>${sourceList(path.sources)}</section>
  </main>`;
}

export async function pathPage(id: string, library: SiteLibrary): Promise<string> {
  try {
    const path = await loadPath(id);
    return renderPathDetail(path, library);
  } catch (error) {
    const notFound = error instanceof Error && error.message.includes('404');
    return `<main class="lt-page lt-state-page" id="main-content" tabindex="-1">
      <h1 tabindex="-1">${notFound ? '未找到该问题切片' : '暂时无法加载该问题切片'}</h1>
      <p>${notFound ? `「${escapeHtml(id)}」的链接可能已失效。` : '问题切片数据请求未完成，请重试。'}</p>
      <div class="lt-actions">
        ${notFound ? '' : `<button class="lt-button" type="button" data-retry-path="${escapeHtml(id)}">重试导读</button>`}
        <a class="lt-button lt-button-secondary" href="/paths" data-site-link>返回问题切片</a>
        <a class="lt-button lt-button-secondary" href="/search" data-site-link>全站搜索</a>
      </div>
    </main>`;
  }
}
