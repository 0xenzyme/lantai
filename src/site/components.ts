import type {
  Accuracy,
  ProseLink,
  ReadingPathRef,
  LinkedProse,
  CollectionSummary,
  EraSummary,
  EventRecord,
  Person,
  SourceRef,
} from '../types';
import { SOURCE_KIND_NAMES, TYPE_NAMES } from '../app/skins';
import { entityPath, type EntityKind } from './entity-route';
import { escapeHtml } from './escape';
import { formatEventRange, formatLifeRange } from './format';
import { icon, type IconId } from './icons';

export interface SectionHeadingOptions {
  id?: string;
  level?: 2 | 3;
  description?: string;
  href?: string;
  linkLabel?: string;
  className?: string;
  iconId?: IconId;
}

/** 页面章节标题的最小结构，标题、副文案和可选入口保持一致。 */
export function sectionHeading(title: string, options: SectionHeadingOptions = {}): string {
  const level = options.level ?? 2;
  const headingId = options.id ? ` id="${escapeHtml(options.id)}"` : '';
  const action = options.href
    ? `<a href="${escapeHtml(options.href)}" data-site-link>${escapeHtml(options.linkLabel ?? '查看全部')} ${icon(options.iconId ?? 'arrow-up-right')}</a>`
    : '';
  return `<div class="${escapeHtml(options.className ?? 'lt-section-heading')}"><div><h${level}${headingId}>${escapeHtml(title)}</h${level}>${options.description ? `<p>${escapeHtml(options.description)}</p>` : ''}</div>${action}</div>`;
}

export function relatedReading(paths?: ReadingPathRef[]): string {
  if (!paths?.length) return '';
  const items = paths.map(
    ({ id, title }) => `<li><a href="/paths/${encodeURIComponent(id)}" data-site-link>${escapeHtml(title)}</a></li>`,
  );
  return `<section class="lt-section"><h2>相关导读</h2><ul class="lt-linked-list">${items.join('')}</ul></section>`;
}

export function entityLink(kind: EntityKind, id: string, label: string, className = ''): string {
  return `<a class="${escapeHtml(className)}" href="${entityPath(kind, id)}" data-entity-kind="${kind}" data-entity-id="${escapeHtml(id)}">${escapeHtml(label)}</a>`;
}

/** 同一条目仅链接首次出现的位置；遇到同一开头的多个专名，优先完整名称。 */
export function linkedParagraphs(paragraphs: string[], links: readonly ProseLink[] = []): string[] {
  if (!links.length) return paragraphs.map(escapeHtml);
  const linked = new Set<string>();
  // occurrence 针对整个字段计数；当前若只渲染首段，后文的链接不会被提前。
  const remaining = links.map((link) => ('kind' in link ? (link.occurrence ?? 0) : 0));
  return paragraphs.map((text) => {
    const matches: Array<{ at: number; link: ProseLink }> = [];
    links.forEach((link, index) => {
      if (remaining[index] < 0) return;
      for (let at = text.indexOf(link.text); at >= 0; at = text.indexOf(link.text, at + link.text.length)) {
        if ('kind' in link) {
          if (remaining[index] > 0) {
            remaining[index]--;
            continue;
          }
          remaining[index] = -1;
          matches.push({ at, link });
          break;
        }
        matches.push({ at, link });
      }
    });
    matches.sort((a, b) => a.at - b.at || b.link.text.length - a.link.text.length);
    let html = '';
    let offset = 0;
    for (const { at, link } of matches) {
      if (at < offset) continue;
      const kind = 'kind' in link ? link.kind : 'person';
      const id = 'kind' in link ? link.id : link.personId;
      const key = `${kind}:${id}`;
      html += escapeHtml(text.slice(offset, at));
      html += linked.has(key) ? escapeHtml(link.text) : entityLink(kind, id, link.text, 'lt-bio-link');
      linked.add(key);
      offset = at + link.text.length;
    }
    return html + escapeHtml(text.slice(offset));
  });
}

export function linkedBiography(person: Pick<Person, 'bioLinks' | 'proseLinks'>, paragraphs: string[]): string[] {
  return linkedParagraphs(paragraphs, [...(person.bioLinks ?? []), ...(person.proseLinks?.bio ?? [])]);
}

/** 使用此字段的标注渲染全文或从头截取的摘要。 */
export function linkedProse(record: LinkedProse, field: string, text: string): string {
  return linkedParagraphs([text], record.proseLinks?.[field])[0];
}

export function sourceList(sources: SourceRef[], compact = false): string {
  if (sources.length === 0) return '<p class="lt-muted">出处尚未整理。</p>';
  const groups = new Map<string, SourceRef[]>();
  for (const source of sources) {
    const kind = source.kind ?? 'classic';
    groups.set(kind, [...(groups.get(kind) ?? []), source]);
  }
  return `<div class="lt-sources ${compact ? 'lt-sources-compact' : ''}">${[...groups]
    .map(
      ([kind, values]) =>
        `<section><h3>${SOURCE_KIND_NAMES[kind as keyof typeof SOURCE_KIND_NAMES]}</h3><ul>${values
          .map(
            (source) =>
              `<li><span>${escapeHtml(source.work)}${source.part ? ` · ${escapeHtml(source.part)}` : ''}</span>${kind === 'database' ? '<span class="lt-tag">检索线索</span>' : ''}${source.note ? `<small>${escapeHtml(source.note)}</small>` : ''}</li>`,
          )
          .join('')}</ul></section>`,
    )
    .join('')}</div>`;
}

export function expandableSources(sources: SourceRef[]): string {
  if (sources.length === 0) return '';
  return `<details class="lt-source-details"><summary>查看出处</summary>${sourceList(sources, true)}</details>`;
}

export function lifeDates(person: Pick<Person, 'birth' | 'birthAccuracy' | 'death' | 'deathAccuracy'>): string {
  return formatLifeRange(person);
}

export function eventDates(event: EventRecord): string {
  return formatEventRange(event);
}

export type CredibilityTier = 'exact' | 'approx' | 'disputed' | 'folklore';

export const CREDIBILITY_LABELS: Record<CredibilityTier, string> = {
  exact: '正史直载',
  approx: '考证推算',
  disputed: '异说并存',
  folklore: '演义传说',
};

export function credibilityBadge(tier: CredibilityTier, customLabel?: string): string {
  return `<span class="lt-credibility-badge" data-credibility="${escapeHtml(tier)}">${escapeHtml(customLabel || CREDIBILITY_LABELS[tier])}</span>`;
}

export function accuracyNote(accuracy: Accuracy | undefined, note: string | undefined, label = '查看'): string {
  // 精度徽章常显：四档可信度是一等公民，不藏进折叠详情。unknown 不渲染徽章。
  const badge = accuracy && accuracy !== 'unknown' ? credibilityBadge(accuracy) : '';
  if (!note) return badge;
  return `<details class="lt-year-note"><summary>${escapeHtml(label)}年份说明${badge ? ` ${badge}` : ''}</summary><p>${escapeHtml(note)}</p></details>`;
}

export function eventType(event: EventRecord): string {
  return `<span class="lt-event-type" data-event-type="${escapeHtml(event.type)}"><span aria-hidden="true" class="lt-event-shape"></span>${escapeHtml(TYPE_NAMES[event.type])}</span>`;
}

export interface EventSummaryOptions {
  className?: string;
  showType?: boolean;
  showPlace?: boolean;
  excerpt?: 'sentence' | 'paragraph';
}

/** 事件摘要只负责实体入口、时间、类型和一行正文，不承担通用卡片布局。 */
export function eventSummary(event: EventRecord, options: EventSummaryOptions = {}): string {
  const classes = ['lt-event-summary', options.className].filter(Boolean).map((value) => escapeHtml(value));
  const facts = [
    `<span class="lt-data">${escapeHtml(eventDates(event))}</span>`,
    options.showType === false ? '' : eventType(event),
    options.showPlace === false || !event.place ? '' : `<span>${escapeHtml(event.place)}</span>`,
  ].filter(Boolean);
  const paragraph = event.desc?.split('\n')[0].trim();
  const excerpt =
    options.excerpt === 'sentence' ? (paragraph?.match(/^.*?[。！？][”’」』]*/u)?.[0] ?? paragraph) : paragraph;
  return `<article class="${classes.join(' ')}"><h3>${entityLink('event', event.id, event.display || event.name)}</h3><div class="lt-event-summary-facts">${facts.join('')}</div>${excerpt ? `<p>${linkedProse(event, 'desc', excerpt)}</p>` : ''}</article>`;
}

export interface EraSummaryOptions {
  className?: string;
}

/** 朝代摘要只呈现名称、区间和已有编辑简介。 */
export function eraSummary(era: EraSummary, options: EraSummaryOptions = {}): string {
  const classes = ['lt-era-summary', options.className].filter(Boolean).map((value) => escapeHtml(value));
  const years = `${era.from < 0 ? `前 ${-era.from}` : era.from}—${era.to < 0 ? `前 ${-era.to}` : era.to}`;
  return `<article class="${classes.join(' ')}"><h3><a class="lt-card-primary" href="/eras/${encodeURIComponent(era.id)}" data-site-link data-era-id="${escapeHtml(era.id)}">${escapeHtml(era.name)}</a></h3><p class="lt-data">${escapeHtml(years)} 年</p>${era.summary ? `<p>${linkedProse(era, 'summary', era.summary)}</p>` : ''}<span aria-hidden="true">${icon('arrow-up-right')}</span></article>`;
}

export interface CollectionFeatureOptions {
  className?: string;
  categoryLabel?: string;
}

/** 群像精选呈现系列入口、简介和代表人物，避免引入可变的万能 Card。 */
export function collectionFeature(collection: CollectionSummary, options: CollectionFeatureOptions = {}): string {
  const classes = ['lt-collection-feature', options.className].filter(Boolean).map((value) => escapeHtml(value));
  const featured = collection.featuredMembers.slice(0, 3);
  const category = options.categoryLabel ? `<span class="lt-tag">${escapeHtml(options.categoryLabel)}</span>` : '';
  const members = featured.length
    ? `<p>代表人物：${featured.map((person) => entityLink('person', person.id, person.display || person.name)).join('、')}</p>`
    : '';
  return `<article class="${classes.join(' ')}">${category ? `<div>${category}</div>` : ''}<h3><a href="/collections/${encodeURIComponent(collection.id)}" data-site-link>${escapeHtml(collection.name)}</a></h3><p>${linkedProse(collection, 'summary', collection.summary)}</p>${members}<a href="/collections/${encodeURIComponent(collection.id)}" data-site-link>进入系列 ${icon('arrow-up-right')}</a></article>`;
}

export function personCard(person: Person): string {
  return `<article class="lt-related-card">${entityLink('person', person.id, person.display || person.name, 'lt-related-name')}<span class="lt-data">${lifeDates(person)}</span>${person.title ? `<p>${escapeHtml(person.title)}</p>` : ''}</article>`;
}

export interface StudyBookmarkButtonOptions {
  kind: 'person' | 'event' | 'collection' | 'place' | 'concept' | 'path';
  id: string;
  title: string;
  href: string;
  subtitle?: string;
}

export function studyBookmarkButton(options: StudyBookmarkButtonOptions): string {
  const subtitleAttr = options.subtitle ? ` data-bookmark-subtitle="${escapeHtml(options.subtitle)}"` : '';
  return `<button type="button" class="lt-button lt-button-secondary lt-study-bookmark-btn" data-study-bookmark data-bookmark-kind="${escapeHtml(options.kind)}" data-bookmark-id="${escapeHtml(options.id)}" data-bookmark-title="${escapeHtml(options.title)}" data-bookmark-href="${escapeHtml(options.href)}"${subtitleAttr} aria-pressed="false">收藏到书房</button>`;
}

export function pageError(kind: 'person' | 'event', id: string, notFound: boolean): string {
  const label = kind === 'person' ? '人物' : '事件';
  return `<main class="lt-page lt-state-page" id="main-content" tabindex="-1"><h1 tabindex="-1">${notFound ? `未找到该${label}` : `暂时无法加载该${label}`}</h1><p>${notFound ? `「${escapeHtml(id)}」的链接可能已失效。` : '数据请求未完成，请重试。'}</p><div class="lt-actions">${notFound ? '' : '<button type="button" class="lt-button" data-retry>重试</button>'}<a class="lt-button lt-button-secondary" href="/search">全站搜索</a><a class="lt-button lt-button-secondary" href="/timeline">返回年表</a></div></main>`;
}
