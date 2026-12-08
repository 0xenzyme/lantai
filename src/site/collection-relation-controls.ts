import { openSiteUrl } from './context';
import { matchPersonName } from './person-name-match';

type ViewMode = 'graph' | 'list';

interface ReadingPosition {
  mode: ViewMode;
  url: string;
  scrollY: number;
  graphLeft: number;
  graphTop: number;
  edge?: string;
}

export function wireCollectionRelations(root: HTMLElement, signal: AbortSignal): void {
  const panel = root.querySelector<HTMLElement>('[data-collection-relations]');
  if (!panel) return;
  const input = panel.querySelector<HTMLInputElement>('#collection-person-query')!;
  const clear = panel.querySelector<HTMLButtonElement>('[data-collection-search-clear]')!;
  const status = panel.querySelector<HTMLElement>('[data-collection-match-message]')!;
  const graph = panel.querySelector<HTMLElement>('.lt-relation-graph')!;
  const graphContainer = panel.querySelector<HTMLElement>('.lt-relation-graph-container')!;
  const modes = [...panel.querySelectorAll<HTMLButtonElement>('[data-collection-view-mode]')];
  const memberButtons = [...panel.querySelectorAll<HTMLButtonElement>('[data-collection-member-filter]')];
  const edges = [...graph.querySelectorAll<SVGGElement>('[data-collection-edge]')];
  const notes = [...panel.querySelectorAll<HTMLElement>('[data-collection-edge-note]')];
  const choices = [
    ...panel.querySelectorAll<HTMLButtonElement>('.lt-relation-members [data-collection-member-filter]'),
  ];
  const people = choices
    .filter((item) => item.dataset.collectionMemberFilter)
    .map((button) => ({
      button,
      display: button.dataset.personDisplay!,
      name: button.dataset.personName!,
      aliases: JSON.parse(button.dataset.personAliases!) as string[],
    }));
  const saved = history.state?.lantaiCollectionSearch;
  let origin: ReadingPosition | undefined;
  let beforeFocus: ReadingPosition | undefined;
  let hits: HTMLButtonElement[] = [];
  let inspected: string | undefined;

  function inspect(id?: string) {
    inspected = id;
    for (const edge of edges) edge.setAttribute('aria-pressed', String(edge.dataset.collectionEdge === id));
    for (const note of notes) note.hidden = note.dataset.collectionEdgeNote !== id;
  }

  function applyMode(mode: ViewMode) {
    graphContainer.hidden = mode === 'list';
    for (const button of modes) button.setAttribute('aria-pressed', String(button.dataset.collectionViewMode === mode));
    for (const button of memberButtons) {
      const url = new URL(button.dataset.collectionUrl!, location.href);
      url.searchParams.set('relation', mode);
      button.dataset.collectionUrl = url.pathname + url.search + url.hash;
    }
    if (mode === 'graph') centerSelectedNode();
  }

  function selectMode(mode: ViewMode) {
    applyMode(mode);
    const url = new URL(location.href);
    url.searchParams.set('relation', mode);
    const state = history.state;
    history.replaceState(
      {
        ...state,
        ...(state?.lantaiCollection && { lantaiCollection: { ...state.lantaiCollection, relationMode: mode } }),
        ...(state?.lantaiCollectionSearch?.url === location.href && {
          lantaiCollectionSearch: { ...state.lantaiCollectionSearch, url: url.href },
        }),
      },
      '',
      url.href,
    );
  }

  function position(): ReadingPosition {
    return {
      mode: graphContainer.hidden ? 'list' : 'graph',
      url: location.href,
      scrollY: window.scrollY,
      graphLeft: graph.scrollLeft,
      graphTop: graph.scrollTop,
      edge: inspected,
    };
  }

  function restore(position: ReadingPosition) {
    inspect(position.edge);
    graph.scrollLeft = position.graphLeft;
    graph.scrollTop = position.graphTop;
    input.focus({ preventScroll: true });
    window.scrollTo({ top: position.scrollY, behavior: 'instant' });
  }

  function filter() {
    const query = input.value.trim();
    const matches: { button: HTMLButtonElement; rank: number }[] = [];
    for (const person of people) {
      const match = matchPersonName(query, person);
      person.button.hidden = !match;
      const hint = person.button.querySelector<HTMLElement>('[data-match-label]')!;
      hint.textContent = match?.label ?? '';
      hint.hidden = !match?.label;
      if (match) matches.push({ button: person.button, rank: match.rank });
    }
    hits = matches.sort((a, b) => a.rank - b.rank).map((item) => item.button);
    for (const button of query ? hits : people.map((person) => person.button)) choices[0].parentElement!.append(button);
    choices[0].hidden = !!query;
    clear.hidden = !input.value;
    status.hidden = !query || hits.length > 0;
    status.textContent = status.hidden ? '' : '本系列没有匹配的人物。';
  }

  function reset() {
    input.value = '';
    filter();
    const previous = origin;
    origin = undefined;
    beforeFocus = undefined;
    if (!previous) return;
    if (new URL(location.href).searchParams.get('member') !== new URL(previous.url).searchParams.get('member')) {
      openSiteUrl(previous.url, 'replace');
      history.replaceState(
        {
          ...history.state,
          lantaiCollectionSearch: undefined,
          lantaiRestore: { url: previous.url, scrollY: previous.scrollY },
          lantaiCollectionSearchReturn: previous,
        },
        '',
      );
    } else {
      applyMode(previous.mode);
      history.replaceState(
        {
          ...history.state,
          lantaiCollectionSearch: undefined,
          ...(history.state?.lantaiCollection && {
            lantaiCollection: { ...history.state.lantaiCollection, relationMode: previous.mode },
          }),
        },
        '',
        previous.url,
      );
      restore(previous);
    }
  }

  function select(button: HTMLButtonElement) {
    const target = button.dataset.collectionUrl!;
    if (!input.value.trim() || !origin) {
      openSiteUrl(target);
      return;
    }
    // 搜索临时选中仍使用既有 member URL；改选结果不叠加历史记录。
    const query = input.value;
    const url = new URL(target, location.href).href;
    if (url !== location.href) openSiteUrl(url, 'replace');
    else centerSelectedNode();
    history.replaceState({ ...history.state, lantaiCollectionSearch: { url, query, origin } }, '');
  }

  function centerSelectedNode() {
    const selected = graph.querySelector('.lt-relation-node.is-selected');
    if (!selected || !graph.clientWidth) return;
    const node = selected.getBoundingClientRect();
    const frame = graph.getBoundingClientRect();
    graph.scrollLeft += node.left + node.width / 2 - frame.left - graph.clientWidth / 2;
    graph.scrollTop += node.top + node.height / 2 - frame.top - graph.clientHeight / 2;
  }

  function activate(target: Element): boolean {
    const button = target.closest<HTMLButtonElement>('[data-collection-member-filter]');
    if (button) {
      select(button);
      return true;
    }
    const edge = target.closest<SVGGElement>('[data-collection-edge]');
    if (edge) {
      inspect(edge.dataset.collectionEdge);
      notes.find((note) => !note.hidden)?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      return true;
    }
    const node = target.closest<SVGGElement>('.lt-relation-node');
    const member = node && choices.find((choice) => choice.dataset.collectionMemberFilter === node.dataset.memberId);
    if (member) {
      select(member);
      return true;
    }
    return false;
  }

  panel.addEventListener(
    'click',
    (event) => {
      if (!(event.target instanceof Element)) return;
      const mode = event.target.closest<HTMLButtonElement>('[data-collection-view-mode]')?.dataset.collectionViewMode;
      if (mode === 'graph' || mode === 'list') selectMode(mode);
      else activate(event.target);
    },
    { signal },
  );
  panel.addEventListener(
    'keydown',
    (event) => {
      if (event.isComposing || !['Enter', ' '].includes(event.key)) return;
      if (event.target instanceof SVGElement && activate(event.target)) event.preventDefault();
    },
    { signal },
  );
  input.addEventListener(
    'focus',
    () => {
      if (!origin) beforeFocus = position();
    },
    { signal },
  );
  input.addEventListener(
    'input',
    () => {
      if (!input.value) {
        reset();
        return;
      }
      origin ??= beforeFocus ?? position();
      filter();
    },
    { signal },
  );
  input.addEventListener(
    'keydown',
    (event) => {
      if (event.isComposing) return;
      if (event.key === 'Escape' && input.value) {
        event.preventDefault();
        reset();
      }
      if (event.key === 'Enter' && input.value.trim() && hits[0]) {
        event.preventDefault();
        select(hits[0]);
      }
      if (event.key === 'ArrowDown' && input.value.trim() && hits[0]) {
        event.preventDefault();
        hits[0].focus();
      }
    },
    { signal },
  );
  clear.addEventListener('click', reset, { signal });
  if (saved?.url === location.href) {
    input.value = saved.query;
    origin = saved.origin;
    filter();
  }
  centerSelectedNode();
  const returning = history.state?.lantaiCollectionSearchReturn;
  if (returning?.url === location.href) {
    restore(returning);
    history.replaceState({ ...history.state, lantaiCollectionSearchReturn: undefined }, '');
  }
}
