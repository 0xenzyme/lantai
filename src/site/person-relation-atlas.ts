import type { RelationGraphEdge } from '../types';
import { loadSiteLibrary, retrySiteData } from './data';
import { escapeHtml } from './escape';
import { RELATION_COLORS, RELATION_TYPE_NAMES } from './person-relation-graph';
import './styles/relation-atlas.css';

type Point = { x: number; y: number };
type Bounds = { x: number; y: number; w: number; h: number };
type Scene = { id: string; label: string; people: Record<string, Point> };
// 编辑的是阅读路径和版面；连线、方向、注记始终取自同一份关系索引。
const curatedScenes: Record<string, Scene[]> = {
  'li-long-ji': [
    {
      id: 'court',
      label: '宫廷与边镇',
      people: {
        'li-long-ji': { x: 0.02, y: 0.5 },
        'yang-yu-huan': { x: 0.51, y: 0.01 },
        'an-lu-shan': { x: 0.97, y: 0.47 },
        'ge-shu-han': { x: 0.58, y: 0.99 },
      },
    },
    {
      id: 'poets',
      label: '诗人交游',
      people: {
        'li-long-ji': { x: 0.02, y: 0.12 },
        'li-bai': { x: 0.97, y: 0.02 },
        'du-fu': { x: 0.55, y: 0.45 },
        'gao-shi': { x: 0.45, y: 0.99 },
      },
    },
  ],
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function mountRelationAtlas(
  host: HTMLElement,
  panel: HTMLElement,
  select: (id: string) => void,
  nav: HTMLElement,
  center: string,
) {
  const curated = curatedScenes[center];
  if (!curated) return;
  const labels = new Map(
    Array.from(panel.querySelectorAll<SVGGElement>('.lt-local-graph-svg [data-node-id]'), (node) => [
      node.dataset.nodeId!,
      node.querySelector('.lt-graph-node-name')!.textContent!,
    ]),
  );
  const scenes = curated.filter((scene) => Object.keys(scene.people).every((id) => labels.has(id)));
  if (!scenes.length) return;
  const portraits = new Map(
    Array.from(
      panel.closest('.lt-person-page')!.querySelectorAll<HTMLImageElement>('[data-person-image] > img'),
      (img) => [img.parentElement!.dataset.personImage!, img.getAttribute('src')!],
    ),
  );
  const buttons = scenes.map((scene) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.atlasScene = scene.id;
    button.textContent = scene.label;
    nav.append(button);
    return button;
  });
  host.innerHTML =
    '<div class="lt-atlas"><svg data-relation-atlas role="group" aria-label="专题人物关系"></svg><div class="lt-atlas-note" data-atlas-note aria-live="polite"></div></div>';
  const svg = host.querySelector('svg')!;
  const note = host.querySelector<HTMLElement>('[data-atlas-note]')!;
  const state = scenes.map((scene) => ({
    positions: new Map(Object.entries(scene.people).map(([id, p]) => [id, { ...p }])),
    reading: undefined as RelationGraphEdge | undefined,
  }));
  let sceneIndex = 0;
  let visible = true;
  let allEdges: RelationGraphEdge[] | undefined;
  let edges: RelationGraphEdge[] = [];
  let width = 0;
  let disposed = false;
  let loading = true;
  let drag: { id: string; pointer: number; start: Point; origin: Point; moved: boolean } | undefined;
  let skipClick = false;
  const scope = new AbortController();
  const { signal } = scope;

  function buttonState() {
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(visible && sceneIndex === i)));
  }

  function read(edge?: RelationGraphEdge) {
    state[sceneIndex].reading = edge;
    svg
      .querySelectorAll('[data-atlas-edge]')
      .forEach((g, i) => g.setAttribute('aria-pressed', String(edge === edges[i])));
    if (!edge) {
      note.textContent = '点关系线读注记，点人物查看其他关系。';
      return;
    }
    note.innerHTML = `<strong>${escapeHtml(labels.get(edge.source))}与${escapeHtml(labels.get(edge.target))}</strong><span>${escapeHtml(RELATION_TYPE_NAMES[edge.type] ?? edge.type)}</span><p>${escapeHtml(edge.note || '这条关系暂无注记。')}</p>`;
  }

  function dimensions() {
    const compact = width < 600;
    // 最窄手机上以纵向留白分开两条关系的名称，不把字和触点再缩小。
    const height = width < 320 ? 396 : compact ? 344 : 360;
    const spanX = Math.max(100, Math.min(width - (compact ? 108 : 160), 730));
    return {
      height,
      spanX,
      spanY: height - (compact ? 99 : 116),
      left: (width - spanX) / 2,
      top: compact ? 41 : 50,
      r: compact ? 25 : 34,
      font: compact ? 15 : 19,
    };
  }

  function paint() {
    const { height, spanX, spanY, left, top, r, font } = dimensions();
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.style.height = `${height}px`;
    const points = new Map<string, Point>();
    const occupied: Bounds[] = [];
    for (const [id, p] of state[sceneIndex].positions) {
      const x = left + p.x * spanX,
        y = top + p.y * spanY;
      points.set(id, { x, y });
      const nameW = labels.get(id)!.length * font + 10;
      occupied.push(
        { x: x - r - 3, y: y - r - 3, w: 2 * r + 6, h: 2 * r + 6 },
        { x: x - nameW / 2, y: y + r - 5, w: nameW, h: font + 9 },
      );
      svg.querySelector(`[data-atlas-person="${id}"]`)!.setAttribute('transform', `translate(${x} ${y})`);
    }
    // 连线避开肖像及其下方的姓名签；同一对人物的多条关系各走一条弧。
    function contact(id: string, target: Point) {
      const p = points.get(id)!;
      const dx = target.x - p.x,
        dy = target.y - p.y,
        d = Math.hypot(dx, dy) || 1;
      const ux = dx / d,
        uy = dy / d;
      let length = r + 3;
      if (uy > 0) {
        const nameHalf = (labels.get(id)!.length * font + 10) / 2;
        if ((r - 4) / uy <= nameHalf / Math.abs(ux))
          length = Math.max(length, Math.min((r + font + 5) / uy, nameHalf / Math.abs(ux)) + 2);
      }
      return { x: p.x + length * ux, y: p.y + length * uy };
    }
    svg.querySelectorAll<SVGGElement>('[data-atlas-edge]').forEach((group, i) => {
      const e = edges[i],
        a = points.get(e.source)!,
        b = points.get(e.target)!;
      const dx = b.x - a.x,
        dy = b.y - a.y,
        length = Math.hypot(dx, dy) || 1;
      const bend = Number(group.dataset.bend);
      const c = { x: (a.x + b.x) / 2 - (dy / length) * bend, y: (a.y + b.y) / 2 + (dx / length) * bend };
      const p = contact(e.source, c),
        q = contact(e.target, c);
      const path = `M ${p.x} ${p.y} Q ${c.x} ${c.y} ${q.x} ${q.y}`;
      group.querySelectorAll('path').forEach((line) => line.setAttribute('d', path));
      let best: Point = c,
        bestScore = Infinity;
      for (const t of [0.5, 0.38, 0.62, 0.26, 0.74]) {
        const u = 1 - t,
          x = u * u * p.x + 2 * u * t * c.x + t * t * q.x,
          y = u * u * p.y + 2 * u * t * c.y + t * t * q.y;
        const overlap = occupied.reduce(
          (sum, b) =>
            sum +
            Math.max(0, Math.min(x + 23, b.x + b.w) - Math.max(x - 23, b.x)) *
              Math.max(0, Math.min(y + 13, b.y + b.h) - Math.max(y - 13, b.y)),
          0,
        );
        const score = overlap + Math.abs(t - 0.5);
        if (score < bestScore) {
          bestScore = score;
          best = { x, y };
        }
      }
      group.querySelector('g')!.setAttribute('transform', `translate(${best.x} ${best.y})`);
      occupied.push({ x: best.x - 23, y: best.y - 13, w: 46, h: 26 });
    });
  }

  function render() {
    const nextWidth = Math.round(svg.getBoundingClientRect().width);
    if (!nextWidth || !allEdges) return;
    width = nextWidth;
    const scene = scenes[sceneIndex];
    const { r, font } = dimensions();
    const people = state[sceneIndex].positions;
    edges = allEdges.filter((edge) => people.has(edge.source) && people.has(edge.target));
    const markers = Array.from(
      new Set(edges.filter((e) => e.directed).map((e) => e.type)),
      (type) =>
        `<marker id="atlas-arrow-${escapeHtml(type)}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0 10 5 0 10Z" fill="${RELATION_COLORS[type].stroke}"/></marker>`,
    ).join('');
    const wires = edges
      .map((e, i) => {
        const twins = edges.filter(
          (f) => (e.source === f.source && e.target === f.target) || (e.source === f.target && e.target === f.source),
        );
        const bend =
          (twins.indexOf(e) - (twins.length - 1) / 2) *
          (width < 600 ? 113 : 140) *
          (e.source === twins[0].source ? 1 : -1);
        const type = RELATION_TYPE_NAMES[e.type] ?? e.type;
        return `<g class="lt-atlas-wire" role="button" tabindex="0" aria-label="${escapeHtml(labels.get(e.source))}与${escapeHtml(labels.get(e.target))}：${escapeHtml(type)}" aria-pressed="false" data-atlas-edge="${i}" data-source="${e.source}" data-target="${e.target}" data-type="${escapeHtml(e.type)}" data-bend="${bend}" style="--wire:${RELATION_COLORS[e.type].stroke}"><path class="lt-atlas-stroke"${e.directed ? ` marker-end="url(#atlas-arrow-${e.type})"` : ''}/><path class="lt-atlas-hit" data-edge-hit/><g><rect x="-20" y="-11" width="40" height="22" rx="5"/><text dy=".35em">${escapeHtml(type)}</text></g></g>`;
      })
      .join('');
    const names = Array.from(people.keys(), (id) => {
      const name = labels.get(id)!,
        portrait = portraits.get(id),
        nameWidth = name.length * font + 10;
      return `<g class="lt-atlas-person" data-atlas-person="${id}" role="${id === center ? 'img' : 'button'}" tabindex="${id === center ? -1 : 0}" aria-label="${escapeHtml(name)}"><circle class="lt-atlas-medallion" r="${r + 1.5}"/><text class="lt-atlas-initial" dy=".35em" style="font-size:${r}px">${escapeHtml(name.slice(0, 1))}</text>${portrait ? `<image href="${escapeHtml(portrait)}" x="${-r}" y="${-r}" width="${2 * r}" height="${2 * r}" preserveAspectRatio="xMidYMin slice" clip-path="url(#atlas-portrait)"/>` : ''}<rect class="lt-atlas-nameplate" x="${-nameWidth / 2}" y="${r - 4}" width="${nameWidth}" height="${font + 8}" rx="4"/><text class="lt-atlas-name" y="${r + font - 3}" style="font-size:${font}px">${escapeHtml(name)}</text></g>`;
    }).join('');
    svg.setAttribute('aria-label', `${scene.label}的人物关系`);
    svg.innerHTML = `<defs><clipPath id="atlas-portrait"><circle r="${r}"/></clipPath>${markers}</defs>${wires}${names}`;
    paint();
    read(state[sceneIndex].reading);
  }

  function activate(target: Element) {
    const wire = target.closest<SVGGElement>('[data-atlas-edge]');
    if (wire) read(edges[Number(wire.dataset.atlasEdge)]);
    const id = target.closest<SVGGElement>('[data-atlas-person]')?.dataset.atlasPerson;
    if (id && id !== center) select(id);
  }
  svg.addEventListener(
    'click',
    (event) => {
      if (skipClick) {
        skipClick = false;
        return;
      }
      activate(event.target as Element);
    },
    { signal },
  );
  svg.addEventListener(
    'keydown',
    (event) => {
      if ((event.key === 'Enter' || event.key === ' ') && (event.target as Element).closest('[role=button]')) {
        event.preventDefault();
        activate(event.target as Element);
      }
    },
    { signal },
  );
  const point = (event: PointerEvent) =>
    new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
  svg.addEventListener(
    'pointerdown',
    (event) => {
      skipClick = false;
      const id = (event.target as Element).closest<SVGGElement>('[data-atlas-person]')?.dataset.atlasPerson;
      if (!id || !event.isPrimary || event.button !== 0) return;
      drag = {
        id,
        pointer: event.pointerId,
        start: point(event),
        origin: { ...state[sceneIndex].positions.get(id)! },
        moved: false,
      };
    },
    { signal },
  );
  svg.addEventListener(
    'pointermove',
    (event) => {
      if (!drag || drag.pointer !== event.pointerId) return;
      const p = point(event),
        dx = p.x - drag.start.x,
        dy = p.y - drag.start.y;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      if (!drag.moved) svg.setPointerCapture(event.pointerId);
      drag.moved = true;
      const { spanX, spanY } = dimensions();
      state[sceneIndex].positions.set(drag.id, {
        x: clamp(drag.origin.x + dx / spanX, 0, 1),
        y: clamp(drag.origin.y + dy / spanY, 0, 1),
      });
      paint();
    },
    { signal },
  );
  function release(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointer) return;
    skipClick = drag.moved;
    drag = undefined;
  }
  svg.addEventListener('pointerup', release, { signal });
  svg.addEventListener('pointercancel', release, { signal });
  svg.addEventListener('lostpointercapture', release, { signal });
  buttons.forEach((button, i) =>
    button.addEventListener(
      'click',
      () => {
        sceneIndex = i;
        drag = undefined;
        buttonState();
        render();
      },
      { signal },
    ),
  );

  async function load() {
    loading = true;
    note.textContent = '正在读取人物关系…';
    const data = await loadSiteLibrary(['relationsGraph']);
    if (disposed) return;
    loading = false;
    if (data.failures.includes('relationsGraph')) {
      note.innerHTML = '关系资料未能载入。<button type="button">重新载入</button>';
      return;
    }
    allEdges = data.relationsGraph!;
    render();
  }
  note.addEventListener(
    'click',
    (e) => {
      if (!loading && (e.target as Element).closest('button')) {
        retrySiteData('relationsGraph');
        void load();
      }
    },
    { signal },
  );
  const resize = new ResizeObserver(() => {
    const w = Math.round(svg.getBoundingClientRect().width);
    if (visible && w && w !== width) render();
  });
  resize.observe(svg);
  buttonState();
  void load();
  return {
    setVisible(on: boolean) {
      const changed = visible !== on;
      visible = on;
      buttonState();
      if (on && (changed || !svg.querySelector('[data-atlas-person]'))) render();
    },
    destroy() {
      disposed = true;
      scope.abort();
      resize.disconnect();
      buttons.forEach((button) => button.remove());
      host.replaceChildren();
    },
  };
}
