import { useEffect, useMemo, useRef, useState } from 'react';
import { QUICK_SEARCH_EVENT } from './navigation-events';
import { trackEvent } from '../analytics';
import { TYPE_NAMES } from '../app/skins';
import { fmtYear } from '../app/util';
import {
  loadCollectionIndex,
  loadConceptIndex,
  loadEraIndex,
  loadPathIndex,
  loadPlaceIndex,
  loadReignTitles,
  loadTimelineEventIndex,
  loadTimelinePeopleIndex,
  loadWorkIndex,
} from '../loader';
import { WORK_KIND_NAMES } from '../site/collection';
import { CONCEPT_CATEGORY_NAMES } from '../site/concepts';
import { openEntity, openSiteUrl } from '../site/context';
import { searchScore } from '../site/discovery-state';
import { formatLifeRange, formatYear } from '../site/format';
import { PLACE_KIND_NAMES } from '../site/places';
import { parseTimeQuery } from '../site/synchronicity';
import type {
  CollectionSummary,
  ConceptSummary,
  EraSummary,
  PlaceSummary,
  ReadingPathSummary,
  ReignTitle,
  TimelineEventRecord,
  TimelinePersonRecord,
  WorkSearchRecord,
} from '../types';

type QuickHitKind = 'person' | 'event' | 'collection' | 'era' | 'place' | 'concept' | 'work' | 'path';

export interface QuickHit {
  kind: QuickHitKind;
  id: string;
  title: string;
  meta: string;
}

interface QuickYearHit {
  kind: 'year';
  year: number;
  title: string;
  meta: string;
}

type QuickRow = QuickHit | QuickYearHit | 'site';

export interface QuickIndex {
  incomplete: boolean;
  people: TimelinePersonRecord[];
  events: TimelineEventRecord[];
  reignTitles: ReignTitle[];
  collections: CollectionSummary[];
  /** 断代索引只有二十来条，随瘦索引同批到位。 */
  eras: EraSummary[];
  places: PlaceSummary[];
  concepts: ConceptSummary[];
  paths: ReadingPathSummary[];
  /** 作品索引近 350KB，晚于瘦索引单独一批到位；未到位前是空表。 */
  works: WorkSearchRecord[];
}

export interface QuickWorks {
  works: WorkSearchRecord[];
  /** 作品索引没取到；界面按「部分条目暂时无法查找」提示，不当作没有这部作品。 */
  failed: boolean;
}

const MAX_PEOPLE_HITS = 4;
const MAX_EVENT_HITS = 4;
const MAX_ENTITY_HITS = 3;

/** 瘦索引全站共用一份，首次唤起后缓存在模块里；单项失败按空表降级，不阻断其余实体搜索。 */
let indexPromise: Promise<QuickIndex> | null = null;
/** 作品索引单独一批：它一份就顶得上其余索引的三成，不该拖慢人物、事件这些最常用的结果。 */
let worksPromise: Promise<QuickWorks> | null = null;

function loadIndex(): Promise<QuickIndex> {
  if (indexPromise) return indexPromise;
  let incomplete = false;
  const unavailable = (): never[] => {
    incomplete = true;
    return [];
  };
  indexPromise = Promise.all([
    loadTimelinePeopleIndex('/data/timeline-people.json').catch(unavailable),
    loadTimelineEventIndex('/data/timeline-events.json').catch(unavailable),
    loadReignTitles('/data/reign-titles.json').catch(unavailable),
    loadCollectionIndex('/data/collections.json').catch(unavailable),
    loadPlaceIndex('/data/places.json').catch(unavailable),
    loadConceptIndex('/data/concepts.json').catch(unavailable),
    loadPathIndex('/data/paths.json').catch(unavailable),
    loadEraIndex('/data/eras.json').catch(unavailable),
  ]).then(([people, events, reignTitles, collections, places, concepts, paths, eras]) => {
    if (incomplete) indexPromise = null;
    return { incomplete, people, events, reignTitles, collections, eras, places, concepts, paths, works: [] };
  });
  return indexPromise;
}

function loadWorks(): Promise<QuickWorks> {
  if (worksPromise) return worksPromise;
  worksPromise = loadWorkIndex('/data/works.json').then(
    (works) => ({ works, failed: false }),
    () => {
      // 失败不缓存，下次唤起重新取。
      worksPromise = null;
      return { works: [], failed: true };
    },
  );
  return worksPromise;
}

interface ScoredHit {
  score: number;
  hit: QuickHit;
}

function topMatches<T>(
  records: readonly T[],
  limit: number,
  score: (record: T) => number,
  toHit: (record: T) => QuickHit,
): ScoredHit[] {
  const scored: ScoredHit[] = [];
  for (const record of records) {
    const value = score(record);
    if (value < 0) continue;
    scored.push({ score: value, hit: toHit(record) });
  }
  scored.sort((left, right) => left.score - right.score);
  return scored.slice(0, limit);
}

/** 各类结果按全站搜索页的类目顺序排列；精确匹配（如输入「唐」命中的断代）提到最前，其余不动。 */
function orderHits(groups: readonly ScoredHit[][]): QuickHit[] {
  const exact = (item: ScoredHit): number => Number(item.score > 0);
  return groups
    .flat()
    .sort((left, right) => exact(left) - exact(right))
    .map((item) => item.hit);
}

export function searchHits(query: string, index: QuickIndex): QuickHit[] {
  const needle = query.trim();
  if (needle.length === 0) return [];
  const people = topMatches(
    index.people,
    MAX_PEOPLE_HITS,
    (record) => searchScore(needle, [record.name, record.display ?? record.name, ...(record.aliases ?? [])], []),
    (record) => ({
      kind: 'person',
      id: record.id,
      title: record.display || record.name,
      meta: `${record.topicTitle} · ${formatLifeRange(record)}`,
    }),
  );
  const events = topMatches(
    index.events,
    MAX_EVENT_HITS,
    (record) => searchScore(needle, [record.name, record.display ?? record.name, ...(record.aliases ?? [])], []),
    (record) => ({
      kind: 'event',
      id: record.id,
      title: record.display || record.name,
      meta: `${TYPE_NAMES[record.type]} · ${fmtYear(record.year)}`,
    }),
  );
  const collections = topMatches(
    index.collections,
    MAX_ENTITY_HITS,
    (record) => searchScore(needle, [record.name, ...(record.aliases ?? [])], record.memberSearchTerms ?? []),
    (record) => ({
      kind: 'collection',
      id: record.id,
      title: record.name,
      meta: `群像 · ${record.memberCount} 位人物`,
    }),
  );
  const eras = topMatches(
    index.eras,
    MAX_ENTITY_HITS,
    (record) => searchScore(needle, [record.name, ...(record.aliases ?? [])], []),
    (record) => ({
      kind: 'era',
      id: record.id,
      title: record.name,
      meta: `断代 · ${formatYear(record.from, 'exact', false)}—${formatYear(record.to)}`,
    }),
  );
  const places = topMatches(
    index.places,
    MAX_ENTITY_HITS,
    (record) =>
      searchScore(
        needle,
        [record.name, record.modernName, record.modernName.replace(/^今/, ''), ...(record.aliases ?? [])],
        [],
      ),
    (record) => ({
      kind: 'place',
      id: record.id,
      title: record.name,
      meta: `${PLACE_KIND_NAMES[record.kind]} · ${record.modernName}`,
    }),
  );
  const concepts = topMatches(
    index.concepts,
    MAX_ENTITY_HITS,
    (record) => searchScore(needle, [record.name, ...(record.aliases ?? [])], []),
    (record) => ({
      kind: 'concept',
      id: record.id,
      title: record.name,
      meta: `制度 · ${CONCEPT_CATEGORY_NAMES[record.category]}`,
    }),
  );
  const works = topMatches(
    index.works,
    MAX_ENTITY_HITS,
    // 只认作品名与作者；导读正文里的提及交给全站搜索，免得短词把结果冲淡。
    (record) => searchScore(needle, [record.title], [record.authorName]),
    (record) => ({
      kind: 'work',
      id: record.id,
      title: record.title,
      meta: `${record.kind ? (WORK_KIND_NAMES[record.kind] ?? '作品') : '作品'} · ${record.authorName}`,
    }),
  );
  const paths = topMatches(
    index.paths,
    MAX_ENTITY_HITS,
    (record) => searchScore(needle, [record.title, record.question], [record.summary]),
    (record) => ({
      kind: 'path',
      id: record.id,
      title: record.title,
      meta: `导读 · ${record.stepCount} 步`,
    }),
  );
  return orderHits([people, events, collections, eras, places, concepts, works, paths]);
}

export type QuickHitTarget = { entity: 'person' | 'event'; id: string } | { url: string };

/**
 * 作品没有独立页面：有开着作品视图的群像，就去那里的作品导读；
 * 否则去作者列传；作者也不在轴上时交给全站搜索的作品页签。
 */
function workHitTarget(work: WorkSearchRecord | undefined, index: QuickIndex): QuickHitTarget {
  const guide = work?.collectionIds
    .map((id) => index.collections.find((collection) => collection.id === id))
    .find((collection) => collection?.views?.includes('works'));
  if (guide) return { url: `/collections/${encodeURIComponent(guide.id)}?tab=works` };
  if (work && index.people.some((person) => person.id === work.authorId)) {
    return { entity: 'person', id: work.authorId };
  }
  return { url: `/search?q=${encodeURIComponent(work?.title ?? '')}&type=work` };
}

export function hitTarget(row: QuickHit, index: QuickIndex): QuickHitTarget {
  if (row.kind === 'work')
    return workHitTarget(
      index.works.find((work) => work.id === row.id),
      index,
    );
  if (row.kind === 'person' || row.kind === 'event') return { entity: row.kind, id: row.id };
  const base = {
    collection: '/collections',
    era: '/eras',
    place: '/places',
    concept: '/concepts',
    path: '/paths',
  }[row.kind];
  return { url: `${base}/${encodeURIComponent(row.id)}` };
}

/** ↑↓ 在结果行间移动，到头即停；后加的断代、作品行与人物行一视同仁。 */
export function nextSelectedIndex(key: string, selected: number, count: number): number {
  if (key === 'ArrowDown' && count > 0) return Math.min(selected + 1, count - 1);
  if (key === 'ArrowUp') return Math.max(selected - 1, 0);
  return selected;
}

/**
 * Cmd/Ctrl+K 全站快速查找：瘦索引即时结果直达详情页，
 * 无匹配或明确需要时回车进入全站搜索页。
 */
export function QuickSearch() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [core, setCore] = useState<QuickIndex | null>(null);
  const [works, setWorks] = useState<QuickWorks | null>(null);
  const [selected, setSelected] = useState(0);
  // 瘦索引与作品索引各到各的：作品未到位时照常出人物、事件等结果。
  const index = useMemo<QuickIndex | null>(() => (core ? { ...core, works: works?.works ?? [] } : null), [core, works]);
  const incomplete = Boolean(core?.incomplete || works?.failed);
  const hits = useMemo(() => (index ? searchHits(query, index) : []), [query, index]);
  const yearHits = useMemo<QuickYearHit[]>(
    () =>
      parseTimeQuery(query, index?.reignTitles ?? []).map((match) => ({
        kind: 'year',
        year: match.year,
        title: `直达 ${match.label}`,
        meta: '那一年',
      })),
    [query, index],
  );
  const needle = query.trim();
  const rows: QuickRow[] = needle.length > 0 ? [...yearHits, ...hits, 'site'] : [];
  const activeIndex = rows.length > 0 ? Math.min(selected, rows.length - 1) : 0;
  const noHits = needle.length > 0 && index !== null && !incomplete && hits.length === 0 && yearHits.length === 0;
  // 作品索引未到位时还不能下「没有匹配」的结论。
  const searching = needle.length > 0 && (index === null || (noHits && works === null));

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    const openSearch = () => setOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener(QUICK_SEARCH_EVENT, openSearch);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(QUICK_SEARCH_EVENT, openSearch);
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
      trackEvent('search-open');
      void loadIndex().then(setCore);
      void loadWorks().then(setWorks);
      inputRef.current?.focus();
      inputRef.current?.select();
    } else {
      dialog.close();
      setQuery('');
      setSelected(0);
    }
  }, [open]);

  useEffect(() => {
    if (open && rows.length) {
      listRef.current?.children[activeIndex]?.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, rows.length, open]);

  const run = (row: QuickRow): void => {
    trackEvent('search-select', { kind: row === 'site' ? 'site' : row.kind });
    if (row === 'site') {
      openSiteUrl(`/search?q=${encodeURIComponent(needle)}`);
    } else if (row.kind === 'year') {
      openSiteUrl(`/year/${row.year}`);
    } else if (index) {
      const target = hitTarget(row, index);
      if ('url' in target) openSiteUrl(target.url);
      else openEntity(target.entity, target.id);
    }
    setOpen(false);
  };

  return (
    <dialog
      ref={dialogRef}
      className="lt-quick-search"
      data-quick-search
      aria-label="快速查找"
      onCancel={(event) => {
        event.preventDefault();
        setOpen(false);
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
        if (event.key === 'Escape') {
          event.preventDefault();
          setOpen(false);
          return;
        }
        if (event.target !== inputRef.current) return;
        if (event.key === 'ArrowDown' && rows.length) {
          event.preventDefault();
          setSelected((value) => nextSelectedIndex(event.key, value, rows.length));
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          setSelected((value) => nextSelectedIndex(event.key, value, rows.length));
        } else if (event.key === 'Enter' && rows[activeIndex]) {
          event.preventDefault();
          run(rows[activeIndex]);
        }
      }}
    >
      <div className="lt-quick-search-head">
        <input
          ref={inputRef}
          id="lt-quick-query"
          enterKeyHint="go"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={rows.length > 0}
          aria-controls="lt-quick-results"
          aria-activedescendant={rows.length ? `lt-quick-option-${activeIndex}` : undefined}
          type="search"
          value={query}
          placeholder="查找人名、事件、地名或年份"
          aria-label="查找人物、纪事、年份/年号、群像、断代、地名、制度、作品或导读"
          onChange={(event) => {
            setQuery(event.target.value);
            setSelected(0);
          }}
        />
        <button type="button" className="lt-quick-close" onClick={() => setOpen(false)} aria-label="关闭快速查找">
          关闭
        </button>
      </div>
      <ul ref={listRef} id="lt-quick-results" role="listbox" aria-label="查找结果" className="lt-quick-search-list">
        {rows.map((row, position) => {
          const isSite = row === 'site';
          const active = position === activeIndex;
          return (
            <li
              role="presentation"
              key={isSite ? 'site' : row.kind === 'year' ? `year:${row.year}` : `${row.kind}:${row.id}`}
            >
              <button
                type="button"
                className={active ? 'active' : ''}
                role="option"
                id={`lt-quick-option-${position}`}
                tabIndex={-1}
                aria-selected={active}
                onMouseEnter={() => setSelected(position)}
                onClick={() => run(row)}
              >
                {isSite ? (
                  <>
                    <span className="lt-quick-search-title">在全站搜索「{needle}」</span>
                    <span className="lt-quick-search-meta">搜索页</span>
                  </>
                ) : (
                  <>
                    <span className="lt-quick-search-title">{row.title}</span>
                    <span className="lt-quick-search-meta">{row.meta}</span>
                  </>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {searching && (
        <p role="status" className="lt-quick-search-empty">
          正在查找…
        </p>
      )}
      {noHits && works !== null && (
        <p role="status" className="lt-quick-search-empty">
          没有直接匹配的条目，可在全站搜索相关内容。
        </p>
      )}
      {incomplete && (
        <p className="lt-quick-search-empty" role="status">
          部分条目暂时无法查找。可使用全站搜索，或稍后重新打开。
        </p>
      )}
      <p className="lt-quick-search-foot">↑ ↓ 选择 · 回车打开 · Esc 关闭</p>
    </dialog>
  );
}
