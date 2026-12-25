import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { COLLECTION_VIEW_NAMES, type CollectionViewState } from '../site/collection-views';
import type { CollectionView } from '../types';
import { retryCollection, retryConcept, retryPath, retryPlace, retrySiteData, type SiteDataKey } from '../site/data';
import { focusFragment, readingLinks, syncDetailReturn, type DetailSource } from '../site/context';
import { escapeHtml } from '../site/escape';
import { loadSitePage, sitePageTitle, siteSectionFor, type SitePageResult } from '../site/page-loader';
import { consumeCollectionTabFocusRequest, wirePageControls } from '../site/page-controls';
import { mountPortraits } from '../site/portrait';
import type { BrowserLocation } from './location';
import { SiteFooter, SiteHeader } from './SiteHeader';

const LOADING_CONTENT = `<main class="lt-page lt-state-page" id="main-content" tabindex="-1"><h1 tabindex="-1">正在加载</h1><p>正在读取页面数据。</p><div class="lt-loading-rows" aria-hidden="true"><span></span><span></span><span></span></div></main>`;

interface PageError {
  key: string;
  message: string;
}

export interface InitialPrerender {
  path: string;
  html: string;
}

export function SitePage({
  route,
  initialPrerender = null,
}: {
  route: BrowserLocation;
  initialPrerender?: InitialPrerender | null;
}) {
  const [result, setResult] = useState<SitePageResult | null>(null);
  const [error, setError] = useState<PageError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const pageRef = useRef<HTMLDivElement>(null);
  const path = route.pathname.replace(/\/+$/, '') || '/';
  const requestKey = `${path}${route.search}`;
  const currentResult = result?.key === requestKey ? result : null;
  const currentError = error?.key === requestKey ? error : null;
  const prerenderEligibleRef = useRef(
    Boolean(initialPrerender && route.search === '' && initialPrerender.path === path),
  );
  if (
    prerenderEligibleRef.current &&
    (reloadKey > 0 || route.search !== '' || initialPrerender?.path !== path || currentError !== null)
  ) {
    prerenderEligibleRef.current = false;
  }
  const prerenderHtml = prerenderEligibleRef.current && !currentResult ? initialPrerender!.html : null;
  if (currentResult) prerenderEligibleRef.current = false;

  useEffect(() => {
    let active = true;
    setResult(null);
    setError(null);
    if (/^\/(people|events)\/[^/]+$/.test(path) && !history.state?.lantaiDetail) {
      history.replaceState({ ...(history.state ?? {}), lantaiDetail: true }, '', location.href);
    }
    void loadSitePage(path, route.search, {
      defaultRelationMode: window.matchMedia('(max-width: 767px)').matches ? 'list' : 'graph',
      replaceUrl: (url) => {
        if (active) history.replaceState(history.state, '', url);
      },
    })
      .then((next) => {
        if (active) setResult(next);
      })
      .catch((reason: unknown) => {
        if (active) {
          setError({ key: requestKey, message: reason instanceof Error ? reason.message : String(reason) });
        }
      });
    return () => {
      active = false;
    };
  }, [path, route.search, reloadKey]);

  useLayoutEffect(() => {
    const page = pageRef.current;
    if (!page || (!currentResult && !currentError)) return;
    syncDetailReturn(page);
    const cleanupControls = wirePageControls(page, currentResult?.library.people ?? []);
    mountPortraits(page);
    const controller = new AbortController();
    const reload = () => {
      setResult(null);
      setError(null);
      setReloadKey((key) => key + 1);
    };
    page.addEventListener(
      'click',
      (event) => {
        const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
        if (!button) return;
        if (button.dataset.retryCollection) {
          retryCollection(button.dataset.retryCollection);
          reload();
        } else if (button.dataset.retryPlace) {
          retryPlace(button.dataset.retryPlace);
          reload();
        } else if (button.dataset.retryConcept) {
          retryConcept(button.dataset.retryConcept);
          reload();
        } else if (button.dataset.retryPath) {
          retryPath(button.dataset.retryPath);
          reload();
        } else if (button.hasAttribute('data-collection-retry')) {
          reload();
        } else if (button.hasAttribute('data-retry')) {
          const key = button.dataset.retry;
          retrySiteData(
            key &&
              [
                'catalog',
                'people',
                'timelinePeople',
                'history',
                'military',
                'collections',
                'eras',
                'reignTitles',
                'relationsGraph',
                'places',
                'works',
                'concepts',
                'paths',
              ].includes(key)
              ? (key as SiteDataKey)
              : undefined,
          );
          reload();
        }
      },
      { signal: controller.signal },
    );
    page.addEventListener(
      'error',
      (event) => {
        const image = event.target;
        if (!(image instanceof HTMLImageElement) || !image.hasAttribute('data-collection-cover')) return;
        image.remove();
        const fallback = page.querySelector<HTMLElement>('[data-collection-cover-fallback]');
        if (fallback) fallback.hidden = false;
      },
      { capture: true, signal: controller.signal },
    );
    return () => {
      controller.abort();
      cleanupControls();
    };
  }, [currentResult, currentError]);

  useLayoutEffect(() => {
    const page = pageRef.current;
    if (!page || (!currentResult && !currentError)) return;
    const requestedTabFocus = consumeCollectionTabFocusRequest();
    const heading = page.querySelector('h1')?.textContent?.trim() || '页面';
    document.title = sitePageTitle(currentError ? '' : path, heading);
    const collectionTab = page.querySelector<HTMLElement>('[data-collection-tabs]');
    const controlFocus = page.contains(document.activeElement) ? document.activeElement : null;
    const externalInteractiveFocus =
      !controlFocus &&
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body &&
      document.activeElement !== document.documentElement;
    const source: DetailSource | undefined = history.state?.lantaiRestore;
    const savedLink = source?.url === location.href ? (source.proseLink ?? source.directoryLink) : undefined;
    const selector = source?.proseLink ? 'a.lt-bio-link' : readingLinks;
    const link = savedLink ? page.querySelectorAll<HTMLAnchorElement>(selector)[savedLink.index] : undefined;
    if (link && link.href === savedLink?.href) {
      link.focus({ preventScroll: true });
    } else if (collectionTab && requestedTabFocus) {
      collectionTab.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
    } else if (route.hash ? !focusFragment(route.hash) : !controlFocus && !externalInteractiveFocus) {
      page.querySelector<HTMLElement>('h1[tabindex="-1"]')?.focus({ preventScroll: true });
    }

    if (source?.url === location.href && source.scrollY !== undefined) {
      window.scrollTo({ top: source.scrollY, behavior: 'instant' });
    } else if (!route.hash && controlFocus) {
      controlFocus.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    } else if (!route.hash && !requestedTabFocus) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }

    if (collectionTab) {
      const selected = collectionTab.querySelector<HTMLElement>('[aria-selected="true"]');
      const tab = selected?.dataset.collectionTab;
      if (!source && !route.hash && (requestedTabFocus || new URLSearchParams(route.search).has('tab'))) {
        selected?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      }
      if (tab && Object.keys(COLLECTION_VIEW_NAMES).includes(tab)) {
        history.replaceState(
          {
            ...(history.state ?? {}),
            lantaiCollection: {
              tab: tab as CollectionView,
              member: new URLSearchParams(route.search).get('member') ?? undefined,
              relationMode: new URLSearchParams(route.search).get('relation') === 'list' ? 'list' : 'graph',
              invalid: [],
            } satisfies CollectionViewState,
          },
          '',
          location.href,
        );
      }
    }
  }, [currentResult, currentError, path, route.search, route.hash]);

  const content = currentError
    ? `<main class="lt-page lt-state-page" id="main-content" tabindex="-1"><h1 tabindex="-1">暂时无法加载页面</h1><p>${escapeHtml(currentError.message)}</p><button class="lt-button" type="button" data-retry>重试</button><a class="lt-button lt-button-secondary" href="/" data-site-link>返回首页</a></main>`
    : (currentResult?.content ?? prerenderHtml ?? LOADING_CONTENT);

  const markup = useMemo(() => ({ __html: content }), [content]);
  const activeSection = currentResult?.section ?? siteSectionFor(path);

  return (
    <>
      <SiteHeader
        section={activeSection}
        query={currentResult?.query ?? new URLSearchParams(route.search).get('q') ?? ''}
      />
      <div ref={pageRef} id="site-page" aria-busy={!currentResult && !currentError} dangerouslySetInnerHTML={markup} />
      <SiteFooter section={activeSection} />
    </>
  );
}
