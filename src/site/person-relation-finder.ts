import { escapeHtml } from './escape';
import { RELATION_TYPE_NAMES } from './person-relation-graph';
import type { mountRelationDialog } from './person-relation-dialog';
import { matchPersonName } from './person-name-match';

type Mode = 'graph' | 'list';
interface ReadingPosition {
  mode: Mode;
  filter: string;
  scrollY: number;
  dialogTop?: number;
  rowIndex?: number;
  rowTop?: number;
}

interface Candidate {
  id: string;
  display: string;
  name: string;
  aliases: string[];
  rows: HTMLLIElement[];
}

// 只改变取景范围，不重排节点；读者拖动过的布局也能原样返回。
function locatedViewBox(center: SVGGElement, target: SVGGElement, full: DOMRect): string {
  const bounds = [center, target].map((node) => {
    const circle = node.querySelector<SVGCircleElement>('.lt-graph-node-circle')!;
    const x = circle.cx.baseVal.value;
    const y = circle.cy.baseVal.value;
    const r = circle.r.baseVal.value;
    const labelWidth = node.querySelector('.lt-graph-node-name')!.textContent!.length * 10;
    const half = Math.max(r, labelWidth);
    const above = node.classList.contains('label-above');
    return { left: x - half, right: x + half, top: y - r - (above ? 24 : 0), bottom: y + r + (above ? 0 : 20) };
  });
  const x = Math.min(...bounds.map((b) => b.left));
  const y = Math.min(...bounds.map((b) => b.top));
  const w = Math.max(...bounds.map((b) => b.right)) - x;
  const h = Math.max(...bounds.map((b) => b.bottom)) - y;
  const width = Math.min(full.width, Math.max(full.width * 0.7, w + 44));
  const height = Math.min(full.height, Math.max(full.height * 0.62, h + 40));
  const left = Math.max(full.left, Math.min(x - (width - w) / 2, full.right - width));
  const top = Math.max(full.top, Math.min(y - (height - h) / 2, full.bottom - height));
  return `${left} ${top} ${width} ${height}`;
}

export function wirePersonRelationFinder(root: HTMLElement, signal: AbortSignal): void {
  const panel = root.querySelector<HTMLElement>('.lt-person-relations-panel');
  if (!panel) return;
  const finder = panel.querySelector<HTMLElement>('[data-relation-finder]')!;
  const input = finder.querySelector('input')!;
  const options = finder.querySelector<HTMLElement>('[role="listbox"]')!;
  const clear = finder.querySelector<HTMLButtonElement>('[data-relation-clear]')!;
  const switchView = finder.querySelector<HTMLButtonElement>('[data-relation-switch]')!;
  const status = finder.querySelector<HTMLElement>('[data-relation-status]')!;
  const graph = panel.querySelector<HTMLElement>('.lt-person-relation-graph-container')!;
  const list = panel.querySelector<HTMLElement>('.lt-person-relation-list-container')!;
  const svg = graph.querySelector<SVGSVGElement>('.lt-local-graph-svg')!;
  const graphWrapper = graph.querySelector<HTMLElement>('.lt-local-relation-graph-wrapper')!;
  const originalBox = svg.getAttribute('viewBox')!;
  const fullFrame = DOMRect.fromRect(svg.viewBox.baseVal);
  const nodes = [...svg.querySelectorAll<SVGGElement>('[data-node-id]')];
  const center = svg.querySelector<SVGGElement>('.is-center')!;
  const edges = [...svg.querySelectorAll<SVGGElement>('[data-edge-type]')];
  const rows = [...list.querySelectorAll<HTMLLIElement>('li[data-relation-person]')];
  const modes = [...panel.querySelectorAll<HTMLButtonElement>('[data-person-relation-mode]')];
  const filters = [...graph.querySelectorAll<HTMLButtonElement>('[data-graph-filter]')];
  const filterGroup = graph.querySelector<HTMLElement>('.lt-graph-filters');
  const filterHome = graph.querySelector<HTMLElement>('.lt-local-graph-header')!;
  const expand = graph.querySelector<HTMLButtonElement>('[data-graph-action="expand-modal"]')!;
  const people = new Map<string, Candidate>();
  for (const row of rows) {
    const { relationPerson: id, personName: name, personDisplay: display, personAliases: aliases } = row.dataset;
    const prior = people.get(id!);
    if (prior) prior.rows.push(row);
    else people.set(id!, { id: id!, name: name!, display: display!, aliases: JSON.parse(aliases!), rows: [row] });
  }

  let mode: Mode = 'graph';
  let filter = 'all';
  let selected: Candidate | undefined;
  let raised: { node: SVGGElement; next: ChildNode | null } | undefined;
  let origin: ReadingPosition | undefined;
  let beforeFocus: ReadingPosition | undefined;
  let active = -1;
  let dialog: HTMLDialogElement | undefined;
  let exploration: ReturnType<typeof mountRelationDialog> | undefined;
  let networkNotice: HTMLParagraphElement | undefined;
  let entry: { mode: Mode; filter: string; query: string; selected?: Candidate; origin?: ReadingPosition } | undefined;
  let outsideScroll = 0;
  let composing = false;
  const pageKey = location.pathname;
  function save() {
    // 大图的临时取景不改写列传的阅读记录。
    if (entry) return;
    history.replaceState(
      {
        ...history.state,
        lantaiRelationFinder: { pageKey, mode, filter, query: input.value, selectedId: selected?.id, origin },
      },
      '',
    );
  }

  function position(): ReadingPosition {
    const barBottom = finder.getBoundingClientRect().bottom;
    const bottom = dialog?.getBoundingClientRect().bottom ?? window.innerHeight;
    const rowIndex =
      mode === 'list'
        ? rows.findIndex((row) => {
            const top = row.getBoundingClientRect().top;
            return !row.hidden && top >= barBottom && top < bottom;
          })
        : -1;
    return {
      mode,
      filter,
      scrollY: dialog ? outsideScroll : window.scrollY,
      dialogTop: dialog?.scrollTop,
      ...(rowIndex >= 0 && { rowIndex, rowTop: rows[rowIndex].getBoundingClientRect().top }),
    };
  }

  function scrollBy(delta: number) {
    (dialog ?? window).scrollBy({ top: delta, behavior: 'instant' });
  }

  function matchesType(row: HTMLLIElement) {
    return filter === 'all' || row.dataset.relationType === filter;
  }

  function renderView() {
    const id = selected?.id;
    const matching = selected?.rows.filter(matchesType) ?? [];
    const noMatch = !!selected && !matching.length;
    panel!.classList.toggle('lt-relation-no-match', noMatch);
    if (filterGroup) {
      if (mode === 'list' && filterGroup.parentElement !== list) list.prepend(filterGroup);
      else if (mode === 'graph' && filterGroup.parentElement !== filterHome) filterHome.append(filterGroup);
    }
    graph.hidden = mode === 'list';
    list.hidden = mode === 'graph' && (!selected || noMatch);
    for (const button of modes) button.setAttribute('aria-pressed', String(button.dataset.personRelationMode === mode));
    for (const button of filters) {
      const type = button.dataset.graphFilter!;
      const on = type === filter;
      const entries = selected?.rows ?? rows;
      button.querySelector('.lt-pill-count')!.textContent = String(
        type === 'all' ? entries.length : entries.filter((r) => r.dataset.relationType === type).length,
      );
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', String(on));
    }
    const focusedRows = mode === 'graph' || (!!selected && filter !== 'all');
    for (const row of rows) {
      const on = row.dataset.relationPerson === id && matchesType(row);
      row.classList.toggle('is-located', on);
      row.hidden = !matchesType(row) || (focusedRows && !on);
      if (on) row.setAttribute('aria-current', 'true');
      else row.removeAttribute('aria-current');
    }
    let target: SVGGElement | undefined;
    for (const node of nodes) {
      const on = !noMatch && node.dataset.nodeId === id;
      node.classList.toggle('is-located', on);
      node.classList.toggle(
        'is-hidden',
        node !== center && filter !== 'all' && !node.dataset.nodeTypes!.split(' ').includes(filter),
      );
      if (on) {
        target = node;
        node.setAttribute('aria-current', 'true');
      } else node.removeAttribute('aria-current');
    }
    for (const edge of edges) {
      const visible = filter === 'all' || edge.dataset.edgeType === filter;
      edge.classList.toggle(
        'is-located',
        visible && !!id && (edge.dataset.source === id || edge.dataset.target === id),
      );
      edge.classList.toggle('is-hidden', !visible);
    }
    if (raised && raised.node !== target) {
      raised.node.parentNode!.insertBefore(raised.node, raised.next);
      raised.node.classList.remove('label-above');
      raised = undefined;
    }
    if (target) {
      // SVG 后绘制的节点在上层；清空时放回原顺序，键盘遍历也随之恢复。
      if (!raised) {
        raised = { node: target, next: target.nextSibling };
        target.parentNode!.appendChild(target);
      }
      const cy = (node: SVGGElement) => node.querySelector<SVGCircleElement>('.lt-graph-node-circle')!.cy.baseVal.value;
      target.classList.toggle('label-above', cy(target) < cy(center));
    }
    svg.classList.toggle('has-location', !!target);
    if (!exploration) svg.setAttribute('viewBox', target ? locatedViewBox(center, target, fullFrame) : originalBox);
    clear.hidden = !input.value;
    switchView.hidden = !selected || noMatch;
    switchView.textContent = mode === 'graph' ? '在列表中查看' : '在图中查看';
    status.textContent = selected
      ? noMatch
        ? `${selected.display}没有「${RELATION_TYPE_NAMES[filter] ?? filter}」关系。选「全部」查看其余关系。`
        : `${selected.display} · ${matching.length} 条关系`
      : '';
    exploration?.update(id, mode, filter);
  }

  function dismissOptions() {
    // Android WebView 移除已聚焦的选项会同步触发 focusout。
    if (options.hidden) return;
    options.hidden = true;
    active = -1;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    options.replaceChildren();
  }

  function suggest() {
    dismissOptions();
    const matches = [...people.values()]
      .flatMap((person) => {
        const match = matchPersonName(input.value, person);
        return match ? [{ person, ...match }] : [];
      })
      .sort((a, b) => a.rank - b.rank);
    status.textContent = matches.length ? `${matches.length} 位匹配人物` : '没有匹配的关联人物。试试其他姓名或别名。';
    if (!matches.length) return;
    options.innerHTML = matches
      .map(
        ({ person, label }, i) =>
          `<button type="button" role="option" tabindex="-1" aria-selected="false" id="relation-option-${i}" data-relation-option="${escapeHtml(person.id)}"><strong>${escapeHtml(person.display)}</strong>${label ? `<small>${escapeHtml(label)}</small>` : ''}</button>`,
      )
      .join('');
    options.hidden = false;
    options.scrollTop = 0;
    input.setAttribute('aria-expanded', 'true');
  }

  function revealSelection() {
    if (!selected) return;
    if (mode === 'graph') {
      const anchor = panel!.querySelector<HTMLElement>('#person-relations')!;
      if (dialog) dialog.scrollTo({ top: 0, behavior: 'instant' });
      else anchor.scrollIntoView({ block: 'start', behavior: 'instant' });
    } else {
      const row = selected.rows.find(matchesType);
      if (!row) return;
      const stickyTop = dialog
        ? dialog.getBoundingClientRect().top + dialog.clientTop
        : parseFloat(getComputedStyle(finder).top);
      scrollBy(row.getBoundingClientRect().top - stickyTop - finder.offsetHeight - 8);
    }
  }

  function choose(id: string) {
    selected = people.get(id)!;
    if (!selected.rows.some(matchesType)) filter = 'all';
    dismissOptions();
    renderView();
    // 收起软键盘，下一次确认由读者决定是否进入列传。
    const link =
      mode === 'list'
        ? selected.rows.find(matchesType)?.querySelector<HTMLElement>('a')
        : (panel!.querySelector<SVGElement>('[data-explorer-person][aria-current="true"]') ??
          svg.querySelector<SVGAElement>('.is-located a'));
    (link ?? switchView).focus({ preventScroll: true });
    revealSelection();
    save();
  }

  function chooseFromGraph(id: string) {
    origin ??= position();
    input.value = people.get(id)!.display;
    choose(id);
  }

  function clearSearch(resume: boolean) {
    const reading = origin;
    input.value = '';
    selected = undefined;
    origin = undefined;
    beforeFocus = undefined;
    dismissOptions();
    if (reading) ({ mode, filter } = reading);
    renderView();
    if (reading) {
      if (dialog && reading.dialogTop === undefined) closeLarge(false);
      const sameSurface = Boolean(dialog) === (reading.dialogTop !== undefined);
      const row = sameSurface && reading.rowIndex !== undefined ? rows[reading.rowIndex] : undefined;
      if (resume) {
        const control = modes.find((b) => b.dataset.personRelationMode === mode)!;
        (row?.querySelector<HTMLElement>('a') ?? control).focus({ preventScroll: true });
      }
      if (row && reading.rowTop !== undefined) scrollBy(row.getBoundingClientRect().top - reading.rowTop);
      else if (dialog) dialog.scrollTo({ top: reading.dialogTop, behavior: 'instant' });
      else window.scrollTo({ top: reading.scrollY, behavior: 'instant' });
    }
    save();
  }

  function search() {
    if (!input.value.trim()) {
      clearSearch(false);
      return;
    }
    origin ??= beforeFocus ?? position();
    beforeFocus = undefined;
    if (selected) {
      selected = undefined;
      renderView();
    }
    clear.hidden = false;
    suggest();
    save();
  }

  function changeMode(next: Mode) {
    mode = next;
    dismissOptions();
    renderView();
    revealSelection();
    save();
  }

  // 让大图使用原面板：查找、关系类型和拖动后的节点位置不会分裂成两份状态。
  let placeholder: HTMLDivElement | undefined;
  function finishClose(restoreEntry = true) {
    if (!dialog || !placeholder) return;
    exploration?.destroy();
    exploration = undefined;
    networkNotice?.remove();
    networkNotice = undefined;
    graphWrapper.hidden = false;
    placeholder.replaceWith(panel!);
    dialog = undefined;
    placeholder = undefined;
    expand.hidden = false;
    if (entry) {
      if (restoreEntry) {
        ({ mode, filter, selected, origin } = entry);
        input.value = entry.query;
      }
      entry = undefined;
      beforeFocus = undefined;
      dismissOptions();
      renderView();
    }
    const returnTo = mode === 'graph' ? expand : modes.find((b) => b.dataset.personRelationMode === 'list')!;
    returnTo.focus({ preventScroll: true });
    window.scrollTo({ top: outsideScroll, behavior: 'instant' });
  }
  function closeLarge(restoreEntry = true) {
    dialog?.close();
    finishClose(restoreEntry);
  }

  async function enableExploration(opened: HTMLDialogElement) {
    const notice = (networkNotice ??= document.createElement('p'));
    notice.setAttribute('role', 'status');
    notice.textContent = '正在载入人物关系网…';
    graphWrapper.before(notice);
    graphWrapper.hidden = true;
    try {
      const { mountRelationDialog } = await import('./person-relation-dialog');
      if (signal.aborted || dialog !== opened) return;
      svg.setAttribute('viewBox', originalBox);
      exploration = mountRelationDialog(panel!, svg, chooseFromGraph);
      renderView();
      notice.remove();
      networkNotice = undefined;
    } catch (error) {
      if (signal.aborted || dialog !== opened) return;
      console.warn('[人物关系大图]', error);
      notice.textContent = '未能载入人物关系网。';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'lt-btn-expand-graph';
      retry.textContent = '重新载入';
      retry.addEventListener('click', () => void enableExploration(opened), { once: true });
      notice.append(retry);
    }
  }
  function openLarge() {
    outsideScroll = window.scrollY;
    placeholder = document.createElement('div');
    placeholder.style.height = panel!.offsetHeight + 'px';
    panel!.before(placeholder);
    dialog = document.createElement('dialog');
    dialog.className = 'lt-person-graph-dialog';
    dialog.setAttribute('aria-label', '人物关系大图');
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'lt-btn-expand-graph lt-graph-dialog-close';
    close.textContent = '关闭大图';
    close.addEventListener('click', () => closeLarge(), { once: true });
    expand.hidden = true;
    placeholder.append(dialog);
    dialog.append(close, panel!);
    const opened = dialog;
    dialog.addEventListener(
      'close',
      () => {
        if (dialog === opened) finishClose();
      },
      { once: true, signal },
    );
    dialog.showModal();
    close.focus({ preventScroll: true });
    entry = { mode, filter, query: input.value, selected, origin };
    mode = 'graph';
    filter = 'all';
    input.value = '';
    selected = undefined;
    origin = undefined;
    beforeFocus = undefined;
    dismissOptions();
    renderView();
    dialog.classList.add('lt-explore-dialog');
    void enableExploration(dialog);
  }
  signal.addEventListener('abort', () => exploration?.destroy(), { once: true });

  panel.addEventListener(
    'click',
    (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('button');
      if (!button) return;
      if (button === clear) clearSearch(true);
      else if (button === switchView) changeMode(mode === 'graph' ? 'list' : 'graph');
      else if (button === expand) openLarge();
      else if (button.dataset.relationOption) choose(button.dataset.relationOption);
      else if (button.dataset.personRelationMode) changeMode(button.dataset.personRelationMode as Mode);
      else if (button.dataset.graphFilter) {
        filter = button.dataset.graphFilter;
        dismissOptions();
        renderView();
        save();
      }
    },
    { signal },
  );
  input.addEventListener(
    'pointerdown',
    () => {
      if (!origin) beforeFocus = position();
    },
    { signal },
  );
  input.addEventListener(
    'blur',
    () => {
      beforeFocus = undefined;
    },
    { signal },
  );
  input.addEventListener(
    'focus',
    () => {
      if (input.value.trim() && !selected && !composing) suggest();
    },
    { signal },
  );
  finder.addEventListener(
    'focusout',
    (event) => {
      if (!finder.contains(event.relatedTarget as Node | null)) dismissOptions();
    },
    { signal },
  );
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (!finder.contains(event.target as Node)) dismissOptions();
    },
    { signal },
  );
  input.addEventListener(
    'compositionstart',
    () => {
      composing = true;
    },
    { signal },
  );
  input.addEventListener(
    'compositionend',
    () => {
      composing = false;
      search();
    },
    { signal },
  );
  input.addEventListener(
    'input',
    () => {
      if (!composing) search();
    },
    { signal },
  );
  panel.addEventListener(
    'keydown',
    (event) => {
      if (composing || event.isComposing || event.keyCode === 229) return;
      if (event.key === 'Escape' && input.value) {
        event.preventDefault();
        event.stopPropagation();
        clearSearch(true);
        return;
      }
      if (event.target !== input || !input.value.trim()) return;
      if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && options.hidden) suggest();
      const choices = [...options.querySelectorAll<HTMLButtonElement>('[role="option"]')];
      if (!choices.length) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        active =
          event.key === 'ArrowDown'
            ? Math.min(active + 1, choices.length - 1)
            : active < 0
              ? choices.length - 1
              : Math.max(active - 1, 0);
        choices.forEach((item, i) => item.setAttribute('aria-selected', String(i === active)));
        input.setAttribute('aria-activedescendant', choices[active].id);
        const rect = choices[active].getBoundingClientRect();
        const box = options.getBoundingClientRect();
        if (rect.bottom > box.bottom) options.scrollTop += rect.bottom - box.bottom;
        else if (rect.top < box.top) options.scrollTop += rect.top - box.top;
      } else if (event.key === 'Enter') {
        event.preventDefault();
        choose(choices[Math.max(0, active)].dataset.relationOption!);
      }
    },
    { signal },
  );

  const saved = history.state?.lantaiRelationFinder;
  if (saved?.pageKey === pageKey) {
    mode = saved.mode;
    filter = saved.filter;
    input.value = saved.query;
    origin = saved.origin;
    selected = people.get(saved.selectedId);
    renderView();
  }
}
