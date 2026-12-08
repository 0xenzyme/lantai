import type { RelationGraphEdge } from '../types';
import { loadSiteLibrary, retrySiteData } from './data';
import { escapeHtml } from './escape';
import { RELATION_COLORS, RELATION_TYPE_NAMES } from './person-relation-graph';
import './styles/relation-explorer.css';

type Point = { x: number; y: number };
interface ExplorerNode extends Point {
  id: string;
  label: string;
  width: number;
}

const NS = 'http://www.w3.org/2000/svg';
const NODE_H = 42;

function otherEnd(edge: RelationGraphEdge, id: string): string {
  return edge.source === id ? edge.target : edge.source;
}

function colour(type: string): string {
  return RELATION_COLORS[type]?.stroke ?? 'var(--lt-ink-secondary)';
}

// 让线止于姓名节点的边缘，而不是穿过姓名；箭头沿着曲线切线抵达。
function contact(node: ExplorerNode, toward: Point): Point {
  const dx = toward.x - node.x;
  const dy = toward.y - node.y;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length,
    uy = dy / length;
  const cap = (node.width - NODE_H) / 2;
  const radius = NODE_H / 2 + 2;
  const flat = radius / Math.abs(uy);
  const border =
    flat * Math.abs(ux) <= cap
      ? flat
      : cap * Math.abs(ux) + Math.sqrt(Math.max(0, radius * radius - cap * cap * uy * uy));
  const distance = Math.min(length, border);
  return { x: node.x + distance * ux, y: node.y + distance * uy };
}

export function mountRelationExplorer(panel: HTMLElement, onChoose: (id: string) => void) {
  const overview = panel.querySelector<HTMLElement>('.lt-local-graph-svg-box')!;
  const center = overview.querySelector<SVGGElement>('[data-node-id].is-center')!.dataset.nodeId!;
  const labels = new Map(
    [...overview.querySelectorAll<SVGGElement>('[data-node-id]')].map((g) => [
      g.dataset.nodeId!,
      g.querySelector('.lt-graph-node-name')!.textContent!,
    ]),
  );
  const direct: RelationGraphEdge[] = [...overview.querySelectorAll<SVGGElement>('.lt-local-graph-edge')].map((g) => {
    const { source, target, edgeType: type } = g.dataset;
    return {
      source: source!,
      target: target!,
      type: type!,
      directed: g.querySelector('line')!.hasAttribute('marker-end'),
      note: g.querySelector('title')!.textContent!.replace(/^[^：]+：/, ''),
    };
  });

  const section = document.createElement('div');
  section.className = 'lt-relation-explorer';
  section.dataset.relationExplorer = '';
  section.hidden = true;
  overview.after(section);
  section.innerHTML = `<div class="lt-explorer-canvas"><svg xmlns="${NS}" role="group" aria-label="所选人物的关系网络"></svg></div><div class="lt-explorer-reading" data-explorer-note aria-live="polite"></div><div class="lt-explorer-load" role="status"></div>`;
  const canvas = section.querySelector<HTMLElement>('.lt-explorer-canvas')!;
  const svg = section.querySelector('svg')!;
  const note = section.querySelector<HTMLElement>('[data-explorer-note]')!;
  const status = section.querySelector<HTMLElement>('.lt-explorer-load')!;
  let selected: string | undefined;
  let filter = 'all';
  let graphIndex: RelationGraphEdge[] = [];
  let edges: RelationGraphEdge[] = [];
  let nodes = new Map<string, ExplorerNode>();
  let chosenEdge: RelationGraphEdge | undefined;
  let width = 0;
  let height = 0;
  let frame = 0;
  let disposed = false;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let drag: { id: string; pointer: number; start: Point; moved: boolean; positions: Map<string, Point> } | undefined;
  let suppressClick = false;

  // 只在打开大图后补横向关系；即使加载失败，原人物页给出的直接关系仍然能读。
  async function loadIndex() {
    status.textContent = '正在读取人物之间的关系…';
    try {
      const data = await loadSiteLibrary(['relationsGraph']);
      if (disposed) return;
      if (data.failures.includes('relationsGraph')) throw new Error('relationsGraph');
      graphIndex = data.relationsGraph!.filter(
        (edge) =>
          edge.source !== center && edge.target !== center && labels.has(edge.source) && labels.has(edge.target),
      );
      status.replaceChildren();
      if (selected) render();
    } catch {
      if (!disposed)
        status.innerHTML = '其他人物之间的关系未能载入。<button type="button" data-explorer-retry>重试</button>';
    }
  }

  function layout(id: string, peers: string[]) {
    width = Math.max(240, Math.round(svg.getBoundingClientRect().width));
    const narrow = width < 500;
    height = peers.length <= 1 ? (narrow ? 220 : 235) : Math.max(245, (peers.length + 1) * 68 + 24);
    nodes = new Map();
    const add = (person: string, x: number, y: number) => {
      const label = labels.get(person)!;
      const w = Math.max(70, label.length * 16 + 23);
      nodes.set(person, { id: person, label, width: w, x: Math.min(width - w / 2 - 8, Math.max(w / 2 + 8, x)), y });
    };
    if (peers.length === 0) {
      add(center, width * 0.2, height / 2);
      add(id, width * 0.8, height / 2);
    } else if (peers.length === 1) {
      add(id, width / 2, 38);
      add(center, width * 0.2, height - 40);
      add(peers[0], width * 0.8, height - 40);
    } else {
      let y = 12;
      for (const peer of [center, ...peers]) {
        const count = edges.filter((e) => otherEnd(e, id) === peer).length;
        const row = Math.max(62, count * 34 + 14);
        add(peer, width * 0.84, y + row / 2);
        y += row;
      }
      height = y + 12;
      add(id, width * 0.17, Math.min(height / 2, 135));
    }
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  }

  function readEdge(edge?: RelationGraphEdge) {
    chosenEdge = edge;
    svg.querySelectorAll<SVGGElement>('[data-explorer-edge]').forEach((g, index) => {
      g.setAttribute('aria-pressed', String(edge === edges[index]));
    });
    if (!edge) {
      note.textContent = '点关系线，查看两人的关系注记。';
      return;
    }
    note.innerHTML = `<strong>${escapeHtml(labels.get(edge.source)!)}与${escapeHtml(labels.get(edge.target)!)}</strong><span class="lt-explorer-note-type">${escapeHtml(RELATION_TYPE_NAMES[edge.type] ?? edge.type)}</span><p>${escapeHtml(edge.note || '这条关系暂无注记。')}</p>`;
  }

  // 同一对人物的两条关系走两条弧，标签与点击区域各自独立。
  function paint() {
    for (const g of svg.querySelectorAll<SVGGElement>('[data-explorer-person]')) {
      const n = nodes.get(g.dataset.explorerPerson!)!;
      g.setAttribute('transform', `translate(${n.x} ${n.y})`);
    }
    svg.querySelectorAll<SVGGElement>('[data-explorer-edge]').forEach((g, i) => {
      const e = edges[i],
        a = nodes.get(e.source)!,
        b = nodes.get(e.target)!;
      if (nodes.size > 3) {
        // 让每个人的关系名称停在自己一行；斜线不会把多重关系的标签推到下一人旁边。
        const fromFocus = a.id === selected;
        const focus = fromFocus ? a : b;
        const peer = fromFocus ? b : a;
        const sign = peer.x >= focus.x ? 1 : -1;
        const label = { x: peer.x - sign * (peer.width / 2 + 36), y: peer.y + Number(g.dataset.lane) * 34 };
        const lead = { x: label.x - sign * 42, y: label.y };
        const start = contact(focus, lead);
        const end = contact(peer, label);
        const d = fromFocus
          ? `M ${start.x} ${start.y} Q ${lead.x} ${lead.y} ${label.x} ${label.y} L ${end.x} ${end.y}`
          : `M ${end.x} ${end.y} L ${label.x} ${label.y} Q ${lead.x} ${lead.y} ${start.x} ${start.y}`;
        for (const p of g.querySelectorAll('path')) p.setAttribute('d', d);
        g.querySelector('g')!.setAttribute('transform', `translate(${label.x} ${label.y})`);
        return;
      }
      const dx = b.x - a.x,
        dy = b.y - a.y,
        len = Math.hypot(dx, dy) || 1;
      const curve = Number(g.dataset.bend);
      const control = { x: (a.x + b.x) / 2 - (dy / len) * curve, y: (a.y + b.y) / 2 + (dx / len) * curve };
      const start = contact(a, control),
        end = contact(b, control);
      const path = `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${end.x} ${end.y}`;
      for (const p of g.querySelectorAll('path')) p.setAttribute('d', path);
      g.querySelector('g')!.setAttribute(
        'transform',
        `translate(${(start.x + 2 * control.x + end.x) / 4} ${(start.y + 2 * control.y + end.y) / 4})`,
      );
    });
  }

  function render() {
    if (!selected) return;
    cancelAnimationFrame(frame);
    const activeNode = (document.activeElement as SVGElement | null)?.getAttribute('data-explorer-person');
    const focus = selected;
    const matchesType = (e: RelationGraphEdge) => filter === 'all' || e.type === filter;
    const lateral = graphIndex.filter((e) => matchesType(e) && (e.source === focus || e.target === focus));
    const peers = Array.from(new Set(lateral.map((e) => otherEnd(e, focus))));
    const main = direct.filter((e) => otherEnd(e, center) === focus && matchesType(e));
    // 形成三角时保留中心人到第三人的直接线，作为所选人物之外的上下文。
    const context = peers.length === 1 ? direct.filter((e) => otherEnd(e, center) === peers[0] && matchesType(e)) : [];
    edges = [...context, ...main, ...lateral];
    layout(focus, peers);
    const defs = Array.from(new Set(edges.filter((e) => e.directed).map((e) => e.type)))
      .map(
        (type) =>
          `<marker id="lt-ex-arrow-${escapeHtml(type)}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0 10 5 0 10Z" fill="${colour(type)}"/></marker>`,
      )
      .join('');
    const wires = edges
      .map((e, i) => {
        const siblings = edges.filter(
          (s) => (s.source === e.source && s.target === e.target) || (s.source === e.target && s.target === e.source),
        );
        const lane = siblings.indexOf(e) - (siblings.length - 1) / 2;
        const bend = lane * (width < 500 ? 83 : 100) * (e.source === siblings[0].source ? 1 : -1);
        const type = RELATION_TYPE_NAMES[e.type] ?? e.type;
        const label = `${labels.get(e.source)}与${labels.get(e.target)}：${type}`;
        return `<g class="lt-explorer-wire${context.includes(e) ? ' is-context' : ''}" role="button" tabindex="0" aria-pressed="false" aria-label="${escapeHtml(label)}" data-explorer-edge="${i}" data-source="${escapeHtml(e.source)}" data-target="${escapeHtml(e.target)}" data-type="${escapeHtml(e.type)}" data-bend="${bend}" data-lane="${lane}" style="--wire:${colour(e.type)}"><path class="lt-explorer-stroke"${e.directed ? ` marker-end="url(#lt-ex-arrow-${escapeHtml(e.type)})"` : ''}/><path data-edge-hit/><g class="lt-explorer-wire-label"><rect x="-21" y="-12" width="42" height="24" rx="6"/><text text-anchor="middle" dy=".35em">${escapeHtml(type)}</text></g></g>`;
      })
      .join('');
    const names = [...nodes.values()]
      .map((n) => {
        const isFocus = n.id === focus,
          navigable = !isFocus && n.id !== center;
        return `<g class="lt-explorer-person" data-explorer-person="${escapeHtml(n.id)}" ${isFocus ? 'aria-current="true"' : ''} role="${navigable ? 'button' : 'img'}" tabindex="${navigable ? '0' : '-1'}" aria-label="${escapeHtml(n.label)}"><rect x="${-n.width / 2}" y="${-NODE_H / 2}" width="${n.width}" height="${NODE_H}" rx="21"/><text dy=".35em" text-anchor="middle">${escapeHtml(n.label)}</text></g>`;
      })
      .join('');
    svg.setAttribute('aria-label', `${labels.get(focus)}的关系网络`);
    svg.innerHTML = `<defs>${defs}</defs>${wires}${names}`;
    paint();
    readEdge(chosenEdge && edges.includes(chosenEdge) ? chosenEdge : undefined);
    if (activeNode)
      svg
        .querySelector<SVGElement>(`[data-explorer-person="${CSS.escape(activeNode)}"]`)
        ?.focus({ preventScroll: true });
  }

  function activate(target: Element) {
    const edge = target.closest<SVGGElement>('[data-explorer-edge]');
    if (edge) readEdge(edges[Number(edge.dataset.explorerEdge)]);
    const id = target.closest<SVGGElement>('[data-explorer-person]')?.dataset.explorerPerson;
    if (id && id !== center && id !== selected) onChoose(id);
  }

  svg.addEventListener('click', (event) => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    activate(event.target as Element);
  });
  svg.addEventListener('keydown', (event) => {
    if ((event.key === 'Enter' || event.key === ' ') && (event.target as Element).closest('[role="button"]')) {
      event.preventDefault();
      activate(event.target as Element);
    }
  });
  status.addEventListener('click', (event) => {
    if ((event.target as Element).closest('[data-explorer-retry]')) {
      retrySiteData('relationsGraph');
      void loadIndex();
    }
  });

  const pointer = (e: PointerEvent) =>
    new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
  svg.addEventListener('pointerdown', (e) => {
    suppressClick = false;
    const id = (e.target as Element).closest<SVGElement>('[data-explorer-person]')?.dataset.explorerPerson;
    if (!id || id === center || !e.isPrimary || e.button !== 0) return;
    cancelAnimationFrame(frame);
    drag = {
      id,
      pointer: e.pointerId,
      start: pointer(e),
      moved: false,
      positions: new Map([...nodes].map(([key, n]) => [key, { x: n.x, y: n.y }])),
    };
  });
  svg.addEventListener('pointermove', (e) => {
    if (drag?.pointer !== e.pointerId) return;
    const p = pointer(e),
      dx = p.x - drag.start.x,
      dy = p.y - drag.start.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    if (!drag.moved) svg.setPointerCapture(e.pointerId);
    drag.moved = true;
    for (const n of nodes.values()) {
      if (n.id === center) continue;
      const initial = drag.positions.get(n.id)!;
      const scale = n.id === drag.id ? 1 : reduced.matches ? 0 : 0.13;
      n.x = Math.max(n.width / 2 + 4, Math.min(width - n.width / 2 - 4, initial.x + scale * dx));
      n.y = Math.max(NODE_H / 2 + 4, Math.min(height - NODE_H / 2 - 4, initial.y + scale * dy));
    }
    paint();
  });
  function endDrag(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.pointer) return;
    const final = drag;
    drag = undefined;
    if (!final.moved) return;
    if (svg.hasPointerCapture(e.pointerId)) svg.releasePointerCapture(e.pointerId);
    suppressClick = true;
    const settle = () => {
      let moved = false;
      for (const n of nodes.values()) {
        if (n.id === final.id || n.id === center) continue;
        const rest = final.positions.get(n.id)!;
        const dx = rest.x - n.x,
          dy = rest.y - n.y;
        if (Math.hypot(dx, dy) < 0.4 || reduced.matches) {
          n.x = rest.x;
          n.y = rest.y;
        } else {
          n.x += dx * 0.24;
          n.y += dy * 0.24;
          moved = true;
        }
      }
      paint();
      if (moved) frame = requestAnimationFrame(settle);
    };
    settle();
  }
  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', endDrag);
  const observer = new ResizeObserver(() => {
    if (selected && Math.round(svg.getBoundingClientRect().width) !== width) render();
  });
  observer.observe(svg);
  if (labels.size > 2) void loadIndex();
  return {
    update(id: string | undefined, mode: 'graph' | 'list', type: string) {
      const next = mode === 'graph' ? id : undefined;
      if (selected === next && type === filter) return;
      filter = type;
      selected = next;
      canvas.scrollTop = 0;
      chosenEdge = undefined;
      drag = undefined;
      cancelAnimationFrame(frame);
      overview.hidden = !!next;
      section.hidden = !next;
      if (next) render();
    },
    destroy() {
      disposed = true;
      observer.disconnect();
      cancelAnimationFrame(frame);
      overview.hidden = false;
      section.remove();
    },
  };
}
