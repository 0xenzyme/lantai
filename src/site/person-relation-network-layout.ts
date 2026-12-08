interface NetworkPoint {
  id: string;
  halfWidth: number;
  fixed: boolean;
}

/** 横向关系比经由中心人的间接关系更短，让相互有记载的人自然聚集。 */
export function layoutRelationNetwork(
  nodes: NetworkPoint[],
  links: { source: string; target: string }[],
  width: number,
  height: number,
) {
  const n = nodes.length;
  const center = nodes.findIndex((node) => node.fixed);
  if (n === 2) {
    return nodes.map((node) => ({ x: width * (node.fixed ? 0.28 : 0.72), y: height / 2 - 8 }));
  }
  const index = new Map(nodes.map((node, i) => [node.id, i]));
  const distance: number[][] = nodes.map((_, i) =>
    nodes.map((_, j) => (i === j ? 0 : i === center || j === center ? 2.2 : 4.4)),
  );
  for (const link of links) {
    const i = index.get(link.source)!,
      j = index.get(link.target)!;
    distance[i][j] = distance[j][i] = 1;
  }
  for (let k = 0; k < n; k++)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) distance[i][j] = Math.min(distance[i][j], distance[i][k] + distance[k][j]);

  // 从固定种子开始解图距离，再按画幅拉开；同一张网络在两次打开时不会随机翻转。
  const points = nodes.map((_, i) => ({
    x: i === center ? 0 : Math.cos(i * 2.4) * Math.sqrt(i + 1),
    y: i === center ? 0 : Math.sin(i * 2.4) * Math.sqrt(i + 1),
  }));
  for (let step = 0; step < 145; step++) {
    for (let i = 0; i < n; i++) {
      if (i === center) continue;
      let x = 0,
        y = 0,
        total = 0;
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const d = distance[i][j],
          w = 1 / (d * d);
        const dx = points[i].x - points[j].x,
          dy = points[i].y - points[j].y;
        const scale = d / (Math.hypot(dx, dy) || 1);
        x += (points[j].x + dx * scale) * w;
        y += (points[j].y + dy * scale) * w;
        total += w;
      }
      points[i] = { x: x / total, y: y / total };
    }
  }
  const xx = points.map((p) => p.x),
    yy = points.map((p) => p.y);
  const minX = Math.min(...xx),
    maxX = Math.max(...xx),
    minY = Math.min(...yy),
    maxY = Math.max(...yy);
  const pad = Math.max(...nodes.map((node) => node.halfWidth)) + 9;
  for (const p of points) {
    p.x = pad + ((p.x - minX) / (maxX - minX || 1)) * (width - 2 * pad);
    p.y = 27 + ((p.y - minY) / (maxY - minY || 1)) * (height - 63);
  }
  // 给姓名和可点节点同时留位置。窄屏用竖向空间，而不是把字缩到看不清。
  for (let step = 0; step < 80; step++) {
    let overlap = false;
    for (let i = 0; i < n; i++) {
      const a = points[i];
      for (let j = i + 1; j < n; j++) {
        const b = points[j],
          dx = b.x - a.x,
          dy = b.y - a.y;
        const ox = nodes[i].halfWidth + nodes[j].halfWidth + 7 - Math.abs(dx);
        const oy = (i === center || j === center ? 48 : 36) - Math.abs(dy);
        if (ox <= 0.1 || oy <= 0.1) continue;
        overlap = true;
        const sx = ox < oy ? Math.sign(dx || 1) * ox : 0;
        const sy = ox < oy ? 0 : Math.sign(dy || 1) * oy;
        if (i !== center) {
          a.x -= sx * (j === center ? 1 : 0.5);
          a.y -= sy * (j === center ? 1 : 0.5);
        }
        if (j !== center) {
          b.x += sx * (i === center ? 1 : 0.5);
          b.y += sy * (i === center ? 1 : 0.5);
        }
      }
    }
    for (let i = 0; i < n; i++) {
      points[i].x = Math.max(nodes[i].halfWidth + 5, Math.min(width - nodes[i].halfWidth - 5, points[i].x));
      points[i].y = Math.max(16, Math.min(height - 29, points[i].y));
    }
    if (!overlap) break;
  }
  // 人物最多的窄屏网络里，边界会挡住几个相互推挤的节点。保留已经排好的位置，
  // 只把剩下会遮住姓名的节点移到最近的可读空位。
  const placed: number[] = [];
  const order = nodes
    .map((_, i) => i)
    .sort((a, b) => Number(nodes[b].fixed) - Number(nodes[a].fixed) || nodes[b].halfWidth - nodes[a].halfWidth);
  for (const i of order) {
    const p = points[i];
    const blocked = (x: number, y: number) =>
      placed.some(
        (j) =>
          Math.abs(x - points[j].x) < nodes[i].halfWidth + nodes[j].halfWidth + 3 &&
          Math.abs(y - points[j].y) < (j === center ? 36 : 29),
      );
    if (blocked(p.x, p.y)) {
      let nearest = Infinity;
      let target = p;
      for (let y = 16; y <= height - 29; y += 8) {
        for (let x = nodes[i].halfWidth + 5; x <= width - nodes[i].halfWidth - 5; x += 8) {
          const d = (x - p.x) ** 2 + (y - p.y) ** 2;
          if (d < nearest && !blocked(x, y)) {
            nearest = d;
            target = { x, y };
          }
        }
      }
      points[i] = target;
    }
    placed.push(i);
  }
  return points;
}
