import type {
  CollectionSummary,
  ConceptSummary,
  EraSummary,
  EventRecord,
  PlaceSummary,
  ReadingPathSummary,
  SearchRecord,
  WorkSearchRecord,
} from '../types';
import { TYPE_NAMES } from '../app/skins';
import { WORK_KIND_NAMES } from './collection';
import { COLLECTION_LIST_TYPE_NAMES } from './collection-views';
import { linkedProse, entityLink, eventDates, lifeDates, linkedBiography } from './components';
import { CONCEPT_CATEGORY_NAMES } from './concepts';
import { collectionCategoryName, categoryName, eventRecords, type SiteLibrary } from './data';
import { collectionSearchScore, pagination, searchScore } from './discovery-state';
import { escapeHtml } from './escape';
import { formatYear } from './format';
import { icon } from './icons';
import { PLACE_KIND_NAMES } from './places';
import { parseTimeQuery, type ParsedTimeMatch } from './synchronicity';

export type SearchKind = 'all' | 'person' | 'event' | 'collection' | 'dynasty' | 'place' | 'concept' | 'work' | 'path';

type SearchEntity =
  | SearchRecord
  | EventRecord
  | CollectionSummary
  | EraSummary
  | PlaceSummary
  | ConceptSummary
  | WorkSearchRecord
  | ReadingPathSummary;

function searchKey(value: SearchEntity): string {
  if ('authorId' in value) return `${value.authorId}:${value.id}`;
  return value.id;
}

function ranked<T extends SearchEntity>(values: T[], query: string, score: (value: T) => number): T[] {
  if (!query) return [];
  return values
    .map((value) => ({ value, score: score(value) }))
    .filter((item) => item.score >= 0)
    .sort((left, right) => left.score - right.score || searchKey(left.value).localeCompare(searchKey(right.value)))
    .map((item) => item.value);
}

function collectionHasWorksView(collection: CollectionSummary): boolean {
  const views = (collection as CollectionSummary & { views?: string[] }).views;
  if (Array.isArray(views)) return views.includes('works');
  return collection.category === 'literature' || collection.id === 'tang-song-ba-da-jia' || collection.id === 'san-cao';
}

export function searchPage(
  query: string,
  type: SearchKind,
  library: SiteLibrary,
  invalidType = false,
  requestedPage = 1,
): string {
  const needle = query.trim();
  const people = ranked(
    [
      ...new Map(
        library.people.filter((person) => person.kind !== 'event').map((person) => [person.id, person]),
      ).values(),
    ],
    needle,
    (person) =>
      searchScore(
        needle,
        [person.name, person.display, ...(person.aliases ?? [])],
        [
          ...(person.tags ?? []),
          person.title ?? '',
          person.bio ?? '',
          ...(person.categories ?? []),
          ...(person.categories ?? []).map((id) => categoryName(library, id)),
        ],
      ),
  );
  const events = ranked(eventRecords(library), needle, (event) =>
    searchScore(
      needle,
      [event.name, event.display, ...(event.aliases ?? [])],
      [event.place ?? '', event.placeNow ?? '', event.desc ?? '', ...(event.tags ?? [])],
    ),
  );
  const collections = ranked(library.collections, needle, (collection) =>
    collectionSearchScore(
      needle,
      [collection.name, ...(collection.aliases ?? [])],
      collection.memberSearchTerms ?? [],
      [collection.summary, ...(collection.tags ?? [])],
    ),
  );
  const eras = ranked(library.eras, needle, (era) =>
    searchScore(needle, [era.name, ...(era.aliases ?? [])], [era.summary ?? '']),
  );
  const places = ranked(library.places ?? [], needle, (place) =>
    searchScore(
      needle,
      [place.name, place.modernName, place.modernName.replace(/^今/, ''), ...(place.aliases ?? [])],
      [place.region, place.summary],
    ),
  );
  const concepts = ranked(library.concepts ?? [], needle, (concept) =>
    searchScore(needle, [concept.name, ...(concept.aliases ?? [])], [concept.summary]),
  );
  const works = ranked(library.works ?? [], needle, (work) =>
    searchScore(needle, [work.title], [work.authorName, work.note ?? '']),
  );
  const paths = ranked(library.paths ?? [], needle, (path) =>
    searchScore(needle, [path.title, path.question], [path.summary, ...(path.tags ?? [])]),
  );
  const conceptJumpMatches =
    type === 'all' && needle
      ? ranked(library.concepts ?? [], needle, (concept) =>
          searchScore(needle, [concept.name, ...(concept.aliases ?? [])], []),
        ).slice(0, 6)
      : [];
  const placeJumpMatches =
    type === 'all' && needle
      ? ranked(library.places ?? [], needle, (place) =>
          searchScore(
            needle,
            [place.name, place.modernName, place.modernName.replace(/^今/, ''), ...(place.aliases ?? [])],
            [],
          ),
        ).slice(0, 6)
      : [];
  const timeMatches: ParsedTimeMatch[] = needle ? parseTimeQuery(needle, library.reignTitles ?? []) : [];
  const total =
    timeMatches.length +
    people.length +
    events.length +
    collections.length +
    eras.length +
    places.length +
    concepts.length +
    works.length +
    paths.length;
  const tabHints: Partial<Record<SearchKind, string>> = {
    collection: '按主题策展的人物系列',
    dynasty: '朝代与政权分期',
    place: '历代都城、重镇与古战场的空间脉络',
    concept: '官制、赋役、科举等制度脉络',
  };
  const tabCounts: Record<SearchKind, number> = {
    all: total,
    person: people.length,
    event: events.length,
    collection: collections.length,
    dynasty: eras.length,
    place: places.length,
    concept: concepts.length,
    work: works.length,
    path: paths.length,
  };
  const tabs: Array<[SearchKind, string]> = [
    ['all', '全部'],
    ['person', '人物'],
    ['event', '事件'],
    ['collection', '群像'],
    ['dynasty', '朝代'],
    ['place', '地名'],
    ['concept', '制度'],
    ['work', '作品'],
    ['path', '导读'],
  ];
  const count = tabCounts[type];
  const perPage = 24;
  const page = Math.min(
    Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1,
    Math.max(1, Math.ceil(count / perPage)),
  );
  /** 一条结果一行：名称与副题、事实、简介各占一栏；没有内容的栏留空，三栏始终对齐。 */
  const resultRow = ({
    title,
    sub,
    facts = '',
    intro = '',
    className = '',
  }: {
    title: string;
    sub?: string;
    facts?: string;
    intro?: string;
    className?: string;
  }): string =>
    `<article class="lt-search-row${className ? ` ${className}` : ''}"><div class="lt-search-row-title"><h3>${title}</h3>${sub ? `<p class="lt-data">${sub}</p>` : ''}</div><div class="lt-search-row-facts">${facts}</div><div class="lt-search-row-intro">${intro}</div></article>`;
  const group = <T>(id: SearchKind, title: string, items: T[], card: (item: T) => string): string => {
    if (!items.length || (type !== 'all' && type !== id)) return '';
    const previewSize = 4;
    const visible = type === 'all' ? items.slice(0, previewSize) : items.slice((page - 1) * perPage, page * perPage);
    const more =
      type === 'all' && items.length > previewSize
        ? `<a href="/search?q=${encodeURIComponent(query)}&type=${id}" data-site-link>查看全部${title} ${icon('arrow-right')}</a>`
        : '';
    return `<section class="lt-section lt-search-group"><div class="lt-search-group-head"><h2>${title} <span>${items.length}</span></h2>${more}</div><div class="lt-search-results">${visible.map(card).join('')}</div></section>`;
  };
  const jumpPanel = (className: string, titleId: string, title: string, count: number, rows: string) =>
    `<section class="lt-section lt-search-group ${className}" aria-labelledby="${titleId}"><div class="lt-search-group-head"><h2 id="${titleId}">${title} <span>${count}</span></h2></div><div class="lt-search-results">${rows}</div></section>`;
  const timeJumpPanel =
    type === 'all' && timeMatches.length
      ? jumpPanel(
          'lt-search-time-jump',
          'search-time-jump-title',
          '直达那一年',
          timeMatches.length,
          timeMatches
            .map((match) => {
              const reignRange = match.reignTitle
                ? `${match.reignTitle.polity ? '' : ''}${formatYear(match.reignTitle.from, 'exact', false)}—${formatYear(match.reignTitle.to)}`
                : '';
              const note = match.reignTitle?.note ? ` · ${match.reignTitle.note}` : '';
              return resultRow({
                title: `<a class="lt-search-time-jump-title" href="/year/${match.year}" data-site-link>${escapeHtml(match.label)}</a>`,
                sub: match.label === formatYear(match.year) ? '' : escapeHtml(formatYear(match.year)),
                intro: `<p class="lt-data">${match.reignTitle ? escapeHtml(`年号起止：${reignRange}${note}`) : escapeHtml(`查看 ${formatYear(match.year)} 的政权年号、当年大事与在世人物`)}</p>`,
              });
            })
            .join(''),
        )
      : '';
  const conceptJumpPanel = conceptJumpMatches.length
    ? jumpPanel(
        'lt-search-concept-jump',
        'search-concept-jump-title',
        '制度切片直达',
        conceptJumpMatches.length,
        conceptJumpMatches
          .map((concept) =>
            resultRow({
              title: `<a class="lt-search-concept-jump-title" href="/concepts/${encodeURIComponent(concept.id)}" data-site-link>${escapeHtml(concept.name)}</a>`,
              sub: escapeHtml(CONCEPT_CATEGORY_NAMES[concept.category]),
              facts: `<p>${[
                concept.aliases?.length ? `别名：${concept.aliases.slice(0, 4).map(escapeHtml).join('、')}` : '',
                `${concept.proponentCount + concept.opponentCount} 位代表人物 · ${concept.eventCount} 条关联事件`,
              ]
                .filter(Boolean)
                .join('<br />')}</p>`,
              intro: `<p>${linkedProse(concept, 'summary', concept.summary)}</p>`,
            }),
          )
          .join(''),
      )
    : '';
  const placeJumpPanel = placeJumpMatches.length
    ? jumpPanel(
        'lt-search-place-jump',
        'search-place-jump-title',
        '一城千年直达',
        placeJumpMatches.length,
        placeJumpMatches
          .map((place) =>
            resultRow({
              title: `<a class="lt-search-place-jump-title" href="/places/${encodeURIComponent(place.id)}" data-site-link>${escapeHtml(place.name)}</a>`,
              sub: escapeHtml([place.modernName, PLACE_KIND_NAMES[place.kind], place.region].join(' · ')),
              facts: `<p>${place.aliases.length ? `别名：${place.aliases.slice(0, 4).map(escapeHtml).join('、')}<br />` : ''}${place.eventCount} 条事件 · ${place.personCount} 位人物</p>`,
            }),
          )
          .join(''),
      )
    : '';
  const linkList = (label: string, links: string[]) =>
    links.length ? `<p class="lt-search-row-links"><span>${label}</span> ${links.join('、')}</p>` : '';
  const renderPersonCard = (person: SearchRecord) => {
    const matchedCollections = library.collections.filter(
      (collection) =>
        collection.memberIds?.includes(person.id) ??
        collection.featuredMembers.some((member) => member.id === person.id),
    );
    return resultRow({
      title: entityLink('person', person.id, person.display || person.name),
      sub: escapeHtml(
        lifeDates({
          birth: person.birth,
          birthAccuracy: person.birthAccuracy ?? 'unknown',
          death: person.death,
          deathAccuracy: person.deathAccuracy ?? 'unknown',
        }),
      ),
      facts: `<p>${person.title !== undefined ? escapeHtml(person.title) : linkedBiography(person, [person.bio ?? ''])[0]}</p>`,
      intro: `${linkList(
        '群像',
        matchedCollections.map(
          (collection) =>
            `<a href="/collections/${encodeURIComponent(collection.id)}" data-site-link>${escapeHtml(collection.name)}</a>`,
        ),
      )}<div class="lt-search-card-actions"><a class="lt-search-compare-link" href="/compare?people=${encodeURIComponent(person.id)}" data-site-link>以此人开始对比 ${icon('arrow-right')}</a></div>`,
    });
  };
  const renderPlaceCard = (place: PlaceSummary) =>
    resultRow({
      title: `<a href="/places/${encodeURIComponent(place.id)}" data-site-link>${escapeHtml(place.name)}</a>`,
      sub: escapeHtml(`${place.modernName} · ${PLACE_KIND_NAMES[place.kind]} · ${place.region}`),
      facts: `<p>${place.aliases.length ? `别名：${place.aliases.map(escapeHtml).join('、')}<br />` : ''}${place.eventCount} 条事件 · ${place.personCount} 位人物</p>`,
      intro: `<p>${linkedProse(place, 'summary', place.summary)}</p>`,
    });
  const renderConceptCard = (concept: ConceptSummary) =>
    resultRow({
      title: `<a href="/concepts/${encodeURIComponent(concept.id)}" data-site-link>${escapeHtml(concept.name)}</a>`,
      sub: escapeHtml(CONCEPT_CATEGORY_NAMES[concept.category]),
      facts: `<p>${[
        concept.aliases?.length ? `别名：${concept.aliases.map(escapeHtml).join('、')}` : '',
        `${concept.proponentCount + concept.opponentCount} 位代表人物 · ${concept.eventCount} 条关联事件`,
      ]
        .filter(Boolean)
        .join('<br />')}</p>`,
      intro: `<p>${linkedProse(concept, 'summary', concept.summary)}</p>`,
    });
  const renderPathCard = (path: ReadingPathSummary) =>
    resultRow({
      title: `<a href="/paths/${encodeURIComponent(path.id)}" data-site-link>${escapeHtml(path.title)}</a>`,
      sub: escapeHtml(`${path.stepCount} 步导读 · 约 ${path.readingMinutes} 分钟`),
      facts: `<p>${escapeHtml(path.question)}</p>`,
      intro: `<p>${linkedProse(path, 'summary', path.summary)}</p>`,
    });
  const collectionsById = new Map(library.collections.map((collection) => [collection.id, collection]));
  const renderWorkCard = (work: WorkSearchRecord) => {
    const kindLabel = work.kind ? (WORK_KIND_NAMES[work.kind] ?? work.kind) : '';
    const yearLabel = work.year !== undefined ? formatYear(work.year, work.yearAccuracy) : '创作年未记录';
    const worksCollections = work.collectionIds
      .map((cid) => collectionsById.get(cid))
      .filter((collection): collection is CollectionSummary =>
        Boolean(collection && collectionHasWorksView(collection)),
      );
    return resultRow({
      className: 'lt-search-work-card',
      title: escapeHtml(work.title),
      sub: `作者：${entityLink('person', work.authorId, work.authorName)} · ${escapeHtml(yearLabel)}`,
      facts: kindLabel ? `<p>${escapeHtml(kindLabel)}</p>` : '',
      intro: `${work.note ? `<p>${linkedProse(work, 'note', work.note)}</p>` : ''}${linkList(
        '作品导读',
        worksCollections.map(
          (collection) =>
            `<a href="/collections/${encodeURIComponent(collection.id)}?tab=works" data-site-link>${escapeHtml(collection.name)} · 作品导读</a>`,
        ),
      )}`,
    });
  };
  const groups = [
    group('person', '人物', people, renderPersonCard),
    group('event', '事件', events, (event) =>
      resultRow({
        title: entityLink('event', event.id, event.display || event.name),
        sub: escapeHtml(eventDates(event)),
        facts: `<p>${escapeHtml([TYPE_NAMES[event.type], event.place].filter(Boolean).join(' · '))}</p>`,
        intro: `<p>${linkedProse(event, 'desc', event.desc?.split('\n')[0] ?? '')}</p>`,
      }),
    ),
    group('collection', '群像', collections, (collection) =>
      resultRow({
        title: `<a href="/collections/${encodeURIComponent(collection.id)}" data-site-link>${escapeHtml(collection.name)}</a>`,
        sub: escapeHtml(`${collection.memberCount} 位成员`),
        facts: `<p>${escapeHtml(
          [
            collectionCategoryName(library, collection.category),
            collection.listType ? COLLECTION_LIST_TYPE_NAMES[collection.listType] : '',
          ]
            .filter(Boolean)
            .join(' · '),
        )}</p>`,
        intro: `<p>${linkedProse(collection, 'summary', collection.summary)}</p>`,
      }),
    ),
    group('dynasty', '朝代', eras, (era) =>
      resultRow({
        title: `<a href="/eras/${encodeURIComponent(era.id)}" data-era-id="${escapeHtml(era.id)}">${escapeHtml(era.name)}</a>`,
        sub: escapeHtml(`${formatYear(era.from, 'exact', false)}—${formatYear(era.to)}`),
        intro: `<p>${linkedProse(era, 'summary', era.summary ?? '时代资料尚未整理。')}</p>`,
      }),
    ),
    group('place', '地名', places, renderPlaceCard),
    group('concept', '制度与概念', concepts, renderConceptCard),
    group('work', '作品', works, renderWorkCard),
    group('path', '问题切片导读', paths, renderPathCard),
  ].join('');
  const pager =
    type === 'all'
      ? ''
      : pagination('/search', { q: query, values: { type }, page, sort: '', view: '', invalid: [] }, count, perPage);
  const empty =
    !count && needle
      ? `<section class="lt-empty-results"><h2>${total ? '这一类没有匹配结果' : '没有找到匹配的内容'}</h2>${
          total
            ? `<a class="lt-button" href="/search?q=${encodeURIComponent(query)}" data-site-link>查看其他类型的 ${total} 条结果</a>`
            : '<p>试试姓名、别名，或用年份查找同时代的人和事。</p><a class="lt-button" href="/search" data-site-link>重新搜索</a>'
        }</section>`
      : '';
  return `<main class="lt-page lt-search-page" id="main-content" tabindex="-1">${invalidType ? '<aside class="lt-notice" role="status">已忽略无法识别的搜索类型，当前显示全部结果。</aside>' : ''}<div class="lt-search-heading"><h1 tabindex="-1">搜索</h1><form action="/search" method="get" role="search" data-native-form><label class="sr-only" for="search-page-query">全站搜索</label><div><input id="search-page-query" type="search" name="q" value="${escapeHtml(query)}" placeholder="输入人名、事件、地名或年份" required /><input type="hidden" name="type" value="${type}" /><button type="submit" class="lt-button">搜索</button></div></form></div><nav class="lt-search-tabs" aria-label="搜索结果类型">${tabs
    .map(([id, label]) => {
      const n = tabCounts[id];
      return `<a href="/search?q=${encodeURIComponent(query)}&type=${id}" data-site-link ${type === id ? 'aria-current="page"' : ''}${needle && n === 0 && id !== 'all' ? ' class="lt-search-tab-empty"' : ''}${tabHints[id] ? ` title="${tabHints[id]}"` : ''}>${label}${needle ? `<span class="lt-search-tab-count">${n}</span>` : ''}</a>`;
    })
    .join('')}</nav>${
    !needle
      ? `<p>输入姓名、事件、群像、朝代、古今地名、制度、作品、公元年份或年号开始搜索。</p><div class="lt-search-examples" aria-label="搜索示例">${[
          ['李白', '李白'],
          ['755', '755'],
          ['青苗法', '青苗法'],
          ['长安', '长安'],
          ['苏轼', '苏轼'],
          ['赤壁', '赤壁'],
        ]
          .map(
            ([q, label]) =>
              `<a class="lt-search-example" href="/search?q=${encodeURIComponent(q)}" data-site-link>${escapeHtml(label)}</a>`,
          )
          .join('')}</div>`
      : `<p class="lt-search-status" aria-live="polite">「${escapeHtml(query)}」共找到 ${count} 条结果。${type !== 'all' && count > perPage ? `第 ${page} / ${Math.ceil(count / perPage)} 页。` : ''}</p>${empty}${timeJumpPanel}${conceptJumpPanel}${placeJumpPanel}${groups}${pager}`
  }</main>`;
}
