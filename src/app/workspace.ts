/**
 * 02 工作区 DOM 装配：朝代场景头、底部朝代导航条、缩放与分类控件、窄屏筛选抽屉。
 * 只操作 DOM 与 runtime 状态；导航流程通过 app hooks，绘制通过 render。
 */

import { zoomBy } from './interaction';
import { topicForDynasty, topicRange } from './model';
import { eventLayer } from './layout';
import { availableEvents, draw, matchingWindowItems, peopleInCurrentWindow } from './render';
import { getHooks, state } from './runtime';
import { esc, fmtYear } from './util';

/** 每次 draw 后由 app hooks 调用：场景头、朝代高亮与缩放读数跟随状态。 */
export function syncWorkspaceChrome(): void {
  syncFilterDrawer();
  syncTopicHead();
  syncDynastyHighlight();
  syncGroupCounts();
  syncHighlightFeedback();
  const zoom = document.getElementById('zoom-level');
  if (zoom) {
    const span = state.domain[1] - state.domain[0];
    zoom.textContent = span > 0 ? `视窗 ${Math.round(span)} 年` : '';
  }
}

function syncHighlightFeedback(): void {
  const result = document.getElementById('highlight-result');
  if (!result) return;
  const chip = state.chip;
  result.hidden = chip === 'all';
  if (chip === 'all') return;
  const count = matchingWindowItems().length;
  const subject = { military: '战事', political: '朝政纪事', cultural: '文化纪事', female: '女性人物' }[chip];
  const layer = chip === 'female' ? 'people' : chip === 'military' ? 'war' : 'history';
  const layerName = { people: '人物', war: '战事', history: '历史事件' }[layer];
  let summary: string;
  if (!Object.values(state.groups).some(Boolean)) summary = '图层均已关闭，请先打开一个图层。';
  else if (!state.groups[layer]) summary = `打开「${layerName}」图层，可高亮${subject}。`;
  else if (!count) summary = `当前视窗没有可高亮的${subject}。`;
  else summary = `当前视窗高亮 ${count} ${chip === 'female' ? '位女性' : '条' + subject}。`;
  if (result.textContent !== summary) result.textContent = summary;
}

function syncGroupCounts(): void {
  const [d0, d1] = state.domain;
  const events = availableEvents().filter((event) => event.year <= d1 && (event.endYear ?? event.year) >= d0);
  const counts = {
    people: peopleInCurrentWindow(true).length,
    war: events.filter((event) => eventLayer(event.type) === 'war').length,
    history: events.filter((event) => eventLayer(event.type) === 'history').length,
  };
  for (const [key, count] of Object.entries(counts)) {
    const element = document.querySelector<HTMLElement>(`[data-group-count="${key}"]`);
    const label = `（${count}）`;
    if (element && element.textContent !== label) element.textContent = label;
  }
}

function syncTopicHead(): void {
  const head = document.getElementById('topic-head');
  if (!head) return;
  const dynasty = state.library.dynasties.find((item) => item.id === state.dynastyId);
  if (dynasty) {
    const topic = state.topic;
    const mapped = topicForDynasty(state.library, dynasty.id);
    let scope: string;
    if (state.line !== 'people') {
      scope = state.line === 'military' ? '年代定位 · 同期军事事件' : '年代定位 · 同期历史事件';
    } else if (mapped && topic?.meta.id === mapped.id) {
      const [from, to] = topic.meta.range;
      const title = topic.meta.title === dynasty.name ? '人物专题' : `《${esc(topic.meta.title)}》专题`;
      scope = `${title}（${fmtYear(from)}—${fmtYear(to)} 年） · 同期事件`;
    } else if (topic?.collectionEvents) {
      scope = `年代定位 · 《${esc(topic.meta.title)}》中的同期人物与事件`;
    } else {
      scope = '年代定位 · 同期人物与事件，不限政权';
    }
    const html = `<span class="lt-topic-name">${esc(dynasty.name)}</span><span class="lt-topic-years">${fmtYear(dynasty.from)}—${fmtYear(dynasty.to)} 年</span><span class="lt-topic-range">${scope}</span>`;
    if (head.innerHTML !== html) head.innerHTML = html;
    return;
  }
  const topics = state.library.topics;
  const index = topics.findIndex((topic) => topic.id === state.topicId);
  const side = (entry: (typeof topics)[number] | undefined): string => {
    if (!entry) return '';
    const range = topicRange(state.library, entry);
    return `<span class="lt-topic-side"><span>${esc(entry.title)}</span>${range ? `<small>${fmtYear(range[0])} — ${fmtYear(range[1])}</small>` : ''}</span>`;
  };
  let html: string;
  if (state.line === 'people') {
    const title = state.topic?.meta.title ?? topics[index]?.title ?? '';
    const range = state.topic?.meta.range;
    html = `${side(index > 0 ? topics[index - 1] : undefined)}<span class="lt-topic-name">${esc(title)}</span>${side(index >= 0 && index < topics.length - 1 ? topics[index + 1] : undefined)}${range ? `<span class="lt-topic-range">${fmtYear(range[0])} — ${fmtYear(range[1])}</span>` : ''}`;
  } else {
    const line = state.library.lines[state.line];
    html = `<span class="lt-topic-name">${esc(line.title)}</span><span class="lt-topic-range">${fmtYear(line.range[0])} — ${fmtYear(line.range[1])}</span>`;
  }
  if (head.innerHTML !== html) head.innerHTML = html;
}

function buildDynastyBand(): void {
  const track = document.getElementById('dynasty-track');
  if (!track || track.childElementCount > 0) return;
  track.innerHTML = state.library.dynasties
    .map((dynasty) => {
      const topic = topicForDynasty(state.library, dynasty.id);
      const action = topic ? '打开专题' : '定位年代';
      const title = topic ? `打开《${topic.title}》专题` : `定位到${dynasty.name}的年份`;
      return `<button type="button" class="lt-dynasty-item" data-dynasty="${esc(dynasty.id)}"${topic ? ` data-topic="${esc(topic.id)}"` : ''} title="${esc(title)}"><span class="lt-dynasty-label"><span class="lt-dynasty-name">${esc(dynasty.name)}</span><span class="lt-dynasty-action">${action}</span></span><span class="lt-dynasty-years">${fmtYear(dynasty.from)}—${fmtYear(dynasty.to)}</span></button>`;
    })
    .join('');
}

function syncDynastyHighlight(): void {
  const track = document.getElementById('dynasty-track');
  if (!track) return;
  buildDynastyBand();
  let currentId = state.dynastyId;
  if (!currentId && state.line === 'people' && state.topicId) {
    const matches = track.querySelectorAll<HTMLButtonElement>(`[data-topic="${CSS.escape(state.topicId)}"]`);
    // 一个合编专题可以对应几个同时期政权；直达专题时不替读者选其中一个。
    if (matches.length === 1) currentId = matches[0].dataset.dynasty ?? null;
  }
  track.querySelectorAll<HTMLButtonElement>('[data-dynasty]').forEach((button) => {
    const current = button.dataset.dynasty === currentId;
    if (button.getAttribute('aria-current') !== String(current)) {
      button.setAttribute('aria-current', String(current));
      if (current) button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  });
}

function syncFilterDrawer(): void {
  const panel = document.getElementById('lane-panel');
  const toggle = document.getElementById('btn-filter-toggle');
  if (!panel || !toggle) return;
  const compact = window.innerWidth < 1200;
  const open = compact && panel.classList.contains('open');
  if (!compact) panel.classList.remove('open');
  panel.inert = compact && !open;
  if (compact) panel.setAttribute('aria-hidden', String(!open));
  else panel.removeAttribute('aria-hidden');
  toggle.setAttribute('aria-expanded', String(open));
}

function setFilterDrawer(open: boolean, focusTarget?: HTMLElement | null): void {
  const panel = document.getElementById('lane-panel');
  if (!panel) return;
  panel.classList.toggle('open', open);
  syncFilterDrawer();
  focusTarget?.focus({ preventScroll: true });
}

function wireExportActions(onExport: (format: 'png' | 'svg') => void, signal: AbortSignal): void {
  const formats = document.getElementById('timeline-export-formats')!;
  const toggle = document.querySelector<HTMLButtonElement>('.lt-export-toggle')!;
  const actions = toggle.parentElement!;
  const isOpen = () => toggle.getAttribute('aria-expanded') === 'true';
  const close = () => toggle.setAttribute('aria-expanded', 'false');
  toggle.addEventListener('click', () => toggle.setAttribute('aria-expanded', String(!isOpen())), { signal });
  formats.addEventListener(
    'click',
    (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-export]');
      if (!button) return;
      if (isOpen()) {
        close();
        toggle.focus({ preventScroll: true });
      }
      onExport(button.dataset.export === 'svg' ? 'svg' : 'png');
    },
    { signal },
  );
  actions.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || !isOpen()) return;
      event.preventDefault();
      event.stopPropagation();
      close();
      toggle.focus();
    },
    { signal },
  );
  actions.addEventListener(
    'focusout',
    (event) => {
      if (!formats.contains(event.relatedTarget as Node | null) && event.relatedTarget !== toggle) close();
    },
    { signal },
  );
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (!formats.contains(event.target as Node) && !toggle.contains(event.target as Node)) close();
    },
    { signal },
  );
  matchMedia('(max-width: 767px)').addEventListener('change', close, { signal });
}

export function wireWorkspace(
  onExport: (format: 'png' | 'svg') => void,
  onResetFilters: () => void,
  signal: AbortSignal,
): void {
  wireExportActions(onExport, signal);

  document.getElementById('zoom-in')?.addEventListener('click', () => {
    zoomBy(1 / 1.4);
    getHooks().syncTimelineUrl();
  });
  document.getElementById('zoom-out')?.addEventListener('click', () => {
    zoomBy(1.4);
    getHooks().syncTimelineUrl();
  });

  document.querySelectorAll<HTMLInputElement>('[data-group]').forEach((input) => {
    input.addEventListener('change', () => {
      const key = input.dataset.group as 'people' | 'war' | 'history';
      state.groups[key] = input.checked;
      getHooks().rebuildLayout();
      getHooks().syncTimelineUrl();
      draw();
    });
  });

  const track = document.getElementById('dynasty-track');
  track?.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-dynasty]');
    if (!button) return;
    const dynasty = state.library.dynasties.find((item) => item.id === button.dataset.dynasty);
    if (!dynasty) return;
    void getHooks().navigateDynasty(dynasty);
  });
  const scrollDynasties = (direction: number): void => {
    if (!track) return;
    const step = Math.min(400, track.clientWidth * 0.8);
    track.scrollBy({
      left: direction * step,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  };
  document.getElementById('dynasty-prev')?.addEventListener('click', () => scrollDynasties(-1));
  document.getElementById('dynasty-next')?.addEventListener('click', () => scrollDynasties(1));

  document.getElementById('btn-reset-filters')?.addEventListener('click', onResetFilters);

  const filterPanel = document.getElementById('lane-panel');
  const filterToggle = document.getElementById('btn-filter-toggle');
  const done = document.getElementById('btn-filter-close');
  done?.addEventListener('click', () => setFilterDrawer(false, filterToggle));
  filterPanel?.addEventListener('focusout', (event) => {
    const next = event.relatedTarget;
    if (filterPanel.classList.contains('open') && next instanceof HTMLElement && !filterPanel.contains(next)) {
      setFilterDrawer(false);
    }
  });
  let touchOpening = false;
  filterToggle?.addEventListener('pointerdown', (event) => {
    touchOpening = event.pointerType === 'touch' || event.pointerType === 'pen';
  });
  filterToggle?.addEventListener('click', (event) => {
    event.stopPropagation();
    const open = !filterPanel?.classList.contains('open');
    // 旧 Android WebView 的 click 不带 pointerType；键盘激活的 detail 为 0。
    const focus = touchOpening && event.detail > 0 ? done : filterPanel?.querySelector<HTMLElement>('#search');
    setFilterDrawer(open, open ? focus : filterToggle);
  });
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || !filterPanel?.classList.contains('open')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setFilterDrawer(false, filterToggle);
    },
    { signal },
  );
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (!filterPanel?.classList.contains('open')) return;
      const target = event.target as HTMLElement;
      if (!target.closest('#lane-panel') && !target.closest('#btn-filter-toggle')) setFilterDrawer(false);
    },
    { signal },
  );
  syncFilterDrawer();
}
