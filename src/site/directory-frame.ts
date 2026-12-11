import { bannerPicture } from './banner';
import { directoryUrl, invalidNotice, pagination, type DirectoryQuery } from './discovery-state';
import { escapeHtml } from './escape';

type DirectoryKind = 'events' | 'collections' | 'people' | 'places' | 'concepts' | 'eras' | 'paths';
type DirectoryPath = '/events' | '/collections' | '/places' | '/concepts' | '/eras' | '/paths';

interface FacetRow {
  path: DirectoryPath;
  key: string;
  label: string;
  state: DirectoryQuery;
  choices: Array<{ id: string; label: string; count?: number }>;
  multiple?: boolean;
  compact?: boolean;
}

export function directoryFacetRow({ path, key, label, state, choices, multiple, compact }: FacetRow): string {
  const current = state.values[key];
  const selected = Array.isArray(current) ? current : current ? [current] : [];
  const options = choices.map(({ id, label, count }) => {
    const active = id ? selected.includes(id) : selected.length === 0;
    const next = multiple && id ? (active ? selected.filter((item) => item !== id) : [...selected, id]) : id;
    const href = directoryUrl(path, state, { [key]: next.length ? next : undefined, page: undefined });
    return { id, label, count, active, href };
  });
  const links = options
    .map(({ id, label, count, active, href }) => {
      const text = `<span>${escapeHtml(label)}</span>${count !== undefined ? `<small>${count.toLocaleString('zh-CN')}</small>` : ''}`;
      if (count === 0 && !active && id) return `<span class="lt-facet-choice" aria-disabled="true">${text}</span>`;
      return `<a class="lt-facet-choice" href="${escapeHtml(href)}" data-site-link data-index-focus="${escapeHtml(key + ':' + id)}"${active ? ' aria-current="true"' : ''}>${text}</a>`;
    })
    .join('');
  const mobileSelect =
    compact && !multiple
      ? `<label class="lt-index-facet-select"><span>${escapeHtml(label)}</span><b aria-hidden="true">${escapeHtml(options.find((item) => item.active)?.label)}</b><i class="lt-facet-caret" aria-hidden="true"></i><select data-index-select data-index-focus="${escapeHtml(key)}" aria-label="${escapeHtml(label)}">${options.map(({ id, label, count, active, href }) => `<option value="${escapeHtml(href)}"${active ? ' selected' : ''}${count === 0 && !active && id ? ' disabled' : ''}>${escapeHtml(label)}${count !== undefined ? `（${count}）` : ''}</option>`).join('')}</select></label>`
      : '';
  return `<div class="lt-index-facet${mobileSelect ? ' lt-index-facet-compact' : ''}" data-index-facet="${escapeHtml(key)}"><div class="lt-index-facet-line" role="group" aria-label="${escapeHtml(label)}"><strong class="lt-index-facet-label">${escapeHtml(label)}</strong><div class="lt-index-choices">${links}</div></div>${mobileSelect}</div>`;
}

interface DirectoryFrame {
  kind: DirectoryKind;
  title: string;
  caption: string;
  placeholder: string;
  state: DirectoryQuery;
  filters: string;
  active: string[];
  count: number;
  unit: string;
  sortOptions: Array<[string, string]>;
  listLabel: string;
  results: string;
  perPage: number;
}

function searchForm({ kind, title, state, placeholder }: DirectoryFrame): string {
  const hidden = { ...state.values, sort: state.sort, view: state.view };
  return `<form class="lt-directory-search" action="/${kind}" method="get" role="search" aria-label="搜索${title}" data-native-form><label for="directory-query">搜索${title}</label><div><input id="directory-query" name="q" type="search" value="${escapeHtml(state.q)}" placeholder="${escapeHtml(placeholder)}" />${Object.entries(
    hidden,
  )
    .map(
      ([key, value]) =>
        `<input type="hidden" name="${escapeHtml(key)}" value="${escapeHtml(Array.isArray(value) ? value.join(',') : value)}" />`,
    )
    .join('')}<button type="submit" class="lt-button">检索</button></div></form>`;
}

function noResults({ kind, state, count, perPage, title }: DirectoryFrame, resetHref: string): string {
  if (state.page > Math.ceil(count / perPage) && count) {
    const href = directoryUrl('/' + kind, state, { page: 1 });
    return `<section class="lt-empty-results"><h2>这一页没有结果</h2><p>当前筛选共有 ${count} 条结果，请求的第 ${state.page} 页超出范围。</p><a class="lt-button" href="${escapeHtml(href)}" data-site-link>回到第 1 页</a></section>`;
  }
  const remove =
    kind === 'events' && state.values.person
      ? ['person', '移除人物']
      : state.q
        ? ['q', '清除关键词']
        : kind === 'people'
          ? state.values.category
            ? ['category', '不限身份']
            : ['dynasty', '查看全部时期']
          : undefined;
  const href = remove ? directoryUrl('/' + kind, state, { [remove[0]]: undefined, page: undefined }) : resetHref;
  const noun = kind === 'places' ? '历史地名' : kind === 'eras' ? '朝代或时期' : kind === 'paths' ? '问题切片' : title;
  return `<section class="lt-empty-results"><h2>${kind === 'people' ? '没有符合条件的人物' : `没有符合当前条件的${noun}`}</h2><a class="lt-button" href="${escapeHtml(href)}" data-site-link>${remove?.[1] ?? '清除条件'}</a></section>`;
}

export function directoryFrame(options: DirectoryFrame): string {
  const { kind, title, caption, state, filters, active, count, unit, sortOptions, listLabel, results, perPage } =
    options;
  const path = '/' + kind;
  const resetHref = directoryUrl(path, { ...state, values: {}, q: '', page: 1 }, { page: undefined });
  const views = [
    ['list', listLabel],
    ['grid', '卡片'],
  ]
    .map(
      ([id, label]) =>
        `<a href="${escapeHtml(directoryUrl(path, state, { view: id }))}" data-site-link data-index-focus="view:${id}"${id === state.view ? ' aria-current="true"' : ''}>${escapeHtml(label)}</a>`,
    )
    .join('');
  const sort = sortOptions
    .map(
      ([id, label]) =>
        `<option value="${escapeHtml(id)}"${state.sort === id ? ' selected' : ''}>${escapeHtml(label)}</option>`,
    )
    .join('');
  return `<main class="lt-page lt-directory-page lt-index-page lt-${kind}-directory-page" id="main-content" tabindex="-1">
    <header class="lt-index-masthead">${bannerPicture(kind)}<div class="lt-index-masthead-title"><h1 tabindex="-1">${escapeHtml(title)}</h1><p>${escapeHtml(caption)}</p></div>${searchForm(options)}</header>
    ${invalidNotice(state)}${kind === 'people' ? filters : `<section class="lt-index-filters" aria-label="${title}筛选">${filters}</section>`}
    <section class="lt-index-results" aria-labelledby="${kind}-results-summary">
      <div class="lt-index-result-bar"><div class="lt-index-result-status"><h2 class="lt-index-count" id="${kind}-results-summary" aria-live="polite" aria-atomic="true"><strong>${count.toLocaleString('zh-CN')}</strong> ${escapeHtml(unit)}${active.length ? `<span>${active.map(escapeHtml).join(' · ')}</span>` : ''}</h2>${active.length ? `<a class="lt-index-clear" href="${escapeHtml(resetHref)}" data-site-link>清除条件</a>` : ''}</div>
        <div class="lt-index-display">${sortOptions.length > 1 ? `<label><span>排序</span><select aria-label="排序" data-directory-param="sort" data-index-focus="sort">${sort}</select></label>` : ''}<nav aria-label="显示方式">${views}</nav></div>
      </div>
      ${results || noResults(options, resetHref)}${pagination(path, state, count, perPage)}
    </section></main>`;
}
