import { FAMILY_COLLECTION_TAG, type CollectionSummary } from '../types';
import { COLLECTION_LIST_TYPE_NAMES } from './collection-views';
import { entityLink, linkedProse } from './components';
import { collectionCategoryName, type SiteLibrary } from './data';
import { directoryFacetRow, directoryFrame } from './directory-frame';
import { collectionSearchScore, pageRange, parseDirectoryQuery } from './discovery-state';
import { escapeHtml } from './escape';

/** 群像一行：名称与人数、主题与时代、简介。断代详情的群像页签与目录页共用。 */
export function collectionEntry(
  collection: CollectionSummary,
  library: SiteLibrary,
  selectedEra?: string,
  links?: string,
): string {
  const periods = library.eras.filter((era) => collection.dynasties?.includes(era.id));
  // 长时段群像先交代所选时代，避免选了唐而只读到“秦、西汉等”。
  const matched = selectedEra && periods.find((era) => era.id === selectedEra);
  const eraLabel =
    periods.length <= 3
      ? periods.map((era) => era.name).join('、')
      : `${
          matched
            ? matched.name
            : periods
                .slice(0, 2)
                .map((era) => era.name)
                .join('、')
        }等 ${periods.length} 个时期`;
  const members = collection.featuredMembers.slice(0, 3);
  return `<article class="lt-collection-card lt-collection-entry">
    <div class="lt-collection-entry-title"><h3><a class="lt-card-primary" href="/collections/${encodeURIComponent(collection.id)}" data-site-link>${escapeHtml(collection.name)}</a></h3><p>${collection.memberCount} 位成员${collection.listType ? ` · ${escapeHtml(COLLECTION_LIST_TYPE_NAMES[collection.listType])}` : ''}</p></div>
    <div class="lt-collection-entry-meta"><span>${escapeHtml(collectionCategoryName(library, collection.category))}</span>${eraLabel ? `<span>${escapeHtml(eraLabel)}</span>` : ''}</div>
    <div class="lt-collection-entry-intro"><p>${linkedProse(collection, 'summary', collection.summary)}</p>${members.length ? `<p class="lt-collection-entry-members"><span>代表人物</span> ${members.map((member) => entityLink('person', member.id, member.display || member.name)).join('、')}</p>` : ''}${links ? `<p class="lt-collection-entry-members">${links}</p>` : ''}</div>
  </article>`;
}

export function collectionsDirectory(library: SiteLibrary, search: string): string {
  const categories = library.catalog?.collectionCategories ?? [];
  const state = parseDirectoryQuery(
    search,
    {
      category: { values: categories.map((category) => category.id) },
      dynasty: { values: library.eras.map((era) => era.id) },
      tag: { values: ['family'] },
      sort: { values: ['featured', 'era', 'name'] },
      view: { values: ['grid', 'list'] },
    },
    { sort: 'featured', view: 'list' },
  );
  const category = state.values.category as string | undefined;
  const dynasty = state.values.dynasty as string | undefined;
  const familyOnly = state.values.tag === 'family';
  const eraStarts = new Map(library.eras.map((era) => [era.id, era.from]));
  const matches = library.collections
    .map((collection) => ({
      collection,
      inTheme: !category || collection.category === category,
      inPeriod: !dynasty || collection.dynasties?.includes(dynasty),
      isFamily: collection.tags?.includes(FAMILY_COLLECTION_TAG),
      score: collectionSearchScore(
        state.q,
        [collection.name, ...(collection.aliases ?? [])],
        collection.memberSearchTerms ?? [],
        [collection.summary, ...(collection.tags ?? [])],
      ),
      startYear: Math.min(...(collection.dynasties ?? []).map((era) => eraStarts.get(era) ?? Infinity)),
    }))
    .filter(({ score }) => score >= 0);

  // 同维度是替换而不是叠加：每个选项的数字都取自切换到它后会得到的系列。
  const tagged = familyOnly ? matches.filter((item) => item.isFamily) : matches;
  const inTheme = tagged.filter((item) => item.inTheme);
  const inPeriod = tagged.filter((item) => item.inPeriod);
  const acrossTags = matches.filter((item) => item.inTheme && item.inPeriod);
  const eraCounts = new Map<string, number>();
  for (const { collection } of inTheme) {
    for (const era of collection.dynasties ?? []) eraCounts.set(era, (eraCounts.get(era) ?? 0) + 1);
  }
  const themeCounts = new Map<string, number>();
  for (const { collection } of inPeriod) {
    themeCounts.set(collection.category, (themeCounts.get(collection.category) ?? 0) + 1);
  }

  const filters =
    directoryFacetRow({
      path: '/collections',
      key: 'dynasty',
      label: '时代',
      state,
      compact: true,
      choices: [
        { id: '', label: '全部时代', count: inTheme.length },
        ...library.eras
          .filter((era) => eraCounts.has(era.id) || era.id === dynasty)
          .map((era) => ({ id: era.id, label: era.name, count: eraCounts.get(era.id) ?? 0 })),
      ],
    }) +
    directoryFacetRow({
      path: '/collections',
      key: 'category',
      label: '主题',
      state,
      compact: true,
      choices: [
        { id: '', label: '全部主题', count: inPeriod.length },
        ...categories.map((item) => ({ id: item.id, label: item.name, count: themeCounts.get(item.id) ?? 0 })),
      ],
    }) +
    directoryFacetRow({
      path: '/collections',
      key: 'tag',
      label: '标签',
      state,
      choices: [
        { id: '', label: '不限', count: acrossTags.length },
        { id: 'family', label: FAMILY_COLLECTION_TAG, count: acrossTags.filter((item) => item.isFamily).length },
      ],
    });

  const collections = inPeriod
    .filter((item) => item.inTheme)
    .sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      if (state.sort === 'featured')
        return (
          (a.collection.featuredOrder ?? Infinity) - (b.collection.featuredOrder ?? Infinity) ||
          a.collection.id.localeCompare(b.collection.id)
        );
      if (state.sort === 'era' && a.startYear !== b.startYear) return a.startYear - b.startYear;
      return (
        a.collection.name.localeCompare(b.collection.name, 'zh-CN') || a.collection.id.localeCompare(b.collection.id)
      );
    });
  const perPage = 12;
  const { start, end } = pageRange(collections.length, state, perPage);
  const page = collections.slice(start, end);
  const grid = state.view === 'grid';
  const results = !page.length
    ? ''
    : `<div class="lt-collection-roster ${grid ? 'lt-collection-roster-grid' : 'lt-collection-roster-list'}">${grid ? '' : '<div class="lt-collection-roster-columns" aria-hidden="true"><span>群像</span><span>主题与时代</span><span>简介</span></div>'}${page.map(({ collection }) => collectionEntry(collection, library, dynasty)).join('')}</div>`;
  return directoryFrame({
    kind: 'collections',
    title: '群像',
    caption: `${library.collections.length} 组群像 · ${categories.length} 类主题`,
    placeholder: '搜索系列名称、别名、成员或标签',
    state,
    filters,
    active: [
      library.eras.find((era) => era.id === dynasty)?.name,
      categories.find((item) => item.id === category)?.name,
      familyOnly && FAMILY_COLLECTION_TAG,
      state.q && `“${state.q}”`,
    ].filter((item): item is string => Boolean(item)),
    count: collections.length,
    unit: '组群像',
    sortOptions: [
      ['featured', '编辑推荐'],
      ['era', '按起始时代'],
      ['name', '按系列名称'],
    ],
    listLabel: '名录',
    results,
    perPage,
  });
}
