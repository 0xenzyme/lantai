import type { SearchRecord } from '../types';
import { categoryName, type SiteLibrary } from './data';
import { peopleDirectoryResults } from './directory-cards';
import { directoryFrame } from './directory-frame';
import { pageRange, parseDirectoryQuery } from './discovery-state';
import { peopleDirectorySelection } from './people-directory-filters';

export { eventsDirectory } from './events-directory';
export { collectionsDirectory } from './collections-directory';

function uniquePeople(library: SiteLibrary): SearchRecord[] {
  return [
    ...new Map(
      library.people.filter((person) => person.kind !== 'event').map((person) => [person.id, person]),
    ).values(),
  ];
}

function sortPeople(people: SearchRecord[], sort: string): SearchRecord[] {
  return people.sort((left, right) => {
    if (sort === 'birth-desc')
      return (
        (right.birth ?? Number.NEGATIVE_INFINITY) - (left.birth ?? Number.NEGATIVE_INFINITY) ||
        left.display.localeCompare(right.display, 'zh-CN') ||
        left.id.localeCompare(right.id)
      );
    if (sort === 'featured')
      return left.display.localeCompare(right.display, 'zh-CN') || left.id.localeCompare(right.id);
    return (
      (left.birth ?? Number.POSITIVE_INFINITY) - (right.birth ?? Number.POSITIVE_INFINITY) ||
      left.display.localeCompare(right.display, 'zh-CN') ||
      left.id.localeCompare(right.id)
    );
  });
}

export function peopleDirectory(library: SiteLibrary, search: string): string {
  const state = parseDirectoryQuery(
    search,
    {
      dynasty: { values: library.catalog?.topics.map((topic) => topic.id) ?? [] },
      category: { values: library.catalog?.categories.map((category) => category.id) ?? [], multiple: true },
      sort: { values: ['birth', 'birth-desc', 'featured'] },
      view: { values: ['grid', 'list'] },
    },
    { sort: 'birth', view: 'list' },
  );
  const { people, filters } = peopleDirectorySelection(library, state);
  sortPeople(people, state.sort);
  const perPage = 24;
  const { start, end } = pageRange(people.length, state, perPage);
  const page = people.slice(start, end);
  const labels = Array.isArray(state.values.category)
    ? state.values.category.map((id) => categoryName(library, id))
    : [];
  const topic = library.catalog?.topics.find((item) => item.id === state.values.dynasty);
  return directoryFrame({
    kind: 'people',
    title: '列传',
    caption: `${uniquePeople(library).length.toLocaleString('zh-CN')} 位人物 · ${library.catalog?.topics.length ?? 0} 个时期`,
    placeholder: '搜索姓名、别名、身份或标签',
    state,
    filters,
    active: [topic?.title, ...labels, state.q && `“${state.q}”`].filter((label): label is string => Boolean(label)),
    count: people.length,
    unit: '位人物',
    sortOptions: [
      ['birth', '生年从早到晚'],
      ['birth-desc', '生年从晚到早'],
      ['featured', '按名称排序'],
    ],
    listLabel: '名册',
    results: page.length ? peopleDirectoryResults(page, library, state.view) : '',
    perPage,
  });
}
