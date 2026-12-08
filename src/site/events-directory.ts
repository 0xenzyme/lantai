import { TYPE_NAMES } from '../app/skins';
import type { EventCatalog, EventRecord } from '../types';
import { eventRecords, type SiteLibrary } from './data';
import { eventDirectoryCard, eventDirectoryList } from './directory-cards';
import { directoryFacetRow, directoryFrame } from './directory-frame';
import { directoryPersonField } from './directory-person-picker';
import { parseDirectoryQuery, pageRange, searchScore } from './discovery-state';

export function eventsDirectory(library: SiteLibrary, search: string): string {
  const people = new Map(
    library.people.filter((person) => person.kind !== 'event').map((person) => [person.id, person]),
  );
  const catalogNames = { military: '军事目录', history: '历史目录' };
  const state = parseDirectoryQuery(
    search,
    {
      dynasty: { values: library.eras.map((era) => era.id) },
      type: { values: Object.keys(TYPE_NAMES), multiple: true },
      catalog: { values: Object.keys(catalogNames) },
      person: { values: [...people.keys()] },
      sort: { values: ['year', 'year-desc', 'importance'] },
      view: { values: ['list', 'grid'] },
    },
    { sort: 'year', view: 'list' },
  );
  const selectedTypes = Array.isArray(state.values.type) ? state.values.type : [];
  const dynasty = state.values.dynasty as string | undefined;
  const catalog = state.values.catalog as EventCatalog | undefined;
  const personId = state.values.person as string | undefined;
  const records = eventRecords(library);
  const matches: EventRecord[] = [];
  const candidateIds = new Set<string>();
  const eraCounts = new Map<string, number>();
  const typeCounts = new Map<string, number>();
  const catalogCounts = new Map<string, number>();
  const count = (counts: Map<string, number>, ids: string[]) => {
    for (const id of ['', ...ids]) counts.set(id, (counts.get(id) ?? 0) + 1);
  };

  for (const event of records) {
    const involved = [...(event.people ?? []), ...(event.commanders ?? []).map((commander) => commander.id)];
    if (state.q) {
      const names = involved.flatMap((id) => {
        const person = people.get(id);
        return person ? [person.display, person.name, ...(person.aliases ?? [])] : [];
      });
      if (
        searchScore(
          state.q,
          [event.name, event.display, ...(event.aliases ?? [])],
          [event.place ?? '', event.placeNow ?? '', ...names],
        ) < 0
      )
        continue;
    }
    const inEra = !dynasty || event.dynasties?.includes(dynasty);
    const inType = !selectedTypes.length || selectedTypes.includes(event.type);
    const inCatalog = !catalog || event.catalogs?.includes(catalog);
    if (inEra && inType && inCatalog) {
      for (const id of involved) candidateIds.add(id);
    }
    if (personId && !involved.includes(personId)) continue;
    if (inType && inCatalog) count(eraCounts, event.dynasties ?? []);
    if (inEra && inCatalog) count(typeCounts, [event.type]);
    if (inEra && inType) count(catalogCounts, event.catalogs ?? []);
    if (inEra && inType && inCatalog) matches.push(event);
  }
  matches.sort((left, right) =>
    state.sort === 'year-desc'
      ? right.year - left.year || left.id.localeCompare(right.id)
      : state.sort === 'importance'
        ? right.importance - left.importance || left.year - right.year || left.id.localeCompare(right.id)
        : left.year - right.year || right.importance - left.importance || left.id.localeCompare(right.id),
  );
  const path = '/events';
  const periodRow = directoryFacetRow({
    path,
    key: 'dynasty',
    label: '朝代',
    state,
    compact: true,
    choices: [{ id: '', label: '全部朝代' }, ...library.eras.map((era) => ({ id: era.id, label: era.name }))].map(
      (entry) => ({ ...entry, count: eraCounts.get(entry.id) ?? 0 }),
    ),
  });
  const typeRow = directoryFacetRow({
    path,
    key: 'type',
    label: '类型',
    state,
    multiple: true,
    choices: [['', '全部类型'], ...Object.entries(TYPE_NAMES)].map(([id, label]) => ({
      id,
      label,
      count: typeCounts.get(id) ?? 0,
    })),
  });
  const catalogRow = directoryFacetRow({
    path,
    key: 'catalog',
    label: '收录目录',
    state,
    choices: [['', '全部目录'], ...Object.entries(catalogNames)].map(([id, label]) => ({
      id,
      label,
      count: catalogCounts.get(id) ?? 0,
    })),
  });
  const selectedPerson = people.get(personId ?? '');
  const selectedName = selectedPerson?.display || selectedPerson?.name || '';
  const filters = `<div class="lt-ev-filter-head">${periodRow}<details class="lt-ev-tools" data-disclosure="event-tools"><summary data-index-focus="event-tools">目录与人物</summary>
    <div class="lt-ev-tool-panel">${catalogRow}${directoryPersonField({
      id: 'event-person',
      selected: personId ?? '',
      name: selectedName,
      candidates: candidateIds,
      suggestOnFocus: Boolean(dynasty || catalog || selectedTypes.length || state.q),
    })}</div></details></div>${typeRow}`;
  const active = [
    library.eras.find((era) => era.id === dynasty)?.name,
    ...selectedTypes.map((type) => TYPE_NAMES[type as keyof typeof TYPE_NAMES]),
    catalog ? catalogNames[catalog] : '',
    selectedName,
    state.q && `“${state.q}”`,
  ].filter((label): label is string => Boolean(label));
  const perPage = 20;
  const { start, end } = pageRange(matches.length, state, perPage);
  const page = matches.slice(start, end);
  return directoryFrame({
    kind: 'events',
    title: '纪事',
    caption: `${records.length} 条纪事`,
    placeholder: '搜索事件、地点或相关人物',
    state,
    filters,
    active,
    count: matches.length,
    unit: '条纪事',
    sortOptions: [
      ['year', '起始年从早到晚'],
      ['year-desc', '起始年从晚到早'],
      ['importance', '编辑推荐'],
    ],
    listLabel: '列表',
    results: page.length
      ? state.view === 'grid'
        ? `<div class="lt-event-directory lt-event-directory-grid">${page.map((event) => eventDirectoryCard(event, library, 'grid')).join('')}</div>`
        : eventDirectoryList(page, library)
      : '',
    perPage,
  });
}
