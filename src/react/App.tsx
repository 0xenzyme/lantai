import { lazy, Suspense, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { redirectLegacyCollection } from '../routing';
import { wireEntityLinks, wireReturnLinks, wireSiteLinks } from '../site/context';
import { isTimelinePage, readBrowserLocation, type BrowserLocation } from './location';
import { SITE_ROUTE_EVENT, TIMELINE_ROUTE_EVENT } from './navigation-events';
import { QuickSearch } from './QuickSearch';
import { SitePage, type InitialPrerender } from './SitePage';

const TimelinePage = lazy(() => import('./TimelinePage').then((module) => ({ default: module.TimelinePage })));

/** 地址带旧群像 id 时先换成规范地址，页面与年表读到的都是合并后的群像。 */
function readRoute(): BrowserLocation {
  const route = readBrowserLocation();
  const redirect = redirectLegacyCollection(route.pathname, route.search, route.hash);
  if (!redirect) return route;
  history.replaceState(history.state, '', redirect);
  return readBrowserLocation();
}

export function App({ initialPrerender = null }: { initialPrerender?: InitialPrerender | null } = {}) {
  const [route, setRoute] = useState<BrowserLocation>(readRoute);
  const timeline = isTimelinePage(route);

  useEffect(() => {
    const update = () => flushSync(() => setRoute(readRoute()));
    window.addEventListener('popstate', update);
    window.addEventListener('hashchange', update);
    window.addEventListener(SITE_ROUTE_EVENT, update);
    window.addEventListener(TIMELINE_ROUTE_EVENT, update);
    const cleanups = [wireEntityLinks(), wireReturnLinks(), wireSiteLinks()];
    const previousRestoration = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    return () => {
      window.removeEventListener('popstate', update);
      window.removeEventListener('hashchange', update);
      window.removeEventListener(SITE_ROUTE_EVENT, update);
      window.removeEventListener(TIMELINE_ROUTE_EVENT, update);
      cleanups.forEach((cleanup) => cleanup());
      history.scrollRestoration = previousRestoration;
    };
  }, []);

  useEffect(() => {
    document.body.classList.toggle(
      'timeline-legacy',
      timeline && (route.pathname !== '/timeline' || Boolean(route.hash)),
    );
    if (timeline) document.title = '年表 · 兰台';
  }, [timeline, route.pathname, route.hash]);

  return (
    <>
      {timeline ? (
        <Suspense
          fallback={
            <div id="timeline-root">
              <div className="boot" id="boot">
                正在载入数据…
              </div>
            </div>
          }
        >
          <TimelinePage />
        </Suspense>
      ) : (
        <SitePage route={route} initialPrerender={initialPrerender} />
      )}
      <QuickSearch />
    </>
  );
}
