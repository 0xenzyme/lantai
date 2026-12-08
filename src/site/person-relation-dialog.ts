import { entityLink } from './components';
import { escapeHtml } from './escape';
import { mountRelationAtlas } from './person-relation-atlas';
import { mountRelationExplorer } from './person-relation-explorer';
import { mountRelationViewport } from './person-relation-viewport';
import './styles/relation-dialog.css';

/** 大图复用原来的总览和关系列表，退出时归还给列传。 */
export function mountRelationDialog(panel: HTMLElement, svg: SVGSVGElement, select: (id: string) => void) {
  const center = svg.querySelector<SVGGElement>('[data-node-id].is-center')!;
  const name = center.dataset.centerName!;
  const header = panel.querySelector<HTMLElement>('.lt-graph-header-top')!;
  const title = panel.querySelector<HTMLElement>('#person-relations span')!;
  const hint = panel.querySelector<HTMLElement>('.lt-graph-hint')!;
  const list = panel.querySelector<HTMLElement>('.lt-person-relation-list-container')!;
  const wrapper = panel.querySelector<HTMLElement>('.lt-local-relation-graph-wrapper')!;
  const oldTitle = title.textContent;
  const oldHint = hint.textContent;
  const toolbar = document.createElement('div');
  toolbar.className = 'lt-explore-viewport-tools';
  header.append(toolbar);
  const listHeading = document.createElement('h3');
  listHeading.className = 'lt-explore-list-heading';
  list.prepend(listHeading);
  title.textContent = `${name}的人物关系网`;
  hint.textContent = '点人物查看关系，点线读注记。';
  const nav = document.createElement('div');
  nav.className = 'lt-network-scopes';
  nav.setAttribute('role', 'group');
  nav.setAttribute('aria-label', '关系网范围');
  const atlasHost = document.createElement('div');
  panel.querySelector('[data-relation-finder]')!.after(nav);
  wrapper.before(atlasHost);
  const allPeople = document.createElement('button');
  allPeople.type = 'button';
  allPeople.innerHTML = `全部人物 <span>${svg.querySelectorAll('[data-node-id]:not(.is-center)').length}</span>`;
  nav.append(allPeople);
  const atlas = mountRelationAtlas(atlasHost, panel, select, nav, center.dataset.nodeId!);
  const explorer = mountRelationExplorer(panel, select);
  let viewport: ReturnType<typeof mountRelationViewport> | undefined;
  let showAll = true;
  let currentFilter = 'all';

  function showNetwork(id: string | undefined, mode: 'graph' | 'list') {
    const focused = !!id && mode === 'graph';
    const browsing = mode === 'graph' && !id;
    const showAtlas = browsing && !showAll;
    panel.classList.toggle('lt-explore-focused', focused);
    nav.hidden = !browsing;
    atlasHost.hidden = !showAtlas;
    atlas?.setVisible(showAtlas);
    allPeople.setAttribute('aria-pressed', String(browsing && showAll));
    wrapper.hidden = showAtlas;
    toolbar.hidden = !browsing || !showAll;
    listHeading.hidden = !focused;
    if (focused && !list.hidden) {
      const row = list.querySelector<HTMLLIElement>('li[aria-current="true"]')!;
      listHeading.innerHTML = `${entityLink('person', id!, row.dataset.personDisplay!)}<span>与${escapeHtml(name)}的关系</span>`;
    }
    explorer.update(id, mode, currentFilter);
    if (browsing && showAll) {
      viewport ??= mountRelationViewport(svg, toolbar, select, name);
      viewport.updateFilter(currentFilter);
    }
  }
  nav.addEventListener('click', (event) => {
    const button = (event.target as Element).closest('button');
    if (!button) return;
    showAll = button === allPeople;
    showNetwork(undefined, 'graph');
  });
  return {
    update(id: string | undefined, mode: 'graph' | 'list', filter: string) {
      currentFilter = filter;
      showNetwork(id, mode);
    },
    destroy() {
      explorer.destroy();
      atlas?.destroy();
      viewport?.destroy();
      wrapper.hidden = false;
      nav.remove();
      atlasHost.remove();
      toolbar.remove();
      listHeading.remove();
      panel.classList.remove('lt-explore-focused');
      title.textContent = oldTitle;
      hint.textContent = oldHint;
    },
  };
}
