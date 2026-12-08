import type { SearchRecord } from '../types';
import type { SiteLibrary } from './data';
import { directoryUrl, searchScore, type DirectoryQuery } from './discovery-state';
import { escapeHtml } from './escape';
import { icon } from './icons';

const quickRoles = ['monarch', 'general', 'chancellor', 'official', 'poetry', 'scholar'];

interface Facet {
  id: string;
  label: string;
  count: number;
  selected: boolean;
  href: string;
}

function choice(facet: Facet, area: 'period' | 'quick' | 'all'): string {
  const text = `<span>${escapeHtml(facet.label)}</span><small>${facet.count.toLocaleString('zh-CN')}</small>`;
  const attrs = `class="lt-facet-choice" data-facet-label="${escapeHtml(facet.label)}"`;
  if (!facet.count && !facet.selected) return `<span ${attrs} aria-disabled="true">${text}</span>`;
  return `<a ${attrs} href="${escapeHtml(facet.href)}" data-site-link data-facet-key="${area}:${escapeHtml(facet.id)}"${facet.selected ? ' aria-current="true"' : ''}>${text}</a>`;
}

/** 面板上的数字即当前关键词和其它已选条件下能看到的去重人数。 */
export function peopleDirectorySelection(
  library: SiteLibrary,
  state: DirectoryQuery,
): {
  people: SearchRecord[];
  filters: string;
} {
  const dynasty = state.values.dynasty;
  const selected = new Set(Array.isArray(state.values.category) ? state.values.category : []);
  const selectedIds = [...selected];
  const categories = library.catalog?.categories ?? [];
  const categoryNames = new Map(categories.map((item) => [item.id, item.name]));
  const topics = library.catalog?.topics ?? [];
  const periodCounts = new Map(topics.map((topic) => [topic.id, new Set<string>()]));
  const allPeriods = new Set<string>();
  const allRolesInPeriod = new Set<string>();
  const matching = new Map<string, SearchRecord>();
  const rolePeople = new Map(categories.map((role) => [role.id, new Set<string>()]));

  for (const person of library.people) {
    if (person.kind === 'event') continue;
    if (
      state.q &&
      searchScore(
        state.q,
        [person.name, person.display, ...(person.aliases ?? [])],
        [
          person.title ?? '',
          ...(person.tags ?? []),
          ...(person.categories ?? []).flatMap((id) => [id, categoryNames.get(id) ?? id]),
        ],
      ) < 0
    )
      continue;
    const inPeriod = !dynasty || person.topicId === dynasty;
    if (inPeriod) allRolesInPeriod.add(person.id);
    if (!selectedIds.every((id) => person.categories?.includes(id))) continue;
    allPeriods.add(person.id);
    periodCounts.get(person.topicId)?.add(person.id);
    if (!inPeriod) continue;
    matching.set(person.id, person);
    for (const role of person.categories ?? []) rolePeople.get(role)?.add(person.id);
  }

  const periodFacet = (id: string, label: string, count: number): Facet => ({
    id,
    label,
    count,
    selected: (dynasty ?? '') === id,
    href: directoryUrl('/people', state, { dynasty: id || undefined, page: undefined }),
  });
  const periods = [
    periodFacet('', '全部时期', allPeriods.size),
    ...topics.map((topic) => periodFacet(topic.id, topic.title, periodCounts.get(topic.id)!.size)),
  ];
  const roles: Facet[] = categories.map(({ id, name }) => {
    const hasRole = selected.has(id);
    const next = hasRole ? selectedIds.filter((role) => role !== id) : [...selectedIds, id];
    return {
      id,
      label: name,
      count: rolePeople.get(id)!.size,
      selected: hasRole,
      href: directoryUrl('/people', state, { category: next.length ? next : undefined, page: undefined }),
    };
  });
  const allRoles: Facet = {
    id: '',
    label: '全部身份',
    count: allRolesInPeriod.size,
    selected: !selected.size,
    href: directoryUrl('/people', state, { category: undefined, page: undefined }),
  };
  const quick = [...new Set([...quickRoles, ...selected])].flatMap((id) => {
    const role = roles.find((item) => item.id === id);
    return role ? [role] : [];
  });
  const activeRoles = roles.filter((role) => role.selected);
  const panelRoles = [...new Set([allRoles, ...activeRoles, ...quick, ...roles])];
  const mobileRoles = activeRoles.map((role) => role.label);
  const filters = `<section class="lt-people-filters" aria-label="人物筛选">
    <div class="lt-pf-period">
      <div class="lt-pf-line lt-pf-desktop" role="group" aria-label="所属时期"><strong class="lt-pf-label">时期</strong><div class="lt-pf-options">${periods.map((item) => choice(item, 'period')).join('')}</div></div>
      <label class="lt-pf-mobile-period"><span aria-hidden="true">时期</span><b aria-hidden="true">${escapeHtml(periods.find((period) => period.selected)!.label)}</b><span class="lt-facet-caret" aria-hidden="true"></span><select aria-label="所属时期" data-facet-period>${periods
        .map(
          (item) =>
            `<option value="${escapeHtml(item.href)}"${item.selected ? ' selected' : ''}${!item.selected && !item.count ? ' disabled' : ''}>${escapeHtml(item.label)}（${item.count}）</option>`,
        )
        .join('')}</select></label>
    </div>
    <div class="lt-pf-line lt-pf-role" role="group" aria-label="人物身份">
      <strong class="lt-pf-label lt-pf-desktop">身份</strong>
      <div class="lt-pf-options">
        <div class="lt-pf-quick">${[allRoles, ...quick].map((item) => choice(item, 'quick')).join('')}</div>
        <details class="lt-pf-more"><summary class="lt-facet-choice" data-facet-roles-trigger><span class="lt-pf-more-wide">更多身份</span><span class="lt-pf-more-small">身份 <b>${mobileRoles.length ? escapeHtml(mobileRoles.join('、')) : '全部身份'}</b></span><span aria-hidden="true" class="lt-facet-caret"></span></summary>
          <div class="lt-pf-panel"><div class="lt-pf-panel-head"><h3>人物身份</h3><span>多选时须同时满足</span></div>
            <label class="lt-pf-find">${icon('search')}<input type="search" aria-label="查找身份" placeholder="查找身份" data-facet-find /></label>
            <div class="lt-pf-all" aria-label="全部身份">${panelRoles.map((item) => choice(item, 'all')).join('')}</div>
            <p data-facet-empty role="status" hidden>没有匹配的身份</p>
          </div>
        </details>
      </div>
    </div>
  </section>`;
  return { people: [...matching.values()], filters };
}
