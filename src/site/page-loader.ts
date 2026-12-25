import { escapeHtml } from './escape';
import type { SearchKind } from './search';
import {
  loadCollection,
  loadCollectionPeople,
  loadConcept,
  loadEra,
  loadEvent,
  loadPath,
  loadPerson,
  loadPlace,
  loadSiteLibrary,
  type SiteDataKey,
  type SiteLibrary,
} from './data';
import type { CollectionViewState } from './collection-views';
import type { SiteSection } from '../react/SiteHeader';

export interface SitePageResult {
  key: string;
  content: string;
  library: SiteLibrary;
  section: SiteSection;
  query: string;
}

const PAGE_TITLES = new Map([
  ['/', '中国历史时间轴'],
  ['/people', '列传 · 中国历史人物'],
  ['/events', '纪事 · 中国历史事件'],
  ['/eras', '断代 · 中国历史朝代'],
  ['/collections', '群像 · 历史人物专题'],
  ['/places', '一城千年 · 历史地名与空间脉络'],
  ['/concepts', '制度与概念 · 中国历史制度脉络'],
  ['/paths', '问题切片 · 专题导读路径'],
  ['/year', '那一年 · 按年份看大事与在世人物'],
  ['/compare', '自由对比台 · 多人物并排对照'],
  ['/study', '我的书房 · 收藏、对比与探索足迹'],
]);

export function sitePageTitle(path: string, heading: string): string {
  return `${PAGE_TITLES.get(path) ?? heading} · 兰台`;
}

export function siteSectionFor(path: string): SiteSection {
  if (path === '/') return 'home';
  if (path.startsWith('/people')) return 'people';
  if (path.startsWith('/collections')) return 'collections';
  if (path.startsWith('/events')) return 'events';
  if (path.startsWith('/eras')) return 'eras';
  if (path === '/places' || path.startsWith('/places/')) return 'places';
  if (path === '/concepts' || path.startsWith('/concepts/')) return 'concepts';
  if (path === '/paths' || path.startsWith('/paths/')) return 'paths';
  if (path.startsWith('/search')) return 'search';
  if (path === '/year' || path.startsWith('/year/')) return 'year';
  if (path === '/compare') return 'compare';
  if (path === '/study') return 'study';
  return 'other';
}

function routeEntityId(path: string): string {
  try {
    return decodeURIComponent(path.split('/')[2]);
  } catch {
    return path.split('/')[2];
  }
}

function requiredData(path: string): SiteDataKey[] {
  // 首页事件来自目录的 homeEvents，不再加载两条完整事件线。
  if (path === '/') return ['catalog', 'collections', 'eras'];
  if (path === '/year' || path.startsWith('/year/')) {
    return ['catalog', 'people', 'history', 'military', 'reignTitles'];
  }
  if (path === '/compare') {
    return ['catalog', 'people', 'history', 'military', 'collections', 'relationsGraph'];
  }
  if (path === '/study') {
    return ['catalog', 'collections', 'eras', 'places', 'concepts', 'paths'];
  }
  if (path === '/search') {
    return [
      'catalog',
      'people',
      'history',
      'military',
      'collections',
      'eras',
      'reignTitles',
      'places',
      'concepts',
      'works',
      'paths',
    ];
  }
  if (path === '/places' || path.startsWith('/places/')) {
    return ['catalog', 'places'];
  }
  if (path === '/concepts' || path.startsWith('/concepts/')) {
    return ['catalog', 'concepts'];
  }
  if (path === '/paths' || path.startsWith('/paths/')) {
    return ['catalog', 'paths'];
  }
  if (path === '/people') return ['catalog', 'people', 'collections'];
  if (path.startsWith('/people/')) return ['catalog'];
  if (path === '/events') return ['timelinePeople', 'history', 'military', 'eras'];
  if (path === '/collections') return ['catalog', 'collections', 'eras'];
  if (path === '/eras') return ['eras'];
  if (path.startsWith('/eras/')) return ['catalog', 'eras'];
  if (path.startsWith('/events/')) return ['catalog'];
  if (path.startsWith('/collections/')) return ['catalog', 'places'];
  return ['catalog', 'people', 'history', 'military', 'collections'];
}

function prefetch<T>(promise: Promise<T>): Promise<T> {
  promise.catch(() => {});
  return promise;
}

export async function loadSitePage(
  pathname: string,
  search: string,
  options: { defaultRelationMode?: CollectionViewState['relationMode']; replaceUrl?: (url: string) => void } = {},
): Promise<SitePageResult> {
  const path = pathname.replace(/\/+$/, '') || '/';
  const query = new URLSearchParams(search);
  const section = siteSectionFor(path);
  // 详情页把实体 JSON、路由代码模块与站点目录并行发起，消除串行等待并按路由拆包。
  const personPrefetch = /^\/people\/[^/]+$/.test(path) ? prefetch(loadPerson(routeEntityId(path))) : undefined;
  const eventPrefetch = /^\/events\/[^/]+$/.test(path) ? prefetch(loadEvent(routeEntityId(path))) : undefined;
  const eraPrefetch = /^\/eras\/[^/]+$/.test(path) ? prefetch(loadEra(routeEntityId(path))) : undefined;
  if (/^\/collections\/[^/]+$/.test(path)) prefetch(loadCollection(routeEntityId(path)));
  else if (/^\/places\/[^/]+$/.test(path)) prefetch(loadPlace(routeEntityId(path)));
  else if (/^\/concepts\/[^/]+$/.test(path)) prefetch(loadConcept(routeEntityId(path)));
  else if (/^\/paths\/[^/]+$/.test(path)) prefetch(loadPath(routeEntityId(path)));

  let renderContent: (library: SiteLibrary) => Promise<string> | string;
  if (path === '/') {
    const mod = import('./home');
    renderContent = async (library) => {
      const collectionId = library.catalog?.editorial?.collections[0];
      const personId = library.collections.find((collection) => collection.id === collectionId)?.featuredMembers[0]?.id;
      const [{ homePage }, { people }] = await Promise.all([
        mod,
        personId ? loadCollectionPeople([personId]) : Promise.resolve({ people: [] }),
      ]);
      return homePage(library, people);
    };
  } else if (personPrefetch) {
    const mod = import('./person');
    renderContent = async (library) => (await mod).personPage(routeEntityId(path), library, personPrefetch);
  } else if (eventPrefetch) {
    const mod = import('./event');
    renderContent = async (library) => (await mod).eventPage(routeEntityId(path), library, eventPrefetch);
  } else if (eraPrefetch) {
    const mod = import('./eras');
    renderContent = async (library) =>
      (await mod).eraPage(routeEntityId(path), library, search, options.replaceUrl, eraPrefetch);
  } else if (/^\/collections\/[^/]+$/.test(path)) {
    const mod = import('./collection');
    renderContent = async (library) => (await mod).collectionPage(routeEntityId(path), library, { ...options, search });
  } else if (/^\/places\/[^/]+$/.test(path)) {
    const mod = import('./places');
    renderContent = async (library) => (await mod).placePage(routeEntityId(path), library, search);
  } else if (/^\/concepts\/[^/]+$/.test(path)) {
    const mod = import('./concepts');
    renderContent = async (library) => (await mod).conceptPage(routeEntityId(path), library);
  } else if (/^\/paths\/[^/]+$/.test(path)) {
    const mod = import('./paths');
    renderContent = async (library) => (await mod).pathPage(routeEntityId(path), library);
  } else if (path === '/search') {
    const mod = import('./search');
    renderContent = async (library) => {
      const requested = query.get('type');
      const type: SearchKind = [
        'person',
        'event',
        'collection',
        'dynasty',
        'place',
        'concept',
        'work',
        'path',
      ].includes(requested ?? '')
        ? (requested as SearchKind)
        : 'all';
      return (await mod).searchPage(
        query.get('q') ?? '',
        type,
        library,
        requested !== null && requested !== type,
        Number(query.get('page') ?? 1),
      );
    };
  } else if (path === '/year') {
    const mod = import('./year');
    renderContent = async (library) => (await mod).yearDirectoryPage(library);
  } else if (/^\/year\/[^/]+$/.test(path)) {
    const mod = import('./year');
    renderContent = async (library) => (await mod).yearSnapshotPage(routeEntityId(path), library, search);
  } else if (path === '/compare') {
    const mod = import('./compare');
    renderContent = async (library) => (await mod).comparePage(library, search);
  } else if (path === '/study') {
    const mod = import('./study');
    renderContent = async (library) => (await mod).studyPage(library);
  } else if (path === '/places') {
    const mod = import('./places');
    renderContent = async (library) => (await mod).placesDirectory(library, search);
  } else if (path === '/concepts') {
    const mod = import('./concepts');
    renderContent = async (library) => (await mod).conceptsDirectory(library, search);
  } else if (path === '/paths') {
    const mod = import('./paths');
    renderContent = async (library) => (await mod).pathsDirectory(library, search);
  } else if (path === '/people') {
    const mod = import('./directories');
    renderContent = async (library) => (await mod).peopleDirectory(library, search);
  } else if (path === '/events') {
    const mod = import('./events-directory');
    renderContent = async (library) => (await mod).eventsDirectory(library, search);
  } else if (path === '/collections') {
    const mod = import('./collections-directory');
    renderContent = async (library) => (await mod).collectionsDirectory(library, search);
  } else if (path === '/eras') {
    const mod = import('./eras');
    renderContent = async (library) => (await mod).erasDirectory(library, search);
  } else {
    renderContent = () =>
      `<main class="lt-page lt-state-page" id="main-content" tabindex="-1"><h1 tabindex="-1">未找到该页面</h1><p>你要访问的地址「${escapeHtml(path)}」没有对应的内容，链接可能已失效。</p><div class="lt-actions"><a class="lt-button" href="/search" data-site-link>全站搜索</a><a class="lt-button lt-button-secondary" href="/timeline" data-timeline-link>进入年表</a><a class="lt-button lt-button-secondary" href="/people" data-site-link>浏览列传</a><a class="lt-button lt-button-secondary" href="/" data-site-link>返回首页</a></div></main>`;
  }

  const library = await loadSiteLibrary(requiredData(path));
  let content = await renderContent(library);
  const requiredDataFailure =
    (path === '/events' && library.events.length === 0) ||
    (path === '/collections' && library.failures.includes('collections')) ||
    ((path === '/eras' || path === '/events') && library.failures.includes('eras')) ||
    (path === '/events' && library.failures.length > 0) ||
    (path === '/places' && library.failures.includes('places')) ||
    (path === '/concepts' && library.failures.includes('concepts')) ||
    (path === '/paths' && library.failures.includes('paths'));
  if (requiredDataFailure) throw new Error('目录核心数据暂时无法加载，请重试。');
  if (library.failures.length > 0 && !/^\/(eras|collections|places|concepts|paths)\/[^/]+$/.test(path)) {
    content = `<aside class="lt-notice" role="status">部分关联数据暂时无法加载，当前可用内容仍可浏览。<button type="button" data-retry>重试</button></aside>${content}`;
  }
  content = content.replaceAll(
    /href="(\/timeline[^"]*)"/g,
    (_match, url: string) => `href="${url}" data-timeline-link`,
  );
  return { key: `${path}${search}`, content, library, section, query: query.get('q') ?? '' };
}
