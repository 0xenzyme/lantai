/**
 * 正式版前端：把 design 原型（巡航 / 深空双皮肤）落到站点。
 * 一条时间轴引擎跑三种内容线：人物（按泳道）、军事、历史事件（按类型分行）。
 *
 * 本文件只保留状态启动、路由与编排；绘制在 render.ts，交互在 interaction.ts，
 * DOM 视图装配在 view.ts，共享状态在 runtime.ts。
 */

import { COLLECTION_TOPIC_PREFIX } from '../collection-timeline';
import type { Library } from './model';
import type { DynastyTerm, EventRecord } from '../types';
import type { Route } from '../routing';
import { parseHash, writeHash, writeLineHash, decodeHash, type HistoryMode } from '../routing';
import { exportBasename, exportView } from './exporter';
import {
  BAR_H,
  LARGE_ROW_PITCH,
  ROW_GAP,
  buildCombinedLayout,
  buildEventLayout,
  itemHeight,
  itemTop,
  layoutHeight,
  type LaneLayout,
} from './layout';
import {
  createLibrary,
  ensureEventLines,
  ensureTimelineActivities,
  ensureLine,
  findTopicEntry,
  loadTopicData,
  topicForDynasty,
  type TimeLineId,
} from './model';
import { periodTimeline } from './period';
import { dispatchSiteRoute } from '../react/navigation-events';
import { invalidatePalette, paletteFor } from './skins';
import { clamp, esc, fmtYear, hasTimelineDate, personFrom, personTo } from './util';
import {
  announce,
  buildLanePanel,
  flashHint,
  hideCard,
  hideCardSilent,
  renderSearchResults,
  runMultiCompareSearch,
  runSearch,
  setAllLanes,
  showCard,
  setCardExpanded,
  rememberCardLink,
  syncCardModal,
  syncStripToggle,
  toggleLane,
  trapCardFocus,
} from './view';
import { canvasPointer, centerDomain, keyboardEvents, ribbonPointer } from './interaction';
import {
  availableEvents,
  draw,
  fullSpan,
  getFocusIds,
  hdrH,
  invalidateEventDensity,
  largeRowsActive,
  maxScroll,
  peopleSpan,
  renderRibbon,
  renderScene,
  skinPalette,
  visibleEvents,
} from './render';
import {
  DEFAULT_TOPIC,
  activeFocusPersonId,
  currentDpr,
  H,
  STORAGE,
  W,
  dom,
  ctx,
  initial,
  layouts,
  motion,
  personCategoryVisible,
  rctx,
  selectedPersonId,
  setContentH,
  setHooks,
  setInitial,
  setInitialTimeline,
  initialTimeline,
  initializeRuntimeDom,
  setLayouts,
  setLoadingLine,
  setLoadingTopic,
  setState,
  setViewportSize,
  state,
  type ChipId,
  type LineId,
  type Selection,
} from './runtime';
import {
  DEFAULT_TIMELINE_LAYERS,
  parseTimelineState,
  timelinePath,
  writeTimelineState,
  type TimelineState,
} from '../timeline-state';
import { trackEvent } from '../analytics';
import { isEntityKind } from '../site/entity-route';
import { openTimelineEntity } from './navigation';
import { wireTimelineShare } from './share-link';
import { syncWorkspaceChrome, wireWorkspace } from './workspace';

const RIBBON_H = 76;
let restoringTimeline = false;
let lastDpr = currentDpr();
let frameId = 0;
let resizeObserver: ResizeObserver | null = null;
// 用搜索框获焦前的视窗识别软键盘；不在普通缩放或分享链接恢复时重定位。
let searchReveal: { selection: Selection; width: number; height: number } | null = null;

// ---------- 启动 ----------

export async function boot(root: ParentNode, signal: AbortSignal): Promise<void> {
  initializeRuntimeDom(root);
  const bootEl = root.querySelector<HTMLElement>('#boot');
  lastDpr = currentDpr();
  signal.addEventListener(
    'abort',
    () => {
      cancelAnimationFrame(frameId);
      resizeObserver?.disconnect();
      resizeObserver = null;
      searchReveal = null;
      topicRequest++;
      lineViewLoads.clear();
      setLoadingTopic(false);
      setLoadingLine(null);
      motion.drag = null;
      motion.dragging = false;
      document.documentElement.style.removeProperty('--topbar-h');
    },
    { once: true },
  );
  if (signal.aborted) return;
  try {
    const library = await createLibrary();
    if (signal.aborted) return;
    bootEl?.remove();
    setState({
      library,
      line: initialLine(),
      topicId: initialTopic(library),
      dynastyId: null,
      topic: null,
      viewId: null,
      domain: [0, 0],
      scrollY: 0,
      chip: 'all',
      selected: null,
      focusMode: false,
      focusAnchorId: null,
      comparedPersonIds: new Set(),
      compareShowRelations: false,
      comparePickMode: false,
      hiddenLanes: readHiddenLanes(),
      stripOpen: localStorage.getItem(STORAGE.strip) === '1',
      groups: { ...DEFAULT_TIMELINE_LAYERS },
    });
    document.body.classList.add('timeline-app');
    wireEvents(signal);
    syncChipControls();
    // 画布配色读的是 body 上的变量，class 挂上后才能取，取不到就当场报错。
    document.body.classList.add('skin-voyage');
    invalidatePalette();
    paletteFor();
    const returnUrl = sessionStorage.getItem('lantai-return-url');
    if (
      (location.pathname === '/timeline' || location.pathname === '/') &&
      returnUrl &&
      history.state?.lantaiRestore?.url === returnUrl &&
      new URL(returnUrl).pathname === location.pathname
    ) {
      history.replaceState(history.state, '', returnUrl);
      sessionStorage.removeItem('lantai-return-url');
    }
    // 先恢复来源地址，再按入口解析；旧哈希的实体选择不能被空 query 覆盖。
    enteredWithTarget = location.hash.replace('#', '').trim().length > 0;
    setInitial(enteredWithTarget ? parseHash(location.hash, library.catalog) : null);
    setInitialTimeline(location.pathname === '/timeline' ? parseTimelineState(location.search) : null);
    if (initialTimeline) {
      if (initialTimeline.line) state.line = initialTimeline.line;
      else if (initialTimeline.dynasty || initialTimeline.topic?.startsWith(COLLECTION_TOPIC_PREFIX))
        state.line = 'people';
      if (
        initialTimeline.topic &&
        (initialTimeline.topic.startsWith(COLLECTION_TOPIC_PREFIX) ||
          library.topics.some((topic) => topic.id === initialTimeline?.topic))
      )
        state.topicId = initialTimeline.topic;
    }
    if (location.pathname !== '/timeline' || initial) await applyRoute(initial);
    else if (!library.dynasties.some((dynasty) => dynasty.id === initialTimeline?.dynasty)) {
      state.topic = await loadTopicData(state.library, state.topicId!);
      state.viewId = state.topic?.views[0]?.id ?? null;
      ensureDomain();
    }
    await applyTimelineState(initialTimeline, initial !== null);
    if (signal.aborted) return;
    resize();
    // 首屏已经可交互；事件线在这之后才按需加载。浏览器测试以这一刻为“首包”边界。
    document.body.dataset.timelineReady = 'true';
    wireTimelineShare(root, signal, currentTimelineShareUrl);
    document.body.dataset.timelineReadyAt = String(Math.round(performance.now()));
    maybeShowGestureHint(signal);
    if (state.line !== 'people') {
      const explicitRange = initialTimeline?.from !== undefined && initialTimeline.to !== undefined;
      void loadLineView(state.line, !explicitRange);
    }
    frameId = requestAnimationFrame(loop);
  } catch (error) {
    if (signal.aborted) return;
    bootEl?.remove();
    const el = root.querySelector<HTMLElement>('#boot-error');
    if (el) {
      el.hidden = false;
      el.innerHTML = `数据没有加载成功，请检查网络后重试。<button type="button" class="lt-button" data-boot-retry>重试</button>`;
      el.querySelector<HTMLButtonElement>('[data-boot-retry]')?.addEventListener('click', () => {
        location.reload();
      });
    }
    console.error(error);
  }
}

async function applyTimelineState(timeline: TimelineState | null, fromHash = false): Promise<void> {
  if (!timeline) return;
  searchReveal = null;
  // /timeline#… 也接受旧哈希；没有查询设置时，保留哈希刚恢复的选择与视窗。
  if (fromHash && Object.keys(timeline).length === 0) {
    syncTimelineUrl();
    return;
  }
  restoringTimeline = true;
  motion.dragging = false;
  document.body.dataset.timelineRestoring = 'true';
  try {
    const dynasty = state.library.dynasties.find(({ id }) => id === timeline.dynasty);
    const line =
      timeline.line ?? (dynasty || timeline.topic?.startsWith(COLLECTION_TOPIC_PREFIX) ? 'people' : undefined);
    if (line && line !== state.line) setLine(line, false);
    const retry = () => void applyTimelineState(timeline, fromHash);
    if (dynasty) {
      if (!(await openDynasty(dynasty, timeline.topic, retry))) return;
    } else {
      state.dynastyId = null;
      const topic =
        timeline.topic ?? (state.line === 'people' && state.topicId === null ? initialTopic(state.library) : null);
      if (topic && !(await setTopic(topic, false, retry))) return;
    }
    const range: [number, number] | null =
      timeline.from !== undefined && timeline.to !== undefined && timeline.to > timeline.from
        ? [timeline.from, timeline.to]
        : null;
    // 新快照总带图层；旧地址即使指定年份，仍沿用读者本机的泳道和事件条偏好。
    state.hiddenLanes = timeline.hidden ? new Set(timeline.hidden) : timeline.layers ? new Set() : readHiddenLanes();
    state.stripOpen = timeline.strip ?? (!timeline.layers && localStorage.getItem(STORAGE.strip) === '1');
    state.chip =
      timeline.chip && ['all', 'military', 'political', 'cultural', 'female'].includes(timeline.chip)
        ? (timeline.chip as ChipId)
        : 'all';
    if (!fromHash && state.selected && !timeline.person && !timeline.event) hideCardSilent();
    setTimelineLayers(timeline.layers);
    if (timeline.view && state.topic?.views.some((view) => view.id === timeline.view)) {
      state.viewId = timeline.view;
      const view = state.topic.views.find((item) => item.id === timeline.view)!;
      if (!range && !dynasty) state.domain = [view.from, view.to];
    }
    if (range) state.domain = range;
    if (timeline.chip === 'female' && timeline.person) {
      const selected = state.library.personById.get(timeline.person);
      if (selected && selected.gender !== 'female') state.chip = 'all';
    }
    state.scrollY = timeline.scroll ?? 0;
    buildLanePanel();
    rebuildLayout();
    syncChipControls();
    syncStripToggle();
    // 同屏对比以地址为准：带 compare 就照名单恢复，没有就退出，后退到旧地址时不残留对比态。
    // 先恢复对比再选人，选中主人物才会重新打开详情卡而不打断对比。
    const compare = knownCompareIds(timeline.compare ?? []);
    if (compare.length >= 2) {
      if (!(await startCompare(compare, retry))) return;
    } else if (state.comparedPersonIds.size > 0) {
      state.comparedPersonIds.clear();
      state.compareShowRelations = false;
      // 对比带来的聚焦一并退出；地址点名了人物时，留给随后的选中去定聚焦。
      if (!timeline.person) {
        state.focusMode = false;
        state.focusAnchorId = null;
      }
      syncFocusPill();
    }
    if (timeline.person) await selectAndReveal({ kind: 'person', id: timeline.person }, false, true);
    if (timeline.event) await selectAndReveal({ kind: 'event', id: timeline.event }, false, true);
    if (range) state.domain = range;
    state.scrollY = timeline.scroll ?? state.scrollY;
    rebuildLayout();
    if (timeline.scroll === undefined && timeline.person) {
      const person = state.topic?.people.find((item) => item.id === timeline.person);
      if (person) scrollTo('person', person.id);
    }
    draw();
  } finally {
    restoringTimeline = false;
    syncTimelineUrl();
    delete document.body.dataset.timelineRestoring;
  }
}

function currentTimelineState(): TimelineState {
  return {
    topic: state.line === 'people' ? (state.topicId ?? undefined) : undefined,
    dynasty: state.dynastyId ?? undefined,
    view: state.line === 'people' ? (state.viewId ?? undefined) : undefined,
    line: state.line,
    person: state.selected?.kind === 'person' ? state.selected.id : undefined,
    event: state.selected?.kind === 'event' ? state.selected.id : undefined,
    // 对比态下详情卡多半是收起的，只写 person 找不回对比，主人物与对比目标都要进地址。
    compare:
      state.line === 'people' && state.focusMode && state.focusAnchorId && state.comparedPersonIds.size > 0
        ? [state.focusAnchorId, ...state.comparedPersonIds]
        : undefined,
    from: state.domain[0],
    to: state.domain[1],
    chip: state.chip,
    hidden: [...state.hiddenLanes],
    layers: state.groups,
    strip: state.stripOpen,
    scroll: state.scrollY,
  };
}

export function currentTimelineShareUrl(): string {
  return new URL(timelinePath(currentTimelineState()), location.origin).href;
}

export function syncTimelineUrl(mode: 'push' | 'replace' = 'replace'): void {
  if (restoringTimeline || location.pathname !== '/timeline') return;
  writeTimelineState(currentTimelineState(), mode);
}

function initialLine(): LineId {
  const saved = localStorage.getItem(STORAGE.line);
  if (saved === 'military' || saved === 'history' || saved === 'people') return saved;
  return 'people';
}

function initialTopic(library: Library): string {
  const saved = localStorage.getItem(STORAGE.topic);
  if (saved && library.topics.some((topic) => topic.id === saved)) return saved;
  const fallback = library.topics.find((topic) => topic.id === DEFAULT_TOPIC);
  return fallback?.id ?? library.topics[0].id;
}

function readHiddenLanes(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE.lanes) ?? '[]') as unknown;
    return new Set(Array.isArray(raw) ? raw.filter((item): item is string => typeof item === 'string') : []);
  } catch {
    return new Set();
  }
}

// ---------- 布局 ----------

function rebuildLayout(): void {
  const largeRows = largeRowsActive();
  const isComparing = Boolean(
    state.line === 'people' && state.focusMode && state.comparedPersonIds && state.comparedPersonIds.size > 0,
  );
  const focusAnchor = activeFocusPersonId();
  const focusIds =
    state.line === 'people' && state.focusMode && focusAnchor && state.topic
      ? getFocusIds(
          state.topic,
          focusAnchor,
          state.comparedPersonIds,
          state.compareShowRelations || state.comparedPersonIds.size === 0,
        )
      : null;
  if (
    focusIds &&
    [...focusIds].some((id) => {
      if (state.topic?.people.some((person) => person.id === id)) return false;
      const record = state.library.personById.get(id);
      return record?.activityYears?.length && !record.activityPoints;
    }) &&
    !state.library.activityLoad
  ) {
    void ensureTimelineActivities(state.library).then(
      () => {
        rebuildLayout();
        draw();
      },
      () => setLoadNotice('未能载入人物活动。', rebuildLayout),
    );
  }
  const build = (pitch: number): LaneLayout[] => {
    if (state.line === 'people') {
      return state.topic
        ? buildCombinedLayout(state.topic, availableEvents(), hiddenLaneIds(), state.groups, pitch, {
            knownDatesOnly: Boolean(state.dynastyId),
            viewId: state.viewId,
            domain: state.domain,
            selectedPersonId: activeFocusPersonId() ?? selectedPersonId(),
            largeRows,
            focusIds,
            isComparing,
            personResolver: (id) => {
              const record = state.library.personById.get(id);
              if (!record) return null;
              return {
                id: record.id,
                name: record.name,
                display: record.display ?? record.name,
                lane: record.topicId,
                activityPoints: record.activityPoints,
                gender: record.gender,
                birth: record.birth,
                death: record.death,
                birthAccuracy: record.birthAccuracy,
                deathAccuracy: record.deathAccuracy,
                tags: record.tags,
              };
            },
          })
        : [];
    }
    return buildEventLayout(visibleEvents(), state.line, hiddenLaneIds(), pitch);
  };
  const basePitch = largeRows ? LARGE_ROW_PITCH : BAR_H + ROW_GAP;
  let next = build(basePitch);
  // 密条内容不足一屏时拉开行距；大行保持稳定的肖像与日期行高。
  const available = H - hdrH();
  if (!largeRows && available > 0) {
    const filled = layoutHeight(next);
    if (filled > 0 && filled < available) {
      const maxFactor = state.focusMode ? 2.2 : 4;
      const factor = clamp(available / filled, 1, maxFactor);
      if (factor > 1.04) next = build(basePitch * factor);
    }
  }
  const height = layoutHeight(next);
  setLayouts(next);
  setContentH(height);
  // 单独事件线按需载入，空布局尚不能判定分享视窗的最大纵向位置。
  if (state.line === 'people' || state.library.loadedLines.has(state.line))
    state.scrollY = clamp(state.scrollY, 0, maxScroll());
}

/** 勾选状态按内容线分区存放，这里取出当前线要隐藏的原始 id。 */
function hiddenLaneIds(): Set<string> {
  const prefix = state.line === 'people' ? 'lane:' : 'type:';
  const ids = new Set<string>();
  for (const key of state.hiddenLanes) {
    if (key.startsWith(prefix)) ids.add(key.slice(prefix.length));
  }
  return ids;
}

function lineLabel(): string {
  if (state.line === 'people') return state.topic?.meta.title ?? '人物';
  return state.library.lines[state.line].title;
}

// ---------- 内容线 / 专题 ----------

function setLine(line: LineId, sync = true): void {
  if (line === state.line) {
    if (line !== 'people') void loadLineView(line);
    return;
  }
  topicRequest++;
  setLoadingTopic(false);
  setLoadNotice();
  state.line = line;
  invalidateEventDensity();
  localStorage.setItem(STORAGE.line, line);
  state.chip = 'all';
  document.querySelectorAll<HTMLElement>('.line-btn').forEach((button) => {
    button.classList.toggle('active', button.dataset.line === line);
  });
  dom.search.value = '';
  syncChipControls();
  state.scrollY = 0;
  state.domain = defaultDomain();
  buildLanePanel();
  rebuildLayout();
  syncStripToggle();
  hideCardSilent();
  dom.searchResults.hidden = true;
  if (sync) {
    syncHash('replace');
    syncTimelineUrl();
  }
  draw();
  if (line !== 'people') void loadLineView(line);
}

const lineViewLoads = new Map<TimeLineId, Promise<void>>();

function lineLabelFor(id: TimeLineId): string {
  return id === 'military' ? '军事' : '历史';
}

/**
 * 按需加载一条完整事件线。加载时画布显示“正在载入…”，
 * 完成后重建泳道与布局；并发调用共享同一请求。
 */
function loadLineView(line: TimeLineId, frameDefault = true): Promise<void> {
  const loaded = state.library.loadedLines.has(line);
  if (loaded) return Promise.resolve();
  const pending = lineViewLoads.get(line);
  if (pending) return pending;
  const library = state.library;
  const originalDomain = state.domain;
  const task = (async () => {
    const visible = state.line === line;
    if (visible) {
      setLoadNotice();
      setLoadingLine(line);
      announce(`正在载入${lineLabelFor(line)}事件…`);
      rebuildLayout();
      draw();
    }
    try {
      await ensureLine(library, line);
    } catch (error) {
      console.warn(`[${lineLabelFor(line)}事件线加载失败]`, error);
      if (state.library === library && dom.canvas.isConnected && state.line === line) {
        setLoadNotice(`${lineLabelFor(line)}事件未能载入。`, () => void loadLineView(line, frameDefault));
      }
    } finally {
      invalidateEventDensity();
      if (state.library === library && dom.canvas.isConnected && state.line === line) {
        // 加载前 defaultDomain 退回了全幅；朝代区间就绪后重新落到密集区间。
        // 仅在视窗仍是全幅时纠正，用户已经缩放过的视窗不动。
        const full = fullSpan();
        if (
          frameDefault &&
          !state.dynastyId &&
          state.domain === originalDomain &&
          state.domain[0] === full[0] &&
          state.domain[1] === full[1]
        ) {
          const next = defaultDomain();
          if (next[0] !== full[0] || next[1] !== full[1]) {
            state.domain = next;
            syncTimelineUrl();
          }
        }
        setLoadingLine(null);
        buildLanePanel();
        rebuildLayout();
        draw();
        if (state.library.loadedLines.has(line)) announce(`已载入${lineLabelFor(line)}事件`);
      }
    }
  })().finally(() => {
    if (lineViewLoads.get(line) === task) lineViewLoads.delete(line);
  });
  lineViewLoads.set(line, task);
  return task;
}

function syncChipControls(): void {
  dom.chips.querySelectorAll<HTMLButtonElement>('.chip').forEach((button) => {
    const pressed = button.dataset.filter === state.chip;
    button.classList.toggle('on', pressed);
    button.setAttribute('aria-pressed', String(pressed));
    button.disabled = button.dataset.filter === 'female' && state.line !== 'people';
  });
}

function setLoadNotice(message?: string, retry?: () => void): void {
  const notice = document.getElementById('timeline-load-notice');
  if (!notice) return;
  notice.hidden = !message;
  notice.querySelector('span')!.textContent = message ?? '';
  const button = notice.querySelector('button')!;
  button.hidden = !retry;
  button.onclick = retry ?? null;
}

let topicRequest = 0;

async function setTopic(topicId: string, sync = true, retry?: () => void): Promise<boolean> {
  const request = ++topicRequest;
  setLoadingTopic(false);
  if (topicId === state.topicId && state.topic) {
    setLoadNotice();
    return true;
  }
  const entry = findTopicEntry(state.library, topicId);
  if (!entry && !topicId.startsWith(COLLECTION_TOPIC_PREFIX)) return false;
  setLoadNotice(`正在载入${entry?.title ?? '专题'}年表…`);
  setLoadingTopic(true);
  let topic;
  try {
    topic = await loadTopicData(state.library, topicId);
  } catch {
    if (request === topicRequest) {
      setLoadNotice(`未能载入${entry?.title ?? '该专题'}年表。`, retry ?? (() => void setTopic(topicId, sync)));
    }
    return false;
  } finally {
    if (request === topicRequest) setLoadingTopic(false);
  }
  if (!topic || request !== topicRequest) return false;
  setLoadNotice();
  state.topicId = topicId;
  state.dynastyId = null;
  localStorage.setItem(STORAGE.topic, topicId);
  state.topic = topic;
  // 首屏就绪前的专题载入属于初始化/深链恢复，不计为用户的专题切换。
  if (document.body.dataset.timelineReady === 'true') {
    trackEvent('timeline-topic', { topic: topicId });
  }
  invalidateEventDensity();
  state.viewId = topic.views[0]?.id ?? null;
  state.domain = state.line === 'people' ? peopleSpan(topic) : defaultDomain();
  state.scrollY = 0;
  hideCardSilent();
  buildLanePanel();
  rebuildLayout();
  syncStripToggle();
  if (sync) {
    writeTopicHash('push');
    syncTimelineUrl();
  }
  draw();
  return true;
}

async function openDynasty(
  dynasty: DynastyTerm,
  sourceTopic: string | null | undefined,
  retry: () => void,
): Promise<boolean> {
  const entry = topicForDynasty(state.library, dynasty.id);
  const collection = state.line === 'people' && sourceTopic?.startsWith(COLLECTION_TOPIC_PREFIX) ? sourceTopic : null;
  const topic = entry?.id ?? collection;
  if (topic) {
    if (!(await setTopic(topic, false, retry))) return false;
    if (entry && state.line !== 'people') setLine('people', false);
  } else {
    // 定位不等待专题，也使前一次未完成的专题加载失效。
    const request = ++topicRequest;
    setLoadingTopic(false);
    setLoadNotice();
    if (state.line === 'people') {
      if (
        state.library.people.some(
          (person) =>
            !person.activityPoints && person.activityYears?.some((year) => year >= dynasty.from && year <= dynasty.to),
        )
      ) {
        try {
          await ensureTimelineActivities(state.library);
        } catch {
          if (request === topicRequest) setLoadNotice('未能载入该年代的人物活动。', retry);
          return false;
        }
        if (request !== topicRequest) return false;
      }
      state.topic = periodTimeline(dynasty, state.library.people);
      state.topicId = null;
    }
  }
  state.dynastyId = dynasty.id;
  state.viewId = topic ? (state.topic?.views[0]?.id ?? null) : null;
  state.domain = [dynasty.from, dynasty.to];
  state.scrollY = 0;
  hideCardSilent();
  invalidateEventDensity();
  buildLanePanel();
  rebuildLayout();
  draw();
  return true;
}

async function navigateDynasty(dynasty: DynastyTerm): Promise<void> {
  if (!(await openDynasty(dynasty, state.topicId, () => void navigateDynasty(dynasty)))) return;
  if (location.pathname === '/timeline') syncTimelineUrl('push');
  else {
    // 旧哈希没有年代定位格式；从旧入口继续导航时使用可恢复的正式地址。
    history.pushState({}, '', timelinePath(currentTimelineState()));
    dispatchSiteRoute();
  }
}

/** 事件线默认视窗落在事件最密集的朝代区间，避免全幅落地是一屏不可读的密度符号。 */
function defaultDomain(): [number, number] {
  const full = fullSpan();
  if (state.dynastyId || state.line === 'people') return full;
  const line = state.library.lines[state.line];
  const eras = line.dynasties ?? [];
  if (line.events.length === 0 || eras.length === 0) return full;
  let best: [number, number] | null = null;
  let bestCount = 0;
  for (const era of eras) {
    const count = line.events.filter(
      (event) => event.year <= era.to && (event.endYear ?? event.year) >= era.from,
    ).length;
    if (count > bestCount) {
      bestCount = count;
      best = [era.from, era.to];
    }
  }
  return best ?? full;
}

/** 首屏和专题载入后必须有一个有效视窗，否则所有条都会挤在左边。 */
function ensureDomain(): void {
  if (state.domain[1] > state.domain[0]) return;
  // ResizeObserver 可能在专题加载完成前触发：人物线没有专题时不定视窗，
  // 否则会把全历史区间写进地址，之后专题加载完成也纠正不回来。
  if (state.line === 'people' && !state.topic) return;
  state.domain = defaultDomain();
}

// ---------- 选择 ----------

/** 事件不在首包索引的完整数据里时，按 catalogs 拉取对应事件线；失败返回 null。 */
async function resolveEventRecord(id: string): Promise<EventRecord | null> {
  const loaded = state.library.eventById.get(id);
  if (loaded) return loaded;
  flashHint('正在载入事件数据…');
  await ensureEventLines(state.library, id);
  invalidateEventDensity();
  const event = state.library.eventById.get(id) ?? null;
  if (event && state.line !== 'people') buildLanePanel();
  return event;
}

async function selectAndReveal(selection: Selection, sync = true, keepDomain = false): Promise<void> {
  state.comparePickMode = false;
  if (selection.kind === 'person') {
    const inFocusedSession = state.line === 'people' && state.focusMode && Boolean(state.focusAnchorId);
    const inspectingAnchor = inFocusedSession && selection.id === state.focusAnchorId;
    const switchingComparedPeer =
      inFocusedSession && state.comparedPersonIds.size > 0 && state.comparedPersonIds.has(selection.id);
    if (inspectingAnchor || switchingComparedPeer) {
      if (switchingComparedPeer) {
        const previousId = state.focusAnchorId;
        state.comparedPersonIds.delete(selection.id);
        if (previousId && previousId !== selection.id) state.comparedPersonIds.add(previousId);
        state.focusAnchorId = selection.id;
      }
      state.selected = selection;
      const record = state.library.personById.get(selection.id);
      announce(`人物：${record?.display ?? selection.id}`);
      showCard(selection);
      if (dom.stage.clientHeight !== H || dom.stage.clientWidth !== W) resizeChart();
      rebuildLayout();
      syncFocusPill();
      syncSearchCompareUi();
      syncTimelineUrl();
      draw();
      return;
    }
    const record = state.library.personById.get(selection.id);
    // 人就在当前专题里时不切走：personById 是「首见即存」，跨专题人物会总跳到发布顺序最靠前的那个专题。
    const inCurrentTopic =
      state.line === 'people' && Boolean(state.topic?.people.some((item) => item.id === selection.id));
    if (!inCurrentTopic && record && record.topicId !== state.topicId) {
      if (!(await setTopic(record.topicId, false, () => void selectAndReveal(selection, sync, keepDomain)))) return;
    }
    if (state.line !== 'people') setLine('people', false);
    state.selected = selection;
    if (state.focusMode) state.focusAnchorId = selection.id;
    const person = state.topic?.people.find((item) => item.id === selection.id);
    if (person) {
      const chapter = state.topic?.views.find((view) => view.id === state.viewId);
      if (chapter?.people && !chapter.people.includes(person.id)) {
        // 搜索或关系链跳到章节外人物时回到全览，不能保留一个看不见选中对象的章节。
        state.viewId = state.topic?.views.find((view) => !view.people)?.id ?? null;
        buildLanePanel();
      }
      if (!keepDomain && !restoringTimeline && hasTimelineDate(person.birth, person.death)) {
        centerDomain((personFrom(person.birth, person.death) + personTo(person.birth, person.death)) / 2, 180);
      } else if (!keepDomain && !restoringTimeline && person.activityPoints?.length) {
        centerDomain(person.activityPoints[0].year, 100);
      }
    }
    const temporarilyShown = person && !personCategoryVisible(person.lane);
    if (temporarilyShown) flashHint('已临时显示选中人物');
    announce(`人物：${record?.display ?? selection.id}${temporarilyShown ? '，已临时显示' : ''}`);
    if (sync) writeTopicHash('replace');
  } else {
    state.selected = selection;
    if (state.focusMode) {
      state.focusMode = false;
      state.focusAnchorId = null;
      state.comparedPersonIds.clear();
      state.compareShowRelations = false;
    }
    const event = await resolveEventRecord(selection.id);
    if (state.selected !== selection) return;
    if (!event) {
      flashHint(`没有找到事件「${selection.id}」`);
      return;
    }
    if (!keepDomain && !restoringTimeline) centerDomain(event.year, 180);
    announce(`事件：${event.display || event.name}`);
    if (sync && state.line !== 'people') {
      writeLineHash(state.line, 'event', event.id, 'push');
    }
  }
  showCard(selection);
  // 手机摘要占用独立的一行，以打开摘要后的真实画布高度定位条目。
  if (dom.stage.clientHeight !== H || dom.stage.clientWidth !== W) resizeChart();
  rebuildLayout();
  if (!restoringTimeline && (selection.kind === 'person' || state.line !== 'people')) {
    scrollTo(selection.kind, selection.id);
  }
  syncFocusPill();
  syncSearchCompareUi();
  syncTimelineUrl();
  draw();
}

function scrollTo(kind: 'person' | 'event', id: string): void {
  for (const lane of layouts) {
    for (const item of lane.items) {
      if (item.id !== id || item.kind !== kind) continue;
      const top = itemTop(lane, item);
      const centerOffset = (H - hdrH() - itemHeight(lane, item)) / 2;
      state.scrollY = clamp(top - centerOffset, 0, maxScroll());
      return;
    }
  }
}

function closeCardKeepingFocus(): void {
  dom.card.classList.remove('show', 'is-expanded');
  dom.cardBody.innerHTML = '';
  dom.cardActions.replaceChildren();
  syncCardModal();
  state.selected = null;
}

function syncFocusPill(): void {
  if (!dom.focusPill || !dom.focusPillText) return;
  const anchorId = activeFocusPersonId();
  const active = Boolean(state.line === 'people' && state.focusMode && anchorId && state.topic);
  if (!active || !anchorId) {
    const wasVisible = !dom.focusPill.hidden;
    dom.focusPill.hidden = true;
    if (wasVisible && (dom.stage.clientHeight !== H || dom.stage.clientWidth !== W)) resizeChart();
    return;
  }
  const name = personDisplayName(anchorId);
  const focusIds = state.topic
    ? getFocusIds(
        state.topic,
        anchorId,
        state.comparedPersonIds,
        state.compareShowRelations || state.comparedPersonIds.size === 0,
      )
    : new Set<string>();

  const anchorBtn = `<button type="button" class="lt-pill-name" data-inspect-id="${esc(anchorId)}" title="查看${esc(name)}详情"><strong>${esc(name)}</strong></button>`;
  if (state.comparedPersonIds.size === 0) {
    dom.focusPillText.innerHTML =
      focusIds.size > 1
        ? `已聚焦：${anchorBtn} 与关联人物（共 ${focusIds.size} 人）`
        : `已聚焦：${anchorBtn}（仅此 1 人）`;
    if (dom.btnToggleRelations) dom.btnToggleRelations.hidden = true;
  } else {
    const tagsHtml = [...state.comparedPersonIds]
      .map((id) => {
        const cName = personDisplayName(id);
        return `<span class="lt-pill-tag"><button type="button" class="lt-pill-tag-name" data-inspect-id="${esc(id)}" title="查看${esc(cName)}详情">${esc(cName)}</button><button type="button" class="lt-pill-remove" data-remove-id="${esc(id)}" title="移除对比">×</button></span>`;
      })
      .join('');
    dom.focusPillText.innerHTML = `对比：${anchorBtn}${tagsHtml} <span class="lt-pill-count">（共 ${focusIds.size} 人）</span>`;
    if (dom.btnToggleRelations) {
      dom.btnToggleRelations.hidden = false;
      dom.btnToggleRelations.textContent = state.compareShowRelations ? '仅看对比目标' : '显示关联人物';
    }
  }

  dom.focusPill.hidden = false;
  if (dom.stage.clientHeight !== H || dom.stage.clientWidth !== W) resizeChart();
}

function personDisplayName(id: string): string {
  const person = state.topic?.people.find((item) => item.id === id) ?? state.library.personById.get(id);
  return person?.display || person?.name || id;
}

function syncSearchCompareUi(): void {
  const anchorId = activeFocusPersonId();
  const hasPerson = Boolean(anchorId);
  if (!hasPerson) state.comparePickMode = false;
  const active = Boolean(hasPerson && state.comparePickMode);
  const name = anchorId ? personDisplayName(anchorId) : '';
  dom.searchBox?.classList.toggle('is-compare-pick', active);
  if (dom.btnCancelComparePick) dom.btnCancelComparePick.hidden = !active;
  if (dom.search) {
    dom.search.placeholder = active
      ? `输入人物名，与「${name}」对比…`
      : hasPerson
        ? `查人物/事件，或搜人对比「${name}」…`
        : '查找人物或事件…';
  }
  const startBtn = dom.cardActions?.querySelector<HTMLButtonElement>('[data-action="start-compare"]');
  if (startBtn) {
    startBtn.classList.toggle('active', active);
    startBtn.textContent = active ? '正在选对比人…' : state.comparedPersonIds.size > 0 ? '+ 添加对比' : '+ 对比人物';
  }
}

function setComparePickMode(active: boolean, focusInput = true): void {
  const hasPerson = Boolean(activeFocusPersonId());
  state.comparePickMode = Boolean(active && hasPerson);
  syncSearchCompareUi();
  if (state.comparePickMode && focusInput) {
    dom.search.value = '';
    dom.search.focus();
    dom.search.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    renderSearchResults('');
  } else if (!state.comparePickMode && dom.search.value.trim().length === 0) {
    dom.searchResults.hidden = true;
  } else if (!state.comparePickMode && !dom.searchResults.hidden) {
    renderSearchResults(dom.search.value);
  }
}

function adjustCompareDomain(): void {
  const ids = [activeFocusPersonId(), ...state.comparedPersonIds].filter(Boolean) as string[];
  let minYear = Infinity;
  let maxYear = -Infinity;
  for (const id of ids) {
    const p = state.topic?.people.find((item) => item.id === id) ?? state.library.personById.get(id);
    if (!p) continue;
    if (hasTimelineDate(p.birth, p.death)) {
      const b = personFrom(p.birth, p.death);
      const d = personTo(p.birth, p.death);
      if (b < minYear) minYear = b;
      if (d > maxYear) maxYear = d;
    }
    for (const point of p.activityPoints ?? []) {
      if (point.year < minYear) minYear = point.year;
      if (point.year > maxYear) maxYear = point.year;
    }
  }
  if (minYear <= maxYear && isFinite(minYear) && isFinite(maxYear)) {
    const span = Math.max(40, maxYear - minYear);
    const pad = Math.max(20, Math.round(span * 0.15));
    state.domain = [minYear - pad, maxYear + pad];
  }
}

function toggleComparePerson(id: string): void {
  if (state.line !== 'people') return;
  state.comparePickMode = false;
  const anchorId = activeFocusPersonId();
  if (!anchorId) {
    state.focusMode = true;
    state.focusAnchorId = id;
    state.comparedPersonIds.clear();
    state.compareShowRelations = false;
    syncSearchCompareUi();
    void selectAndReveal({ kind: 'person', id });
    return;
  }
  if (anchorId === id) {
    syncSearchCompareUi();
    return;
  }

  state.focusMode = true;
  state.focusAnchorId = anchorId;
  const added = !state.comparedPersonIds.has(id);
  if (added) {
    state.comparedPersonIds.add(id);
    adjustCompareDomain();
    state.scrollY = 0;
    // 进入同屏对比后收起右侧详情面板，把画布空间让给时间线；点击人物条或顶栏人名可随时重开详情。
    closeCardKeepingFocus();
  } else {
    state.comparedPersonIds.delete(id);
  }

  syncFocusPill();
  if (dom.stage.clientHeight !== H || dom.stage.clientWidth !== W) resizeChart();
  rebuildLayout();
  syncSearchCompareUi();
  if (state.selected) showCard(state.selected);
  syncTimelineUrl();
  draw();
  if (added) {
    const msg = `已将「${personDisplayName(id)}」加入同屏对比`;
    announce(msg);
    flashHint(msg);
  }
}

/** 对比名单去重并只留人物库里有的人；搜索加入时最多八人，按地址恢复时照单全收。 */
function knownCompareIds(rawIds: readonly string[]): string[] {
  const uniqueIds: string[] = [];
  for (const id of rawIds) {
    if (!id || uniqueIds.includes(id) || !state.library.personById.has(id)) continue;
    uniqueIds.push(id);
  }
  return uniqueIds;
}

/** 以首位为主人物开始一组新的同屏对比；专题加载被更新的请求顶替时返回 false，调用方就此止步。 */
async function startCompare(uniqueIds: string[], retry?: () => void): Promise<boolean> {
  if (uniqueIds.length < 2) return false;
  const [primaryId, ...otherIds] = uniqueIds;
  state.comparePickMode = false;
  if (state.line !== 'people') setLine('people', false);
  const record = state.library.personById.get(primaryId);
  const inCurrentTopic = Boolean(state.topic?.people.some((item) => item.id === primaryId));
  if (!inCurrentTopic && record && record.topicId !== state.topicId) {
    if (!(await setTopic(record.topicId, false, retry))) return false;
  }
  const person = state.topic?.people.find((item) => item.id === primaryId);
  if (person) {
    const chapter = state.topic?.views.find((view) => view.id === state.viewId);
    if (chapter?.people && !chapter.people.includes(person.id)) {
      state.viewId = state.topic?.views.find((view) => !view.people)?.id ?? null;
      buildLanePanel();
    }
  }
  state.focusMode = true;
  state.focusAnchorId = primaryId;
  state.compareShowRelations = false;
  state.comparedPersonIds = new Set(otherIds);
  closeCardKeepingFocus();
  adjustCompareDomain();
  state.scrollY = 0;
  syncFocusPill();
  if (dom.stage.clientHeight !== H || dom.stage.clientWidth !== W) resizeChart();
  rebuildLayout();
  syncSearchCompareUi();
  writeTopicHash('replace');
  syncTimelineUrl();
  draw();
  return true;
}

async function compareMultiplePeople(rawIds: string[]): Promise<void> {
  const uniqueIds = knownCompareIds(rawIds).slice(0, 8);
  const anchorId = activeFocusPersonId();
  const hasAnchor = state.comparePickMode && Boolean(anchorId);
  if (hasAnchor && anchorId) {
    const toAdd = uniqueIds.filter((id) => id !== anchorId);
    state.comparePickMode = false;
    if (toAdd.length === 0) {
      syncSearchCompareUi();
      return;
    }
    state.focusMode = true;
    state.focusAnchorId = anchorId;
    for (const id of toAdd) state.comparedPersonIds.add(id);
    adjustCompareDomain();
    state.scrollY = 0;
    closeCardKeepingFocus();
    syncFocusPill();
    if (dom.stage.clientHeight !== H || dom.stage.clientWidth !== W) resizeChart();
    rebuildLayout();
    syncSearchCompareUi();
    syncTimelineUrl();
    draw();
    const names = [anchorId, ...state.comparedPersonIds].map(personDisplayName).join(' × ');
    announce(`同屏对比：${names}`);
    flashHint(`同屏对比：${names}`);
    return;
  }
  if (!(await startCompare(uniqueIds, () => void compareMultiplePeople(uniqueIds)))) return;
  const names = uniqueIds.map(personDisplayName).join(' × ');
  announce(`同屏对比：${names}`);
  flashHint(`同屏对比：${names}`);
}

function toggleFocusMode(force?: boolean): void {
  const anchorId = activeFocusPersonId();
  if (state.line !== 'people' || !anchorId) {
    state.focusMode = false;
    state.focusAnchorId = null;
    state.comparedPersonIds.clear();
    state.compareShowRelations = false;
    state.comparePickMode = false;
    syncFocusPill();
    syncSearchCompareUi();
    syncTimelineUrl();
    return;
  }
  const next = force !== undefined ? force : !state.focusMode;
  state.focusMode = next;
  if (!next) {
    state.focusAnchorId = null;
    state.comparedPersonIds.clear();
    state.compareShowRelations = false;
    state.comparePickMode = false;
  } else {
    state.focusAnchorId = anchorId;
    state.scrollY = 0;
  }
  syncFocusPill();
  if (dom.stage.clientHeight !== H || dom.stage.clientWidth !== W) resizeChart();
  rebuildLayout();
  syncSearchCompareUi();
  if (state.selected) showCard(state.selected);
  draw();
  // 退出对比时详情卡多半已收起，没有人替它同步地址；compare 名单却必须在这里撤掉。
  syncTimelineUrl();
}

// ---------- 地址 ----------

function writeTopicHash(mode: HistoryMode): void {
  if (state.line !== 'people' || state.topicId === null) return;
  const topic = state.topic;
  if (!topic) return;
  const viewId = topic.views.find((view) => view.id === state.viewId)?.id ?? topic.views[0]?.id ?? 'overview';
  writeHash(topic.meta.id, viewId, mode);
}

/** 地址跟着内容线与专题走：人物线写 #专题/章节，事件线写 #线。 */
function syncHash(mode: HistoryMode): void {
  if (state.line === 'people') {
    writeTopicHash(mode);
    return;
  }
  const next = `#${state.line}`;
  const current = decodeHash(location.hash);
  if (current === next || location.hash === next) return;
  if (mode === 'push') history.pushState(null, '', next);
  else history.replaceState(null, '', next);
}

async function applyRoute(route: Route | null): Promise<void> {
  state.dynastyId = null;
  state.topicId ??= initialTopic(state.library);
  state.topic = await loadTopicData(state.library, state.topicId);
  if (!state.topic) return;
  state.viewId = state.topic.views[0]?.id ?? null;
  ensureDomain();

  if (!route) {
    rebuildLayout();
    return;
  }
  if (route.axis === 'time' && route.lineId) {
    hideCardSilent();
    setLine(route.lineId as LineId, false);
    await loadLineView(route.lineId);
    rebuildLayout();
    if (route.eventId) {
      const event = state.library.eventById.get(route.eventId);
      if (event) await selectAndReveal({ kind: 'event', id: event.id }, false);
      else flashHint(`没有找到事件「${route.eventId}」`);
    } else if (route.segmentId) {
      flashHint('世纪分段已由底部朝代带取代');
    }
    return;
  }
  if (state.line !== 'people') setLine('people', false);
  if (route.unknownTopic) {
    flashHint(`地址里的专题「${route.unknownTopic}」不在目录里`);
  }
  if (route.topicId && !(await setTopic(route.topicId, false, () => void applyRoute(route)))) return;
  rebuildLayout();
  if (route.viewId) {
    const view = state.topic?.views.find((item) => item.id === route.viewId);
    if (view) {
      state.viewId = view.id;
      state.domain = [view.from, view.to];
      buildLanePanel();
      const focus = view.focus ?? view.people?.[0];
      if (focus) await selectAndReveal({ kind: 'person', id: focus }, false, true);
      else {
        rebuildLayout();
        draw();
      }
      announce(`章节：${view.name}`);
      return;
    }
    if (route.canonicalize) flashHint(`专题「${route.topicId}」没有章节「${route.viewId}」`);
  }
  draw();
}

// ---------- 交互绑定 ----------

/** 首屏手势浮层：只对没有明确目标的新访客出现，任意操作或超时后消失并记忆。 */
let enteredWithTarget = false;

function maybeShowGestureHint(signal: AbortSignal): void {
  const el = document.getElementById('gesture-hint');
  if (!el) return;
  if (localStorage.getItem(STORAGE.onboarded) === '1') return;
  // 带目标进入（hash 深链、选中实体、恢复的视窗状态）不打扰。hash 会被 syncTimelineUrl 规范化清空，要看启动时记录的意图。
  if (enteredWithTarget) return;
  // from/to/view 不算目标：普通进入也会被 syncTimelineUrl 写进地址栏。
  const params = new URLSearchParams(location.search);
  if (params.get('person') || params.get('event')) return;
  // parseTimelineState 对空参数也返回空对象，只有真带了字段才算恢复视窗。
  if (initialTimeline && Object.values(initialTimeline).some((value) => value !== undefined)) return;
  el.hidden = false;
  const dismiss = (): void => {
    if (el.hidden) return;
    el.hidden = true;
    localStorage.setItem(STORAGE.onboarded, '1');
    window.removeEventListener('wheel', dismiss);
    window.removeEventListener('pointerdown', dismiss);
    window.removeEventListener('keydown', dismiss);
  };
  window.addEventListener('wheel', dismiss, { passive: true, signal });
  window.addEventListener('pointerdown', dismiss, { signal });
  window.addEventListener('keydown', dismiss, { signal });
  window.setTimeout(dismiss, 12000);
}

function wireEvents(signal: AbortSignal): void {
  document.querySelector('#timeline-entity-list')?.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-kind][data-id]');
    if (!button) return;
    if (button.dataset.activity) {
      location.assign(
        '/people/' +
          encodeURIComponent(button.dataset.id!) +
          '#experience-' +
          encodeURIComponent(button.dataset.activity),
      );
      return;
    }
    void selectAndReveal({ kind: button.dataset.kind as 'person' | 'event', id: button.dataset.id! });
  });
  document.querySelectorAll<HTMLElement>('.line-btn').forEach((button) => {
    button.addEventListener('click', () => void setLine(button.dataset.line as LineId));
  });
  document.getElementById('btn-reset')?.addEventListener('click', () => void resetView());
  document.getElementById('btn-export')?.addEventListener('click', (event) => {
    event.stopPropagation();
    dom.exportMenu.hidden = !dom.exportMenu.hidden;
  });
  dom.exportMenu.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-export]');
    if (!target) return;
    dom.exportMenu.hidden = true;
    void runExport(target.dataset.export === 'svg' ? 'svg' : 'png');
  });
  document.getElementById('btn-lanes')?.addEventListener('click', (event) => {
    event.stopPropagation();
    dom.lanePanel.classList.toggle('open');
  });
  document.getElementById('lanes-all')?.addEventListener('click', () => setAllLanes(true));
  document.getElementById('lanes-none')?.addEventListener('click', () => setAllLanes(false));
  dom.laneList.addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement;
    if (input.dataset.lane) toggleLane(input.dataset.lane, input.checked);
  });
  dom.laneChapters.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-view]');
    if (!target) return;
    const view = state.topic?.views.find((item) => item.id === target.dataset.view);
    if (!view) return;
    dom.laneChapters.open = false;
    dom.laneChapters.querySelector('summary')?.focus({ preventScroll: true });
    dom.lanePanel.classList.remove('open');
    state.dynastyId = null;
    state.viewId = view.id;
    state.domain = [view.from, view.to];
    buildLanePanel();
    const focus = view.focus ?? view.people?.[0];
    if (focus) void selectAndReveal({ kind: 'person', id: focus }, true, true);
    else {
      rebuildLayout();
      draw();
    }
    syncTimelineUrl();
    announce(`章节：${view.name}`);
  });
  document.getElementById('card-close')?.addEventListener('click', hideCard);
  dom.card.addEventListener('keydown', trapCardFocus);
  dom.card.addEventListener('click', (event) => {
    const disclosure = (event.target as HTMLElement).closest<HTMLButtonElement>('.card-disclosure');
    if (disclosure) {
      setCardExpanded(disclosure.getAttribute('aria-expanded') !== 'true');
      return;
    }
    const toggle = (event.target as HTMLElement).closest<HTMLElement>('[data-action="toggle-focus"]');
    if (toggle) {
      event.preventDefault();
      event.stopPropagation();
      toggleFocusMode();
      return;
    }
    const startCompare = (event.target as HTMLElement).closest<HTMLElement>('[data-action="start-compare"]');
    if (startCompare) {
      event.preventDefault();
      event.stopPropagation();
      setComparePickMode(!state.comparePickMode, true);
      return;
    }
    const compareToggle = (event.target as HTMLElement).closest<HTMLElement>('[data-action="toggle-compare"]');
    if (compareToggle?.dataset.id) {
      event.preventDefault();
      event.stopPropagation();
      toggleComparePerson(compareToggle.dataset.id);
      return;
    }
    const detail = (event.target as HTMLElement).closest<HTMLAnchorElement>('[data-open-detail], .lt-bio-link');
    if (detail && isEntityKind(detail.dataset.entityKind) && detail.dataset.entityId) {
      if (detail.target && detail.target !== '_self') return;
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      event.stopPropagation();
      rememberCardLink(detail);
      openTimelineEntity(detail.dataset.entityKind, detail.dataset.entityId);
      return;
    }
    const action = (event.target as HTMLElement).closest<HTMLElement>('[data-action="locate"]');
    if (action?.dataset.kind && action.dataset.id) {
      void selectAndReveal({ kind: action.dataset.kind as 'person' | 'event', id: action.dataset.id });
      return;
    }
    const link = (event.target as HTMLElement).closest<HTMLElement>('.card-link');
    if (!link?.dataset.kind || !link.dataset.id) return;
    void selectAndReveal({ kind: link.dataset.kind as 'person' | 'event', id: link.dataset.id });
  });
  dom.btnExitFocus?.addEventListener('click', () => {
    toggleFocusMode(false);
  });
  dom.btnAddCompare?.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    setComparePickMode(true, true);
  });
  dom.btnCancelComparePick?.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    dom.search.value = '';
    dom.searchResults.hidden = true;
    setComparePickMode(false);
  });
  dom.btnToggleRelations?.addEventListener('click', () => {
    state.compareShowRelations = !state.compareShowRelations;
    rebuildLayout();
    syncFocusPill();
    draw();
  });
  dom.focusPill?.addEventListener('click', (event) => {
    const removeBtn = (event.target as HTMLElement).closest<HTMLButtonElement>('.lt-pill-remove[data-remove-id]');
    if (removeBtn?.dataset.removeId) {
      event.preventDefault();
      event.stopPropagation();
      toggleComparePerson(removeBtn.dataset.removeId);
      return;
    }
    const inspectBtn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-inspect-id]');
    if (inspectBtn?.dataset.inspectId) {
      event.preventDefault();
      event.stopPropagation();
      void selectAndReveal({ kind: 'person', id: inspectBtn.dataset.inspectId });
    }
  });
  dom.stripToggle.addEventListener('click', () => {
    state.stripOpen = !state.stripOpen;
    localStorage.setItem(STORAGE.strip, state.stripOpen ? '1' : '0');
    syncStripToggle();
    // 事件条高度算在 hdrH() 里，rebuildLayout 按它分配行距；不重建就沿用旧行距。
    rebuildLayout();
    syncTimelineUrl();
    draw();
  });
  dom.chips.addEventListener('click', (event) => {
    const chip = (event.target as HTMLElement).closest<HTMLElement>('.chip');
    if (!chip?.dataset.filter || chip.hasAttribute('disabled')) return;
    state.chip = chip.dataset.filter as ChipId;
    syncChipControls();
    draw();
    syncTimelineUrl();
  });
  let searchWidth = 0;
  let searchHeight = 0;
  dom.search.addEventListener('focus', () => {
    searchWidth = window.innerWidth;
    searchHeight = window.innerHeight;
    if (state.comparePickMode) renderSearchResults(dom.search.value);
  });
  const chooseSearchResult = (selection: Selection) => {
    if (window.innerWidth === searchWidth && window.innerHeight < searchHeight) {
      searchReveal = { selection, width: searchWidth, height: searchHeight };
    }
    dom.searchResults.hidden = true;
    dom.search.value = '';
    dom.search.blur();
    void selectAndReveal(selection);
  };
  const cancelSearchReveal = () => {
    searchReveal = null;
  };
  for (const type of ['pointerdown', 'wheel', 'keydown']) {
    document.addEventListener(type, cancelSearchReveal, { capture: true, passive: true, signal });
  }
  dom.search.addEventListener('input', () => renderSearchResults(dom.search.value));
  dom.search.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'ArrowDown' && !dom.searchResults.hidden) {
      const first = dom.searchResults.querySelector<HTMLElement>('button');
      if (first) {
        event.preventDefault();
        first.focus();
      }
      return;
    }
    if (event.key === 'Escape' && (!dom.searchResults.hidden || state.comparePickMode)) {
      event.stopPropagation();
      dom.searchResults.hidden = true;
      if (state.comparePickMode) setComparePickMode(false);
      return;
    }
    if (event.key !== 'Enter') return;
    const multi = runMultiCompareSearch(dom.search.value);
    if (multi) {
      dom.searchResults.hidden = true;
      dom.search.value = '';
      dom.search.blur();
      void compareMultiplePeople(multi.ids);
      return;
    }
    const hits = runSearch(dom.search.value);
    if (state.comparePickMode) {
      const anchorId = activeFocusPersonId();
      const personHit = hits.find((hit) => hit.kind === 'person' && hit.id !== anchorId);
      if (personHit) {
        dom.searchResults.hidden = true;
        dom.search.value = '';
        dom.search.blur();
        toggleComparePerson(personHit.id);
      } else {
        flashHint(`没有找到可对比的人物「${dom.search.value.trim()}」`);
      }
      return;
    }
    if (hits.length > 0) {
      chooseSearchResult({ kind: hits[0].kind, id: hits[0].id });
    } else {
      flashHint(`没有找到「${dom.search.value.trim()}」`);
    }
  });
  dom.searchResults.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    dom.searchResults.hidden = true;
    if (state.comparePickMode) setComparePickMode(false);
    dom.search.focus();
  });
  dom.searchResults.addEventListener('click', (event) => {
    const multiBtn = (event.target as HTMLElement).closest<HTMLElement>('[data-action="compare-multi"]');
    if (multiBtn?.dataset.ids) {
      event.preventDefault();
      event.stopPropagation();
      const ids = multiBtn.dataset.ids.split(',').filter(Boolean);
      dom.searchResults.hidden = true;
      dom.search.value = '';
      dom.search.blur();
      void compareMultiplePeople(ids);
      return;
    }
    const compareBtn = (event.target as HTMLElement).closest<HTMLElement>('[data-action="toggle-compare"]');
    if (compareBtn?.dataset.id) {
      event.preventDefault();
      event.stopPropagation();
      dom.searchResults.hidden = true;
      dom.search.value = '';
      dom.search.blur();
      toggleComparePerson(compareBtn.dataset.id);
      return;
    }
    const hit = (event.target as HTMLElement).closest<HTMLElement>('[data-action="select"]');
    if (hit?.dataset.kind && hit.dataset.id) {
      chooseSearchResult({ kind: hit.dataset.kind as 'person' | 'event', id: hit.dataset.id });
      return;
    }
    const legacyHit = (event.target as HTMLElement).closest<HTMLElement>('.search-hit');
    if (legacyHit?.dataset.kind && legacyHit.dataset.id) {
      chooseSearchResult({ kind: legacyHit.dataset.kind as 'person' | 'event', id: legacyHit.dataset.id });
    }
  });
  document.addEventListener(
    'pointerdown',
    (event) => {
      const target = event.target as HTMLElement;
      if (!dom.exportMenu.hidden && !target.closest('#export-menu') && !target.closest('#btn-export')) {
        dom.exportMenu.hidden = true;
      }
      if (!target.closest('.search') && !target.closest('.search-results')) {
        dom.searchResults.hidden = true;
        if (
          state.comparePickMode &&
          !target.closest('#btn-add-compare') &&
          !target.closest('[data-action="start-compare"]')
        ) {
          setComparePickMode(false);
        }
      }
    },
    { signal },
  );
  keyboardEvents(signal);
  canvasPointer(signal);
  ribbonPointer();
  wireWorkspace(
    runExport,
    () => {
      clearFilters();
      buildLanePanel();
      draw();
      syncTimelineUrl();
      announce('已重置筛选');
      flashHint('已重置筛选');
    },
    signal,
  );
  window.addEventListener('resize', () => resize(), { signal });
  // 应用自己写地址用 history API，不会触发 hashchange；这里只处理外部改动。
  let restoredHashUrl: string | null = null;
  window.addEventListener(
    'hashchange',
    () => {
      if (
        location.pathname !== '/' &&
        !location.pathname.endsWith('/index.html') &&
        location.pathname !== '/legacy.html'
      )
        return;
      if (restoredHashUrl === location.href) {
        restoredHashUrl = null;
        return;
      }
      void applyRoute(parseHash(location.hash, state.library.catalog));
    },
    { signal },
  );
  window.addEventListener(
    'popstate',
    () => {
      if (location.pathname.startsWith('/people/') || location.pathname.startsWith('/events/')) return;
      if (
        location.pathname !== '/timeline' &&
        location.pathname !== '/' &&
        !location.pathname.endsWith('/index.html') &&
        location.pathname !== '/legacy.html'
      )
        return;
      if (location.pathname === '/timeline') {
        restoredHashUrl = null;
        void applyTimelineState(parseTimelineState(location.search));
      } else {
        // 从正式年代地址后退到 /#专题时只有 popstate；同路径还会随后触发 hashchange。
        restoredHashUrl = location.href;
        void applyRoute(parseHash(location.hash, state.library.catalog));
      }
    },
    { signal },
  );
  window.addEventListener(
    'lantai:timeline',
    () => {
      const storedUrl = sessionStorage.getItem('lantai-return-url');
      if (
        storedUrl &&
        history.state?.lantaiRestore?.url === storedUrl &&
        new URL(storedUrl).pathname === location.pathname
      ) {
        history.replaceState(history.state, '', storedUrl);
        sessionStorage.removeItem('lantai-return-url');
      }
      const restore = location.pathname === '/timeline' ? parseTimelineState(location.search) : null;
      void applyTimelineState(restore).then(() => {
        if (signal.aborted) return;
        const source = history.state?.lantaiSource as { scrollY?: number } | undefined;
        if (source?.scrollY !== undefined) window.scrollTo({ top: source.scrollY, behavior: 'instant' });
      });
    },
    { signal },
  );
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      if (!signal.aborted) resize();
    });
    resizeObserver.observe(dom.stage);
  }
}

// ---------- 复位 ----------

function setTimelineLayers(layers = DEFAULT_TIMELINE_LAYERS): void {
  state.groups = { ...layers };
  document.querySelectorAll<HTMLInputElement>('[data-group]').forEach((input) => {
    input.checked = layers[input.dataset.group as keyof typeof layers];
  });
}

function clearFilters(): void {
  setTimelineLayers();
  state.chip = 'all';
  syncChipControls();
  state.hiddenLanes.clear();
  localStorage.setItem(STORAGE.lanes, '[]');
}

function resetView(): void {
  clearFilters();
  const located = state.dynastyId && state.library.dynasties.find((item) => item.id === state.dynastyId);
  const period = located && !topicForDynasty(state.library, located.id) ? located : null;
  if (!period) {
    state.dynastyId = null;
    if (state.line !== 'people') setLine('people', false);
  }
  state.viewId = state.topic?.views[0]?.id ?? null;
  state.domain = period ? [period.from, period.to] : defaultDomain();
  state.scrollY = 0;
  hideCardSilent();
  buildLanePanel();
  rebuildLayout();
  syncHash('replace');
  syncTimelineUrl();
  draw();
  flashHint(period ? `已复位到${period.name}的年代范围` : '已复位到本专题全览');
}

// ---------- 导出 ----------

async function runExport(format: 'png' | 'svg'): Promise<void> {
  const width = W;
  const height = H + RIBBON_H;
  const render = (c: CanvasRenderingContext2D, w: number, h: number): void => {
    renderScene(c, w, h - RIBBON_H);
    renderRibbon(c, 0, h - RIBBON_H, w, RIBBON_H);
  };
  try {
    await exportView({
      render,
      width,
      height,
      paper: skinPalette().paper,
      basename: exportBasename([
        '历史时间轴',
        lineLabel(),
        `${fmtYear(Math.round(state.domain[0]))}—${fmtYear(Math.round(state.domain[1]))}`,
      ]),
      format,
    });
    flashHint(`${format.toUpperCase()} 已导出`);
  } catch (error) {
    flashHint('导出失败，浏览状态未改变');
    console.error(error);
  }
}

// ---------- 循环与尺寸 ----------

function loop(): void {
  if (!dom.canvas.isConnected) return;
  const dpr = currentDpr();
  if (dpr !== lastDpr) {
    lastDpr = dpr;
    resize();
  }
  frameId = requestAnimationFrame(loop);
}

function resizeChart(): void {
  const width = dom.stage.clientWidth;
  const height = dom.stage.clientHeight;
  const dpr = currentDpr();
  setViewportSize(width, height);
  dom.canvas.width = Math.round(width * dpr);
  dom.canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function resize(): void {
  // 顶栏高度决定 stage 的高度，必须先写变量再量尺寸。
  document.documentElement.style.setProperty('--topbar-h', `${dom.topbar.offsetHeight}px`);
  const dpr = currentDpr();
  resizeChart();
  const ribbon = dom.ribbon.parentElement as HTMLElement;
  dom.ribbon.width = Math.round(ribbon.clientWidth * dpr);
  dom.ribbon.height = Math.round(ribbon.clientHeight * dpr);
  rctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ensureDomain();
  syncCardModal();
  rebuildLayout();
  if (searchReveal && (window.innerWidth !== searchReveal.width || window.innerHeight >= searchReveal.height)) {
    const { selection, width } = searchReveal;
    searchReveal = null;
    if (
      window.innerWidth === width &&
      selection === state.selected &&
      (selection.kind === 'person' || state.line !== 'people')
    ) {
      scrollTo(selection.kind, selection.id);
      syncTimelineUrl();
    }
  }
  draw();
}

setHooks({
  navigateDynasty,
  setLine,
  setTopic,
  selectAndReveal,
  rebuildLayout,
  resizeChart,
  syncTimelineUrl,
  syncFocusPill,
  syncSearchCompareUi,
  toggleFocusMode,
  toggleComparePerson,
  setComparePickMode,
  compareMultiplePeople,
  syncChrome: syncWorkspaceChrome,
});
