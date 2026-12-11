import { collectionGraphFrame, layoutCollectionGraph } from './collection-relation-graph';
import { graphEdgeEndpoints } from './person-relation-graph';

const scales = [1, 1.5, 2, 3];
const coords = ['x1', 'y1', 'x2', 'y2'];
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * 群像关系图的交互层，与列传页的关系网同一套操作：按容器宽度重排，连线可点、可读注记，
 * 关系多时按类型筛选，放大后可拖动。点人物筛选关系由页面脚本接手。
 */
export function mountCollectionGraph(graph: HTMLElement, signal: AbortSignal) {
  const holder = graph.querySelector<HTMLElement>('.lt-local-relation-graph-wrapper');
  if (!holder) return undefined;
  const svg = holder.querySelector<SVGSVGElement>('.lt-local-graph-svg')!;
  const box = holder.querySelector<HTMLElement>('.lt-local-graph-svg-box')!;

  const nodes = [...svg.querySelectorAll<SVGGElement>('.lt-relation-node')].map((g) => {
    const circle = g.querySelector<SVGCircleElement>('.lt-graph-node-circle')!;
    const label = g.querySelector<SVGTextElement>('.lt-graph-node-name')!;
    const display = label.textContent!;
    const isCenter = g.classList.contains('is-center');
    const x = circle.cx.baseVal.value;
    const y = circle.cy.baseVal.value;
    return {
      g,
      id: g.dataset.nodeId!,
      display,
      isCenter,
      halfWidth: Math.max(13, display.length * (isCenter ? 7.5 : 6.5)),
      radius: circle.r.baseVal.value,
      homeX: x,
      homeY: y,
      x,
      y,
    };
  });
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const wires = [...svg.querySelectorAll<SVGGElement>('[data-collection-edge]')].map((g) => ({
    g,
    type: g.dataset.edgeType!,
    stroke: g.querySelector<SVGLineElement>('.lt-collection-stroke')!,
    hit: g.querySelector<SVGLineElement>('.lt-collection-hit')!,
    source: byId.get(g.dataset.relationSource!),
    target: byId.get(g.dataset.relationTarget!),
    offset: Number(g.dataset.edgeOffset),
  }));
  const reading = graph.querySelector<HTMLElement>('#collection-edge-note')!;
  const readings = new Map(
    [...graph.querySelectorAll<HTMLTemplateElement>('[data-collection-edge-note]')].map((template) => [
      template.dataset.collectionEdgeNote!,
      template,
    ]),
  );
  const filters = [...graph.querySelectorAll<HTMLButtonElement>('[data-graph-filter]')];

  let opened: SVGGElement | undefined;
  /** 读出一条连线的注记；不传编号就收起。 */
  function read(id?: string) {
    opened?.removeAttribute('aria-pressed');
    opened = wires.find((wire) => wire.g.dataset.collectionEdge === id)?.g;
    reading.replaceChildren();
    const template = id ? readings.get(id) : undefined;
    if (!opened || !template) return;
    opened.setAttribute('aria-pressed', 'true');
    reading.append(template.content.cloneNode(true));
  }

  function setFilter(type: string) {
    for (const button of filters) {
      const on = button.dataset.graphFilter === type;
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', String(on));
    }
    // 筛掉某类关系后，与这类关系无关的人物一并收起；选中的人物留在图上。
    const shown = new Set(nodes.filter((node) => node.isCenter).map((node) => node.id));
    for (const wire of wires) {
      const on = type === 'all' || wire.type === type;
      wire.g.classList.toggle('is-hidden', !on);
      if (on && wire.source && wire.target) {
        shown.add(wire.source.id);
        shown.add(wire.target.id);
      }
    }
    for (const node of nodes) node.g.classList.toggle('is-hidden', !shown.has(node.id));
    if (opened?.classList.contains('is-hidden')) read();
  }

  // 画幅跟着容器宽度走。页面渲染时量不到容器，先按视口估一个；这里按实际宽度排一次，窗口尺寸变了再排。
  let canvas = { width: svg.viewBox.baseVal.width, height: svg.viewBox.baseVal.height };
  const view = { x: 0, y: 0, width: canvas.width, height: canvas.height };
  const fit = () => {
    const available = holder.clientWidth;
    if (available < 60) return false;
    const next = collectionGraphFrame(nodes.length, available);
    // 手机地址栏收放、滚动条出没带来的几像素变化不值得重排。
    if (Math.abs(next.width - canvas.width) < 4 && next.height === canvas.height) return false;
    canvas = next;
    box.style.setProperty('--lt-network-width', `${next.boxWidth}px`);
    return true;
  };
  function paintEdges() {
    for (const { source, target, offset, stroke, hit } of wires) {
      if (!source || !target) continue;
      const points = graphEdgeEndpoints(source, target, offset, stroke.hasAttribute('marker-end'));
      coords.forEach((name, index) => {
        const value = points[index].toFixed(1);
        stroke.setAttribute(name, value);
        hit.setAttribute(name, value);
      });
    }
  }
  function layout() {
    const points = layoutCollectionGraph(
      nodes,
      wires.flatMap((wire) => (wire.source && wire.target ? [{ source: wire.source.id, target: wire.target.id }] : [])),
      canvas.width,
      canvas.height,
    );
    nodes.forEach((node, index) => {
      node.x = points[index].x;
      node.y = points[index].y;
      node.g.setAttribute(
        'transform',
        `translate(${(node.x - node.homeX).toFixed(1)} ${(node.y - node.homeY).toFixed(1)})`,
      );
    });
    paintEdges();
  }

  const tools = graph.querySelector<HTMLElement>('[data-collection-zoom]')!;
  tools.innerHTML = `<div class="lt-relation-zoom" role="group" aria-label="关系图缩放">
    <button type="button" data-zoom="out" aria-label="缩小关系图" title="缩小关系图"><svg aria-hidden="true" viewBox="0 0 20 20"><path d="M4 10h12"/></svg></button>
    <output aria-label="缩放比例"></output>
    <button type="button" data-zoom="in" aria-label="放大关系图" title="放大关系图"><svg aria-hidden="true" viewBox="0 0 20 20"><path d="M4 10h12M10 4v12"/></svg></button>
    <button type="button" data-zoom="fit">适应窗口</button>
  </div>`;
  const out = tools.querySelector<HTMLButtonElement>('[data-zoom="out"]')!;
  const zoomIn = tools.querySelector<HTMLButtonElement>('[data-zoom="in"]')!;
  const fitButton = tools.querySelector<HTMLButtonElement>('[data-zoom="fit"]')!;
  const proportion = tools.querySelector<HTMLOutputElement>('output')!;
  let zoom = 0;
  function paintCamera(x: number, y: number) {
    view.x = clamp(x, 0, canvas.width - view.width);
    view.y = clamp(y, 0, canvas.height - view.height);
    svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.width} ${view.height}`);
  }
  function setZoom(index: number) {
    const cx = view.x + view.width / 2;
    const cy = view.y + view.height / 2;
    zoom = clamp(index, 0, scales.length - 1);
    view.width = canvas.width / scales[zoom];
    view.height = canvas.height / scales[zoom];
    paintCamera(cx - view.width / 2, cy - view.height / 2);
    proportion.value = `${Math.round(scales[zoom] * 100)}%`;
    out.disabled = fitButton.disabled = zoom === 0;
    zoomIn.disabled = zoom === scales.length - 1;
    svg.classList.toggle('can-pan', zoom !== 0);
  }
  /** 图收起时量不到宽度，等它重新出现，按当时的缩放比例重排。 */
  function reflow() {
    if (fit()) layout();
    setZoom(zoom);
  }
  out.addEventListener('click', () => setZoom(zoom - 1), { signal });
  zoomIn.addEventListener('click', () => setZoom(zoom + 1), { signal });
  fitButton.addEventListener('click', () => setZoom(0), { signal });
  svg.setAttribute('tabindex', '0');

  // 放大后拖动的是取景框；没放大时指针落在图上仍用来滚动页面。
  let drag: { pointer: number; sx: number; sy: number; x: number; y: number; mx: number; my: number } | undefined;
  svg.addEventListener(
    'pointerdown',
    (event) => {
      if (
        !event.isPrimary ||
        event.button !== 0 ||
        !zoom ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      if (event.target instanceof Element && event.target.closest('.lt-relation-node, .lt-relation-edge')) return;
      const ctm = svg.getScreenCTM();
      if (!ctm) return;
      svg.setPointerCapture(event.pointerId);
      drag = {
        pointer: event.pointerId,
        sx: event.clientX,
        sy: event.clientY,
        x: view.x,
        y: view.y,
        mx: 1 / ctm.a,
        my: 1 / ctm.d,
      };
    },
    { signal },
  );
  svg.addEventListener(
    'pointermove',
    (event) => {
      if (!drag || drag.pointer !== event.pointerId) return;
      paintCamera(drag.x - (event.clientX - drag.sx) * drag.mx, drag.y - (event.clientY - drag.sy) * drag.my);
    },
    { signal },
  );
  const end = (event: PointerEvent) => {
    if (drag?.pointer === event.pointerId) drag = undefined;
  };
  svg.addEventListener('pointerup', end, { signal });
  svg.addEventListener('pointercancel', end, { signal });
  svg.addEventListener('lostpointercapture', end, { signal });
  svg.addEventListener(
    'keydown',
    (event) => {
      if (event.target !== svg || !zoom || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key))
        return;
      event.preventDefault();
      const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
      const dy = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');
      paintCamera(view.x + (dx * view.width) / 5, view.y + (dy * view.height) / 5);
    },
    { signal },
  );

  const resize = new ResizeObserver(() => reflow());
  resize.observe(holder);
  signal.addEventListener('abort', () => resize.disconnect(), { once: true });
  reflow();
  return {
    read,
    setFilter,
    reflow,
    reveal() {
      reading.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    },
  };
}
