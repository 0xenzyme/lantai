import { entityLink } from './components';
import { escapeHtml } from './escape';
import { mountRelationAtlas } from './person-relation-atlas';
import { mountRelationExplorer } from './person-relation-explorer';
import { mountRelationViewport } from './person-relation-viewport';

/**
 * 人物页关系图的交互层：总览网络、聚焦图与专题图共用同一份关系索引和关系列表。
 * 查找框等图滚近视口才挂载它，关系索引也到这时才下载。
 */
export function mountRelationNetwork(
  panel: HTMLElement,
  svg: SVGSVGElement,
  select: (id: string) => void,
  signal: AbortSignal,
) {
  const center = svg.querySelector<SVGGElement>('[data-node-id].is-center')!;
  const name = center.dataset.centerName!;
  const header = panel.querySelector<HTMLElement>('.lt-graph-header-top')!;
  const list = panel.querySelector<HTMLElement>('.lt-person-relation-list-container')!;
  const wrapper = panel.querySelector<HTMLElement>('.lt-local-relation-graph-wrapper')!;
  const toolbar = document.createElement('div');
  toolbar.className = 'lt-explore-viewport-tools';
  header.append(toolbar);
  const listHeading = document.createElement('h3');
  listHeading.className = 'lt-explore-list-heading';
  list.prepend(listHeading);
  const explorer = mountRelationExplorer(panel, select);
  const viewport = mountRelationViewport(svg, toolbar, select, name);
  const filterLabel = panel.querySelector<HTMLElement>('.lt-network-filter-label');

  // 专题图只给编排过场景的人物；没有专题的人物不放「全部人物」这一排。
  const nav = document.createElement('div');
  nav.className = 'lt-network-scopes';
  nav.setAttribute('role', 'group');
  nav.setAttribute('aria-label', '关系网范围');
  nav.hidden = true;
  const atlasHost = document.createElement('div');
  atlasHost.hidden = true;
  panel.querySelector('[data-relation-finder]')!.after(nav);
  wrapper.before(atlasHost);
  const atlas = mountRelationAtlas(atlasHost, panel, select, nav, center.dataset.nodeId!);
  if (!atlas) {
    nav.remove();
    atlasHost.remove();
  }
  const allPeople = atlas ? document.createElement('button') : undefined;
  if (allPeople) {
    allPeople.type = 'button';
    allPeople.innerHTML = `全部人物 <span>${svg.querySelectorAll('[data-node-id]:not(.is-center)').length}</span>`;
    nav.prepend(allPeople);
  }
  let showAll = true;
  let currentFilter = 'all';

  function showNetwork(id: string | undefined, mode: 'graph' | 'list') {
    const focused = !!id && mode === 'graph';
    const browsing = mode === 'graph' && !id;
    const showAtlas = browsing && !showAll;
    panel.classList.toggle('lt-explore-focused', focused);
    if (atlas) nav.hidden = !browsing;
    atlasHost.hidden = !showAtlas;
    atlas?.setVisible(showAtlas);
    allPeople?.setAttribute('aria-pressed', String(browsing && showAll));
    wrapper.hidden = showAtlas;
    toolbar.hidden = !browsing || !showAll;
    listHeading.hidden = !focused;
    const row = focused ? list.querySelector<HTMLLIElement>('li[aria-current="true"]') : null;
    if (row) {
      listHeading.innerHTML = `${entityLink('person', id!, row.dataset.personDisplay!)}<span>与${escapeHtml(name)}的关系</span>`;
    }
    // 总览里筛选挑的是与中心人物的直接关系；聚焦后挑的是所选人物自己的关系。
    if (filterLabel) filterLabel.textContent = row ? `${row.dataset.personDisplay}的关系` : `与${name}的关系`;
    explorer.update(id, mode, currentFilter);
    viewport.updateFilter(currentFilter);
  }
  nav.addEventListener(
    'click',
    (event) => {
      const button = (event.target as Element).closest('button');
      if (!button) return;
      showAll = button === allPeople;
      showNetwork(undefined, 'graph');
    },
    { signal },
  );
  return {
    update(id: string | undefined, mode: 'graph' | 'list', filter: string) {
      currentFilter = filter;
      showNetwork(id, mode);
    },
    destroy() {
      explorer.destroy();
      atlas?.destroy();
      viewport.destroy();
    },
  };
}
