import { openSiteUrl } from './context';

let nextControl: { path: string; key: string } | undefined;

export function wireDirectoryFrame(root: HTMLElement, signal: AbortSignal): void {
  const page = root.querySelector<HTMLElement>('.lt-index-page');
  const pending = nextControl;
  nextControl = undefined;
  if (!page) return;
  if (pending?.path === location.pathname && !root.contains(document.activeElement)) {
    const control = page.querySelector<HTMLElement>(`[data-index-focus="${CSS.escape(pending.key)}"]`);
    const summary = control?.closest('details:not([open])')?.querySelector<HTMLElement>('summary');
    (summary ?? control)?.focus({ preventScroll: true });
  }

  page.addEventListener(
    'click',
    (event) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link = (event.target as Element).closest<HTMLAnchorElement>('a[data-index-focus]');
      if (link && link.href !== location.href) nextControl = { path: location.pathname, key: link.dataset.indexFocus! };
    },
    { signal },
  );
  page.addEventListener(
    'change',
    (event) => {
      const select = event.target;
      if (!(select instanceof HTMLSelectElement) || !select.dataset.indexFocus) return;
      nextControl = { path: location.pathname, key: select.dataset.indexFocus };
      if (select.hasAttribute('data-index-select')) openSiteUrl(select.value);
    },
    { signal },
  );
}
