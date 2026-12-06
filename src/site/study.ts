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
  description: string;
  total: number;
}

const BOOKMARK_FILTERS: ReadonlyArray<{ kind: 'all' | StudyBookmarkKind; label: string }> = [
  { kind: 'all', label: '全部' },
  { kind: 'person', label: '人物' },
  { kind: 'event', label: '纪事' },
  { kind: 'collection', label: '群像' },
  { kind: 'place', label: '一城千年' },
  { kind: 'concept', label: '制度' },
  { kind: 'path', label: '问题切片' },
];

export function studyPage(library: SiteLibrary): string {
  const footprints: FootprintMeta[] = [
    {
      bucket: 'eras',
      label: '朝代断代',
      href: '/eras',
      description: '已读过的朝代概览与世系脉络',
      total: library.eras.length,
    },
    {
      bucket: 'collections',
      label: '专题群像',
      href: '/collections',
      description: '已浏览的人物群像与对比专题',
      total: library.collections.length,
    },
    {
      bucket: 'places',
      label: '一城千年',
      href: '/places',
      description: '已走过的历代都城、重镇与战场',
      total: library.places?.length ?? 0,
    },
    {
      bucket: 'concepts',
      label: '制度与概念',
      href: '/concepts',
      description: '已研读的官制、赋役与学术脉络',
      total: library.concepts?.length ?? 0,
    },
    {
      bucket: 'paths',
      label: '问题切片',
      href: '/paths',
      description: '已完成起读的专题导读路径',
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
          <h3><a href="${escapeHtml(item.href)}" data-site-link>${escapeHtml(item.label)} ${icon('arrow-up-right')}</a></h3>
          <span class="lt-data lt-study-footprint-count" data-footprint-count="${item.bucket}">0 / ${item.total}</span>
        </div>
        <p class="lt-study-footprint-desc">${escapeHtml(item.description)}</p>
        <div class="lt-study-progress-track" aria-hidden="true">
          <div class="lt-study-progress-fill" data-footprint-bar="${item.bucket}" style="width:0%"></div>
        </div>
      </article>`,
    )
    .join('');

  const filterButtons = BOOKMARK_FILTERS.map(
    ({ kind, label }) =>
      `<button type="button" class="lt-study-filter-btn${kind === 'all' ? ' is-active' : ''}" data-study-filter="${kind}" aria-pressed="${kind === 'all' ? 'true' : 'false'}">${escapeHtml(label)}</button>`,
  ).join('');

  return `<main class="lt-page lt-study-page" id="main-content" tabindex="-1" data-study-page>
    ${pageBanner({
      image: 'collections',
      title: '我的书房',
      subtitle:
        '在本机记录你收藏的列传、纪事、群像与专题导读，保存自定义多人物对比轴，并汇总站内探索足迹。所有数据仅保存于当前浏览器，可随时导出或导入 JSON 备份。',
      breadcrumb: `<p class="lt-page-banner-breadcrumb"><a href="/" data-site-link>兰台</a> / 我的书房</p>`,
      actions: `<div class="lt-study-banner-actions">
        <button type="button" class="lt-button" data-study-export>导出 JSON 备份</button>
        <button type="button" class="lt-button lt-button-secondary" data-study-import-trigger>导入备份</button>
        <input type="file" accept="application/json,.json" data-study-import-file hidden />
      </div>`,
      tone: 'paper',
    })}

    <aside class="lt-notice lt-study-storage-notice" role="status" data-study-storage-notice hidden>
      当前浏览器禁用了本地存储（或处于无痕受限模式），书房变更仅在当前会话内存中保留。离开前请点击「导出 JSON 备份」妥善保存。
    </aside>

    <p class="lt-study-feedback" role="status" aria-live="polite" data-study-feedback></p>

    <section class="lt-section lt-detail-card lt-study-footprints-section" aria-labelledby="study-footprints-title" data-study-footprints ${footprintTotalAttrs}>
      ${sectionHeading('探索足迹总览', {
        id: 'study-footprints-title',
        description: '浏览站内朝代、群像、一城千年、制度概念与问题切片详情页时自动累积，按实有条目去重统计。',
      })}
      <div class="lt-study-footprints-grid">${footprintCards}</div>
    </section>

    <section class="lt-section lt-detail-card lt-study-comparisons-section" aria-labelledby="study-comparisons-title" data-study-comparisons>
      ${sectionHeading('已保存的对比轴', {
        id: 'study-comparisons-title',
        description: '在自由对比台保存的多人物共时对照组合，可一键重新打开继续比较或生成分享卡。',
        href: '/compare',
        linkLabel: '前往自由对比台',
      })}
      <div class="lt-study-comparison-list" data-study-comparison-list>
        <p class="lt-empty lt-study-empty">尚未保存对比组合。可在 <a href="/compare" data-site-link>自由对比台</a> 选择 2 至 8 位人物后点击「保存到书房」。</p>
      </div>
    </section>

    <section class="lt-section lt-detail-card lt-study-bookmarks-section" aria-labelledby="study-bookmarks-title" data-study-bookmarks>
      <div class="lt-section-heading">
        <div>
          <h2 id="study-bookmarks-title">我的收藏夹 <span class="lt-data lt-study-bookmark-count" data-study-bookmark-count>0 条</span></h2>
          <p>按类别筛选站内收藏条目，随时回访或整理移除。</p>
        </div>
      </div>
      <div class="lt-study-filter-bar" role="group" aria-label="按类型筛选收藏">${filterButtons}</div>
      <div class="lt-study-bookmark-list" data-study-bookmark-list>
        <p class="lt-empty lt-study-empty">书房暂未收藏条目。在任意人物、纪事、群像、地名、制度或问题切片页面点击「收藏到书房」即可收录于此。</p>
      </div>
    </section>

    <section class="lt-section lt-detail-card lt-study-danger-zone" aria-labelledby="study-clear-title">
      ${sectionHeading('清空本地书房', {
        id: 'study-clear-title',
        description: '此操作将清除本机保存的所有收藏、对比组合与探索足迹且不可恢复，建议先导出 JSON 备份。',
      })}
      <div class="lt-study-clear-actions">
        <button type="button" class="lt-button lt-button-secondary lt-study-clear-btn" data-study-clear data-confirm-armed="false">清空本地书房</button>
        <button type="button" class="lt-button lt-button-secondary" data-study-clear-cancel hidden>取消</button>
      </div>
    </section>
  </main>`;
}
