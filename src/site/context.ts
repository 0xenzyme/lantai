import { entityPath, isEntityKind, type EntityKind } from './entity-route';
import { isTimelinePage, readBrowserLocation } from '../react/location';
import { dispatchSiteRoute, dispatchTimelineRoute } from '../react/navigation-events';

export interface DetailSource {
  url: string;
  scrollY: number;
  heading?: string;
  proseLink?: { index: number; href: string };
  directoryLink?: { index: number; href: string };
}

export const readingLinks = '.lt-index-results a[href], [data-reading-links] a[href]';

function rememberPosition(link?: HTMLAnchorElement): DetailSource {
  const heading = document.querySelector('main h1, .lt-timeline-hero h1')?.textContent?.trim();
  const position: DetailSource = { url: location.href, scrollY: window.scrollY, heading };
  if (link?.matches('#site-page a.lt-bio-link')) {
    const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('#site-page a.lt-bio-link'));
    position.proseLink = { index: links.indexOf(link), href: link.href };
  } else if (link?.matches(readingLinks)) {
    const links = Array.from(document.querySelectorAll<HTMLAnchorElement>(readingLinks));
    position.directoryLink = { index: links.indexOf(link), href: link.href };
  }
  history.replaceState({ ...history.state, lantaiRestore: position }, '', location.href);
  return position;
}

export function collectionDetailPath(path: string): boolean {
  return /^\/collections\/[^/]+$/.test(path);
}

function collectionDepth(): number {
  const depth = history.state?.lantaiCollectionDepth;
  return Number.isSafeInteger(depth) && depth >= 0 ? depth : 0;
}

export function openSiteUrl(url: string, mode: 'push' | 'replace' = 'push', link?: HTMLAnchorElement): void {
  const target = new URL(url, location.href);
  if (target.pathname === '/timeline' || target.pathname === '/timeline.html' || target.pathname === '/legacy.html') {
    navigateToTimeline(target.href);
    return;
  }
  const same =
    `${target.pathname}${target.search}${target.hash}` === `${location.pathname}${location.search}${location.hash}`;
  if (same && mode === 'push') return;
  const samePath = target.pathname === location.pathname;
  const sameCollection = samePath && collectionDetailPath(target.pathname);
  if (samePath && !sameCollection && target.pathname !== '/search') mode = 'replace';

  const previous = history.state;
  const source = rememberPosition(link);
  history[mode === 'push' ? 'pushState' : 'replaceState'](
    {
      ...(samePath ? previous : {}),
      lantaiSource: mode === 'push' ? source : previous?.lantaiSource,
      lantaiRestore: undefined,
      ...(sameCollection
        ? {
            lantaiCollectionEntry: collectionDepth() > 0 ? previous?.lantaiCollectionEntry : previous?.lantaiSource,
            lantaiCollectionDepth: collectionDepth() + Number(mode === 'push'),
          }
        : {}),
    },
    '',
    target.href,
  );
  dispatchSiteRoute();
}

export function focusFragment(hash: string): boolean {
  let id: string;
  try {
    id = decodeURIComponent(hash.slice(1));
  } catch {
    id = hash.slice(1);
  }
  const target = document.getElementById(id);
  if (!target) return false;
  if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'start' });
  return true;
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
      '#site-page a[href^="#"], a[data-site-link], a[data-timeline-link], a[href^="/collections/"], a[data-era-id], a[href^="/people?"], a[href^="/events?"], a[href="/places"], a[href^="/places/"], a[href^="/places?"], a[href="/concepts"], a[href^="/concepts/"], a[href^="/concepts?"], a[href="/paths"], a[href^="/paths/"], a[href^="/paths?"], a[href="/year"], a[href^="/year/"], a[href="/compare"], a[href^="/compare?"], a[href="/study"]',
    );
    if (!link || (link.hasAttribute('target') && link.getAttribute('target') !== '_self')) return;
    if (link.getAttribute('aria-disabled') === 'true') {
      event.preventDefault();
      return;
    }
    const url = new URL(link.getAttribute('href')!, link.baseURI);
    if (url.origin !== location.origin) return;
    event.preventDefault();
    if (link.getAttribute('href')?.startsWith('#')) {
      // 章节定位是同一篇阅读，不新建一个没有返回来源的历史记录。
      if (url.href === location.href) focusFragment(url.hash);
      else {
        history.replaceState({ ...history.state, lantaiRestore: undefined }, '', url.href);
        dispatchSiteRoute();
      }
    } else if (link.hasAttribute('data-timeline-link')) navigateToTimeline(url.href);
    else openSiteUrl(url.href, 'push', link);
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

export function openEntity(kind: EntityKind, id: string, link?: HTMLAnchorElement): void {
  const source = rememberPosition(link);
  if (isTimelinePage(readBrowserLocation())) sessionStorage.setItem('lantai-return-url', source.url);
  history.pushState({ lantaiDetail: true, lantaiSource: source }, '', entityPath(kind, id));
  dispatchSiteRoute();
}

export function wireEntityLinks(root: ParentNode = document): () => void {
  const click = (event: Event) => {
    if (!(event instanceof MouseEvent)) return;
    const target = (event.target as Element).closest<HTMLAnchorElement | SVGAElement>(
      'a[data-entity-kind][data-entity-id]',
    );
    const browsingContext = target?.getAttribute('target');
    if (
      !target ||
      (browsingContext && browsingContext !== '_self') ||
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
    if (!isEntityKind(kind) || !id) return;
    event.preventDefault();
    openEntity(kind, id, target instanceof HTMLAnchorElement ? target : undefined);
  };
  root.addEventListener('click', click);
  return () => root.removeEventListener('click', click);
}

export function returnToSource(fallbackUrl: string): void {
  const depth = collectionDetailPath(location.pathname) ? collectionDepth() : 0;
  if (depth > 0 && !history.state?.lantaiCollectionEntry) {
    // 从直达链接进入的群像：先退回首个页签，再走目录兜底。
    window.addEventListener('popstate', () => openSiteUrl(fallbackUrl, 'replace'), { once: true });
    history.go(-depth);
    return;
  }
  if (history.state?.lantaiSource || history.state?.lantaiPreviousDetail) {
    rememberPosition();
    history.go(-(depth + 1));
    return;
  }
  if (fallbackUrl.startsWith('/timeline')) navigateToTimeline(fallbackUrl);
  else openSiteUrl(fallbackUrl, 'replace');
}

/** 面包屑始终指向栏目，返回链接则指向这次阅读真正的来处。 */
export function syncDetailReturn(root: ParentNode): void {
  const link = root.querySelector<HTMLAnchorElement>('a.lt-detail-return[data-return-fallback]');
  const source: DetailSource | undefined =
    collectionDetailPath(location.pathname) && collectionDepth() > 0
      ? history.state?.lantaiCollectionEntry
      : history.state?.lantaiSource;
  if (!link || !source?.url) return;
  const url = new URL(source.url);
  if (url.origin !== location.origin) return;
  const directories: Record<string, string> = {
    '/': '首页',
    '/places': '地名目录',
    '/concepts': '制度与概念目录',
    '/eras': '断代目录',
    '/search': '搜索结果',
  };
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const name = isTimelinePage(url) ? '年表' : directories[path] || source.heading || '上一页';
  link.href = url.href;
  link.textContent = `← 返回${name}`;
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
  sessionStorage.removeItem('lantai-return-url');
  const source = rememberPosition();
  history.pushState({ lantaiSource: source }, '', target.href);
  dispatchSiteRoute();
  dispatchTimelineRoute();
}

export function wireReturnLinks(root: ParentNode = document): () => void {
  const click = (event: Event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>(
      'button[data-return-fallback], a[data-return-fallback]',
    );
    if (
      !target ||
      event.defaultPrevented ||
      !(event instanceof MouseEvent) ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    returnToSource(target.dataset.returnFallback ?? '/timeline');
  };
  root.addEventListener('click', click);
  return () => root.removeEventListener('click', click);
}
