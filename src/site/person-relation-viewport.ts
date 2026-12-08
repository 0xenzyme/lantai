import { loadSiteLibrary, retrySiteData } from './data';
import { graphEdgeEndpoints, RELATION_COLORS, RELATION_TYPE_NAMES } from './person-relation-graph';
import { layoutRelationNetwork } from './person-relation-network-layout';
import './styles/relation-viewport.css';

const scales = [1, 1.5, 2, 3];
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** 大图共享原来的总览 SVG。位移作用在节点外层，关闭时撤回，不改小图的布局。 */
export function mountRelationViewport(
  svg: SVGSVGElement,
  toolbar: HTMLElement,
  onChoose: (id: string) => void,
  centerName: string,
) {
  const controller = new AbortController();
  const { signal } = controller;
  const original = svg.getAttribute('viewBox')!;
  const narrow = window.matchMedia('(max-width: 639px)').matches;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const nodes = [...svg.querySelectorAll<SVGGElement>('[data-node-id]')].map((g) => {
    const circle = g.querySelector<SVGCircleElement>('.lt-graph-node-circle')!;
    const x = circle.cx.baseVal.value;
    const y = circle.cy.baseVal.value;
    const fixed = g.classList.contains('is-center');
    const radius = fixed ? 12 : 6;
    const label = g.querySelector<SVGTextElement>('.lt-graph-node-name')!;
    const labelY = label.getAttribute('y')!;
    label.setAttribute('y', String(y + radius + 15));
    const anchor = g.querySelector('a');
    anchor?.setAttribute('role', 'button');
    return {
      g,
      anchor,
      label,
      labelY,
      id: g.dataset.nodeId!,
      halfWidth: Math.max(13, label.textContent!.length * (fixed ? 7.5 : 6.5)),
      x,
      y,
      radius,
      homeX: x,
      homeY: y,
      restX: x,
      restY: y,
      goalX: x,
      goalY: y,
      fixed,
    };
  });
  const sparse = nodes.length <= 5;
  const full = new DOMRect(
    0,
    0,
    narrow ? 380 : sparse ? 660 : 900,
    nodes.length === 2 ? 200 : sparse ? 335 : narrow ? 545 : 505,
  );
  const box = DOMRect.fromRect(full);
  type Node = (typeof nodes)[number];
  const byId = new Map(nodes.map((n) => [n.g.dataset.nodeId!, n]));
  const center = nodes.find((n) => n.fixed)!;
  const attrs = ['x1', 'y1', 'x2', 'y2'];
  const NS = 'http://www.w3.org/2000/svg';
  const group = svg.querySelector<SVGGElement>('.lt-edges-group')!;
  const wrapper = svg.closest('.lt-local-relation-graph-wrapper')!;
  const stat = wrapper.querySelector<HTMLElement>('.lt-graph-stat')!;
  const originalStat = stat.innerHTML;
  const filters = wrapper.querySelector<HTMLElement>('.lt-graph-filters');
  const filterLabel = document.createElement('span');
  filterLabel.className = 'lt-network-filter-label';
  filterLabel.id = 'lt-network-direct-filter-label';
  filterLabel.textContent = `与${centerName}的关系`;
  filters?.prepend(filterLabel);
  filters?.setAttribute('aria-labelledby', filterLabel.id);
  const reading = document.createElement('div');
  reading.className = 'lt-network-reading';
  reading.setAttribute('aria-live', 'polite');
  svg.after(reading);
  let currentFilter = 'all';
  const neighbors = new Map(nodes.map((n) => [n.id, new Set<string>()]));
  let selectedWire: SVGGElement | undefined;
  const noteByEdge = new Map<SVGGElement, string>();
  const edges = [...svg.querySelectorAll<SVGGElement>('.lt-local-graph-edge')].map((edge) => {
    const line = edge.querySelector('line')!;
    const type = edge.dataset.edgeType!;
    const note = edge.querySelector('title')!.textContent!.replace(/^[^：]+：/, '');
    return {
      g: edge,
      type,
      note,
      lateral: false,
      line,
      coords: attrs.map((key) => line.getAttribute(key)!),
      source: byId.get(edge.dataset.source!)!,
      target: byId.get(edge.dataset.target!)!,
      offset: clamp(Number(edge.dataset.edgeOffset), -5, 5),
      hit: document.createElementNS(NS, 'line'),
    };
  });
  type Wire = (typeof edges)[number];
  const directCount = edges.length;
  function setupWire(wire: Wire) {
    const { g, hit, note, source, target, type } = wire;
    const title =
      source.label.textContent + '与' + target.label.textContent + '：' + (RELATION_TYPE_NAMES[type] ?? type);
    hit.classList.add('lt-network-wire-hit');
    g.append(hit);
    g.setAttribute('role', 'button');
    g.setAttribute('tabindex', '0');
    g.setAttribute('aria-label', title);
    g.dataset.networkWire = '';
    if (!wire.lateral) g.classList.add('lt-network-direct');
    noteByEdge.set(g, note);
  }
  function readWire(g?: SVGGElement) {
    selectedWire?.removeAttribute('aria-pressed');
    selectedWire = g;
    reading.replaceChildren();
    if (!g) return;
    g.setAttribute('aria-pressed', 'true');
    const heading = document.createElement('strong');
    heading.textContent = g.getAttribute('aria-label');
    reading.append(heading, document.createTextNode(noteByEdge.get(g) || '这条关系暂无注记。'));
  }
  function updateFilter(type: string) {
    currentFilter = type;
    for (const wire of edges) {
      if (!wire.lateral) continue;
      const visible =
        type === 'all' ||
        (wire.type === type &&
          [wire.source, wire.target].every((n) => n.g.dataset.nodeTypes!.split(' ').includes(type)));
      wire.g.classList.toggle('is-hidden', !visible);
    }
    if (selectedWire?.classList.contains('is-hidden')) readWire();
  }
  function setPositions() {
    const points = layoutRelationNetwork(
      nodes,
      edges.filter((e) => e.lateral).map((e) => ({ source: e.source.id, target: e.target.id })),
      full.width,
      full.height,
    );
    nodes.forEach((n, i) => {
      n.x = n.restX = n.goalX = points[i].x;
      n.y = n.restY = n.goalY = points[i].y;
      n.g.setAttribute('transform', `translate(${n.x - n.homeX} ${n.y - n.homeY})`);
    });
    paintNodes();
  }
  async function loadCrossLinks() {
    const data = await loadSiteLibrary(['relationsGraph']);
    if (signal.aborted) return;
    if (data.failures.includes('relationsGraph')) {
      loadMessage.replaceChildren('人物之间的连线未能载入。', retry);
      return;
    }
    loadMessage.replaceChildren();
    const local = data.relationsGraph!.filter(
      (e) => e.source !== center.id && e.target !== center.id && byId.has(e.source) && byId.has(e.target),
    );
    for (const e of local) {
      const source = byId.get(e.source)!,
        target = byId.get(e.target)!;
      neighbors.get(source.id)!.add(target.id);
      neighbors.get(target.id)!.add(source.id);
      const g = document.createElementNS(NS, 'g'),
        line = document.createElementNS(NS, 'line');
      g.classList.add('lt-network-cross');
      g.dataset.source = e.source;
      g.dataset.target = e.target;
      g.dataset.type = e.type;
      line.setAttribute('stroke', RELATION_COLORS[e.type]?.stroke ?? 'currentColor');
      if (e.directed) line.setAttribute('marker-end', `url(#local-graph-arrow-${e.type})`);
      g.append(line);
      group.append(g);
      const pair = local.filter(
        (p) => (p.source === e.source && p.target === e.target) || (p.source === e.target && p.target === e.source),
      );
      const offset = (pair.indexOf(e) - (pair.length - 1) / 2) * 7 * (pair[0].source === e.source ? 1 : -1);
      const wire = {
        g,
        line,
        source,
        target,
        offset,
        type: e.type,
        note: e.note ?? '',
        coords: [],
        lateral: true,
        hit: document.createElementNS(NS, 'line'),
      };
      edges.push(wire);
      setupWire(wire);
    }
    if (local.length) setPositions();
    updateFilter(currentFilter);
    stat.textContent = `${nodes.length - 1} 位关联人物 · ${directCount} 条直接关系 · ${local.length} 条人物间关系`;
  }
  const loadMessage = document.createElement('div');
  loadMessage.className = 'lt-network-loading';
  loadMessage.setAttribute('role', 'status');
  reading.after(loadMessage);
  const retry = document.createElement('button');
  retry.textContent = '重试';
  retry.type = 'button';
  retry.addEventListener(
    'click',
    () => {
      retrySiteData('relationsGraph');
      loadMessage.textContent = '正在读取人物之间的关系…';
      void loadCrossLinks();
    },
    { signal },
  );
  const nodeAt = (target: EventTarget | null) => {
    const id = target instanceof Element ? target.closest<SVGGElement>('[data-node-id]')?.dataset.nodeId : undefined;
    return id ? byId.get(id) : undefined;
  };

  toolbar.innerHTML = `<div class="lt-relation-zoom" role="group" aria-label="关系图缩放">
    <button type="button" data-zoom="out" aria-label="缩小关系图" title="缩小关系图"><svg aria-hidden="true" viewBox="0 0 20 20"><path d="M4 10h12"/></svg></button>
    <output aria-label="缩放比例"></output>
    <button type="button" data-zoom="in" aria-label="放大关系图" title="放大关系图"><svg aria-hidden="true" viewBox="0 0 20 20"><path d="M4 10h12M10 4v12"/></svg></button>
    <button type="button" data-zoom="fit">适应窗口</button>
  </div>`;
  const out = toolbar.querySelector<HTMLButtonElement>('[data-zoom="out"]')!;
  const zoomIn = toolbar.querySelector<HTMLButtonElement>('[data-zoom="in"]')!;
  const fit = toolbar.querySelector<HTMLButtonElement>('[data-zoom="fit"]')!;
  const proportion = toolbar.querySelector('output')!;
  let zoom = 0;
  function paintCamera(x: number, y: number) {
    box.x = clamp(x, full.x, full.right - box.width);
    box.y = clamp(y, full.y, full.bottom - box.height);
    svg.setAttribute('viewBox', `${box.x} ${box.y} ${box.width} ${box.height}`);
  }
  function setZoom(index: number) {
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    zoom = index;
    box.width = full.width / scales[index];
    box.height = full.height / scales[index];
    paintCamera(cx - box.width / 2, cy - box.height / 2);
    proportion.value = `${Math.round(scales[index] * 100)}%`;
    out.disabled = fit.disabled = index === 0;
    zoomIn.disabled = index === scales.length - 1;
    svg.classList.toggle('can-pan', index !== 0);
  }
  out.addEventListener('click', () => setZoom(zoom - 1), { signal });
  zoomIn.addEventListener('click', () => setZoom(zoom + 1), { signal });
  fit.addEventListener('click', () => setZoom(0), { signal });
  svg.dataset.relationViewport = '';
  svg.setAttribute('tabindex', '0');
  setZoom(0);

  let drag:
    | {
        item?: Node;
        pointer: number;
        sx: number;
        sy: number;
        x: number;
        y: number;
        mx: number;
        my: number;
        moved: boolean;
      }
    | undefined;
  let skipClick = false;
  let frame = 0;
  function paintNodes() {
    frame = 0;
    let settling = false;
    for (const n of nodes) {
      const dx = n.goalX - n.x;
      const dy = n.goalY - n.y;
      if (!dx && !dy) continue;
      const snap = n === drag?.item || reduced.matches || Math.abs(dx) + Math.abs(dy) < 0.4;
      n.x = snap ? n.goalX : n.x + dx * 0.45;
      n.y = snap ? n.goalY : n.y + dy * 0.45;
      n.g.setAttribute('transform', `translate(${n.x - n.homeX} ${n.y - n.homeY})`);
      settling ||= !snap;
    }
    for (const edge of edges) {
      const coords = graphEdgeEndpoints(edge.source, edge.target, edge.offset);
      attrs.forEach((name, i) => {
        edge.line.setAttribute(name, coords[i].toFixed(1));
        edge.hit.setAttribute(name, coords[i].toFixed(1));
      });
    }
    if (settling) frame = requestAnimationFrame(paintNodes);
  }
  svg.addEventListener(
    'pointerdown',
    (event) => {
      if (!event.isPrimary || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;
      skipClick = false;
      const item = nodeAt(event.target);
      if (item?.fixed || (!item && !zoom)) return;
      const ctm = svg.getScreenCTM()!;
      drag = {
        item,
        pointer: event.pointerId,
        sx: event.clientX,
        sy: event.clientY,
        x: item?.x ?? box.x,
        y: item?.y ?? box.y,
        mx: 1 / ctm.a,
        my: 1 / ctm.d,
        moved: false,
      };
      for (const n of nodes) {
        n.restX = n.x;
        n.restY = n.y;
      }
    },
    { signal },
  );
  svg.addEventListener(
    'pointermove',
    (event) => {
      if (!drag || drag.pointer !== event.pointerId) return;
      const dx = event.clientX - drag.sx;
      const dy = event.clientY - drag.sy;
      if (!drag.moved) {
        if (Math.hypot(dx, dy) < 5) return;
        drag.moved = true;
        svg.setPointerCapture(event.pointerId);
        svg.classList.add('is-moving');
      }
      const { item } = drag;
      if (!item) {
        paintCamera(drag.x - dx * drag.mx, drag.y - dy * drag.my);
        return;
      }
      item.goalX = clamp(drag.x + dx * drag.mx, full.x + item.halfWidth + 4, full.right - item.halfWidth - 4);
      item.goalY = clamp(drag.y + dy * drag.my, full.y + item.radius, full.bottom - item.radius - 18);
      for (const n of nodes) {
        if (n === item || n.fixed || n.g.classList.contains('is-hidden')) continue;
        // 一阶邻居跟随拖动；无连接的人只在两枚标签真正相撞时让位。
        const strength = neighbors.get(item.id)!.has(n.id) ? 0.24 : 0;
        const restX = n.restX + (item.goalX - item.restX) * strength;
        const restY = n.restY + (item.goalY - item.restY) * strength;
        const nx = restX - item.goalX,
          ny = restY - item.goalY;
        const distance = Math.hypot(nx, ny);
        const bump = Math.max(0, n.halfWidth + item.halfWidth + 4 - distance);
        n.goalX = clamp(
          restX + bump * (distance ? nx / distance : 1),
          full.x + n.halfWidth + 4,
          full.right - n.halfWidth - 4,
        );
        n.goalY = clamp(restY + bump * (distance ? ny / distance : 0), full.y + n.radius, full.bottom - n.radius - 18);
      }
      if (!frame) frame = requestAnimationFrame(paintNodes);
    },
    { signal },
  );
  function end(event: PointerEvent) {
    if (!drag || drag.pointer !== event.pointerId) return;
    skipClick = drag.moved;
    svg.classList.remove('is-moving');
    drag = undefined;
  }
  svg.addEventListener('pointerup', end, { signal });
  svg.addEventListener('pointercancel', end, { signal });
  svg.addEventListener('lostpointercapture', end, { signal });
  svg.addEventListener(
    'click',
    (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const n = nodeAt(event.target);
      if (skipClick && event.detail > 0) {
        event.preventDefault();
        skipClick = false;
      } else if ((event.target as Element).closest('[data-network-wire]')) {
        readWire((event.target as Element).closest<SVGGElement>('[data-network-wire]')!);
      } else if (n && !n.fixed) {
        event.preventDefault();
        onChoose(n.g.dataset.nodeId!);
      }
    },
    { signal },
  );
  svg.addEventListener(
    'keydown',
    (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const n = nodeAt(event.target);
      const wire = (event.target as Element).closest<SVGGElement>('[data-network-wire]');
      if (wire && (event.key === ' ' || event.key === 'Enter')) {
        event.preventDefault();
        readWire(wire);
      } else if (n && !n.fixed && event.key === ' ') {
        event.preventDefault();
        onChoose(n.g.dataset.nodeId!);
      } else if (
        event.target === svg &&
        zoom &&
        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)
      ) {
        event.preventDefault();
        const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
        const dy = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');
        paintCamera(box.x + (dx * box.width) / 5, box.y + (dy * box.height) / 5);
      }
    },
    { signal },
  );

  for (const edge of edges) setupWire(edge);
  stat.textContent = `${nodes.length - 1} 位关联人物 · ${directCount} 条直接关系`;
  setPositions();
  if (nodes.length > 2) {
    loadMessage.textContent = '正在读取人物之间的关系…';
    void loadCrossLinks();
  }
  return {
    updateFilter,
    destroy() {
      controller.abort();
      cancelAnimationFrame(frame);
      for (const n of nodes) {
        n.g.removeAttribute('transform');
        n.label.setAttribute('y', n.labelY);
        n.anchor?.removeAttribute('role');
      }
      for (const edge of edges) {
        if (edge.lateral) {
          edge.g.remove();
          continue;
        }
        attrs.forEach((key, i) => edge.line.setAttribute(key, edge.coords[i]));
        edge.hit.remove();
        for (const key of ['role', 'tabindex', 'aria-label', 'aria-pressed', 'data-network-wire'])
          edge.g.removeAttribute(key);
        edge.g.classList.remove('lt-network-direct');
      }
      stat.innerHTML = originalStat;
      filters?.removeAttribute('aria-labelledby');
      filterLabel.remove();
      reading.remove();
      loadMessage.remove();
      svg.classList.remove('can-pan', 'is-moving');
      delete svg.dataset.relationViewport;
      svg.removeAttribute('tabindex');
      svg.setAttribute('viewBox', original);
      toolbar.replaceChildren();
    },
  };
}
