import type { ReadingPathDetail, ReadingPathStep, ReadingPathStepTarget, ReadingPathSummary } from '../types';
import { pageBanner } from './banner';
import { linkedParagraphs, linkedProse, sectionHeading, sourceList, studyBookmarkButton } from './components';
import { loadPath, type SiteLibrary } from './data';
import {
  directoryUrl,
  filterSummary,
  invalidNotice,
  pageRange,
  pagination,
  parseDirectoryQuery,
  searchScore,
} from './discovery-state';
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

function pathDirectoryCard(path: ReadingPathSummary, view: string): string {
  const href = `/paths/${encodeURIComponent(path.id)}`;
  const tags = (path.tags ?? []).map((tag) => `<span class="lt-tag">${escapeHtml(tag)}</span>`).join('');
  return `<article class="lt-path-card ${view === 'list' ? 'lt-path-card-row' : ''}">
    <div class="lt-path-card-head">
      <div class="lt-tags">
        <span class="lt-tag lt-path-meta-tag">${path.stepCount} 步导读</span>
        <span class="lt-tag lt-path-meta-tag">约 ${path.readingMinutes} 分钟</span>
        ${tags}
      </div>
    </div>
    <p class="lt-path-card-question">${escapeHtml(path.question)}</p>
    <h3><a href="${href}" data-site-link>${escapeHtml(path.title)}</a></h3>
    <p class="lt-card-summary">${linkedProse(path, 'summary', path.summary)}</p>
    <footer class="lt-directory-card-footer lt-path-card-footer">
      <a href="${href}" data-site-link>开始导读 ${icon('arrow-right')}</a>
    </footer>
  </article>`;
}

export function pathsDirectory(library: SiteLibrary, search: string): string {
  const paths = library.paths ?? [];
  const state = parseDirectoryQuery(
    search,
    {
      sort: { values: ['featured', 'minutes', 'name'] },
      view: { values: ['grid', 'list'] },
    },
    { sort: 'featured', view: 'grid' },
  );

  const filtered = paths
    .map((path) => ({ path, score: state.q ? pathSearchScore(path, state.q) : 0 }))
    .filter(({ score }) => score >= 0)
    .sort((left, right) => {
      if (state.q && left.score !== right.score) return left.score - right.score;
      return comparePaths(left.path, right.path, state.sort);
    })
    .map(({ path }) => path);

  const perPage = 24;
  const { start, end } = pageRange(filtered.length, state, perPage);
  const pageItems = filtered.slice(start, end);
  const summary = filterSummary(state);
  const sortOptions: Array<[string, string]> = [
    ['featured', '编辑推荐'],
    ['minutes', '阅读时长'],
    ['name', '标题排序'],
  ];

  const searchFormHtml = `<form class="lt-directory-search" action="/paths" method="get" role="search" data-native-form>
    <label for="directory-query">检索问题切片</label>
    <div>
      <input id="directory-query" name="q" type="search" value="${escapeHtml(state.q)}" placeholder="搜索历史问题、人物、制度或时代关键词……" />
      <input type="hidden" name="sort" value="${escapeHtml(state.sort)}" />
      <input type="hidden" name="view" value="${escapeHtml(state.view)}" />
      <button type="submit" class="lt-button">检索</button>
    </div>
  </form>`;

  const emptyState =
    filtered.length === 0
      ? `<section class="lt-empty-results"><h2>没有符合当前条件的问题切片</h2><p>可以清除关键词查看全部导读路径。</p><a class="lt-button" href="/paths" data-site-link>重置筛选</a></section>`
      : pageItems.length === 0
        ? `<section class="lt-empty-results"><h2>这一页没有结果</h2><p>当前共有 ${filtered.length} 条问题切片，请求的第 ${state.page} 页超出范围。</p><a class="lt-button" href="${escapeHtml(directoryUrl('/paths', state, { page: 1 }))}" data-site-link>回到第 1 页</a></section>`
        : '';

  return `<main class="lt-page lt-directory-page lt-paths-directory-page" id="main-content" tabindex="-1">
    ${pageBanner({
      image: 'paths',
      title: '问题切片导读',
      subtitle: '以一个具体的历史问题切入，沿着 3 至 5 个相互勾连的节点串联列传、纪事、共时切片与制度脉络。',
      breadcrumb: `<p class="lt-page-banner-breadcrumb"><a href="/" data-site-link>兰台</a> / 问题切片</p>`,
      body: searchFormHtml,
    })}
    ${invalidNotice(state)}
    <div class="lt-directory-toolbar">
      <p aria-live="polite"><strong>${filtered.length}</strong> 条问题切片${summary ? ` · ${summary}` : ''}</p>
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
      <a href="/paths" data-site-link>重置</a>
    </div>
    ${emptyState || `<h2 class="sr-only">检索结果</h2><div class="lt-paths-grid ${state.view === 'list' ? 'is-list' : ''}">${pageItems.map((path) => pathDirectoryCard(path, state.view)).join('')}</div>`}
    ${pagination('/paths', state, filtered.length, perPage)}
  </main>`;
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
    return `<a class="lt-button lt-path-step-target" href="/people/${encodeURIComponent(id)}" data-entity-kind="person" data-entity-id="${escapeHtml(id)}"><span>${label}</span>${icon('arrow-right')}</a>`;
  }
  if (target.kind === 'event') {
    const id = target.id ?? '';
    return `<a class="lt-button lt-path-step-target" href="/events/${encodeURIComponent(id)}" data-entity-kind="event" data-entity-id="${escapeHtml(id)}"><span>${label}</span>${icon('arrow-right')}</a>`;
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
  return `<a class="lt-button lt-path-step-target" href="${href}" data-site-link aria-label="${escapeHtml(`${kindLabel}：${target.label}`)}"><span>${label}</span>${icon('arrow-right')}</a>`;
}

function renderPathStep(step: ReadingPathStep, path: ReadingPathDetail): string {
  const quoteHtml = step.quote
    ? `<blockquote class="lt-path-quote"><p>${escapeHtml(step.quote)}</p>${step.quoteSource ? `<cite>${escapeHtml(step.quoteSource)}</cite>` : ''}</blockquote>`
    : '';
  return `<li class="lt-path-step-card" id="path-step-${step.order}" data-step-order="${step.order}">
    <div class="lt-path-step-rail">
      <span class="lt-path-step-order" aria-hidden="true">${String(step.order).padStart(2, '0')}</span>
      <span class="lt-tag lt-path-step-kind">${escapeHtml(TARGET_KIND_LABELS[step.target.kind])}</span>
    </div>
    <div class="lt-path-step-body">
      <h3>${escapeHtml(step.title)}</h3>
      <p class="lt-path-step-summary">${linkedProse(path, `step:${step.order}`, step.summary)}</p>
      ${quoteHtml}
      <div class="lt-path-step-actions">
        ${stepTargetLink(step.target)}
      </div>
    </div>
  </li>`;
}

export function renderPathDetail(path: ReadingPathDetail, _library: SiteLibrary): string {
  const steps = path.steps.slice().sort((left, right) => left.order - right.order);
  const tags = (path.tags ?? []).map((tag) => `<span class="lt-tag">${escapeHtml(tag)}</span>`).join('');
  const hero = pageBanner({
    image: 'paths',
    title: path.title,
    subtitle: path.question,
    breadcrumb: `<div class="lt-detail-breadcrumb"><a class="lt-detail-return" href="/paths" data-return-fallback="/paths">← 返回问题切片</a><nav aria-label="面包屑"><ol><li><a href="/" data-site-link>首页</a></li><li><a href="/paths" data-site-link>问题切片</a></li><li aria-current="page">${escapeHtml(path.title)}</li></ol></nav></div>`,
    body: `<div class="lt-path-hero-meta">
      <div class="lt-tags">
        <span class="lt-tag">${steps.length} 步导读</span>
        <span class="lt-tag">约 ${path.readingMinutes} 分钟阅读</span>
        ${tags}
      </div>
      <div class="lt-study-hero-actions">${studyBookmarkButton({
        kind: 'path',
        id: path.id,
        title: path.title,
        href: `/paths/${encodeURIComponent(path.id)}`,
        subtitle: path.question,
      })}</div>
    </div>`,
    tone: 'paper',
  });

  const bodyParagraphs = (path.body ?? '')
    .split(/\n\s*\n/)
    .map((text) => text.trim())
    .filter(Boolean);

  const overviewSection = `<section class="lt-section lt-detail-card lt-path-overview-section" aria-labelledby="path-overview-title">
    ${sectionHeading('导读概览', { id: 'path-overview-title' })}
    <p class="lt-prose lt-path-lead">${linkedProse(path, 'summary', path.summary)}</p>
    ${linkedParagraphs(bodyParagraphs, path.proseLinks?.body)
      .map((paragraph) => `<p class="lt-prose">${paragraph}</p>`)
      .join('')}
  </section>`;

  const tocSection = steps.length
    ? `<nav class="lt-section lt-detail-card lt-path-toc" aria-label="导读步骤进度">
        ${sectionHeading('导读路线目录', {
          id: 'path-toc-title',
          description: `共 ${steps.length} 步，点击可快速定位对应节点。`,
        })}
        <ol class="lt-path-toc-list">
          ${steps
            .map(
              (step) =>
                `<li><a href="#path-step-${step.order}"><span class="lt-path-toc-order">${String(step.order).padStart(2, '0')}</span><span>${escapeHtml(step.title)}</span></a></li>`,
            )
            .join('')}
        </ol>
      </nav>`
    : '';

  const stepsSection = `<section class="lt-section lt-path-steps-section" aria-labelledby="path-steps-title">
    ${sectionHeading('分步精读', { id: 'path-steps-title' })}
    <ol class="lt-path-steps">${steps.map((step) => renderPathStep(step, path)).join('')}</ol>
  </section>`;

  const nextSection = path.next?.length
    ? `<section class="lt-section lt-detail-card lt-path-next-section" aria-labelledby="path-next-title">
        ${sectionHeading('延伸阅读', {
          id: 'path-next-title',
          description: '继续沿着时间切片、相关纪事或人物对照展开延伸阅读。',
        })}
        <div class="lt-path-next-list">
          ${path.next
            .map(
              (item) =>
                `<a class="lt-path-next-link" href="${escapeHtml(item.href)}" data-site-link><span>${escapeHtml(item.label)}</span>${icon('arrow-up-right')}</a>`,
            )
            .join('')}
        </div>
      </section>`
    : '';

  const sourcesSection = `<section class="lt-section lt-detail-card lt-path-sources-section" aria-labelledby="path-sources-title">
    ${sectionHeading('正史出处', { id: 'path-sources-title' })}
    ${sourceList(path.sources)}
  </section>`;

  return `<main class="lt-page lt-path-detail-page" id="main-content" tabindex="-1" data-study-footprint-bucket="paths" data-study-footprint-id="${escapeHtml(path.id)}">
    <div class="lt-path-hero lt-detail-hero">${hero}</div>
    <div class="lt-path-detail-stack">
      ${overviewSection}
      ${tocSection}
      ${stepsSection}
      ${nextSection}
      ${sourcesSection}
    </div>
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
