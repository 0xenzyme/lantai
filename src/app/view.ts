/**
 * DOM 视图装配：详情卡、搜索、专题下拉、泳道面板、chip 状态、提示条与 tooltip。
 * 只负责写 DOM 与少量视图状态，跨模块的导航流程通过 runtime 的 hooks 回调。
 */

import { cardBio, renderEventCard, renderPersonCard, type CardContext } from './cards';
import { matchMultiPersonCompare, type MultiCompareMatch } from './compare-query';
import { ensurePersonBio } from './model';
import { linkedBiography } from '../site/components';
import { mountPortraits } from '../site/portrait';
import type { EventRecord } from '../types';
import { BAR_H, ROW_GAP, buildEventLayout, topicPeopleForView } from './layout';
import { TYPE_NAMES } from './skins';
import { esc, fmtYear } from './util';
import { availableEvents, draw, skinPalette } from './render';
import { activeFocusPersonId, dom, getHooks, state, STORAGE, type Selection } from './runtime';

// ---------- 详情卡 ----------

function cardContext(viewedId?: string): CardContext {
  const selectedPersonId = state.line === 'people' && state.selected?.kind === 'person' ? state.selected.id : null;
  return {
    library: state.library,
    palette: skinPalette(),
    topic: state.topic,
    focusMode: state.focusMode,
    selectedPersonId,
    isCompared: Boolean(viewedId && state.comparedPersonIds?.has(viewedId)),
    compareCount: state.comparedPersonIds?.size ?? 0,
    comparePickMode: state.comparePickMode,
  };
}

const MODAL_BACKGROUND = [
  '#site-header-mount',
  '.lt-timeline-hero',
  '.lt-skip-link[data-timeline-only]',
  '#lane-panel',
  '.lt-timeline-center',
  '.lt-dynasty-band',
];

/** 摘要与画布并排阅读；只有展开的手机资料面板是对话框。 */
export function syncCardModal(): void {
  const modal =
    window.innerWidth < 768 &&
    dom.card.classList.contains('show') &&
    (dom.card.classList.contains('is-expanded') || document.body.classList.contains('timeline-legacy'));
  if (modal) {
    document.getElementById('lane-panel')?.classList.remove('open');
    dom.card.setAttribute('role', 'dialog');
    dom.card.setAttribute('aria-modal', 'true');
  } else {
    dom.card.removeAttribute('role');
    dom.card.removeAttribute('aria-modal');
  }
  document.querySelectorAll<HTMLElement>(MODAL_BACKGROUND.join(',')).forEach((element) => {
    if (element.id === 'lane-panel' && !modal) return; // 抽屉自行管理关闭时的 inert。
    element.inert = modal;
  });
}

export function setCardExpanded(expanded: boolean): void {
  dom.card.classList.toggle('is-expanded', expanded);
  const toggle = dom.cardActions.querySelector<HTMLButtonElement>('.card-disclosure');
  if (toggle) {
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.textContent = expanded ? '收起资料' : '展开资料';
  }
  dom.cardBody.scrollTop = 0;
  syncCardModal();
}

export function trapCardFocus(event: KeyboardEvent): void {
  if (event.key !== 'Tab' || dom.card.getAttribute('aria-modal') !== 'true') return;
  const focusable = [
    ...dom.card.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'),
  ].filter((element) => element.getClientRects().length > 0 && !element.closest('[inert]'));
  const first = focusable[0];
  const last = focusable.at(-1);
  if (!first || !last) {
    event.preventDefault();
    dom.card.querySelector<HTMLElement>('.card-title')?.focus();
    return;
  }
  const active = document.activeElement;
  const activeOutside = !dom.card.contains(active);
  const activeTitle = active instanceof HTMLElement && active.classList.contains('card-title');
  if (event.shiftKey && (active === first || activeOutside || activeTitle)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || activeOutside || activeTitle)) {
    event.preventDefault();
    first.focus();
  }
}

/** 卡片先显示专题自带的内容，再按人物 id 从详情补上简介和生卒年说明。 */
async function fillCardBio(id: string): Promise<void> {
  const placeholder = dom.cardBody.querySelector<HTMLElement>(`[data-person-bio="${CSS.escape(id)}"]`);
  const initialNotes = dom.cardBody.querySelector<HTMLElement>(`[data-person-notes="${CSS.escape(id)}"]`);
  const needsBio = placeholder?.dataset.bioState === 'loading';
  const needsNotes = Boolean(initialNotes?.hidden);
  if (!needsBio && !needsNotes) return;
  const result = await ensurePersonBio(state.library, id);
  const target = dom.cardBody.querySelector<HTMLElement>(`[data-person-bio="${CSS.escape(id)}"]`);
  if (state.selected?.kind !== 'person' || state.selected.id !== id) return;
  if (!result.ok) {
    if (target?.dataset.bioState === 'loading') {
      target.dataset.bioState = 'error';
      target.textContent = '传记加载失败，请稍后重试。';
    }
    return;
  }
  const notesEl = dom.cardBody.querySelector<HTMLElement>(`[data-person-notes="${CSS.escape(id)}"]`);
  if (notesEl?.hidden && result.notes.length > 0) {
    notesEl.textContent = result.notes.join('；');
    notesEl.hidden = false;
  }
  if (target?.dataset.bioState === 'loading') {
    const first = cardBio(result.bio)?.trim();
    target.removeAttribute('data-bio-state');
    if (first) target.innerHTML = linkedBiography(result, [first])[0];
    else {
      target.hidden = true;
      const label = dom.cardBody.querySelector<HTMLElement>('[data-person-bio-label]');
      if (label) label.hidden = true;
    }
    const excerpt = dom.cardBody.querySelector('[data-bio-excerpt]');
    if (excerpt) excerpt.textContent = first ?? '';
  }
}

export function rememberCardLink(link: HTMLAnchorElement): void {
  const reading = {
    selection: state.selected,
    href: link.getAttribute('href'),
    linkIndex: Array.from(dom.cardBody.querySelectorAll('a.lt-bio-link')).indexOf(link),
    bodyTop: dom.cardBody.scrollTop,
    cardTop: dom.card.scrollTop,
    expanded: dom.card.classList.contains('is-expanded'),
  };
  history.replaceState({ ...history.state, lantaiCardReading: reading }, '');
}

function restoreCardLink(selection: Selection): void {
  const reading = history.state?.lantaiCardReading;
  if (
    !reading ||
    reading.selection?.kind !== selection.kind ||
    reading.selection.id !== selection.id ||
    state.selected?.kind !== selection.kind ||
    state.selected.id !== selection.id
  )
    return;
  const link =
    reading.linkIndex < 0
      ? dom.cardActions.querySelector<HTMLAnchorElement>('[data-open-detail]')
      : dom.cardBody.querySelectorAll<HTMLAnchorElement>('a.lt-bio-link')[reading.linkIndex];
  if (!link || link.getAttribute('href') !== reading.href) return;
  if (reading.expanded && window.innerWidth < 768) setCardExpanded(true);
  dom.card.scrollTop = reading.cardTop;
  dom.cardBody.scrollTop = reading.bodyTop;
  link.focus({ preventScroll: true });
  const { lantaiCardReading, ...rest } = history.state;
  history.replaceState(rest, '');
}

export function showCard(selection: Selection): void {
  const key = `${selection.kind}:${selection.id}`;
  const expanded =
    dom.card.classList.contains('show') && dom.card.dataset.entry === key && dom.card.classList.contains('is-expanded');
  dom.card.dataset.entry = key;
  if (window.innerWidth < 768) document.getElementById('lane-panel')?.classList.remove('open');
  const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  dom.card.dataset.triggerId = trigger?.dataset.id ?? '';
  dom.card.dataset.triggerKind = trigger?.dataset.kind ?? '';
  const context = cardContext(selection.id);
  if (selection.kind === 'person') {
    dom.cardBody.innerHTML = renderPersonCard(context, selection.id);
    void fillCardBio(selection.id).then(() => restoreCardLink(selection));
  } else {
    const event = state.library.eventById.get(selection.id);
    if (!event) return;
    dom.cardBody.innerHTML = renderEventCard(context, event);
  }
  dom.cardActions.replaceChildren();
  const actions = dom.cardBody.querySelector<HTMLElement>('.card-actions');
  if (actions) dom.cardActions.append(actions);
  // 卡片与选中态必须同时成立：setTopic / setLine 会清掉 selected，这里重新对齐。
  state.selected = selection;
  dom.card.classList.add('show');
  mountPortraits(dom.cardBody);
  getHooks().syncTimelineUrl();
  setCardExpanded(expanded);
  dom.card.querySelector<HTMLElement>('.card-title')?.focus({ preventScroll: true });
  if (selection.kind === 'event') restoreCardLink(selection);
  const detailButton = dom.cardActions.querySelector<HTMLAnchorElement>('[data-open-detail]');
  if (detailButton) {
    detailButton.dataset.entityKind = selection.kind;
    detailButton.dataset.entityId = selection.id;
  }
}

export function hideCard(): void {
  const triggerKind = CSS.escape(dom.card.dataset.triggerKind ?? '');
  const triggerId = CSS.escape(dom.card.dataset.triggerId ?? '');
  const trigger = document.querySelector<HTMLElement>(
    `#timeline-entity-list button[data-kind="${triggerKind}"][data-id="${triggerId}"]`,
  );
  dom.card.classList.remove('show', 'is-expanded');
  dom.cardBody.innerHTML = '';
  dom.cardActions.replaceChildren();
  syncCardModal();
  state.selected = null;
  const keepFocus = state.line === 'people' && state.focusMode && Boolean(state.focusAnchorId);
  if (!keepFocus) {
    const hadFocus = state.focusMode;
    state.focusMode = false;
    state.focusAnchorId = null;
    state.comparedPersonIds?.clear();
    state.compareShowRelations = false;
    if (hadFocus) {
      getHooks().rebuildLayout();
      getHooks().syncFocusPill?.();
    }
  } else {
    getHooks().resizeChart();
    getHooks().rebuildLayout();
    getHooks().syncFocusPill?.();
  }
  state.comparePickMode = false;
  getHooks().syncSearchCompareUi?.();
  announce('已关闭详情');
  draw();
  getHooks().syncTimelineUrl();
  if (trigger) trigger.focus({ preventScroll: true });
  else dom.canvas.focus({ preventScroll: true });
}

export function hideCardSilent(): void {
  dom.card.classList.remove('show', 'is-expanded');
  dom.cardBody.innerHTML = '';
  dom.cardActions.replaceChildren();
  syncCardModal();
  state.selected = null;
  const hadFocus = state.focusMode;
  state.focusMode = false;
  state.focusAnchorId = null;
  state.comparedPersonIds?.clear();
  state.compareShowRelations = false;
  state.comparePickMode = false;
  getHooks().syncSearchCompareUi?.();
  if (hadFocus) {
    getHooks().rebuildLayout();
    getHooks().syncFocusPill?.();
  }
}

export function announce(text: string): void {
  dom.status.textContent = text;
}

// ---------- 章节与泳道面板 ----------

export function buildLanePanel(): void {
  const laneDefs: { id: string; name: string; color: string; count: number }[] = [];
  if (state.line === 'people' && state.topic) {
    for (const lane of state.topic.lanes) {
      laneDefs.push({
        id: lane.id,
        name: lane.name,
        color: lane.color,
        count: topicPeopleForView(state.topic, state.viewId).filter((person) => person.lane === lane.id).length,
      });
    }
  } else if (state.line !== 'people') {
    const events = availableEvents();
    for (const lane of buildEventLayout(events, state.line, new Set(), BAR_H + ROW_GAP)) {
      laneDefs.push({ id: lane.id, name: lane.name, color: lane.color, count: lane.items.length });
    }
  }

  const LANE_VISIBLE = 4;
  const laneGroup = dom.laneList.closest<HTMLElement>('.lt-filter-group');
  if (laneGroup) laneGroup.hidden = state.line === 'people' && state.topicId === null && laneDefs.length === 0;
  const needsCollapse = laneDefs.length > LANE_VISIBLE;
  const headLanes = needsCollapse ? laneDefs.slice(0, LANE_VISIBLE) : laneDefs;
  const restLanes = needsCollapse ? laneDefs.slice(LANE_VISIBLE) : [];
  const laneRow = (lane: { id: string; name: string; color: string; count: number }) => `
    <label class="lane-row">
      <input type="checkbox" data-lane="${esc(lane.id)}" ${state.hiddenLanes.has(laneKey(lane.id)) ? '' : 'checked'} />
      <span class="lane-swatch" style="background:${esc(lane.color)}"></span>
      <span>${esc(lane.name)}</span>
      <span class="lane-count">${lane.count}</span>
    </label>
  `;
  dom.laneList.innerHTML =
    headLanes.map(laneRow).join('') +
    (restLanes.length
      ? `<details class="lt-lane-more"${laneMoreOpen ? ' open' : ''}><summary>其余 ${restLanes.length} 类</summary>${restLanes.map(laneRow).join('')}</details>`
      : '');
  dom.laneList.querySelector('details.lt-lane-more')?.addEventListener('toggle', (event) => {
    laneMoreOpen = (event.target as HTMLDetailsElement).open;
  });

  const views = state.line === 'people' ? (state.topic?.views ?? []) : [];
  const chapters = dom.laneChapters;
  const currentView = views.find((view) => view.id === state.viewId);
  chapters.hidden = views.length === 0;
  if (chapters.hidden) chapters.open = false;
  chapters.querySelector('[data-current-chapter]')!.textContent = currentView?.name ?? '选择章节';
  chapters.querySelector('.lt-timeline-menu-items')!.innerHTML = views
    .map(
      (view) =>
        `<button type="button" data-view="${esc(view.id)}"${view === currentView ? ' aria-current="true"' : ''}>${esc(view.name)}</button>`,
    )
    .join('');
}

/** 泳道勾选按当前内容线隔离，避免人物泳道 id 与事件类型 id 互相影响。 */
let laneMoreOpen = false;

const laneKey = (id: string): string => (state.line === 'people' ? `lane:${id}` : `type:${id}`);

export function toggleLane(id: string, show: boolean): void {
  const key = laneKey(id);
  if (show) state.hiddenLanes.delete(key);
  else state.hiddenLanes.add(key);
  localStorage.setItem(STORAGE.lanes, JSON.stringify([...state.hiddenLanes]));
  getHooks().rebuildLayout();
  getHooks().syncTimelineUrl();
  draw();
}

export function setAllLanes(show: boolean): void {
  const keys = [...dom.laneList.querySelectorAll<HTMLInputElement>('input[data-lane]')].map((input) =>
    laneKey(input.dataset.lane ?? ''),
  );
  for (const key of keys) {
    if (show) state.hiddenLanes.delete(key);
    else state.hiddenLanes.add(key);
  }
  localStorage.setItem(STORAGE.lanes, JSON.stringify([...state.hiddenLanes]));
  buildLanePanel();
  getHooks().rebuildLayout();
  getHooks().syncTimelineUrl();
  draw();
}

// ---------- 事件条等视图状态 ----------

export function syncStripToggle(): void {
  const inPeople = state.line === 'people';
  dom.stripToggle.hidden = !inPeople;
  dom.stripToggle.setAttribute('aria-pressed', String(inPeople && state.stripOpen));
  dom.stripToggle.classList.toggle('is-active', inPeople && state.stripOpen);
  document.body.classList.toggle('strip-open', inPeople && state.stripOpen);
  getHooks().resizeChart();
}

// ---------- 搜索 ----------

export interface SearchHit {
  kind: 'person' | 'event';
  id: string;
  title: string;
  meta: string;
}

function selectedPersonDisplay(): string {
  const id = activeFocusPersonId();
  if (!id) return '';
  const person = state.topic?.people.find((item) => item.id === id) ?? state.library.personById.get(id);
  return person?.display || person?.name || id;
}

export function runMultiCompareSearch(query: string): MultiCompareMatch | null {
  const anchorId = state.comparePickMode ? (activeFocusPersonId() ?? undefined) : undefined;
  return matchMultiPersonCompare(query, state.library.people, state.library.eventSearch, anchorId);
}

function aliasEventId(query: string): string | undefined {
  const needle = query.trim();
  // 事件瘦索引最多几百条，直接反查即可；不缓存，事件线按需加载后不会读到旧索引。
  for (let index = state.library.eventSearch.length - 1; index >= 0; index -= 1) {
    const record = state.library.eventSearch[index];
    if (record.aliases?.includes(needle)) return record.id;
  }
  return undefined;
}

export function runSearch(query: string): SearchHit[] {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) return [];
  const hits: SearchHit[] = [];
  const aliasId = aliasEventId(query);

  for (const record of state.library.people) {
    const fields = [record.name, record.display, record.topicTitle, ...(record.aliases ?? []), ...(record.tags ?? [])];
    if (!fields.some((field) => field && field.toLowerCase().includes(needle))) continue;
    hits.push({
      kind: 'person',
      id: record.id,
      title: record.display || record.name,
      meta: record.topicTitle,
    });
    if (hits.length >= 8) break;
  }

  const eventHits: SearchHit[] = [];
  for (const event of state.library.eventSearch) {
    if (eventHits.length >= 8) break;
    const matched =
      event.id === aliasId ||
      [event.name, event.display, ...(event.aliases ?? [])].some(
        (field) => field && field.toLowerCase().includes(needle),
      );
    if (!matched) continue;
    eventHits.push({
      kind: 'event',
      id: event.id,
      title: event.display || event.name,
      meta: `${TYPE_NAMES[event.type]} · ${fmtYear(event.year)}`,
    });
  }
  return [...hits, ...eventHits];
}

export function renderSearchResults(query: string): void {
  const trimmed = query.trim();
  const anchorId = activeFocusPersonId();
  const canCompare = Boolean(anchorId);
  const pickMode = canCompare && state.comparePickMode;
  const selectedName = selectedPersonDisplay();
  const multiMatch = runMultiCompareSearch(query);
  const rawHits = runSearch(query);
  const hits = pickMode ? rawHits.filter((hit) => hit.kind === 'person' && hit.id !== anchorId) : rawHits;

  if (trimmed.length === 0) {
    if (pickMode) {
      dom.searchResults.innerHTML = `<div class="search-compare-banner">输入另一位人物姓名（如「诸葛亮」），点击或按回车即可与「<strong>${esc(selectedName)}</strong>」同屏对比</div>`;
      dom.searchResults.hidden = false;
    } else {
      dom.searchResults.hidden = true;
      dom.searchResults.innerHTML = '';
    }
    return;
  }

  const bannerHtml = pickMode
    ? `<div class="search-compare-banner">正在与「<strong>${esc(selectedName)}</strong>」对比 · 点击结果或按回车直接加入</div>`
    : '';

  const multiHtml = multiMatch
    ? `<div class="search-hit search-hit-multi">
      <button type="button" class="search-hit-main" data-action="compare-multi" data-ids="${esc(multiMatch.ids.join(','))}">
        <span class="search-hit-title">同屏对比：${esc(multiMatch.names.join(' × '))}</span>
        <span class="search-hit-meta">${multiMatch.ids.length} 人同屏 · 回车对比</span>
      </button>
    </div>`
    : '';

  if (hits.length === 0 && !multiMatch) {
    dom.searchResults.hidden = false;
    dom.searchResults.innerHTML = `${bannerHtml}<div class="search-empty">${
      pickMode
        ? `没有找到可与「${esc(selectedName)}」对比的人物「${esc(trimmed)}」`
        : `没有匹配「${esc(trimmed)}」的条目`
    }</div>`;
    return;
  }

  const hitsHtml = hits
    .map((hit) => {
      const isPerson = hit.kind === 'person';
      const isSelected = isPerson && anchorId === hit.id;
      const isCompared = isPerson && Boolean(state.comparedPersonIds?.has(hit.id));
      if (pickMode) {
        return `
    <div class="search-hit" data-kind="${hit.kind}" data-id="${esc(hit.id)}">
      <button type="button" class="search-hit-main" data-action="toggle-compare" data-id="${esc(hit.id)}">
        <span class="search-hit-title">${esc(hit.title)}</span>
        <span class="search-hit-meta">${esc(hit.meta)}</span>
      </button>
      <button type="button" class="search-hit-compare ${isCompared ? 'active' : ''}" data-action="toggle-compare" data-id="${esc(hit.id)}" title="${isCompared ? '移除对比' : '加入对比'}">
        ${isCompared ? '已对比' : '+ 加入对比'}
      </button>
    </div>
  `;
      }
      const showCompareBtn = canCompare && isPerson && !isSelected;
      return `
    <div class="search-hit" data-kind="${hit.kind}" data-id="${esc(hit.id)}">
      <button type="button" class="search-hit-main" data-action="select" data-kind="${hit.kind}" data-id="${esc(hit.id)}">
        <span class="search-hit-title">${esc(hit.title)}</span>
        <span class="search-hit-meta">${esc(hit.meta)}</span>
      </button>
      ${
        showCompareBtn
          ? `<button type="button" class="search-hit-compare ${isCompared ? 'active' : ''}" data-action="toggle-compare" data-id="${esc(hit.id)}" title="${isCompared ? '取消对比' : '加入对比'}">
              ${isCompared ? '已对比' : '+ 对比'}
            </button>`
          : ''
      }
    </div>
  `;
    })
    .join('');

  dom.searchResults.innerHTML = `${bannerHtml}${multiHtml}${hitsHtml}`;
  dom.searchResults.hidden = false;
}

// ---------- 悬浮提示 ----------

export function personTooltip(id: string): string {
  const person = state.topic?.people.find((item) => item.id === id);
  const record = state.library.personById.get(id);
  const label = person?.display ?? record?.display ?? id;
  const birth = person?.birth ?? record?.birth;
  const death = person?.death ?? record?.death;
  return `${label}　${birth != null ? fmtYear(birth) : '生年不详'} — ${death != null ? fmtYear(death) : '卒年不详'}`;
}

export function eventTooltip(event: EventRecord): string {
  const range =
    event.endYear !== undefined && event.endYear !== event.year
      ? `${fmtYear(event.year)} — ${fmtYear(event.endYear)}`
      : fmtYear(event.year);
  return `${event.display || event.name}　${range}`;
}

let hintTimer = 0;
// 触屏设备没有滚轮，提示要按输入方式切换。
const DEFAULT_HINT = window.matchMedia('(pointer: coarse)').matches
  ? '双指捏合缩放 · 拖动平移 · 轻点选中，再点取消'
  : '滚轮缩放 · 拖动平移 · 点击选中，再点取消';

export function flashHint(text: string): void {
  dom.hint.textContent = text;
  window.clearTimeout(hintTimer);
  hintTimer = window.setTimeout(() => {
    dom.hint.textContent = DEFAULT_HINT;
  }, 2600);
}
