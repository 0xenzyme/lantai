import type { PlaceKind, PlaceSummary } from '../types';
import { CHINA_OUTLINE_PATH } from './china-outline';
import { escapeHtml } from './escape';

/**
 * 一城千年空间形势图：按现代经纬做等距投影的示意图。
 * 不引入地图底图资产；经纬网格承担读数，图例承担类型，当前地以印章环标记。
 */
const VIEW_W = 760;
const VIEW_H = 560;
const PAD = 28;
const LNG = { min: 73, max: 135 };
const LAT = { min: 17, max: 54 };

const KIND_COLORS: Record<PlaceKind, string> = {
  capital: '#963b28',
  city: '#33658a',
  battlefield: '#a8763a',
  pass: '#6b5b95',
  region: '#765e49',
};

const KIND_LABELS: Record<PlaceKind, string> = {
  capital: '都城',
  city: '重镇',
  battlefield: '战场',
  pass: '关隘',
  region: '区域',
};

function project([lng, lat]: [number, number]): [number, number] {
  const x = PAD + ((lng - LNG.min) / (LNG.max - LNG.min)) * (VIEW_W - PAD * 2);
  const y = PAD + ((LAT.max - lat) / (LAT.max - LAT.min)) * (VIEW_H - PAD * 2);
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}

function gridLines(): string {
  const lines: string[] = [];
  for (let lng = 80; lng <= 130; lng += 10) {
    const [x] = project([lng, LAT.min]);
    lines.push(`<line class="lt-place-map-grid" x1="${x}" y1="${PAD}" x2="${x}" y2="${VIEW_H - PAD}" />`);
    lines.push(
      `<text class="lt-place-map-grid-label" x="${x}" y="${VIEW_H - PAD + 16}" text-anchor="middle">${lng}°E</text>`,
    );
  }
  for (let lat = 20; lat <= 50; lat += 10) {
    const [, y] = project([LNG.min, lat]);
    lines.push(`<line class="lt-place-map-grid" x1="${PAD}" y1="${y}" x2="${VIEW_W - PAD}" y2="${y}" />`);
    lines.push(`<text class="lt-place-map-grid-label" x="${PAD + 4}" y="${y - 4}">${lat}°N</text>`);
  }
  return lines.join('');
}

function distanceSquared(a: [number, number], b: [number, number]): number {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
}

interface MapPlace {
  place: PlaceSummary;
  coords: [number, number];
}

/**
 * 渲染全站地名形势图。currentId 指向详情页当前地；未带坐标的地名不绘制。
 * 详情页额外返回经纬最近的 3 个相邻地名 id，供「邻近地名」链接使用。
 */
export function renderPlaceMap(places: PlaceSummary[], currentId?: string): { html: string; nearby: PlaceSummary[] } {
  const mapped: MapPlace[] = places
    .filter((place) => place.coords)
    .map((place) => ({ place, coords: place.coords as [number, number] }));
  const current = currentId ? mapped.find((item) => item.place.id === currentId) : undefined;
  const nearby = current
    ? mapped
        .filter((item) => item.place.id !== current.place.id)
        .sort(
          (left, right) =>
            distanceSquared(left.place.coords as [number, number], current.place.coords as [number, number]) -
            distanceSquared(right.place.coords as [number, number], current.place.coords as [number, number]),
        )
        .slice(0, 3)
        .map((item) => item.place)
    : [];

  // 文字标注只给当前地、邻近地名与事件最密集的地名，密集簇内做碰撞检测避免互相覆盖。
  const topByEvents = mapped
    .slice()
    .sort((left, right) => right.place.eventCount - left.place.eventCount)
    .slice(0, 8);
  const candidates = mapped
    .map((item) => {
      const [x, y] = project(item.coords);
      const priority =
        item.place.id === currentId
          ? 3
          : nearby.some((place) => place.id === item.place.id)
            ? 2
            : topByEvents.includes(item)
              ? 1
              : 0;
      return { item, x, y, priority };
    })
    .filter((entry) => entry.priority > 0)
    .sort((left, right) => right.priority - left.priority);
  const placed: Array<{ x: number; y: number }> = [];
  const labelFor = new Map<string, { x: number; y: number }>();
  for (const entry of candidates) {
    const collides = placed.some((spot) => Math.abs(spot.x - entry.x) < 64 && Math.abs(spot.y - entry.y) < 16);
    // 当前地标注强制保留；其余在密集簇内让位给优先级更高的标注。
    if (collides && entry.priority < 3) continue;
    placed.push({ x: entry.x, y: entry.y });
    labelFor.set(entry.item.place.id, { x: entry.x, y: entry.y });
  }

  const points = mapped
    .map(({ place, coords }) => {
      const [x, y] = project(coords);
      const isCurrent = place.id === currentId;
      const color = KIND_COLORS[place.kind];
      const labelSpot = labelFor.get(place.id);
      let label = '';
      if (labelSpot) {
        // 贴近右缘的标注改为左对齐结束在点左侧，避免被画框裁掉。
        const nearRightEdge = labelSpot.x > VIEW_W - 90;
        const textX = nearRightEdge ? labelSpot.x - 8 : labelSpot.x + 8;
        const anchor = nearRightEdge ? ' text-anchor="end"' : '';
        label = `<text class="lt-place-map-name${isCurrent ? ' is-current' : ''}" x="${textX}" y="${labelSpot.y + 4}"${anchor}>${escapeHtml(place.name)}</text>`;
      }
      const dot = isCurrent
        ? `<circle class="lt-place-map-current-ring" cx="${x}" cy="${y}" r="9" /><circle class="lt-place-map-dot is-current" cx="${x}" cy="${y}" r="4.5" />`
        : `<circle class="lt-place-map-dot" cx="${x}" cy="${y}" r="3.2" fill="${color}" />`;
      return `<a href="/places/${encodeURIComponent(place.id)}" data-site-link aria-label="${escapeHtml(place.name)}，${escapeHtml(place.modernName)}"${isCurrent ? ' aria-current="page"' : ''}><title>${escapeHtml(place.name)} · ${escapeHtml(place.modernName)} · ${KIND_LABELS[place.kind]}</title>${dot}${label}</a>`;
    })
    .join('');

  const legend = (Object.keys(KIND_COLORS) as PlaceKind[])
    .map(
      (kind) =>
        `<span class="lt-place-map-legend-item"><i style="background:${KIND_COLORS[kind]}"></i>${KIND_LABELS[kind]}</span>`,
    )
    .join('');

  // 目录页的图题保持原样；详情页只留一句，不再附口径说明。
  const note = currentId
    ? '现代经纬度示意'
    : '底图为现代国家轮廓示意；点位按现代经纬度排布，仅表示空间相对关系，不表示历史疆域。';
  const html = `<figure class="lt-place-map" aria-labelledby="place-map-caption"><div class="lt-place-map-frame"><svg viewBox="0 0 ${VIEW_W} ${VIEW_H}" role="group" aria-label="历史地名空间形势示意图，按现代经纬排布"><path class="lt-place-map-land" d="${CHINA_OUTLINE_PATH}" />${gridLines()}${points}</svg></div><figcaption id="place-map-caption"><span class="lt-place-map-legend">${legend}</span><span class="lt-place-map-note">${note}</span></figcaption></figure>`;
  return { html, nearby };
}
