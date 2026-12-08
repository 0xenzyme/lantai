import {
  createShareCardPreviewUrl,
  downloadShareCardPng,
  downloadShareCardSvg,
  renderShareCardSvg,
  type RenderedShareCard,
  type ShareCardPayload,
} from './share-cards';
import { trackEvent } from '../analytics';
import {
  clearStudyState,
  exportStudyBackup,
  importStudyBackup,
  isBookmarked,
  isStudyStorageAvailable,
  loadStudyState,
  recordFootprint,
  removeBookmark,
  removeComparison,
  saveComparison,
  toggleBookmark,
  type StudyBookmark,
  type StudyBookmarkKind,
  type StudyFootprintBucket,
  type SavedComparison,
} from './study-store';

const BOOKMARK_KINDS = new Set<StudyBookmarkKind>(['person', 'event', 'collection', 'place', 'concept', 'path']);
const FOOTPRINT_BUCKETS: readonly StudyFootprintBucket[] = ['eras', 'collections', 'places', 'concepts', 'paths'];

const KIND_LABELS: Record<StudyBookmarkKind, string> = {
  person: '人物',
  event: '纪事',
  collection: '群像',
  place: '一城千年',
  concept: '制度',
  path: '问题切片',
};

function isBookmarkKind(value: string | undefined): value is StudyBookmarkKind {
  return Boolean(value && BOOKMARK_KINDS.has(value as StudyBookmarkKind));
}

function isFootprintBucket(value: string | undefined): value is StudyFootprintBucket {
  return Boolean(value && FOOTPRINT_BUCKETS.includes(value as StudyFootprintBucket));
}

function parseCompareIds(raw: string | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(',')) {
    const id = part.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function parseCompareLabels(raw: string | undefined, fallbackIds: readonly string[]): string[] {
  if (!raw) return [...fallbackIds];
  const trimmed = raw.trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((item, idx) =>
          typeof item === 'string' && item.trim() ? item.trim() : (fallbackIds[idx] ?? ''),
        );
      }
    } catch {
      // 回退到竖线分隔解析
    }
  }
  return trimmed
    .split('|')
    .map((item) => item.trim())
    .filter(Boolean);
}

function buildStudyLink(label = '前往我的书房'): HTMLAnchorElement {
  const link = document.createElement('a');
  link.href = '/study';
  link.setAttribute('data-site-link', '');
  link.textContent = label;
  return link;
}

function showBookmarkInlineNote(button: HTMLButtonElement, message: string, linkToStudy: boolean): void {
  const parent = button.parentElement;
  if (!parent) return;

  let note = parent.querySelector<HTMLElement>('[data-study-bookmark-note]');
  if (!note) {
    note = document.createElement('span');
    note.className = 'lt-study-inline-note';
    note.setAttribute('role', 'status');
    note.setAttribute('data-study-bookmark-note', '');
    button.insertAdjacentElement('afterend', note);
  }

  note.textContent = message;
  if (linkToStudy) note.append(buildStudyLink());
}

function syncBookmarkButtonState(button: HTMLButtonElement): void {
  const kind = button.dataset.bookmarkKind;
  const id = button.dataset.bookmarkId?.trim();
  if (!isBookmarkKind(kind) || !id) return;
  const active = isBookmarked(kind, id);
  button.setAttribute('aria-pressed', String(active));
  button.textContent = active ? '已收藏' : '收藏到书房';
  button.classList.toggle('is-bookmarked', active);
}

function syncCompareSaveButtons(root: HTMLElement): void {
  const buttons = root.querySelectorAll<HTMLButtonElement>('[data-study-save-compare]');
  if (buttons.length === 0) return;
  const savedIds = new Set(loadStudyState().comparisons.map((item) => item.id));
  for (const btn of buttons) {
    const ids = parseCompareIds(btn.dataset.compareIds).slice(0, 8);
    if (ids.length < 2) continue;
    const saved = savedIds.has(ids.join(','));
    btn.textContent = saved ? '已保存到书房' : '保存到书房';
    btn.classList.toggle('is-saved', saved);
  }
}

function formatSavedDate(iso: string): string {
  return iso.length >= 10 ? iso.slice(0, 10) : iso;
}

function createEmptyParagraph(text: string, linkHref?: string, linkText?: string): HTMLParagraphElement {
  const p = document.createElement('p');
  p.className = 'lt-empty lt-study-empty';
  if (linkHref && linkText) {
    p.append(document.createTextNode(`${text} `));
    const link = document.createElement('a');
    link.href = linkHref;
    link.setAttribute('data-site-link', '');
    link.textContent = linkText;
    p.append(link);
  } else {
    p.textContent = text;
  }
  return p;
}

function buildComparisonItem(comp: SavedComparison): HTMLLIElement {
  const li = document.createElement('li');
  li.className = 'lt-study-comparison-card';

  const copy = document.createElement('div');
  copy.className = 'lt-study-comparison-copy';

  const titleLink = document.createElement('a');
  titleLink.className = 'lt-study-comparison-title';
  const compareHref = `/compare?people=${comp.people.map((id) => encodeURIComponent(id)).join(',')}`;
  titleLink.href = compareHref;
  titleLink.setAttribute('data-site-link', '');
  titleLink.textContent = comp.title;

  const meta = document.createElement('p');
  meta.className = 'lt-data lt-study-comparison-meta';
  meta.textContent = `${comp.people.length} 位人物 · ${comp.labels.join('、')} · 保存于 ${formatSavedDate(comp.savedAt)}`;

  copy.append(titleLink, meta);

  const actions = document.createElement('div');
  actions.className = 'lt-study-item-actions';

  const openLink = document.createElement('a');
  openLink.className = 'lt-button lt-button-secondary';
  openLink.href = compareHref;
  openLink.setAttribute('data-site-link', '');
  openLink.textContent = '打开对比';

  const removeBtn = document.createElement('button');
  removeBtn.type = 'button';
  removeBtn.className = 'lt-button lt-button-secondary lt-study-remove-btn';
  removeBtn.setAttribute('data-study-remove-compare', comp.id);
  removeBtn.textContent = '移除';

  actions.append(openLink, removeBtn);
  li.append(copy, actions);
  return li;
}

function buildBookmarkItem(item: StudyBookmark): HTMLLIElement {
  const li = document.createElement('li');
  li.className = 'lt-study-bookmark-card';

  const copy = document.createElement('div');
  copy.className = 'lt-study-bookmark-copy';

  const head = document.createElement('div');
  head.className = 'lt-study-bookmark-head';

  const badge = document.createElement('span');
  badge.className = 'lt-tag';
  badge.textContent = KIND_LABELS[item.kind];

  const link = document.createElement('a');
  link.className = 'lt-study-bookmark-title';
  link.href = item.href;
  link.setAttribute('data-site-link', '');
  link.textContent = item.title;

  head.append(badge, link);
  copy.append(head);

  if (item.subtitle) {
    const sub = document.createElement('p');
    sub.className = 'lt-study-bookmark-subtitle';
    sub.textContent = item.subtitle;
    copy.append(sub);
  }

  const date = document.createElement('span');
  date.className = 'lt-data lt-study-bookmark-date';
  date.textContent = `收藏于 ${formatSavedDate(item.savedAt)}`;
  copy.append(date);

  const actions = document.createElement('div');
  actions.className = 'lt-study-item-actions';

  const removeBtn = document.createElement('button');
  removeBtn.type = 'button';
  removeBtn.className = 'lt-button lt-button-secondary lt-study-remove-btn';
  removeBtn.setAttribute('data-study-remove-bookmark', '');
  removeBtn.setAttribute('data-bookmark-kind', item.kind);
  removeBtn.setAttribute('data-bookmark-id', item.id);
  removeBtn.textContent = '取消收藏';

  actions.append(removeBtn);
  li.append(copy, actions);
  return li;
}

function triggerJsonDownload(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function wireStudyAndShareControls(root: HTMLElement, signal: AbortSignal): void {
  // 1. 详情页静默记录足迹
  const footprintHost = root.querySelector<HTMLElement>('[data-study-footprint-bucket][data-study-footprint-id]');
  if (footprintHost) {
    const bucket = footprintHost.dataset.studyFootprintBucket;
    const id = footprintHost.dataset.studyFootprintId?.trim();
    if (isFootprintBucket(bucket) && id) {
      recordFootprint(bucket, id);
    }
  }

  // 2. 初始化全站收藏按钮与对比保存按钮状态
  root.querySelectorAll<HTMLButtonElement>('[data-study-bookmark]').forEach(syncBookmarkButtonState);
  syncCompareSaveButtons(root);

  // 3. `/study` 书房页面水合状态
  const studyPageEl = root.querySelector<HTMLElement>('[data-study-page]');
  const savedFilter = history.state?.lantaiStudyFilter;
  let activeFilter: 'all' | StudyBookmarkKind = isBookmarkKind(savedFilter) ? savedFilter : 'all';

  const setStudyFeedback = (message: string, tone: 'info' | 'error' = 'info') => {
    const feedback = studyPageEl?.querySelector<HTMLElement>('[data-study-feedback]');
    if (!feedback) return;
    feedback.textContent = message;
    if (message) feedback.dataset.tone = tone;
    else delete feedback.dataset.tone;
  };

  const renderStudyPage = () => {
    if (!studyPageEl) return;
    const state = loadStudyState();

    const notice = studyPageEl.querySelector<HTMLElement>('[data-study-storage-notice]');
    if (notice) {
      notice.hidden = isStudyStorageAvailable();
    }

    // 探索足迹
    const footprintsEl = studyPageEl.querySelector<HTMLElement>('[data-study-footprints]');
    if (footprintsEl) {
      for (const bucket of FOOTPRINT_BUCKETS) {
        const rawTotal = footprintsEl.getAttribute(`data-footprint-total-${bucket}`) ?? '0';
        const total = Math.max(0, Number.parseInt(rawTotal, 10) || 0);
        const visited = state.footprints[bucket].length;
        const pct = total > 0 ? Math.min(100, Math.round((visited / total) * 100)) : 0;

        const countEl = footprintsEl.querySelector<HTMLElement>(`[data-footprint-count="${bucket}"]`);
        if (countEl) countEl.textContent = `${visited} / ${total}`;

        const barEl = footprintsEl.querySelector<HTMLElement>(`[data-footprint-bar="${bucket}"]`);
        if (barEl) barEl.style.width = `${pct}%`;
      }
    }

    // 已保存对比
    const comparisonListEl = studyPageEl.querySelector<HTMLElement>('[data-study-comparison-list]');
    if (comparisonListEl) {
      if (state.comparisons.length === 0) {
        comparisonListEl.replaceChildren(
          createEmptyParagraph('尚未保存对比组合。到对比台选好人物，再点「保存到书房」。'),
        );
      } else {
        const ul = document.createElement('ul');
        ul.className = 'lt-study-comparison-items';
        for (const comp of state.comparisons) {
          ul.append(buildComparisonItem(comp));
        }
        comparisonListEl.replaceChildren(ul);
      }
    }

    // 收藏夹计数与筛选态
    const filtered =
      activeFilter === 'all' ? state.bookmarks : state.bookmarks.filter((item) => item.kind === activeFilter);
    const countBadge = studyPageEl.querySelector<HTMLElement>('[data-study-bookmark-count]');
    if (countBadge) {
      countBadge.textContent =
        activeFilter === 'all'
          ? `${state.bookmarks.length} 条`
          : `当前 ${filtered.length} 条，共 ${state.bookmarks.length} 条`;
    }

    studyPageEl.querySelectorAll<HTMLButtonElement>('[data-study-filter]').forEach((btn) => {
      const kind = btn.dataset.studyFilter ?? 'all';
      const selected = kind === activeFilter;
      btn.setAttribute('aria-pressed', String(selected));
      btn.classList.toggle('is-active', selected);
    });

    const filters = studyPageEl.querySelector<HTMLElement>('.lt-study-filter-bar');
    if (filters) filters.hidden = state.bookmarks.length === 0;
    const bookmarkListEl = studyPageEl.querySelector<HTMLElement>('[data-study-bookmark-list]');
    if (bookmarkListEl) {
      if (filtered.length === 0) {
        bookmarkListEl.replaceChildren(
          createEmptyParagraph(
            state.bookmarks.length > 0
              ? '这个分类还没有收藏，试试其他分类。'
              : '书房暂未收藏条目。阅读时点「收藏到书房」，下次就能在这里找到。',
            state.bookmarks.length ? undefined : '/people',
            '浏览人物列传',
          ),
        );
      } else {
        const ul = document.createElement('ul');
        ul.className = 'lt-study-bookmark-items';
        for (const item of filtered) {
          ul.append(buildBookmarkItem(item));
        }
        bookmarkListEl.replaceChildren(ul);
      }
    }
  };

  if (studyPageEl) {
    renderStudyPage();
  }

  // 4. 分享卡预览弹窗管理
  let shareDialog: HTMLDialogElement | null = null;
  let shareTitleEl: HTMLHeadingElement | null = null;
  let shareImgEl: HTMLImageElement | null = null;
  let shareStatusEl: HTMLParagraphElement | null = null;
  let sharePngBtn: HTMLButtonElement | null = null;
  let currentPreviewUrl: string | null = null;
  let currentCard: RenderedShareCard | null = null;
  let currentShareKind: ShareCardPayload['kind'] | null = null;
  let dialogTrigger: HTMLElement | null = null;

  const revokePreviewUrl = () => {
    if (currentPreviewUrl) {
      URL.revokeObjectURL(currentPreviewUrl);
      currentPreviewUrl = null;
    }
  };

  const ensureShareDialog = (): HTMLDialogElement => {
    if (shareDialog && shareDialog.isConnected) return shareDialog;

    const dialog = document.createElement('dialog');
    dialog.className = 'lt-share-dialog';
    dialog.setAttribute('aria-labelledby', 'lt-share-dialog-title');

    const head = document.createElement('div');
    head.className = 'lt-share-dialog-head';

    const title = document.createElement('h2');
    title.id = 'lt-share-dialog-title';
    title.textContent = '分享卡预览';

    const closeIconBtn = document.createElement('button');
    closeIconBtn.type = 'button';
    closeIconBtn.className = 'lt-icon-button';
    closeIconBtn.setAttribute('data-share-close', '');
    closeIconBtn.setAttribute('aria-label', '关闭分享卡预览');
    closeIconBtn.textContent = '×';

    head.append(title, closeIconBtn);

    const body = document.createElement('div');
    body.className = 'lt-share-dialog-body';

    const img = document.createElement('img');
    img.className = 'lt-share-dialog-preview';
    img.alt = '兰台分享卡预览';
    body.append(img);

    const status = document.createElement('p');
    status.className = 'lt-share-dialog-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');

    const actions = document.createElement('div');
    actions.className = 'lt-share-dialog-actions';

    const pngBtn = document.createElement('button');
    pngBtn.type = 'button';
    pngBtn.className = 'lt-button';
    pngBtn.setAttribute('data-share-download-png', '');
    pngBtn.textContent = '导出 PNG（2×）';

    const svgBtn = document.createElement('button');
    svgBtn.type = 'button';
    svgBtn.className = 'lt-button lt-button-secondary';
    svgBtn.setAttribute('data-share-download-svg', '');
    svgBtn.textContent = '导出 SVG';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'lt-button lt-button-secondary';
    closeBtn.setAttribute('data-share-close', '');
    closeBtn.textContent = '关闭';

    actions.append(pngBtn, svgBtn, closeBtn);
    dialog.append(head, body, status, actions);

    dialog.addEventListener(
      'close',
      () => {
        revokePreviewUrl();
        img.removeAttribute('src');
        if (dialogTrigger && dialogTrigger.isConnected) {
          dialogTrigger.focus();
        }
        dialogTrigger = null;
      },
      { signal },
    );

    dialog.addEventListener(
      'click',
      (event) => {
        const target = event.target as HTMLElement;
        if (event.target === dialog || target.closest('[data-share-close]')) {
          dialog.close();
          return;
        }
        if (target.closest('[data-share-download-svg]') && currentCard) {
          downloadShareCardSvg(currentCard);
          trackEvent('share-download', { card: currentShareKind ?? 'unknown', format: 'svg' });
          status.textContent = '已导出 SVG 分享卡。';
          return;
        }
        if (target.closest('[data-share-download-png]') && currentCard) {
          pngBtn.disabled = true;
          status.textContent = '正在生成 2× 高清 PNG…';
          void downloadShareCardPng(currentCard, 2)
            .then(() => {
              if (!signal.aborted) {
                trackEvent('share-download', { card: currentShareKind ?? 'unknown', format: 'png' });
                status.textContent = '已导出 PNG 分享卡。';
              }
            })
            .catch(() => {
              if (!signal.aborted) status.textContent = 'PNG 导出失败，请改用「导出 SVG」。';
            })
            .finally(() => {
              if (!signal.aborted) pngBtn.disabled = false;
            });
        }
      },
      { signal },
    );

    root.append(dialog);
    shareDialog = dialog;
    shareTitleEl = title;
    shareImgEl = img;
    shareStatusEl = status;
    sharePngBtn = pngBtn;
    return dialog;
  };

  signal.addEventListener('abort', () => {
    if (shareDialog?.open) shareDialog.close();
    revokePreviewUrl();
    shareDialog?.remove();
    shareDialog = null;
    shareTitleEl = null;
    shareImgEl = null;
    shareStatusEl = null;
    sharePngBtn = null;
    currentCard = null;
    currentShareKind = null;
  });

  // 5. 事件委托
  root.addEventListener(
    'click',
    (event) => {
      const target = event.target as HTMLElement;

      // 收藏按钮
      const bookmarkBtn = target.closest<HTMLButtonElement>('[data-study-bookmark]');
      if (bookmarkBtn) {
        event.preventDefault();
        const kind = bookmarkBtn.dataset.bookmarkKind;
        const id = bookmarkBtn.dataset.bookmarkId?.trim();
        const title = bookmarkBtn.dataset.bookmarkTitle?.trim();
        const href = bookmarkBtn.dataset.bookmarkHref?.trim();
        const subtitle = bookmarkBtn.dataset.bookmarkSubtitle?.trim();
        if (!isBookmarkKind(kind) || !id || !title || !href) return;

        let res: ReturnType<typeof toggleBookmark>;
        try {
          res = toggleBookmark({ kind, id, title, href, subtitle: subtitle || undefined });
        } catch (error) {
          if (!(error instanceof RangeError)) throw error;
          showBookmarkInlineNote(bookmarkBtn, error.message, true);
          return;
        }
        trackEvent('bookmark-toggle', { kind, id, action: res.bookmarked ? 'add' : 'remove' });
        root.querySelectorAll<HTMLButtonElement>('[data-study-bookmark]').forEach(syncBookmarkButtonState);
        const message = !res.bookmarked
          ? '已从书房移除'
          : isStudyStorageAvailable()
            ? '已收藏 · '
            : '刷新后会丢失，请先导出备份。';
        showBookmarkInlineNote(bookmarkBtn, message, res.bookmarked);
        return;
      }

      // 自由对比台保存组合
      const saveCompareBtn = target.closest<HTMLButtonElement>('[data-study-save-compare]');
      if (saveCompareBtn) {
        event.preventDefault();
        const ids = parseCompareIds(saveCompareBtn.dataset.compareIds);
        if (ids.length < 2) return;
        const labels = parseCompareLabels(saveCompareBtn.dataset.compareLabels, ids);
        const statusEl = root.querySelector<HTMLElement>('[data-compare-copy-status]');
        let result: ReturnType<typeof saveComparison>;
        try {
          result = saveComparison({ people: ids, labels });
        } catch (error) {
          if (!(error instanceof RangeError)) throw error;
          statusEl?.replaceChildren(error.message, buildStudyLink());
          return;
        }
        trackEvent('compare-save', { count: ids.length, updated: result.updated ? 1 : 0 });
        saveCompareBtn.textContent = '已保存到书房';
        saveCompareBtn.classList.add('is-saved');
        if (statusEl) {
          const prefix = document.createTextNode(
            !isStudyStorageAvailable()
              ? '刷新后会丢失，请先导出备份。'
              : result.updated
                ? '已更新书房对比 · '
                : '已保存到书房 · ',
          );
          statusEl.replaceChildren(prefix, buildStudyLink());
        }
        return;
      }

      // 分享卡弹窗触发
      const shareBtn = target.closest<HTMLButtonElement>('[data-share-card]');
      if (shareBtn) {
        event.preventDefault();
        const rawPayload = shareBtn.dataset.sharePayload;
        if (!rawPayload) return;
        try {
          const payload = JSON.parse(rawPayload) as ShareCardPayload;
          const card = renderShareCardSvg(payload);
          const dialog = ensureShareDialog();
          revokePreviewUrl();
          currentCard = card;
          currentShareKind = payload.kind;
          trackEvent('share-open', { card: payload.kind });
          dialogTrigger = shareBtn;
          currentPreviewUrl = createShareCardPreviewUrl(card.svg);
          if (shareTitleEl) {
            shareTitleEl.textContent = card.title ? `${card.title} · 分享卡` : '分享卡预览';
          }
          if (shareImgEl) {
            shareImgEl.src = currentPreviewUrl;
            shareImgEl.alt = `${card.title || '兰台'} 分享卡预览`;
          }
          if (shareStatusEl) shareStatusEl.textContent = '';
          if (sharePngBtn) sharePngBtn.disabled = false;
          if (!dialog.open) dialog.showModal();
          sharePngBtn?.focus();
        } catch {
          // 忽略异常载荷
        }
        return;
      }

      if (!studyPageEl) return;

      // 书房：筛选按钮
      const filterBtn = target.closest<HTMLButtonElement>('[data-study-filter]');
      if (filterBtn) {
        const nextFilter = filterBtn.dataset.studyFilter;
        activeFilter = nextFilter === 'all' || isBookmarkKind(nextFilter) ? nextFilter : 'all';
        history.replaceState({ ...history.state, lantaiStudyFilter: activeFilter }, '');
        renderStudyPage();
        return;
      }

      // 书房：移除单条收藏
      const removeBookmarkBtn = target.closest<HTMLButtonElement>('[data-study-remove-bookmark]');
      if (removeBookmarkBtn) {
        const kind = removeBookmarkBtn.dataset.bookmarkKind;
        const id = removeBookmarkBtn.dataset.bookmarkId?.trim();
        if (isBookmarkKind(kind) && id) {
          removeBookmark(kind, id);
          const feedback = studyPageEl.querySelector<HTMLElement>('[data-study-bookmark-feedback]');
          if (feedback) feedback.textContent = '已取消收藏。';
          renderStudyPage();
          studyPageEl.querySelector<HTMLElement>('[data-study-bookmark-list] a')?.focus({ preventScroll: true });
        }
        return;
      }

      // 书房：移除对比组合
      const removeCompareBtn = target.closest<HTMLButtonElement>('[data-study-remove-compare]');
      if (removeCompareBtn?.dataset.studyRemoveCompare) {
        removeComparison(removeCompareBtn.dataset.studyRemoveCompare);
        const feedback = studyPageEl.querySelector<HTMLElement>('[data-study-comparison-feedback]');
        if (feedback) feedback.textContent = '已移除这组对比。';
        renderStudyPage();
        studyPageEl.querySelector<HTMLElement>('[data-study-comparisons] a')?.focus({ preventScroll: true });
        return;
      }

      // 书房：导出 JSON 备份
      if (target.closest('[data-study-export]')) {
        const today = new Date().toISOString().slice(0, 10);
        triggerJsonDownload(exportStudyBackup(), `lantai-study-backup-${today}.json`);
        trackEvent('study-export');
        setStudyFeedback(`已导出 JSON 备份（lantai-study-backup-${today}.json）。`);
        return;
      }

      // 书房：触发导入文件选择器
      if (target.closest('[data-study-import-trigger]')) {
        studyPageEl.querySelector<HTMLInputElement>('[data-study-import-file]')?.click();
        return;
      }

      // 书房：取消清空
      if (target.closest('[data-study-clear-cancel]')) {
        const clearBtn = studyPageEl.querySelector<HTMLButtonElement>('[data-study-clear]');
        const cancelBtn = studyPageEl.querySelector<HTMLButtonElement>('[data-study-clear-cancel]');
        if (clearBtn) {
          clearBtn.dataset.confirmArmed = 'false';
          clearBtn.textContent = '清空本地书房';
        }
        if (cancelBtn) cancelBtn.hidden = true;
        clearBtn?.focus();
        setStudyFeedback('');
        return;
      }

      // 书房：清空本地书房（两步确认）
      const clearBtn = target.closest<HTMLButtonElement>('[data-study-clear]');
      if (clearBtn) {
        const cancelBtn = studyPageEl.querySelector<HTMLButtonElement>('[data-study-clear-cancel]');
        if (clearBtn.dataset.confirmArmed !== 'true') {
          clearBtn.dataset.confirmArmed = 'true';
          clearBtn.textContent = '再次点击确认清空';
          if (cancelBtn) cancelBtn.hidden = false;
          setStudyFeedback('收藏、对比和足迹将全部清除，无法撤销。');
        } else {
          clearStudyState();
          trackEvent('study-clear');
          clearBtn.dataset.confirmArmed = 'false';
          clearBtn.textContent = '清空本地书房';
          if (cancelBtn) cancelBtn.hidden = true;
          setStudyFeedback('已清空本机书房数据。');
          renderStudyPage();
        }
      }
    },
    { signal },
  );

  // 6. 书房：文件导入 change 监听
  if (studyPageEl) {
    studyPageEl.addEventListener(
      'change',
      async (event) => {
        const input = (event.target as HTMLElement).closest<HTMLInputElement>('[data-study-import-file]');
        if (!input) return;
        const file = input.files?.[0];
        if (!file) return;
        try {
          const text = await file.text();
          if (signal.aborted) return;
          const res = importStudyBackup(text, 'merge');
          trackEvent('study-import', { result: res.ok ? 'ok' : 'error' });
          if (res.ok) {
            setStudyFeedback(
              `已合并导入备份：新增 ${res.addedBookmarks} 条收藏、${res.addedComparisons} 组对比、${res.addedFootprints} 条足迹。`,
            );
            renderStudyPage();
          } else {
            setStudyFeedback(`导入失败：${res.error}`, 'error');
          }
        } catch {
          if (!signal.aborted) {
            trackEvent('study-import', { result: 'error' });
            setStudyFeedback('导入失败：无法读取所选文件。', 'error');
          }
        } finally {
          input.value = '';
        }
      },
      { signal },
    );
  }
}
