import { openSiteUrl } from './context';

let nextFocus: { url: string; key: string } | undefined;

export function wirePeopleDirectoryFilters(root: HTMLElement, signal: AbortSignal): void {
  const panel = root.querySelector<HTMLElement>('.lt-people-filters');
  const pending = nextFocus;
  nextFocus = undefined;
  if (!panel) return;
  const roles = panel.querySelector<HTMLDetailsElement>('.lt-pf-more')!;
  const trigger = roles.querySelector<HTMLElement>('summary')!;
  const input = roles.querySelector<HTMLInputElement>('[data-facet-find]')!;
  const select = panel.querySelector<HTMLSelectElement>('[data-facet-period]')!;
  const choices = [...roles.querySelectorAll<HTMLElement>('[data-facet-label]')];
  const empty = roles.querySelector<HTMLElement>('[data-facet-empty]')!;

  if (pending?.url === location.href && !root.contains(document.activeElement)) {
    const focus =
      pending.key === 'roles'
        ? trigger
        : pending.key === 'period'
          ? select
          : (panel.querySelector<HTMLElement>(`[data-facet-key="${CSS.escape(pending.key)}"]`) ?? trigger);
    focus.focus({ preventScroll: true });
  }
  function search() {
    const q = input.value.trim();
    for (const item of choices) item.hidden = !item.dataset.facetLabel!.includes(q);
    empty.hidden = choices.some((item) => !item.hidden);
  }
  function close() {
    roles.open = false;
    input.value = '';
    search();
  }
  input.addEventListener('input', search, { signal });
  roles.addEventListener(
    'focusout',
    (event) => {
      if (roles.open && event.relatedTarget instanceof Node && !roles.contains(event.relatedTarget)) close();
    },
    { signal },
  );
  panel.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape' && roles.open) {
        event.preventDefault();
        close();
        trigger.focus({ preventScroll: true });
      }
    },
    { signal },
  );
  document.addEventListener(
    'click',
    (event) => {
      if (roles.open && event.target instanceof Node && !roles.contains(event.target)) close();
    },
    { signal },
  );
  panel.addEventListener(
    'click',
    (event) => {
      if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
        return;
      const link =
        event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[data-facet-key]') : null;
      if (!link) return;
      const fromMore = roles.contains(link);
      if (link.href !== location.href) nextFocus = { url: link.href, key: fromMore ? 'roles' : link.dataset.facetKey! };
      if (fromMore) {
        close();
        trigger.focus({ preventScroll: true });
      }
      // Navigate here, before the document-level router, so the focus target is already recorded.
      event.preventDefault();
      openSiteUrl(link.href);
    },
    { signal },
  );
  select.addEventListener(
    'change',
    () => {
      nextFocus = { url: new URL(select.value, location.href).href, key: 'period' };
      openSiteUrl(select.value);
    },
    { signal },
  );
}
