import { isTimelinePage, readBrowserLocation } from '../react/location';
import { dispatchSiteRoute, dispatchTimelineRoute } from '../react/navigation-events';

export interface DetailSource {
  url: string;
  scrollY: number;
}

function isEntityPath(path: string): boolean {
  return /^\/(people|events)\/[^/]+$/.test(path);
}

export function collectionDetailPath(path: string): boolean {
  return /^\/collections\/[^/]+$/.test(path);
}

interface CollectionEntry extends DetailSource {
  collectionId: string;
}

function collectionDepth(): number {
  const depth = history.state?.lantaiCollectionDepth;
  return Number.isSafeInteger(depth) && depth >= 0 ? depth : 0;
}

export function openSiteUrl(url: string, mode: 'push' | 'replace' = 'push'): void {
  const target = new URL(url, location.href);
  if (target.pathname === '/timeline' || target.pathname === '/timeline.html' || target.pathname === '/legacy.html') {
    navigateToTimeline(target.href);
    return;
  }
  const same =
    `${target.pathname}${target.search}${target.hash}` === `${location.pathname}${location.search}${location.hash}`;
  if (same && mode === 'push') return;
  if (target.pathname === location.pathname && !collectionDetailPath(target.pathname)) mode = 'replace';
  const source = { url: location.href, scrollY: window.scrollY } satisfies DetailSource;
  const sameCollection = collectionDetailPath(target.pathname) && target.pathname === location.pathname;
  const collectionEntry = sameCollection
    ? ((history.state?.lantaiCollectionEntry ?? history.state?.lantaiSource) as CollectionEntry | undefined)
    : ({ ...source, collectionId: decodeURIComponent(target.pathname.split('/')[2] ?? '') } satisfies CollectionEntry);
  if (collectionDetailPath(location.pathname) && !history.state?.lantaiCollectionEntry && history.state?.lantaiSource) {
    history.replaceState({ ...history.state, lantaiCollectionEntry: history.state.lantaiSource }, '', location.href);
  }
  history.replaceState({ ...(history.state ?? {}), lantaiSource: source }, '', location.href);
  history[mode === 'push' ? 'pushState' : 'replaceState'](
    target.pathname === location.pathname && !collectionDetailPath(target.pathname)
      ? { ...(history.state ?? {}), lantaiSource: history.state?.lantaiSource ?? source }
      : {
          ...(target.pathname === location.pathname ? (history.state ?? {}) : {}),
          lantaiRestore: target.pathname === location.pathname ? source : source,
          lantaiSource: source,
          ...(sameCollection ? { lantaiCollectionEntry: collectionEntry } : {}),
          lantaiCollectionDepth: sameCollection ? collectionDepth() + 1 : 0,
        },
    '',
    target.href,
  );
  dispatchSiteRoute();
}

export function wireSiteLinks(root: ParentNode = document): () => void {
  const click = (event: Event) => {
    if (
      !(event instanceof MouseEvent) ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const link = (event.target as HTMLElement).closest<HTMLAnchorElement>(
      'a[data-site-link], a[data-timeline-link], a[href^="/collections/"], a[data-era-id], a[href^="/people?"], a[href^="/events?"], a[href="/places"], a[href^="/places/"], a[href^="/places?"], a[href="/concepts"], a[href^="/concepts/"], a[href^="/concepts?"], a[href="/paths"], a[href^="/paths/"], a[href^="/paths?"], a[href="/year"], a[href^="/year/"], a[href="/compare"], a[href^="/compare?"], a[href="/study"]',
    );
    if (!link) return;
    if (link.getAttribute('aria-disabled') === 'true') {
      event.preventDefault();
      return;
    }
    const url = new URL(link.href);
    if (url.origin !== location.origin) return;
    event.preventDefault();
    if (link.hasAttribute('data-timeline-link')) navigateToTimeline(link.href);
    else openSiteUrl(link.href);
  };
  const change = (event: Event) => {
    const select = (event.target as HTMLElement).closest<HTMLSelectElement>('select[data-directory-param]');
    if (!select) return;
    const query = new URLSearchParams(location.search);
    query.set(select.dataset.directoryParam!, select.value);
    query.delete('page');
    openSiteUrl(`${location.pathname}?${query.toString()}`);
  };
  root.addEventListener('click', click);
  root.addEventListener('change', change);
  return () => {
    root.removeEventListener('click', click);
    root.removeEventListener('change', change);
  };
}

export function openEntity(kind: 'person' | 'event', id: string): void {
  const currentSource = { url: location.href, scrollY: window.scrollY } satisfies DetailSource;
  history.replaceState({ ...(history.state ?? {}), lantaiSource: currentSource }, '', location.href);
  const timelineSource = isTimelinePage(readBrowserLocation());
  if (!timelineSource && isEntityPath(location.pathname)) {
    const source = { url: location.href, scrollY: window.scrollY } satisfies DetailSource;
    history.replaceState({ ...(history.state ?? {}), lantaiSource: source }, '', location.href);
    history.pushState(
      { lantaiDetail: true, lantaiPreviousDetail: source },
      '',
      `/${kind === 'person' ? 'people' : 'events'}/${encodeURIComponent(id)}`,
    );
    dispatchSiteRoute();
    return;
  }
  const state = {
    ...(history.state ?? {}),
    lantaiSource: { url: location.href, scrollY: window.scrollY } satisfies DetailSource,
  };
  if (timelineSource) sessionStorage.setItem('lantai-return-url', state.lantaiSource.url);
  else sessionStorage.removeItem('lantai-return-url');
  const sourceUrl = `${location.pathname}${location.search}${location.hash}`;
  history.replaceState(state, '', sourceUrl);
  history.pushState(
    { lantaiDetail: true },
    '',
    `/${kind === 'person' ? 'people' : 'events'}/${encodeURIComponent(id)}`,
  );
  history.replaceState({ ...(history.state ?? {}), lantaiSource: state.lantaiSource }, '', location.href);
  dispatchSiteRoute();
}

export function wireEntityLinks(root: ParentNode = document): () => void {
  const click = (event: Event) => {
    if (!(event instanceof MouseEvent)) return;
    const target = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[data-entity-kind][data-entity-id]');
    if (
      !target ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const kind = target.dataset.entityKind;
    const id = target.dataset.entityId;
    if ((kind !== 'person' && kind !== 'event') || !id) return;
    event.preventDefault();
    openEntity(kind, id);
  };
  root.addEventListener('click', click);
  return () => root.removeEventListener('click', click);
}

export function returnToSource(fallbackUrl: string): void {
  if (history.state?.lantaiPreviousDetail) {
    history.back();
    return;
  }
  const source = (history.state?.lantaiSource ?? null) as DetailSource | null;
  if (collectionDetailPath(location.pathname)) {
    const entry = (history.state?.lantaiCollectionEntry ?? null) as CollectionEntry | null;
    const collectionId = decodeURIComponent(location.pathname.split('/')[2] ?? '');
    const depth = collectionDepth();
    if (entry?.url) {
      if (depth > 0) {
        window.addEventListener('popstate', () => setTimeout(() => returnToSource(fallbackUrl), 0), { once: true });
        history.go(-depth);
        return;
      }
      if (entry.collectionId === collectionId || collectionDetailPath(new URL(entry.url).pathname)) {
        openSiteUrl(fallbackUrl, 'replace');
      } else {
        history.back();
      }
      return;
    }
  }
  const storedUrl = sessionStorage.getItem('lantai-return-url');
  const sourcePath = source?.url ? new URL(source.url).pathname : '';
  if (source?.url && !isEntityPath(sourcePath) && sourcePath !== '/timeline') {
    history.back();
    return;
  }
  if (source?.url || (!source?.url && storedUrl)) {
    const sourceUrl = source?.url ?? storedUrl!;
    const path = new URL(sourceUrl).pathname;
    if (isEntityPath(path) || (collectionDetailPath(location.pathname) && collectionDetailPath(path))) history.back();
    else if (path === '/timeline' || (path === '/' && new URL(sourceUrl).hash)) navigateToTimeline(sourceUrl);
    else {
      history.replaceState(
        { ...(history.state ?? {}), lantaiSource: source ?? { url: sourceUrl, scrollY: 0 } },
        '',
        location.href,
      );
      openSiteUrl(sourceUrl, 'replace');
    }
    return;
  }
  if (fallbackUrl.startsWith('/timeline')) navigateToTimeline(fallbackUrl);
  else openSiteUrl(fallbackUrl, 'replace');
}

export function directoryFallback(kind: 'person' | 'event'): string {
  return kind === 'person' ? '/people' : '/events';
}

export function navigateToTimeline(url: string): void {
  const target = new URL(url, location.href);
  if (target.origin !== location.origin) {
    location.assign(target.href);
    return;
  }
  history.pushState({}, '', target.href);
  dispatchSiteRoute();
  dispatchTimelineRoute();
}

export function wireReturnLinks(root: ParentNode = document): () => void {
  const click = (event: Event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>(
      'button[data-return-fallback], a[data-return-fallback]',
    );
    if (!target) return;
    event.preventDefault();
    returnToSource(target.dataset.returnFallback ?? '/timeline');
  };
  root.addEventListener('click', click);
  return () => root.removeEventListener('click', click);
}
