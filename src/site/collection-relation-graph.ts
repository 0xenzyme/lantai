import { networkLabelHalfWidth, relationNetworkFrame } from './person-relation-graph';
import { layoutRelationNetwork } from './person-relation-network-layout';

export interface CollectionGraphNode {
  id: string;
  display: string;
  /** 选中的成员站在画幅中央，画成大圆点。 */
  isCenter: boolean;
}

/** 群像的人物比列传的关系网少，画幅也矮一些：点线后不必滚过一整屏才读到注记。 */
export function collectionGraphFrame(count: number, container: number) {
  const frame = relationNetworkFrame(count, container);
  return count > 12 ? frame : { ...frame, height: count <= 5 ? 300 : 400 };
}

/**
 * 群像关系图的点位：与列传页同一套布局，人物少时直接排在中轴上。
 * 没有选中人物时，由最大的一团关系里关系最多的人站在中央；不相连的人物和小组围在外圈，不会被推到画幅边角。
 */
export function layoutCollectionGraph(
  nodes: CollectionGraphNode[],
  links: Array<{ source: string; target: string }>,
  width: number,
  height: number,
): Array<{ x: number; y: number }> {
  if (nodes.length === 1) return [{ x: width / 2, y: height / 2 }];
  if (nodes.length === 2) {
    const left = Math.max(
      0,
      nodes.findIndex((node) => node.isCenter),
    );
    return nodes.map((_, index) => ({ x: width * (index === left ? 0.3 : 0.7), y: height / 2 - 8 }));
  }
  const degree = new Map<string, number>();
  const component = new Map<string, number>();
  const sizes: number[] = [];
  for (const node of nodes) {
    if (component.has(node.id)) continue;
    const pending = [node.id];
    component.set(node.id, sizes.length);
    let size = 0;
    while (pending.length) {
      const id = pending.pop()!;
      size++;
      for (const { source, target } of links) {
        const other = source === id ? target : target === id ? source : undefined;
        if (other !== undefined && !component.has(other)) {
          component.set(other, sizes.length);
          pending.push(other);
        }
      }
    }
    sizes.push(size);
  }
  for (const { source, target } of links) {
    degree.set(source, (degree.get(source) ?? 0) + 1);
    degree.set(target, (degree.get(target) ?? 0) + 1);
  }
  const largest = sizes.indexOf(Math.max(...sizes));
  const chosen = nodes.find((node) => node.isCenter);
  const anchor =
    chosen?.id ??
    nodes
      .filter((node) => component.get(node.id) === largest)
      .reduce((lead, node) => ((degree.get(node.id) ?? 0) > (degree.get(lead.id) ?? 0) ? node : lead)).id;
  return layoutRelationNetwork(
    nodes.map((node) => ({
      id: node.id,
      halfWidth: networkLabelHalfWidth(node),
      fixed: node.id === anchor,
    })),
    links,
    width,
    height,
  );
}

/** 同一对人物的多条关系各走一条平行线，方向相反的两条也错开。 */
export function relationOffsets(
  relations: Array<{ source: string; target: string }>,
  radiusOf: (id: string) => number,
): number[] {
  const sizes = new Map<string, number>();
  const taken = new Map<string, number>();
  const keyOf = (source: string, target: string) => [source, target].sort().join('\0');
  for (const { source, target } of relations) {
    const key = keyOf(source, target);
    sizes.set(key, (sizes.get(key) ?? 0) + 1);
  }
  return relations.map(({ source, target }) => {
    const key = keyOf(source, target);
    const count = sizes.get(key)!;
    const index = taken.get(key) ?? 0;
    taken.set(key, index + 1);
    const span = Math.min((count - 1) * 9, 1.5 * Math.min(radiusOf(source), radiusOf(target)));
    const lane = count > 1 ? index / (count - 1) - 0.5 : 0;
    return span * lane * (source < target ? 1 : -1);
  });
}
