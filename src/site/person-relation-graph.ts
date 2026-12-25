import { escapeHtml } from './escape';
import type { PersonDetail } from '../types';
import type { SiteLibrary } from './data';
import { layoutRelationNetwork } from './person-relation-network-layout';

import { RELATION_TYPE_NAMES } from '../relation-types';

export { RELATION_TYPE_NAMES } from '../relation-types';

export const RELATION_COLORS: Record<string, { stroke: string; bg: string; text: string }> = {
  'ruler-subject': { stroke: '#24527a', bg: '#eaf2f8', text: '#1b3e64' },
  mentor: { stroke: '#0d766e', bg: '#e6f7f5', text: '#08504a' },
  kin: { stroke: '#2e7d32', bg: '#edf7ed', text: '#1b5e20' },
  contact: { stroke: '#517c77', bg: '#edf5f3', text: '#32534f' },
  peer: { stroke: '#5e4b8b', bg: '#f3effa', text: '#43347c' },
  rival: { stroke: '#b91c1c', bg: '#fef2f2', text: '#991b1b' },
};

export interface LocalGraphNode {
  id: string;
  name: string;
  display: string;
  isCenter: boolean;
  types: string[];
}

export interface LocalGraphEdge {
  source: string;
  target: string;
  type: string;
  directed: boolean;
  notes: string[];
}

/** 关系网里的圆点半径：中心人物大一圈。 */
export const NETWORK_RADIUS = { center: 12, other: 6 } as const;

/** 平移后的直线与两端圆周分别相交；带箭头的线在目标圆外多留一格，箭头停在圆外。 */
export function graphEdgeEndpoints(
  source: { x: number; y: number; radius: number },
  target: { x: number; y: number; radius: number },
  offset = 0,
  arrow = false,
): [number, number, number, number] {
  const dx = target.x - source.x;
  const dy = target.y - source.y;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length;
  const uy = dy / length;
  const start = Math.sqrt((source.radius + 1) ** 2 - offset ** 2);
  const end = Math.sqrt((target.radius + (arrow ? 2.8 : 1)) ** 2 - offset ** 2);
  return [
    source.x - uy * offset + ux * start,
    source.y + ux * offset + uy * start,
    target.x - uy * offset - ux * end,
    target.y + ux * offset - uy * end,
  ];
}

/** 中心人物、一度人物与去重后的直接关系。 */
export function extractLocalGraph(
  person: PersonDetail,
  library: SiteLibrary,
): {
  nodes: LocalGraphNode[];
  edges: LocalGraphEdge[];
} {
  const centerId = person.id;
  const nodesMap = new Map<string, LocalGraphNode>();
  nodesMap.set(centerId, { id: centerId, name: person.name, display: person.display, isCenter: true, types: [] });

  const embeddedPeers = new Map((person.relationPeople ?? []).map((peer) => [peer.id, peer]));
  const edges: LocalGraphEdge[] = [];
  const keys = new Set<string>();
  for (const relation of person.relations ?? []) {
    const otherId = relation.source === centerId ? relation.target : relation.source;
    const known = nodesMap.get(otherId);
    if (known) {
      if (!known.types.includes(relation.type)) known.types.push(relation.type);
    } else {
      const other =
        embeddedPeers.get(otherId) ?? library.people.find((item) => item.id === otherId && item.kind !== 'event');
      nodesMap.set(otherId, {
        id: otherId,
        name: other?.name || otherId,
        display: other?.display || other?.name || otherId,
        isCenter: false,
        types: [relation.type],
      });
    }

    const key = `${relation.source}\0${relation.target}\0${relation.type}`;
    if (!keys.has(key)) {
      keys.add(key);
      edges.push({
        source: relation.source,
        target: relation.target,
        type: relation.type,
        directed: relation.directed,
        notes: relation.notes ?? [],
      });
    }
  }

  // 保证中心人物记录了所有涉及的关系类型
  nodesMap.get(centerId)!.types = Array.from(new Set(edges.map((edge) => edge.type)));

  return { nodes: Array.from(nodesMap.values()), edges };
}

/** 直接关系不超过这个数的图算稀疏：列传里默认用列表读，也不给分类筛选。 */
export const SPARSE_RELATIONS = 8;

/** 与 extractLocalGraph 同口径的关联人物数与关系数，不必跑布局就能报数。 */
export function localGraphSize(person: PersonDetail): { people: number; relations: number } {
  const others = new Set<string>();
  const keys = new Set<string>();
  for (const relation of person.relations ?? []) {
    others.add(relation.source === person.id ? relation.target : relation.source);
    keys.add(`${relation.source}\0${relation.target}\0${relation.type}`);
  }
  return { people: others.size, relations: keys.size };
}

/** 画幅单位与屏幕像素之比：宽屏上姓名约 16px；容器放不下时降到约 12px，不再更小。 */
const NETWORK_SCALE = { max: 1.2, min: 0.95 };
/** 图最宽到这里，再宽的屏幕两侧留白。 */
export const NETWORK_MAX_BOX = 1120;
/**
 * 首屏渲染时量不到容器宽度，先按视口宽度估一个：手机与桌面的画幅横竖比不同，估错会让图在挂载时跳一下。
 * 交互层挂载后按实际宽度重排。
 */
export function provisionalNetworkContainer(): number {
  if (typeof window === 'undefined') return 1080;
  // 页面左右留白：手机各 16px，更宽的屏幕各 32px。
  const viewport = window.innerWidth;
  return Math.max(280, viewport - (viewport < 768 ? 32 : 64));
}

export interface RelationNetworkFrame {
  /** 画幅的宽高，单位是画幅单位，不是像素。 */
  width: number;
  height: number;
  /** 图在页面上占的宽度（像素）。 */
  boxWidth: number;
}

/**
 * 关系网的画幅跟着容器宽度走：容器多宽，图就多宽（人物少时不铺满整行），再按固定比例换成画幅单位。
 * 人物越多、画幅越窄，纵向留白越多，给姓名腾位置。
 */
export function relationNetworkFrame(count: number, container: number): RelationNetworkFrame {
  const scale = Math.max(
    NETWORK_SCALE.min,
    Math.min(NETWORK_SCALE.max, (container / NETWORK_MAX_BOX) * NETWORK_SCALE.max),
  );
  const limit = Math.min(container, NETWORK_MAX_BOX);
  const boxWidth = Math.round(count <= 5 ? Math.min(limit, 660 * scale) : limit);
  const width = Math.round(boxWidth / scale);
  const room = Math.min(1, Math.max(0, (width - 380) / 520));
  const crowd = Math.max(0, count - 20) / 64;
  const extra = crowd * Math.min(160, Math.max(0, (900 - width) * 0.5));
  const height = count === 2 ? 200 : count <= 5 ? 335 : Math.round(545 - 40 * room + extra);
  return { width, height, boxWidth };
}

/** 姓名标签的半宽（画幅单位）；布局与连线避让都按它留位置，须与视口挂载时一致。 */
export function networkLabelHalfWidth(node: Pick<LocalGraphNode, 'display' | 'isCenter'>): number {
  return Math.max(13, node.display.length * (node.isCenter ? 7.5 : 6.5));
}

/**
 * 渲染人物关系网：圆点加姓名的直接关系图。首屏只画直接关系；人物之间的横向连线、
 * 缩放与拖动由交互层在图滚近视口后补上（person-relation-finder），外观与这里一致。
 */
export function renderPersonLocalGraph(person: PersonDetail, library: SiteLibrary): string {
  if (!person.relations || person.relations.length === 0) {
    return `<div class="lt-empty-results"><p>该人物暂无显式收录的人物关系。</p></div>`;
  }

  const { nodes, edges } = extractLocalGraph(person, library);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const radiusOf = (node: LocalGraphNode) => (node.isCenter ? NETWORK_RADIUS.center : NETWORK_RADIUS.other);
  const frame = relationNetworkFrame(nodes.length, provisionalNetworkContainer());
  const points = layoutRelationNetwork(
    nodes.map((node) => ({ id: node.id, halfWidth: networkLabelHalfWidth(node), fixed: node.isCenter })),
    [],
    frame.width,
    frame.height,
  );
  const spot = new Map(nodes.map((node, index) => [node.id, points[index]]));
  const geometry = (id: string) => ({ ...spot.get(id)!, radius: radiusOf(byId.get(id)!) });

  // 箭头大小不随线宽变：悬停时线加粗，箭头不该跟着放大。
  const markers = Object.entries(RELATION_COLORS)
    .map(
      ([type, color]) =>
        `<marker id="local-graph-arrow-${type}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="${color.stroke}"></path></marker>`,
    )
    .join('');

  // 统计各类型数量
  const typeCounts = new Map<string, number>();
  const edgesByPerson = new Map<string, LocalGraphEdge[]>();
  for (const edge of edges) {
    typeCounts.set(edge.type, (typeCounts.get(edge.type) ?? 0) + 1);
    const otherId = edge.source === person.id ? edge.target : edge.source;
    const pair = edgesByPerson.get(otherId) ?? [];
    pair.push(edge);
    edgesByPerson.set(otherId, pair);
  }

  // 分类筛选只留给关系多的图；几条关系的图一眼看完，筛选反而是多余控件。
  let filterPills = '';
  if (edges.length > SPARSE_RELATIONS && typeCounts.size > 1) {
    const pills = [
      `<button type="button" class="lt-graph-filter-pill is-active" data-graph-filter="all" aria-pressed="true">全部 <span class="lt-pill-count">${edges.length}</span></button>`,
      ...Array.from(typeCounts.entries()).map(([type, count]) => {
        const color = RELATION_COLORS[type]?.stroke ?? '#5e4b8b';
        const label = RELATION_TYPE_NAMES[type] ?? type;
        return `<button type="button" class="lt-graph-filter-pill" data-graph-filter="${escapeHtml(type)}" aria-pressed="false"><span class="lt-pill-dot" style="background-color: ${color}"></span>${escapeHtml(label)} <span class="lt-pill-count">${count}</span></button>`;
      }),
    ];
    filterPills = `<div class="lt-graph-filters" role="group" aria-label="关系分类筛选">${pills.join('')}</div>`;
  }

  // 同一对人物的多条关系各走一条平行线。
  const renderedEdges = edges
    .map((edge) => {
      const source = byId.get(edge.source);
      const target = byId.get(edge.target);
      if (!source || !target) return '';

      const outward = source.isCenter;
      const pair = edgesByPerson.get(outward ? target.id : source.id)!;
      const span = Math.min((pair.length - 1) * 9, 1.5 * Math.min(radiusOf(source), radiusOf(target)));
      const lane = pair.length > 1 ? pair.indexOf(edge) / (pair.length - 1) - 0.5 : 0;
      const offset = span * lane * (outward ? 1 : -1);
      const [x1, y1, x2, y2] = graphEdgeEndpoints(geometry(source.id), geometry(target.id), offset, edge.directed);

      const color = RELATION_COLORS[edge.type]?.stroke ?? '#5e4b8b';
      const marker = edge.directed ? ` marker-end="url(#local-graph-arrow-${edge.type})"` : '';
      const typeLabel = RELATION_TYPE_NAMES[edge.type] ?? edge.type;
      const noteText = edge.notes.filter(Boolean).join('；');

      return `<g class="lt-local-graph-edge lt-network-direct" data-source="${escapeHtml(edge.source)}" data-target="${escapeHtml(edge.target)}" data-edge-type="${escapeHtml(edge.type)}" data-edge-offset="${offset}"><line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-linecap="round"${marker}></line><title>${escapeHtml(typeLabel)}：${escapeHtml(noteText)}</title></g>`;
    })
    .join('');

  const renderedNodes = nodes
    .map((node) => {
      const { x, y, radius } = geometry(node.id);
      const left = x.toFixed(1);
      const shape = `<circle cx="${left}" cy="${y.toFixed(1)}" r="${radius}" class="lt-graph-node-circle"></circle><text x="${left}" y="${(y + radius + 15).toFixed(1)}" class="lt-graph-node-name" text-anchor="middle">${escapeHtml(node.display)}</text>`;
      const attributes = `data-node-id="${escapeHtml(node.id)}" data-node-types="${escapeHtml(node.types.join(' '))}"`;
      if (node.isCenter) {
        return `<g class="lt-local-graph-node is-center" data-center-name="${escapeHtml(person.name)}" ${attributes}>${shape}</g>`;
      }
      return `<g class="lt-local-graph-node" ${attributes}><a href="/people/${encodeURIComponent(node.id)}" data-entity-kind="person" data-entity-id="${escapeHtml(node.id)}" aria-label="${escapeHtml(node.display)}">${shape}</a></g>`;
    })
    .join('');

  return `<div class="lt-local-relation-graph-wrapper"><div class="lt-local-graph-header"><div class="lt-graph-header-top"><span class="lt-graph-stat"><strong>${nodes.length - 1}</strong> 位关联人物 · <strong>${edges.length}</strong> 条关系</span></div>${filterPills}</div><div class="lt-local-graph-svg-box" style="--lt-network-width:${frame.boxWidth}px"><svg viewBox="0 0 ${frame.width} ${frame.height}" class="lt-local-graph-svg" role="group" aria-label="${escapeHtml(person.display)}的人物关系图谱"><defs>${markers}</defs><g class="lt-edges-group">${renderedEdges}</g><g class="lt-nodes-group">${renderedNodes}</g></svg></div><p class="lt-graph-hint">点人物查看关系，点线读注记。</p></div>`;
}
