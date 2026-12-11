import { escapeHtml } from './escape';
import { RELATION_TYPE_NAMES } from './person-relation-graph';
import type { mountRelationNetwork } from './person-relation-network';
import { matchPersonName } from './person-name-match';

type Mode = 'graph' | 'list';
interface ReadingPosition {
  mode: Mode;
  filter: string;
  scrollY: number;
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
  const center = svg.querySelector<SVGGElement>('.is-center')!;
  const nodes = [...svg.querySelectorAll<SVGGElement>('[data-node-id]')];
  const edges = [...svg.querySelectorAll<SVGGElement>('[data-edge-type]')];
  const rows = [...list.querySelectorAll<HTMLLIElement>('li[data-relation-person]')];
  const modes = [...panel.querySelectorAll<HTMLButtonElement>('[data-person-relation-mode]')];
  const filters = [...graph.querySelectorAll<HTMLButtonElement>('[data-graph-filter]')];
  const filterGroup = graph.querySelector<HTMLElement>('.lt-graph-filters');
  const filterHome = graph.querySelector<HTMLElement>('.lt-local-graph-header')!;
  const sparse = panel.hasAttribute('data-relation-sparse');
  const people = new Map<string, Candidate>();
  for (const row of rows) {
    const { relationPerson: id, personName: name, personDisplay: display, personAliases: aliases } = row.dataset;
    const prior = people.get(id!);
    if (prior) prior.rows.push(row);
    else people.set(id!, { id: id!, name: name!, display: display!, aliases: JSON.parse(aliases!), rows: [row] });
  }

  // 初始视图由页面标记决定：几条关系直接给列表，关系多才先看图。
  let mode: Mode = graph.hidden ? 'list' : 'graph';
  let filter = 'all';
  let selected: Candidate | undefined;
  let origin: ReadingPosition | undefined;
  let beforeFocus: ReadingPosition | undefined;
  let active = -1;
  let network: ReturnType<typeof mountRelationNetwork> | undefined;
  let loading: Promise<void> | undefined;
  let failure: HTMLParagraphElement | undefined;
  let composing = false;
  const pageKey = location.pathname;

  // 交互层和全站关系索引都等图临近视口再取：不看图的读者不必下载它。
  function ensureNetwork(): Promise<void> {
    loading ??= import('./person-relation-network')
      .then(({ mountRelationNetwork }) => {
        if (signal.aborted) return;
        failure?.remove();
        failure = undefined;
        network = mountRelationNetwork(panel!, svg, chooseFromGraph, signal);
        renderView();
        // 图还没挂上就选了人：等聚焦图画出来，再把键盘焦点从切换按钮挪过去。
        if (mode === 'graph' && finder.contains(document.activeElement))
          panel!
            .querySelector<SVGElement>('[data-explorer-person][aria-current="true"]')
            ?.focus({ preventScroll: true });
      })
      .catch((error) => {
        loading = undefined;
        if (signal.aborted) return;
        console.warn('[人物关系图]', error);
        failure ??= document.createElement('p');
        failure.className = 'lt-network-loading';
        failure.setAttribute('role', 'status');
        failure.textContent = '人物关系图未能载入。';
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.textContent = '重试';
        retry.addEventListener('click', () => void ensureNetwork(), { once: true });
        failure.append(retry);
        if (!failure.isConnected) svg.closest('.lt-local-graph-svg-box')!.after(failure);
      });
    return loading;
  }

  function save() {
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
    const rowIndex =
      mode === 'list'
        ? rows.findIndex((row) => {
            const top = row.getBoundingClientRect().top;
            return !row.hidden && top >= barBottom && top < window.innerHeight;
          })
        : -1;
    return {
      mode,
      filter,
      scrollY: window.scrollY,
      ...(rowIndex >= 0 && { rowIndex, rowTop: rows[rowIndex].getBoundingClientRect().top }),
    };
  }

  function matchesType(row: HTMLLIElement) {
    return filter === 'all' || row.dataset.relationType === filter;
  }

  function renderView() {
    const id = selected?.id;
    const matching = selected?.rows.filter(matchesType) ?? [];
    const noMatch = !!selected && !matching.length;
    panel!.classList.toggle('lt-relation-no-match', noMatch);
    // 几条关系在列表里一眼看完，不放查找框；切到图，或已有选中的人要清除时才需要它。
    panel!.toggleAttribute('data-relation-sparse', sparse && mode !== 'graph' && !selected);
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
    // 分类筛选在总览里只留对应类型的直接关系；横向连线由交互层按同一规则收起。
    for (const node of nodes) {
      node.classList.toggle(
        'is-hidden',
        node !== center && filter !== 'all' && !node.dataset.nodeTypes!.split(' ').includes(filter),
      );
    }
    for (const edge of edges) edge.classList.toggle('is-hidden', filter !== 'all' && edge.dataset.edgeType !== filter);
    clear.hidden = !input.value;
    switchView.hidden = !selected || noMatch;
    switchView.textContent = mode === 'graph' ? '在列表中查看' : '在图中查看';
    status.textContent = selected
      ? noMatch
        ? `${selected.display}没有「${RELATION_TYPE_NAMES[filter] ?? filter}」关系。选「全部」查看其余关系。`
        : `${selected.display} · ${matching.length} 条关系`
      : '';
    network?.update(id, mode, filter);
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
      panel!.querySelector<HTMLElement>('#person-relations')!.scrollIntoView({ block: 'start', behavior: 'instant' });
    } else {
      const row = selected.rows.find(matchesType);
      if (!row) return;
      const stickyTop = parseFloat(getComputedStyle(finder).top);
      window.scrollBy({
        top: row.getBoundingClientRect().top - stickyTop - finder.offsetHeight - 8,
        behavior: 'instant',
      });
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
        : panel!.querySelector<SVGElement>('[data-explorer-person][aria-current="true"]');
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
      const row = reading.rowIndex !== undefined ? rows[reading.rowIndex] : undefined;
      if (resume) {
        const control = modes.find((b) => b.dataset.personRelationMode === mode)!;
        (row?.querySelector<HTMLElement>('a') ?? control).focus({ preventScroll: true });
      }
      if (row && reading.rowTop !== undefined)
        window.scrollBy({ top: row.getBoundingClientRect().top - reading.rowTop, behavior: 'instant' });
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
    if (mode === 'graph') void ensureNetwork();
  }

  signal.addEventListener('abort', () => network?.destroy(), { once: true });

  // 图露出前 120px 就挂交互层，等它进入视口时连线多半已经补好；图收起时不会触发，切到图再取。
  if (typeof IntersectionObserver === 'function') {
    const approaching = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        approaching.disconnect();
        void ensureNetwork();
      },
      { rootMargin: '120px 0px' },
    );
    approaching.observe(graph);
    signal.addEventListener('abort', () => approaching.disconnect(), { once: true });
  } else void ensureNetwork();

  panel.addEventListener(
    'click',
    (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('button');
      if (!button) {
        // 交互层还没挂上就点了人物：先挂上，再原地看这个人的关系，不跳去他的列传。
        const node = (event.target as Element).closest<SVGGElement>('.lt-local-graph-node:not(.is-center)');
        if (node && !network) {
          event.preventDefault();
          const id = node.dataset.nodeId!;
          void ensureNetwork().then(() => chooseFromGraph(id));
        }
        return;
      }
      if (button === clear) clearSearch(true);
      else if (button === switchView) changeMode(mode === 'graph' ? 'list' : 'graph');
      else if (button.dataset.relationOption) {
        if (mode === 'graph') void ensureNetwork();
        choose(button.dataset.relationOption);
      } else if (button.dataset.personRelationMode) changeMode(button.dataset.personRelationMode as Mode);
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
