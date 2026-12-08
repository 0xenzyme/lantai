import { escapeHtml } from './escape';

interface ReferenceEntry {
  kind: 'place' | 'concept';
  href: string;
  grid: boolean;
  title: string;
  subtitle: string;
  scope: string;
  stats: string;
  aliases?: string[];
  summaryHtml: string;
}

export function referenceDirectoryEntry({
  kind,
  href,
  grid,
  title,
  subtitle,
  scope,
  stats,
  aliases,
  summaryHtml,
}: ReferenceEntry): string {
  const synopsis = `<p>${summaryHtml}</p>`;
  const description = grid
    ? `<div class="lt-reference-description">${synopsis}</div>`
    : `<details class="lt-reference-description" data-disclosure="${escapeHtml(href)}" open><summary><span aria-hidden="true">简介</span><span aria-hidden="true">收起</span><span class="sr-only">${escapeHtml(title)}的简介</span></summary>${synopsis}</details>`;
  return `<article class="lt-reference-entry lt-${kind}-card">
    <header><h3><a href="${escapeHtml(href)}" data-site-link>${escapeHtml(title)}</a></h3><span>${escapeHtml(subtitle)}</span></header>
    <div class="lt-reference-scope"><span>${escapeHtml(scope)}</span><small>${escapeHtml(stats)}</small></div>
    ${aliases?.length ? `<small class="lt-reference-aliases">别名：${aliases.map(escapeHtml).join('、')}</small>` : ''}
    ${description}
  </article>`;
}
