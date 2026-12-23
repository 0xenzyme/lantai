import {
  FAMILY_COLLECTION_TAG,
  FAMILY_COLLECTION_TAG_ID,
  type Catalog,
  type CollectionSummary,
  type CompiledCollectionTagGroup,
  type CompiledCollectionTagTerm,
} from '../types';
import { COLLECTION_LIST_TYPE_NAMES } from './collection-views';
import { entityLink, linkedProse } from './components';
import { collectionCategoryName, type SiteLibrary } from './data';
import { directoryFacetRow, directoryFrame } from './directory-frame';
import {
  collectionSearchScore,
  directoryUrl,
  pageRange,
  parseDirectoryQuery,
  type DirectoryQuery,
} from './discovery-state';
import { escapeHtml } from './escape';

/** 一级切换沿用 tag 参数：?tag=family 是世家视图的规范地址，不带 tag 即专题视图。 */
const TIER_KEY = 'tag';
const TOPIC_TIER_LABEL = '专题';
/** 词表里只在世家视图出现的一组；其余各组在专题视图各占一行筛选。 */
const REGION_GROUP = 'region';

export interface CollectionTagFacets {
  /** 专题视图的标签筛选行，按词表顺序 */
  topic: CompiledCollectionTagGroup[];
  /** 世家视图的郡望地域行 */
  region?: CompiledCollectionTagGroup;
  /** 词条 id → 显示名 */
  names: Map<string, CompiledCollectionTagTerm['name']>;
}

/** 目录只读 index.json 里的词表。旧版目录没有 collectionTags 时两个视图照常可用，只是没有标签筛选。 */
export function collectionTagFacets(catalog?: Catalog): CollectionTagFacets {
  const groups = catalog?.collectionTags ?? [];
  return {
    topic: groups.filter((group) => group.id !== REGION_GROUP),
    region: groups.find((group) => group.id === REGION_GROUP),
    names: new Map(groups.flatMap((group) => group.tags.map((tag) => [tag.id, tag.name] as const))),
  };
}

/** 世家身份只以 tags 里的「世家大族」为依据，category 仍是 era。 */
export function isFamilyCollection(collection: Pick<CollectionSummary, 'tags'>): boolean {
  return Boolean(collection.tags?.includes(FAMILY_COLLECTION_TAG));
}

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
  // 世家在目录里是一级维度，行里直接写世家大族，不写它那个没有区分度的主分类。
  const kind = isFamilyCollection(collection)
    ? FAMILY_COLLECTION_TAG
    : collectionCategoryName(library, collection.category);
  return `<article class="lt-collection-card lt-collection-entry">
    <div class="lt-collection-entry-title"><h3><a class="lt-card-primary" href="/collections/${encodeURIComponent(collection.id)}" data-site-link>${escapeHtml(collection.name)}</a></h3><p>${collection.memberCount} 位成员${collection.listType ? ` · ${escapeHtml(COLLECTION_LIST_TYPE_NAMES[collection.listType])}` : ''}</p></div>
    <div class="lt-collection-entry-meta"><span>${escapeHtml(kind)}</span>${eraLabel ? `<span>${escapeHtml(eraLabel)}</span>` : ''}</div>
    <div class="lt-collection-entry-intro"><p>${linkedProse(collection, 'summary', collection.summary)}</p>${members.length ? `<p class="lt-collection-entry-members"><span>代表人物</span> ${members.map((member) => entityLink('person', member.id, member.display || member.name)).join('、')}</p>` : ''}${links ? `<p class="lt-collection-entry-members">${links}</p>` : ''}</div>
  </article>`;
}

interface CollectionMatch {
  collection: CollectionSummary;
  tags: string[];
  isFamily: boolean;
  inPeriod: (era: string) => boolean;
  score: number;
  startYear: number;
}

/** 一行筛选。同维度是替换而不是叠加：每个选项的数字都取自切换到它后会得到的系列。 */
interface CollectionFacet {
  key: string;
  label: string;
  allLabel: string;
  terms: Array<Pick<CompiledCollectionTagTerm, 'id' | 'name'>>;
  test: (item: CollectionMatch, id: string) => boolean;
  /** 只列出有命中的选项 */
  onlyHits: boolean;
  /** 一个选项都没有命中时整行不渲染，不留空按钮 */
  optional: boolean;
}

const PATH = '/collections';

export function collectionsDirectory(library: SiteLibrary, search: string): string {
  const categories = library.catalog?.collectionCategories ?? [];
  const facets = collectionTagFacets(library.catalog);
  const familyOnly = new URLSearchParams(search).get(TIER_KEY) === FAMILY_COLLECTION_TAG_ID;
  // 世家不参与推荐序，默认按兴盛时代排；从专题视图带着 sort=featured 切过来时按默认处理，不算非法参数。
  // 主分类与标签各组只在各自的视图里有效：换了视图，另一边的参数按无法识别处理并被清掉。
  const topicOnly = (values: string[]) => (familyOnly ? { values: [] } : { values });
  const state = parseDirectoryQuery(
    search,
    {
      category: topicOnly(categories.map((category) => category.id)),
      dynasty: { values: library.eras.map((era) => era.id) },
      [TIER_KEY]: { values: [FAMILY_COLLECTION_TAG_ID] },
      [REGION_GROUP]: familyOnly ? { values: (facets.region?.tags ?? []).map((term) => term.id) } : { values: [] },
      ...Object.fromEntries(facets.topic.map((group) => [group.id, topicOnly(group.tags.map((term) => term.id))])),
      sort: { values: ['featured', 'era', 'name'] },
      view: { values: ['grid', 'list'] },
    },
    { sort: familyOnly ? 'era' : 'featured', view: 'list' },
  );
  if (familyOnly && state.sort === 'featured') state.sort = 'era';
  const { q, sort, view } = state;
  const dynasty = typeof state.values.dynasty === 'string' ? state.values.dynasty : undefined;
  const eraStarts = new Map(library.eras.map((era) => [era.id, era.from]));
  const hasTag = (item: CollectionMatch, name: string) => item.tags.includes(name);

  const matches: CollectionMatch[] = library.collections
    .map((collection) => {
      const tags = collection.tags ?? [];
      return {
        collection,
        tags,
        isFamily: isFamilyCollection(collection),
        inPeriod: (era: string) => Boolean(collection.dynasties?.includes(era)),
        score: collectionSearchScore(
          q,
          [collection.name, ...(collection.aliases ?? [])],
          collection.memberSearchTerms ?? [],
          [collection.summary, ...tags],
        ),
        startYear: Math.min(...(collection.dynasties ?? []).map((era) => eraStarts.get(era) ?? Infinity)),
      };
    })
    .filter(({ score }) => score >= 0);
  // 专题视图不混入世家，世家视图只留世家。
  const scoped = matches.filter((item) => item.isFamily === familyOnly);

  const rows: CollectionFacet[] = [
    {
      key: 'dynasty',
      label: '时代',
      allLabel: '全部时代',
      terms: library.eras.map(({ id, name }) => ({ id, name })),
      test: (item, id) => item.inPeriod(id),
      onlyHits: true,
      optional: false,
    },
  ];
  if (!familyOnly) {
    rows.push({
      key: 'category',
      label: '主分类',
      allLabel: '全部主分类',
      terms: categories.map(({ id, name }) => ({ id, name })),
      test: (item, id) => item.collection.category === id,
      onlyHits: false,
      optional: false,
    });
    for (const group of facets.topic) {
      rows.push({
        key: group.id,
        label: group.name,
        allLabel: '不限',
        terms: group.tags.map(({ id, name }) => ({ id, name })),
        test: (item, id) => hasTag(item, facets.names.get(id) ?? ''),
        onlyHits: true,
        optional: true,
      });
    }
  } else if (facets.region) {
    rows.push({
      key: REGION_GROUP,
      label: facets.region.name,
      allLabel: '不限',
      terms: facets.region.tags.map(({ id, name }) => ({ id, name })),
      test: (item, id) => hasTag(item, facets.names.get(id) ?? ''),
      onlyHits: true,
      optional: true,
    });
  }

  const selected = (row: CollectionFacet) =>
    typeof state.values[row.key] === 'string' ? (state.values[row.key] as string) : undefined;
  const passes = (row: CollectionFacet, item: CollectionMatch) => {
    const id = selected(row);
    return id === undefined || row.test(item, id);
  };
  // 算某一行各选项的数字时，先放掉这一行自己的已选条件。
  const within = (item: CollectionMatch, except: string) =>
    rows.every((row) => row.key === except || passes(row, item));

  const filters =
    collectionTier(state, {
      familyOnly,
      topic: matches.filter((item) => !item.isFamily && (!dynasty || item.inPeriod(dynasty))).length,
      family: matches.filter((item) => item.isFamily && (!dynasty || item.inPeriod(dynasty))).length,
      // 换视图只带走关键词与时代；主分类、标签、地域与页码属于原来的视图。
      reset: {
        category: undefined,
        [REGION_GROUP]: undefined,
        ...Object.fromEntries(facets.topic.map((group) => [group.id, undefined])),
        sort: sort === 'featured' ? undefined : sort,
        page: undefined,
      },
    }) +
    rows
      .map((row) => {
        const base = scoped.filter((item) => within(item, row.key));
        const current = selected(row);
        const choices = row.terms
          .map((term) => ({
            id: term.id,
            label: term.name,
            count: base.filter((item) => row.test(item, term.id)).length,
          }))
          .filter((term) => !row.onlyHits || term.count > 0 || term.id === current);
        if (row.optional && choices.length === 0) return '';
        return directoryFacetRow({
          path: PATH,
          key: row.key,
          label: row.label,
          state,
          compact: true,
          choices: [{ id: '', label: row.allLabel, count: base.length }, ...choices],
        });
      })
      .join('');

  const collections = scoped
    .filter((item) => within(item, ''))
    .sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      if (sort === 'featured')
        return (
          (a.collection.featuredOrder ?? Infinity) - (b.collection.featuredOrder ?? Infinity) ||
          a.collection.id.localeCompare(b.collection.id)
        );
      if (sort === 'era' && a.startYear !== b.startYear) return a.startYear - b.startYear;
      return (
        a.collection.name.localeCompare(b.collection.name, 'zh-CN') || a.collection.id.localeCompare(b.collection.id)
      );
    });
  const perPage = 12;
  const { start, end } = pageRange(collections.length, state, perPage);
  const page = collections.slice(start, end);
  const grid = view === 'grid';
  const results = !page.length
    ? ''
    : `<div class="lt-collection-roster ${grid ? 'lt-collection-roster-grid' : 'lt-collection-roster-list'}">${grid ? '' : '<div class="lt-collection-roster-columns" aria-hidden="true"><span>群像</span><span>主题与时代</span><span>简介</span></div>'}${page.map(({ collection }) => collectionEntry(collection, library, dynasty)).join('')}</div>`;
  const familyTotal = library.collections.filter(isFamilyCollection).length;
  // 摘要里先报所在视图，再报时代、主分类、标签与关键词。
  const active = [
    familyOnly && FAMILY_COLLECTION_TAG,
    library.eras.find((era) => era.id === dynasty)?.name,
    categories.find((item) => item.id === state.values.category)?.name,
    ...rows
      .filter((row) => row.key !== 'dynasty' && row.key !== 'category')
      .map((row) => (selected(row) ? facets.names.get(selected(row)!) : undefined)),
    q && `“${q}”`,
  ].filter((item): item is string => Boolean(item));
  return directoryFrame({
    kind: 'collections',
    title: '群像',
    caption: `专题 ${library.collections.length - familyTotal} 组 · 世家大族 ${familyTotal} 组 · ${categories.length} 类主分类`,
    placeholder: '搜索系列名称、别名、成员或标签',
    state,
    filters,
    active,
    count: collections.length,
    unit: '组群像',
    sortOptions: familyOnly
      ? [
          ['era', '按兴盛时代'],
          ['name', '按家族名称'],
        ]
      : [
          ['featured', '编辑推荐'],
          ['era', '按起始时代'],
          ['name', '按系列名称'],
        ],
    listLabel: '名录',
    results,
    perPage,
  });
}

/**
 * 一级切换「专题｜世家大族」。两个数字是切换后各自视图里的群像数，随关键词与时代变化；
 * 仍挂在 tag 维度上，data-index-focus 与 ?tag=family 的规范地址都不变。
 */
function collectionTier(
  state: DirectoryQuery,
  options: {
    familyOnly: boolean;
    topic: number;
    family: number;
    reset: Record<string, string | number | string[] | undefined>;
  },
): string {
  const choice = (id: string, label: string, count: number, current: boolean) =>
    `<a class="lt-collection-tier-choice" href="${escapeHtml(directoryUrl(PATH, state, { ...options.reset, [TIER_KEY]: id || undefined }))}" data-site-link data-index-focus="${TIER_KEY}:${id}"${current ? ' aria-current="true"' : ''}><span>${escapeHtml(label)}</span><small>${count.toLocaleString('zh-CN')}</small></a>`;
  return `<div class="lt-collection-tier" role="group" aria-label="${TOPIC_TIER_LABEL}或${FAMILY_COLLECTION_TAG}" data-index-facet="${TIER_KEY}">${choice(
    '',
    TOPIC_TIER_LABEL,
    options.topic,
    !options.familyOnly,
  )}${choice(FAMILY_COLLECTION_TAG_ID, FAMILY_COLLECTION_TAG, options.family, options.familyOnly)}</div>`;
}
