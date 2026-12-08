import { useEffect, useMemo, useRef, useState } from 'react';
import { QUICK_SEARCH_EVENT } from './navigation-events';
import { trackEvent } from '../analytics';
import { TYPE_NAMES } from '../app/skins';
import { fmtYear } from '../app/util';
import {
  loadCollectionIndex,
  loadConceptIndex,
  loadPathIndex,
  loadPlaceIndex,
  loadReignTitles,
  loadTimelineEventIndex,
  loadTimelinePeopleIndex,
} from '../loader';
import { CONCEPT_CATEGORY_NAMES } from '../site/concepts';
import { openEntity, openSiteUrl } from '../site/context';
import { searchScore } from '../site/discovery-state';
import { formatLifeRange } from '../site/format';
import { PLACE_KIND_NAMES } from '../site/places';
import { parseTimeQuery } from '../site/synchronicity';
import type {
  CollectionSummary,
  ConceptSummary,
  PlaceSummary,
  ReadingPathSummary,
  ReignTitle,
  TimelineEventRecord,
  TimelinePersonRecord,
} from '../types';

type QuickHitKind = 'person' | 'event' | 'collection' | 'place' | 'concept' | 'path';

interface QuickHit {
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

interface QuickIndex {
  incomplete: boolean;
  people: TimelinePersonRecord[];
  events: TimelineEventRecord[];
  reignTitles: ReignTitle[];
  collections: CollectionSummary[];
  places: PlaceSummary[];
  concepts: ConceptSummary[];
  paths: ReadingPathSummary[];
}

const MAX_PEOPLE_HITS = 4;
const MAX_EVENT_HITS = 4;
const MAX_ENTITY_HITS = 3;

/** 瘦索引全站共用一份，首次唤起后缓存在模块里；单项失败按空表降级，不阻断其余实体搜索。 */
let indexPromise: Promise<QuickIndex> | null = null;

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
  ]).then(([people, events, reignTitles, collections, places, concepts, paths]) => {
    if (incomplete) indexPromise = null;
    return { people, events, reignTitles, collections, places, concepts, paths, incomplete };
  });
  return indexPromise;
}

function topMatches<T>(
  records: readonly T[],
  limit: number,
  score: (record: T) => number,
  toHit: (record: T) => QuickHit,
): QuickHit[] {
  const scored: Array<{ score: number; hit: QuickHit }> = [];
  for (const record of records) {
    const value = score(record);
    if (value < 0) continue;
    scored.push({ score: value, hit: toHit(record) });
  }
  scored.sort((left, right) => left.score - right.score);
  return scored.slice(0, limit).map((item) => item.hit);
}

function searchHits(query: string, index: QuickIndex): QuickHit[] {
  const needle = query.trim();
  if (needle.length === 0) return [];
  const people = topMatches(
    index.people,
    MAX_PEOPLE_HITS,
    (record) => searchScore(needle, [record.name, record.display, ...(record.aliases ?? [])], []),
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
    (record) => searchScore(needle, [record.name, record.display, ...(record.aliases ?? [])], []),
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
  return [...people, ...events, ...collections, ...places, ...concepts, ...paths];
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
  const [index, setIndex] = useState<QuickIndex | null>(null);
  const [selected, setSelected] = useState(0);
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
      void loadIndex().then(setIndex);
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
    } else if (row.kind === 'person' || row.kind === 'event') {
      openEntity(row.kind, row.id);
    } else {
      const routeBase =
        row.kind === 'collection'
          ? '/collections'
          : row.kind === 'place'
            ? '/places'
            : row.kind === 'concept'
              ? '/concepts'
              : '/paths';
      openSiteUrl(`${routeBase}/${encodeURIComponent(row.id)}`);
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
          setSelected((value) => Math.min(value + 1, rows.length - 1));
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          setSelected((value) => Math.max(value - 1, 0));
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
          aria-label="查找人物、纪事、年份/年号、群像、地名、制度或导读"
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
      {needle.length > 0 && index === null && (
        <p role="status" className="lt-quick-search-empty">
          正在查找…
        </p>
      )}
      {needle.length > 0 && index !== null && !index.incomplete && hits.length === 0 && yearHits.length === 0 && (
        <p role="status" className="lt-quick-search-empty">
          没有直接匹配的条目，可在全站搜索相关内容。
        </p>
      )}
      {index?.incomplete && (
        <p className="lt-quick-search-empty" role="status">
          部分条目暂时无法查找。可使用全站搜索，或稍后重新打开。
        </p>
      )}
      <p className="lt-quick-search-foot">↑ ↓ 选择 · 回车打开 · Esc 关闭</p>
    </dialog>
  );
}
