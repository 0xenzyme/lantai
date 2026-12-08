import { openSiteUrl } from './context';
import { wireDirectoryFrame } from './directory-frame-controls';
import { wirePeopleDirectoryFilters } from './people-directory-filter-controls';
import { wireCollectionRelations } from './collection-relation-controls';
import { wirePersonRoster } from './person-roster';
import { wirePersonRelationFinder } from './person-relation-finder';
import { loadSiteLibrary } from './data';
import { wireDirectoryPersonPickers } from './directory-person-picker';
import { searchScore } from './discovery-state';
import { graphEdgeEndpoints } from './person-relation-graph';
import { lifeDates } from './components';
import { wireStudyAndShareControls } from './study-controls';
import { MAX_COMPARE_PEOPLE, parseTimeQuery } from './synchronicity';
import type { SearchRecord } from '../types';

let collectionTabFocusRequest: string | undefined;

export function consumeCollectionTabFocusRequest(): string | undefined {
  const requested = collectionTabFocusRequest;
  collectionTabFocusRequest = undefined;
  return requested;
}

export function wirePageControls(root: HTMLElement, people: SearchRecord[]): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  wirePeopleDirectoryFilters(root, signal);
  wireDirectoryFrame(root, signal);
  root.addEventListener(
    'keydown',
    (event) => {
      if (!(event instanceof KeyboardEvent)) return;
      const tabs = (event.target as HTMLElement).closest<HTMLElement>('[data-collection-tabs]');
      if (!tabs) return;
      const links = [...tabs.querySelectorAll<HTMLAnchorElement>('a[data-collection-tab]')];
      const current = links.indexOf(document.activeElement as HTMLAnchorElement);
      if (current < 0 || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? links.length - 1
            : (current + (event.key === 'ArrowLeft' ? -1 : 1) + links.length) % links.length;
      collectionTabFocusRequest = links[next]?.dataset.collectionTab;
      links[next]?.focus();
      links[next]?.click();
    },
    { signal },
  );
  root.addEventListener(
    'click',
    (event) => {
      const target = event.target as HTMLElement;
      const collectionTab = target.closest<HTMLAnchorElement>('[data-collection-tab]');
      if (
        collectionTab &&
        collectionTab.getAttribute('aria-selected') !== 'true' &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.shiftKey &&
        !event.altKey
      ) {
        collectionTabFocusRequest = collectionTab.dataset.collectionTab;
      }
    },
    { signal },
  );
  const narrow = window.matchMedia('(max-width: 767px)').matches;
  const pageKey = location.pathname + location.search;
  const saved = history.state?.lantaiDisclosures;
  root.querySelectorAll<HTMLDetailsElement>('details[data-disclosure]').forEach((details) => {
    const name = details.dataset.disclosure!;
    const stored = saved?.pageKey === pageKey ? saved[name] : undefined;
    details.open = typeof stored === 'boolean' ? stored : details.hasAttribute('open') && !narrow;
    let lastOpen = details.open;
    details.addEventListener(
      'toggle',
      () => {
        if (details.open === lastOpen) return;
        lastOpen = details.open;
        const state = history.state ?? {};
        const previous = state.lantaiDisclosures?.pageKey === pageKey ? state.lantaiDisclosures : {};
        history.replaceState(
          { ...state, lantaiDisclosures: { ...previous, pageKey, [name]: details.open } },
          '',
          location.href,
        );
      },
      { signal },
    );
  });
  wireCollectionRelations(root, signal);
  wirePersonRoster(root, signal);
  wirePersonRelationFinder(root, signal);
  wirePersonGraphInteractions(root, signal);
  wireSynchronicityControls(root, signal);
  wireStudyAndShareControls(root, signal);
  wireEventAnchorSpy(root, signal);
  wireDirectoryPersonPickers(root, people, signal);
  return () => controller.abort();
}

/** 事件页锚点导航：aria-current 跟随滚动位置，不再静态钉在首项。 */
function wireEventAnchorSpy(root: HTMLElement, signal: AbortSignal): void {
  const anchors = Array.from(root.querySelectorAll<HTMLAnchorElement>('a.lt-event-anchor'));
  if (anchors.length === 0) return;
  const pairs = anchors
    .map((anchor) => ({ anchor, target: document.getElementById(decodeURIComponent(anchor.hash.slice(1))) }))
    .filter((pair): pair is { anchor: HTMLAnchorElement; target: HTMLElement } => pair.target !== null);
  if (pairs.length === 0) return;
  const mobileLabel = root.querySelector<HTMLElement>('.lt-event-mobile-nav summary strong');
  let frame = 0;
  const update = (): void => {
    frame = 0;
    let current: (typeof pairs)[number] | null = null;
    for (const pair of pairs) {
      if (pair.target.getBoundingClientRect().top <= 120) current = pair;
    }
    const last = pairs[pairs.length - 1];
    const reachedEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    const active = reachedEnd ? last : (current ?? pairs[0]);
    pairs.forEach((pair) => {
      if (pair.target === active.target) pair.anchor.setAttribute('aria-current', 'location');
      else pair.anchor.removeAttribute('aria-current');
    });
    if (mobileLabel) mobileLabel.textContent = active.anchor.textContent;
  };
  const onScroll = (): void => {
    if (frame) return;
    frame = requestAnimationFrame(update);
  };
  window.addEventListener('scroll', onScroll, { passive: true, signal });
  window.addEventListener('resize', onScroll, { signal });
  signal.addEventListener('abort', () => cancelAnimationFrame(frame), { once: true });
  update();
}

function wirePersonGraphInteractions(root: HTMLElement, signal: AbortSignal): void {
  let activeNode: SVGGElement | null = null;
  let activeSvg: SVGSVGElement | null = null;
  let activePointer: number | null = null;
  let dragging = false;
  let startPointer = { x: 0, y: 0 };
  let startCenter = { x: 0, y: 0 };
  let relatedEdges: Array<{
    line: SVGLineElement;
    source: SVGCircleElement;
    target: SVGCircleElement;
    offset: number;
  }> = [];

  root.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0 || !event.isPrimary) return;
      const nodeEl = (event.target as HTMLElement).closest<SVGGElement>('.lt-local-graph-node');
      if (!nodeEl) return;
      const svg = nodeEl.closest<SVGSVGElement>('svg.lt-local-graph-svg');
      if (!svg || svg.hasAttribute('data-relation-viewport')) return;

      const circle = nodeEl.querySelector('circle.lt-graph-node-circle');
      if (!circle) return;

      activeNode = nodeEl;
      activeSvg = svg;
      const nodeId = nodeEl.dataset.nodeId;
      activePointer = event.pointerId;
      dragging = false;

      const cx = parseFloat(circle.getAttribute('cx') || '0');
      const cy = parseFloat(circle.getAttribute('cy') || '0');
      startCenter = { x: cx, y: cy };
      startPointer = { x: event.clientX, y: event.clientY };

      relatedEdges = [];
      svg.querySelectorAll<SVGGElement>('.lt-local-graph-edge').forEach((edge) => {
        const line = edge.querySelector('line');
        if (!line) return;
        if (edge.dataset.source !== nodeId && edge.dataset.target !== nodeId) return;
        const circleFor = (id: string) =>
          svg.querySelector<SVGCircleElement>(`[data-node-id="${CSS.escape(id)}"] .lt-graph-node-circle`)!;
        relatedEdges.push({
          line,
          source: circleFor(edge.dataset.source!),
          target: circleFor(edge.dataset.target!),
          offset: Number(edge.dataset.edgeOffset ?? 0),
        });
      });
    },
    { signal },
  );

  root.addEventListener(
    'pointermove',
    (event) => {
      if (!activeNode || !activeSvg || event.pointerId !== activePointer) return;
      const deltaX = event.clientX - startPointer.x;
      const deltaY = event.clientY - startPointer.y;
      if (!dragging) {
        if (Math.hypot(deltaX, deltaY) < 5) return;
        dragging = true;
        activeNode.setPointerCapture(event.pointerId);
        activeNode.classList.add('is-dragging');
      }
      const transform = activeSvg.getScreenCTM();
      if (!transform) return;
      const { x: dx, y: dy } = new DOMPoint(deltaX, deltaY, 0, 0).matrixTransform(transform.inverse());
      const bounds = activeSvg.viewBox.baseVal;
      const radius = activeNode.querySelector<SVGCircleElement>('circle.lt-graph-node-circle')!.r.baseVal.value;
      const newX = Math.max(bounds.x + radius, Math.min(bounds.x + bounds.width - radius, startCenter.x + dx));
      const newY = Math.max(bounds.y + radius, Math.min(bounds.y + bounds.height - radius - 18, startCenter.y + dy));

      activeNode.querySelectorAll('circle').forEach((c) => {
        c.setAttribute('cx', newX.toFixed(1));
        c.setAttribute('cy', newY.toFixed(1));
      });
      const initialText = activeNode.querySelector('text.lt-graph-node-initial');
      if (initialText) {
        initialText.setAttribute('x', newX.toFixed(1));
        const isCenter = activeNode.classList.contains('is-center');
        initialText.setAttribute('y', (newY + (isCenter ? 6 : 5)).toFixed(1));
      }
      const nameText = activeNode.querySelector('text.lt-graph-node-name');
      if (nameText) {
        nameText.setAttribute('x', newX.toFixed(1));
        nameText.setAttribute('y', (newY + radius + 14).toFixed(1));
      }

      relatedEdges.forEach(({ line, source, target, offset }) => {
        const geometry = (circle: SVGCircleElement) => ({
          x: circle.cx.baseVal.value,
          y: circle.cy.baseVal.value,
          radius: circle.r.baseVal.value,
        });
        const [x1, y1, x2, y2] = graphEdgeEndpoints(geometry(source), geometry(target), offset);
        line.setAttribute('x1', x1.toFixed(1));
        line.setAttribute('y1', y1.toFixed(1));
        line.setAttribute('x2', x2.toFixed(1));
        line.setAttribute('y2', y2.toFixed(1));
      });
    },
    { signal },
  );

  const endDrag = (event: PointerEvent) => {
    if (activeNode && event.pointerId === activePointer) {
      activeNode.classList.remove('is-dragging');
      activeNode = null;
      activePointer = null;
      activeSvg = null;
      relatedEdges = [];
    }
  };

  root.addEventListener('pointerup', endDrag, { signal });
  root.addEventListener('pointercancel', endDrag, { signal });
  root.addEventListener(
    'lostpointercapture',
    (event) => {
      if (event.target === activeNode) endDrag(event);
    },
    { signal },
  );
}

function readCurrentCompareIds(root: HTMLElement): string[] {
  const selected = root.querySelector<HTMLElement>('[data-compare-picker]')?.dataset.compareCurrent;
  return selected ? selected.split(',') : [];
}

function filterCompareCandidates(
  query: string,
  people: readonly SearchRecord[],
  excludeIds: Set<string>,
): SearchRecord[] {
  const needle = query.trim();
  if (!needle) return [];
  const unique = new Map<string, SearchRecord>();
  for (const person of people) {
    if (person.kind === 'event' || excludeIds.has(person.id) || unique.has(person.id)) continue;
    unique.set(person.id, person);
  }
  return [...unique.values()]
    .map((person) => ({
      person,
      score: searchScore(
        needle,
        [person.name, person.display, ...(person.aliases ?? [])],
        [
          person.id,
          person.id.replaceAll('-', ''),
          person.id.replaceAll('-', ' '),
          person.title ?? '',
          ...(person.tags ?? []),
        ],
      ),
    }))
    .filter((entry) => entry.score >= 0)
    .sort(
      (left, right) =>
        left.score - right.score ||
        (left.person.display || left.person.name).localeCompare(right.person.display || right.person.name, 'zh-CN') ||
        left.person.id.localeCompare(right.person.id),
    )
    .slice(0, 8)
    .map((entry) => entry.person);
}

function compareUrlWith(ids: readonly string[]): string {
  const unique: string[] = [];
  for (const id of ids) {
    if (!id || unique.includes(id)) continue;
    unique.push(id);
    if (unique.length >= MAX_COMPARE_PEOPLE) break;
  }
  return unique.length > 0 ? `/compare?people=${unique.map((id) => encodeURIComponent(id)).join(',')}` : '/compare';
}

let compareFocusDestination = '';

function updateComparePeople(ids: readonly string[]): void {
  const url = compareUrlWith(ids);
  compareFocusDestination = url;
  openSiteUrl(url);
}

function wireSynchronicityControls(root: HTMLElement, signal: AbortSignal): void {
  if (compareFocusDestination === location.pathname + location.search) {
    const focusTarget =
      root.querySelector<HTMLElement>('[data-compare-input]:not(:disabled)') ??
      root.querySelector<HTMLElement>('[data-study-save-compare]');
    focusTarget?.focus({ preventScroll: true });
  }
  compareFocusDestination = '';

  root.addEventListener(
    'submit',
    async (event) => {
      const form = (event.target as HTMLElement).closest<HTMLFormElement>('[data-year-jump-form]');
      if (!form) return;
      event.preventDefault();
      const input = form.querySelector<HTMLInputElement>('input[name="q"]');
      const status = form.querySelector<HTMLElement>('[data-year-jump-status]');
      const raw = input?.value.trim() ?? '';
      if (!raw) {
        if (status) status.textContent = '请输入公元年份（如 755、前221）或年号（如 贞观十七年）。';
        return;
      }
      if (status) status.textContent = '正在解析年份或年号…';
      try {
        const library = await loadSiteLibrary(['reignTitles']);
        if (signal.aborted) return;
        const matches = parseTimeQuery(raw, library.reignTitles ?? []);
        if (matches.length === 1) {
          openSiteUrl(`/year/${matches[0].year}`);
          return;
        }
        if (matches.length > 1) {
          openSiteUrl(`/search?q=${encodeURIComponent(raw)}`);
          return;
        }
        if (status) {
          const looksZero = /^(公元前|前|-|公元)?\s*0\s*年?$/.test(raw);
          status.textContent = looksZero
            ? '历史上不存在公元 0 年；请输入非零整数年份（如 755、前221）或已知年号。'
            : `未能将「${raw}」识别为有效年份或已知年号，可尝试 755、前221、贞观十七年。`;
        }
      } catch {
        if (!signal.aborted && status) status.textContent = '年号词表暂时无法加载，请重试。';
      }
    },
    { signal },
  );

  root.addEventListener(
    'input',
    async (event) => {
      const input = (event.target as HTMLElement).closest<HTMLInputElement>('[data-compare-input]');
      if (!input) return;
      const picker = input.closest<HTMLElement>('[data-compare-picker]');
      const suggestions = picker?.querySelector<HTMLElement>('[data-compare-suggestions]');
      const status = picker?.querySelector<HTMLElement>('[data-compare-status]');
      if (!picker || !suggestions) return;

      const query = input.value.trim();
      if (status) status.textContent = '';
      if (!query) {
        suggestions.replaceChildren();
        return;
      }

      try {
        const library = await loadSiteLibrary(['people']);
        if (signal.aborted || input.value.trim() !== query) return;
        const exclude = new Set(readCurrentCompareIds(root));
        const candidates = filterCompareCandidates(query, library.people, exclude);
        if (candidates.length === 0) {
          const empty = document.createElement('li');
          empty.className = 'lt-compare-suggestion-empty';
          empty.textContent = `未找到匹配「${query}」的未选人物`;
          suggestions.replaceChildren(empty);
          return;
        }
        const items = candidates.map((person) => {
          const li = document.createElement('li');
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'lt-compare-suggestion-btn';
          btn.dataset.compareAdd = person.id;

          const title = document.createElement('span');
          title.className = 'lt-compare-suggestion-name';
          title.textContent = person.display || person.name;

          const meta = document.createElement('span');
          meta.className = 'lt-compare-suggestion-meta';
          const dates = lifeDates({
            birth: person.birth,
            birthAccuracy: person.birthAccuracy ?? 'unknown',
            death: person.death,
            deathAccuracy: person.deathAccuracy ?? 'unknown',
          });
          meta.textContent = person.title ? `${dates} · ${person.title}` : dates;

          btn.append(title, meta);
          li.append(btn);
          return li;
        });
        suggestions.replaceChildren(...items);
      } catch {
        if (!signal.aborted && status) status.textContent = '人物索引暂时无法加载，请重试。';
      }
    },
    { signal },
  );

  root.addEventListener(
    'keydown',
    (event) => {
      const input = (event.target as HTMLElement).closest<HTMLInputElement>('[data-compare-input]');
      if (input && event.key === 'ArrowDown') {
        const first = input.closest('[data-compare-picker]')?.querySelector<HTMLButtonElement>('[data-compare-add]');
        if (first) {
          event.preventDefault();
          first.focus();
        }
        return;
      }
      const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-compare-add]');
      if (!btn) return;
      const picker = btn.closest('[data-compare-picker]');
      const buttons = [...(picker?.querySelectorAll<HTMLButtonElement>('[data-compare-add]') ?? [])];
      const index = buttons.indexOf(btn);
      if (event.key === 'ArrowDown' && index < buttons.length - 1) {
        event.preventDefault();
        buttons[index + 1].focus();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (index > 0) buttons[index - 1].focus();
        else picker?.querySelector<HTMLInputElement>('[data-compare-input]')?.focus();
      } else if (event.key === 'Escape') {
        picker?.querySelector<HTMLInputElement>('[data-compare-input]')?.focus();
      }
    },
    { signal },
  );

  root.addEventListener(
    'submit',
    async (event) => {
      const picker = (event.target as HTMLElement).closest<HTMLFormElement>('[data-compare-picker]');
      if (!picker) return;
      event.preventDefault();
      const input = picker.querySelector<HTMLInputElement>('[data-compare-input]');
      const status = picker.querySelector<HTMLElement>('[data-compare-status]');
      const query = input?.value.trim() ?? '';
      if (!query) {
        if (status) status.textContent = '请先输入人物姓名或字号进行筛选。';
        return;
      }
      try {
        const library = await loadSiteLibrary(['people']);
        if (signal.aborted || input?.value.trim() !== query) return;
        const exclude = new Set(readCurrentCompareIds(root));
        const candidates = filterCompareCandidates(query, library.people, exclude);
        if (candidates.length > 0) {
          updateComparePeople([...exclude, candidates[0].id]);
        } else if (status) {
          status.textContent = `未找到匹配「${query}」的未选人物。`;
        }
      } catch {
        if (!signal.aborted && status) status.textContent = '人物索引暂时无法加载，请重试。';
      }
    },
    { signal },
  );

  root.addEventListener(
    'click',
    async (event) => {
      const target = event.target as HTMLElement;

      const addBtn = target.closest<HTMLButtonElement>('[data-compare-add]');
      if (addBtn?.dataset.compareAdd) {
        event.preventDefault();
        const nextIds = [...readCurrentCompareIds(root), addBtn.dataset.compareAdd];
        updateComparePeople(nextIds);
        return;
      }

      const removeBtn = target.closest<HTMLButtonElement>('[data-compare-remove]');
      if (removeBtn?.dataset.compareRemove) {
        event.preventDefault();
        const removeId = removeBtn.dataset.compareRemove;
        const nextIds = readCurrentCompareIds(root).filter((id) => id !== removeId);
        updateComparePeople(nextIds);
        return;
      }

      const copyBtn = target.closest<HTMLButtonElement>('[data-compare-copy]');
      if (copyBtn) {
        event.preventDefault();
        const status = root.querySelector<HTMLElement>('[data-compare-copy-status]');
        try {
          if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable');
          await navigator.clipboard.writeText(location.href);
          if (!signal.aborted && status) status.textContent = '已复制对比链接';
        } catch {
          if (!signal.aborted && status) status.textContent = '请从地址栏复制当前对比链接';
        }
      }
    },
    { signal },
  );
}
