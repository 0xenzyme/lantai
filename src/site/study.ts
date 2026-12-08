import { pageBanner } from './banner';
import { sectionHeading } from './components';
import type { SiteLibrary } from './data';
import { escapeHtml } from './escape';
import { icon } from './icons';
import type { StudyBookmarkKind, StudyFootprintBucket } from './study-store';

interface FootprintMeta {
  bucket: StudyFootprintBucket;
  label: string;
  href: string;
  total: number;
}

const BOOKMARK_FILTERS: ReadonlyArray<{ kind: 'all' | StudyBookmarkKind; label: string; title?: string }> = [
  { kind: 'all', label: '全部' },
  { kind: 'person', label: '人物' },
  { kind: 'event', label: '纪事' },
  { kind: 'collection', label: '群像', title: '按主题策展的人物系列' },
  { kind: 'place', label: '一城千年', title: '历代都城、重镇与古战场的空间脉络' },
  { kind: 'concept', label: '制度', title: '官制、赋役、科举等制度脉络' },
  { kind: 'path', label: '问题切片', title: '沿一个历史问题串读的 3–5 步导读' },
];

export function studyPage(library: SiteLibrary): string {
  const footprints: FootprintMeta[] = [
    {
      bucket: 'eras',
      label: '朝代断代',
      href: '/eras',
      total: library.eras.length,
    },
    {
      bucket: 'collections',
      label: '专题群像',
      href: '/collections',
      total: library.collections.length,
    },
    {
      bucket: 'places',
      label: '一城千年',
      href: '/places',
      total: library.places?.length ?? 0,
    },
    {
      bucket: 'concepts',
      label: '制度与概念',
      href: '/concepts',
      total: library.concepts?.length ?? 0,
    },
    {
      bucket: 'paths',
      label: '问题切片',
      href: '/paths',
      total: library.paths?.length ?? 0,
    },
  ];

  const footprintTotalAttrs = footprints.map((item) => `data-footprint-total-${item.bucket}="${item.total}"`).join(' ');

  const footprintCards = footprints
    .map(
      (
        item,
      ) => `<article class="lt-study-footprint-card" data-footprint-bucket="${item.bucket}" data-footprint-total="${item.total}">
        <div class="lt-study-footprint-head">
          <h3><a class="lt-study-footprint-start" href="${escapeHtml(item.href)}" data-site-link aria-label="浏览${escapeHtml(item.label)}">${escapeHtml(item.label)} ${icon('arrow-right')}</a></h3>
          <span class="lt-data lt-study-footprint-count" data-footprint-count="${item.bucket}">0 / ${item.total}</span>
        </div>
        <div class="lt-study-progress-track" aria-hidden="true">
          <div class="lt-study-progress-fill" data-footprint-bar="${item.bucket}" style="width:0%"></div>
        </div>
      </article>`,
    )
    .join('');

  const filterButtons = BOOKMARK_FILTERS.map(
    ({ kind, label, title }) =>
      `<button type="button" class="lt-study-filter-btn${kind === 'all' ? ' is-active' : ''}" data-study-filter="${kind}" aria-pressed="${kind === 'all' ? 'true' : 'false'}"${title ? ` title="${escapeHtml(title)}"` : ''}>${escapeHtml(label)}</button>`,
  ).join('');

  return `<main class="lt-page lt-study-page" id="main-content" tabindex="-1" data-study-page>
    ${pageBanner({
      image: 'study',
      title: '我的书房',
      subtitle: '重读收藏的篇目，继续上次的人物对比。',
      breadcrumb: `<p class="lt-page-banner-breadcrumb"><a href="/" data-site-link>兰台</a> / 我的书房</p>`,
      tone: 'paper',
    })}

    <aside class="lt-notice lt-study-storage-notice" role="status" data-study-storage-notice hidden>
      当前浏览器无法保存书房，刷新或关闭页面会丢失本次更改。离开前请<a href="#study-clear-title">导出备份</a>。
    </aside>

    <section class="lt-section lt-detail-card lt-study-bookmarks-section" aria-labelledby="study-bookmarks-title" data-study-bookmarks>
      <div class="lt-section-heading">
        <div>
          <h2 id="study-bookmarks-title">我的收藏夹 <span class="lt-data lt-study-bookmark-count" data-study-bookmark-count aria-live="polite" aria-atomic="true">0 条</span></h2>
        </div>
      </div>
      <div class="lt-study-filter-bar" role="group" aria-label="按类型筛选收藏">${filterButtons}</div>
      <p class="lt-study-feedback" role="status" data-study-bookmark-feedback></p>
      <div class="lt-study-bookmark-list" data-study-bookmark-list data-reading-links>
        <p class="lt-empty lt-study-empty">书房暂未收藏条目。阅读时点「收藏到书房」，下次就能在这里找到。 <a href="/people" data-site-link>浏览人物列传</a></p>
      </div>
    </section>

    <section class="lt-section lt-detail-card lt-study-comparisons-section" aria-labelledby="study-comparisons-title" data-study-comparisons>
      ${sectionHeading('已保存的对比', {
        id: 'study-comparisons-title',
        href: '/compare',
        linkLabel: '前往自由对比台',
      })}
      <p class="lt-study-feedback" role="status" data-study-comparison-feedback></p>
      <div class="lt-study-comparison-list" data-study-comparison-list>
        <p class="lt-empty lt-study-empty">尚未保存对比组合。到对比台选好人物，再点「保存到书房」。</p>
      </div>
    </section>

    <section class="lt-section lt-detail-card lt-study-footprints-section" aria-labelledby="study-footprints-title" data-study-footprints ${footprintTotalAttrs}>
      ${sectionHeading('探索足迹', {
        id: 'study-footprints-title',
        description: '各栏目已浏览的篇目，同一篇只计一次。',
      })}
      <div class="lt-study-footprints-grid">${footprintCards}</div>
    </section>

    <section class="lt-section lt-detail-card lt-study-danger-zone" aria-labelledby="study-clear-title">
      ${sectionHeading('书房备份', {
        id: 'study-clear-title',
        description: '书房保存在当前浏览器。更换设备前可导出备份；导入会合并收藏、对比和足迹。',
      })}
      <div class="lt-study-banner-actions">
        <button type="button" class="lt-button" data-study-export>导出 JSON 备份</button>
        <button type="button" class="lt-button lt-button-secondary" data-study-import-trigger>导入备份</button>
        <input type="file" accept="application/json,.json" data-study-import-file hidden />
      </div>
      <p class="lt-study-feedback" role="status" aria-live="polite" data-study-feedback></p>
      <div class="lt-study-clear-actions">
        <button type="button" class="lt-button lt-button-secondary lt-study-clear-btn" data-study-clear data-confirm-armed="false">清空本地书房</button>
        <button type="button" class="lt-button lt-button-secondary" data-study-clear-cancel hidden>取消</button>
      </div>
    </section>
  </main>`;
}
