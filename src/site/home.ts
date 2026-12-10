import type { CollectionSummary, EraSummary, EventRecord, PersonDetail, ReadingPathSummary } from '../types';
import { bannerPicture } from './banner';
import type { SiteLibrary } from './data';
import { escapeHtml } from './escape';
import { entityLink, eventDates, linkedProse, sectionHeading } from './components';
import { formatYear } from './format';
import { icon } from './icons';

function homeCollectionRow(collection: CollectionSummary): string {
  const members = collection.featuredMembers
    .slice(0, 3)
    .map((person) => entityLink('person', person.id, person.display || person.name));
  const names = members.length
    ? members.join('、') + (members.length < collection.memberCount ? ' 等' : '')
    : `${collection.memberCount} 位成员`;
  return `<li data-home-collection-id="${escapeHtml(collection.id)}"><h4><a href="/collections/${encodeURIComponent(collection.id)}" data-site-link>${escapeHtml(collection.name)}</a></h4>
    <p class="lt-home-members">${names}</p></li>`;
}

function homeEventRow(event: EventRecord): string {
  return `<li><h4>${entityLink('event', event.id, event.display || event.name)}</h4><p class="lt-data">${escapeHtml(eventDates(event))}</p></li>`;
}

function homeEraRow(era: EraSummary): string {
  const years = `${formatYear(era.from, 'exact', false)}—${formatYear(era.to)}`;
  return `<li><a class="lt-home-era-link" href="/eras/${encodeURIComponent(era.id)}" data-site-link data-era-id="${escapeHtml(era.id)}"><strong>${escapeHtml(era.name)}</strong> <span class="lt-data">${escapeHtml(years)}</span></a></li>`;
}

function homeGroup(title: string, id: string, href: string, label: string, body: string): string {
  return `<section class="lt-home-featured-group" aria-labelledby="${id}"><h3 id="${id}"><a href="${href}" data-site-link aria-label="${title}，${label}">${title} ${icon('arrow-right')}</a></h3>${body}</section>`;
}

function homePathCard(path: ReadingPathSummary): string {
  return `<article class="lt-home-path-card">
    <div class="lt-home-path-card-meta">
      <span class="lt-tag">${path.stepCount} 步导读</span>
      <span class="lt-data">约 ${path.readingMinutes} 分钟</span>
    </div>
    <p class="lt-home-path-card-question">${escapeHtml(path.question)}</p>
    <h3><a href="/paths/${encodeURIComponent(path.id)}" data-site-link>${escapeHtml(path.title)}</a></h3>
    <p class="lt-home-path-card-summary">${linkedProse(path, 'summary', path.summary)}</p>
    <a class="lt-home-path-card-link" href="/paths/${encodeURIComponent(path.id)}" data-site-link>开始导读 ${icon('arrow-right')}</a>
  </article>`;
}

function homePathsSection(homePaths: ReadingPathSummary[]): string {
  if (homePaths.length === 0) return '';
  return `<section class="lt-home-paths" aria-labelledby="home-paths-title">
    ${sectionHeading('问题切片导读', {
      id: 'home-paths-title',
      className: 'lt-home-section-heading',
      description: '以一个历史问题切入，沿着 3 至 5 个相互关联的节点串读列传、纪事与共时切片。',
      href: '/paths',
      linkLabel: '浏览全部',
    })}
    <div class="lt-home-paths-grid">${homePaths.map(homePathCard).join('')}</div>
  </section>`;
}

function homeState(message: string, retryKey?: string): string {
  return `<div class="lt-home-state" role="status"><p>${escapeHtml(message)}</p>${retryKey ? `<button class="lt-home-retry" type="button" data-retry="${escapeHtml(retryKey)}">重试</button>` : ''}</div>`;
}

function homeClosing(collections: CollectionSummary[], pathPeople: PersonDetail[]): string {
  const collection = collections[0];
  const person = pathPeople.find(
    (candidate) => candidate.topics[0]?.id && (candidate.birth !== undefined || candidate.death !== undefined),
  );
  if (!collection || !person) return '';

  const start = person.birth ?? person.death!;
  const end = person.death ?? person.birth!;
  const padding = Math.max(8, Math.round((end - start) * 0.15));
  const topic = person.topics[0].id;
  const timelineUrl = `/timeline?topic=${encodeURIComponent(topic)}&person=${encodeURIComponent(person.id)}&from=${start - padding}&to=${end + padding}`;
  const personName = person.display || person.name;

  return `<section class="lt-home-closing" aria-labelledby="home-path-title"><div><h2 id="home-path-title">从一个人，走进一段历史。</h2><p>沿人物、群像和年表，阅读相互连接的历史。</p></div><nav class="lt-home-path" aria-label="推荐探索路径"><a href="/people/${encodeURIComponent(person.id)}" data-site-link>${escapeHtml(personName)}列传</a><span aria-hidden="true">→</span><a href="/collections/${encodeURIComponent(collection.id)}" data-site-link>${escapeHtml(collection.name)}</a><span aria-hidden="true">→</span><a href="${timelineUrl}" data-timeline-link>在年表中定位 ${icon('arrow-right')}</a></nav></section>`;
}

export function homePage(library: SiteLibrary, pathPeople: PersonDetail[] = []): string {
  const editorial = library.catalog?.editorial ?? { dynasties: [], collections: [], events: [] };
  const erasById = new Map(library.eras.map((era) => [era.id, era]));
  let recommendedEras = editorial.dynasties
    .flatMap((id) => {
      const era = erasById.get(id);
      return era ? [era] : [];
    })
    .slice(0, 4);
  if (recommendedEras.length === 0) {
    recommendedEras = library.eras
      .filter((era): era is EraSummary & { summary: string } => Boolean(era.summary))
      .slice(0, 4);
  }
  const recommendedCollections = editorial.collections.flatMap((id) => {
    const collection = library.collections.find((item) => item.id === id);
    return collection ? [collection] : [];
  });
  const featuredEvents = library.catalog?.homeEvents ?? [];
  const failed = (id: string) => library.failures.includes(id);
  return `<main id="main-content" tabindex="-1" class="lt-home">
    <section class="lt-home-hero" aria-labelledby="home-title">
      <div class="lt-home-hero-media">${bannerPicture('home-portraits')}</div>
      <div class="lt-home-hero-shell">
        <div class="lt-home-hero-copy">
          <h1 id="home-title" tabindex="-1">纵横千年，人物相望</h1>
          <p class="lt-home-hero-lede">在同一张年表上，看见谁与谁生活在同一个时代。</p>
          <div class="lt-home-hero-actions"><form class="lt-home-search" action="/search" method="get" role="search" aria-label="首页搜索" data-native-form>
            <label class="sr-only" for="home-query">全站搜索</label>
            <div class="lt-home-search-box">${icon('search')}<input id="home-query" type="search" name="q" placeholder="搜人物、事件、年份、地名、制度……" required /><input type="hidden" name="type" value="all" /><button class="lt-home-search-submit" type="submit" aria-label="搜索">${icon('arrow-right')}</button></div>
          </form>
          <a class="lt-home-timeline-link" href="/timeline" data-timeline-link><span>进入年表</span>${icon('arrow-right')}</a></div>
        </div>
      </div>
    </section>
    <div class="lt-home-content">
      <section class="lt-home-featured lt-home-recommendations" aria-labelledby="home-featured-title">
        <h2 id="home-featured-title" class="sr-only">兰台精选</h2>
        <div class="lt-home-featured-grid">
          ${homeGroup('精选群像', 'home-collections-title', '/collections', '浏览群像目录', failed('collections') ? homeState('精选群像暂时无法加载。', 'collections') : recommendedCollections.length ? `<ul class="lt-home-records lt-home-collection-list">${recommendedCollections.map(homeCollectionRow).join('')}</ul>` : homeState('当前没有编辑精选群像。'))}
          ${homeGroup('本期纪事', 'home-events-title', '/events', '浏览纪事目录', featuredEvents.length ? `<ul class="lt-home-records lt-home-event-list">${featuredEvents.map(homeEventRow).join('')}</ul>` : homeState('纪事资料尚未载入。'))}
          ${homeGroup('推荐朝代', 'home-eras-title', '/eras', '浏览断代目录', failed('eras') ? homeState('推荐朝代暂时无法加载。', 'eras') : recommendedEras.length ? `<ul class="lt-home-records lt-home-era-list">${recommendedEras.map(homeEraRow).join('')}</ul>` : homeState('朝代资料尚未整理。'))}
        </div>
      </section>
      ${homePathsSection(library.catalog?.homePaths ?? [])}
      <section class="lt-home-tools" aria-labelledby="home-tools-title">
        <h2 id="home-tools-title">换个角度读历史</h2>
      <nav class="lt-home-synchronicity-bar" aria-label="探索工具">
        <a class="lt-home-synchronicity-link" href="/year" data-site-link>
          ${icon('calendar')}
          <span class="lt-home-synchronicity-copy">
            <strong>那一年</strong>
            <small>查一个年份，看当时发生了什么</small>
          </span>
          ${icon('arrow-right')}
        </a>
        <a class="lt-home-synchronicity-link" href="/compare" data-site-link>
          ${icon('collections')}
          <span class="lt-home-synchronicity-copy">
            <strong>自由对比台</strong>
            <small>把几位人物放在一起，比较他们的一生</small>
          </span>
          ${icon('arrow-right')}
        </a>
        <a class="lt-home-synchronicity-link" href="/places" data-site-link>
          ${icon('eras')}
          <span class="lt-home-synchronicity-copy">
            <strong>一城千年</strong>
            <small>从一座城，读它历代的人与事</small>
          </span>
          ${icon('arrow-right')}
        </a>
        <a class="lt-home-synchronicity-link" href="/concepts" data-site-link>
          ${icon('book')}
          <span class="lt-home-synchronicity-copy">
            <strong>制度与概念</strong>
            <small>追溯一项制度的由来与变迁</small>
          </span>
          ${icon('arrow-right')}
        </a>
        <a class="lt-home-synchronicity-link" href="/paths" data-site-link>
          ${icon('timeline')}
          <span class="lt-home-synchronicity-copy">
            <strong>问题切片</strong>
            <small>沿一个问题，串读相关人物和事件</small>
          </span>
          ${icon('arrow-right')}
        </a>
        <a class="lt-home-synchronicity-link" href="/study" data-site-link>
          ${icon('book')}
          <span class="lt-home-synchronicity-copy">
            <strong>我的书房</strong>
            <small>重读收藏，找回看过的条目</small>
          </span>
          ${icon('arrow-right')}
        </a>
      </nav>
      </section>
      ${homeClosing(recommendedCollections, pathPeople)}
    </div>
  </main>`;
}
