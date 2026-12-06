import { exportBasename } from '../app/exporter';
import { escapeHtml } from './escape';

const PAPER_BG = '#f8f4ec';
const CARD_BG = '#fcf9f2';
const INK = '#1e1b18';
const INK_SECONDARY = '#5c5349';
const INK_MUTED = '#8c8175';
const CINNABAR = '#9e3b33';
const BORDER = '#d8cfc0';
const WASH_BG = '#f2ece0';
const TRACK_BG = '#e8dfd0';

const CARD_WIDTH = 880;
const OUTER_MARGIN = 28;
const INNER_W = CARD_WIDTH - OUTER_MARGIN * 2;
const CONTENT_X = 64;
const CONTENT_W = CARD_WIDTH - CONTENT_X * 2;

const SERIF_FONT = "'Songti SC', 'Noto Serif SC', 'Source Han Serif SC', 'STSong', Georgia, serif";
const SANS_FONT = "'PingFang SC', 'Noto Sans SC', 'Helvetica Neue', system-ui, sans-serif";
const MONO_FONT = "'SF Mono', Menlo, Consolas, monospace";

export interface YearShareCardPayload {
  kind: 'year';
  year: number;
  yearLabel: string;
  reignTitles: string[];
  events: Array<{ title: string; meta?: string }>;
  people: Array<{ name: string; ageText: string; meta?: string }>;
  sources: string[];
  urlPath: string;
}

export interface CompareShareCardPayload {
  kind: 'compare';
  title: string;
  overlapSummary: string;
  axisStart: number;
  axisEnd: number;
  people: Array<{ name: string; birth?: number; death?: number; lifeText: string; highlight?: string }>;
  highlights: string[];
  sources: string[];
  urlPath: string;
}

export interface CollectionShareCardPayload {
  kind: 'collection';
  title: string;
  listTypeLabel?: string;
  periodLabel?: string;
  summary: string;
  stats: Array<{ label: string; value: string }>;
  members: Array<{ name: string; lifeText: string; role?: string }>;
  relatedSummary?: string;
  sources: string[];
  urlPath: string;
}

export interface ComparisonShareCardPayload {
  kind: 'comparison';
  collectionTitle: string;
  topic: string;
  historyText: string;
  alternateLabel: string;
  alternateText: string;
  sources: string[];
  urlPath: string;
}

export type ShareCardPayload =
  YearShareCardPayload | CompareShareCardPayload | CollectionShareCardPayload | ComparisonShareCardPayload;

export interface RenderedShareCard {
  svg: string;
  width: number;
  height: number;
  filename: string;
  title: string;
}

interface TextStyle {
  size: number;
  fill?: string;
  font?: string;
  weight?: string | number;
  anchor?: 'start' | 'middle' | 'end';
}

function n(value: number): string {
  return String(Math.round(value * 100) / 100);
}

function charHundredths(ch: string): number {
  const code = ch.codePointAt(0) ?? 0;
  return code <= 0x7f ? 55 : 100;
}

function stringHundredths(chars: string[]): number {
  let total = 0;
  for (const ch of chars) total += charHundredths(ch);
  return total;
}

function appendEllipsis(chars: string[], limitHundredths: number): string {
  const out = [...chars];
  while (out.length > 0 && stringHundredths(out) + 100 > limitHundredths) {
    out.pop();
  }
  return `${out.join('')}…`;
}

/**
 * 按视觉宽度单位对中英文混排文本进行折行（CJK/全角计 1 单位，ASCII 计 0.55 单位），
 * 保留显式换行符并在超出 maxLines 时于末行末尾追加省略号 `…`。
 */
export function wrapCardLines(text: string, maxUnits: number, maxLines: number): string[] {
  const limit = Math.round(maxUnits * 100);
  if (limit <= 0 || maxLines <= 0) return [];
  const normalized = String(text ?? '').replace(/\r\n?/g, '\n');
  if (!normalized.trim()) return [];

  const paragraphs = normalized.split('\n');
  const lines: string[] = [];

  for (let pIndex = 0; pIndex < paragraphs.length; pIndex += 1) {
    const paragraph = paragraphs[pIndex];
    if (paragraph.length === 0) {
      if (lines.length >= maxLines) {
        if (lines.length > 0) {
          lines[lines.length - 1] = appendEllipsis(Array.from(lines[lines.length - 1]), limit);
        }
        return lines;
      }
      lines.push('');
      continue;
    }

    const chars = Array.from(paragraph);
    let idx = 0;
    while (idx < chars.length) {
      const lineChars: string[] = [];
      let used = 0;

      while (idx < chars.length) {
        const ch = chars[idx];
        const unit = charHundredths(ch);
        if (lineChars.length > 0 && used + unit > limit) {
          break;
        }
        lineChars.push(ch);
        used += unit;
        idx += 1;
        if (used >= limit) break;
      }

      const hasMoreInParagraph = idx < chars.length;
      const hasMoreParagraphs = pIndex < paragraphs.length - 1;
      if (lines.length + 1 === maxLines && (hasMoreInParagraph || hasMoreParagraphs)) {
        lines.push(appendEllipsis(lineChars, limit));
        return lines;
      }

      lines.push(lineChars.join(''));
      if (lines.length >= maxLines) {
        return lines;
      }
    }
  }

  return lines;
}

function approxUnits(text: string): number {
  let total = 0;
  for (const ch of Array.from(text)) {
    total += charHundredths(ch);
  }
  return total / 100;
}

function svgText(x: number, yTop: number, text: string, style: TextStyle): string {
  const baseline = yTop + style.size * 0.84;
  const fill = style.fill ?? INK;
  const font = style.font ?? SERIF_FONT;
  const weight = style.weight !== undefined ? ` font-weight="${style.weight}"` : '';
  const anchor = style.anchor ? ` text-anchor="${style.anchor}"` : '';
  return `<text x="${n(x)}" y="${n(baseline)}" font-family="${escapeHtml(font)}" font-size="${n(style.size)}" fill="${escapeHtml(fill)}"${weight}${anchor}>${escapeHtml(text)}</text>`;
}

function pushLines(
  parts: string[],
  lines: string[],
  x: number,
  startY: number,
  lineHeight: number,
  style: TextStyle,
): number {
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].length > 0) {
      parts.push(svgText(x, startY + i * lineHeight, lines[i], style));
    }
  }
  return lines.length * lineHeight;
}

function normalizeUrlPath(urlPath: string): string {
  const trimmed = urlPath.trim();
  if (!trimmed) return '/';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

function formatAxisYear(year: number): string {
  return year < 0 ? `前 ${Math.abs(year)} 年` : `${year} 年`;
}

function cardKindBadge(kind: ShareCardPayload['kind']): string {
  switch (kind) {
    case 'year':
      return '岁时纪年切片';
    case 'compare':
      return '人物共时对比';
    case 'collection':
      return '群像名录切片';
    case 'comparison':
      return '正史与别传对照';
  }
}

function cardTitle(payload: ShareCardPayload): string {
  switch (payload.kind) {
    case 'year':
      return payload.yearLabel;
    case 'compare':
      return payload.title;
    case 'collection':
      return payload.title;
    case 'comparison':
      return payload.topic;
  }
}

function cardFilename(payload: ShareCardPayload): string {
  switch (payload.kind) {
    case 'year':
      return exportBasename(['lantai', 'year', String(payload.year), payload.yearLabel]) || 'lantai-year';
    case 'compare':
      return exportBasename(['lantai', 'compare', payload.title]) || 'lantai-compare';
    case 'collection':
      return exportBasename(['lantai', 'collection', payload.title]) || 'lantai-collection';
    case 'comparison':
      return exportBasename(['lantai', 'comparison', payload.collectionTitle, payload.topic]) || 'lantai-comparison';
  }
}

function renderPills(
  parts: string[],
  labels: string[],
  startX: number,
  startY: number,
  maxWidth: number,
  options: { fill?: string; stroke?: string; textFill?: string; fontSize?: number } = {},
): number {
  const cleaned = labels.map((s) => s.trim()).filter(Boolean);
  if (cleaned.length === 0) return 0;

  const fontSize = options.fontSize ?? 12.5;
  const fill = options.fill ?? WASH_BG;
  const stroke = options.stroke ?? BORDER;
  const textFill = options.textFill ?? INK_SECONDARY;
  const pillH = 26;
  const gapX = 8;
  const gapY = 8;

  let cursorX = startX;
  let cursorY = startY;

  for (const label of cleaned) {
    const safeLabel = wrapCardLines(label, 38, 1)[0] ?? label;
    const pillW = Math.min(maxWidth, Math.max(44, Math.ceil(approxUnits(safeLabel) * fontSize + 22)));
    if (cursorX > startX && cursorX + pillW > startX + maxWidth) {
      cursorX = startX;
      cursorY += pillH + gapY;
    }
    parts.push(
      `<rect x="${n(cursorX)}" y="${n(cursorY)}" width="${n(pillW)}" height="${pillH}" rx="4" fill="${escapeHtml(fill)}" stroke="${escapeHtml(stroke)}" stroke-width="1"/>`,
    );
    parts.push(
      svgText(cursorX + 11, cursorY + 6, safeLabel, {
        size: fontSize,
        fill: textFill,
        font: SANS_FONT,
      }),
    );
    cursorX += pillW + gapX;
  }

  return cursorY - startY + pillH;
}

function renderSectionHeading(parts: string[], x: number, y: number, title: string): number {
  parts.push(`<rect x="${n(x)}" y="${n(y + 2)}" width="4" height="14" rx="2" fill="${CINNABAR}"/>`);
  parts.push(
    svgText(x + 12, y, title, {
      size: 14,
      fill: CINNABAR,
      font: SANS_FONT,
      weight: 600,
    }),
  );
  return 24;
}

function renderYearBody(parts: string[], payload: YearShareCardPayload, startY: number): number {
  let y = startY;

  if (payload.reignTitles.length > 0) {
    const pillsH = renderPills(parts, payload.reignTitles, CONTENT_X, y, CONTENT_W, {
      fill: '#f7ece9',
      stroke: '#dfbfb8',
      textFill: CINNABAR,
    });
    y += pillsH + 18;
  }

  y += renderSectionHeading(parts, CONTENT_X, y, '重要纪事');
  y += 4;
  const events = payload.events.slice(0, 4);
  if (events.length === 0) {
    parts.push(svgText(CONTENT_X, y, '是年暂无收录大事记', { size: 14, fill: INK_MUTED, font: SANS_FONT }));
    y += 28;
  } else {
    for (const item of events) {
      const titleLines = wrapCardLines(item.title, 42, 4);
      const metaLines = item.meta ? wrapCardLines(item.meta, 45, 3) : [];
      const rowH = Math.max(1, titleLines.length) * 22 + metaLines.length * 19 + 16;

      parts.push(
        `<rect x="${CONTENT_X}" y="${n(y)}" width="${CONTENT_W}" height="${n(rowH)}" rx="6" fill="${WASH_BG}" stroke="${BORDER}" stroke-width="0.8"/>`,
      );
      parts.push(`<circle cx="${CONTENT_X + 16}" cy="${n(y + 18)}" r="3.2" fill="${CINNABAR}"/>`);

      let innerY = y + 8;
      innerY += pushLines(parts, titleLines, CONTENT_X + 28, innerY, 22, {
        size: 15,
        fill: INK,
        font: SERIF_FONT,
        weight: 600,
      });
      if (metaLines.length > 0) {
        pushLines(parts, metaLines, CONTENT_X + 28, innerY + 2, 19, {
          size: 13,
          fill: INK_SECONDARY,
          font: SANS_FONT,
        });
      }
      y += rowH + 8;
    }
    y += 8;
  }

  y += renderSectionHeading(parts, CONTENT_X, y, '在世人物年龄对照');
  y += 6;
  const people = payload.people.slice(0, 8);
  if (people.length === 0) {
    parts.push(svgText(CONTENT_X, y, '暂无在世人物年龄记录', { size: 14, fill: INK_MUTED, font: SANS_FONT }));
    y += 28;
  } else {
    const colGap = 16;
    const colW = (CONTENT_W - colGap) / 2;
    for (let i = 0; i < people.length; i += 2) {
      const pair = [people[i], people[i + 1]];
      const measured = pair.map((person) => {
        if (!person) return null;
        const nameLines = wrapCardLines(person.name, 11, 1);
        const ageLines = wrapCardLines(person.ageText, 10, 1);
        const metaLines = person.meta ? wrapCardLines(person.meta, 22, 3) : [];
        const h = 14 + 21 + (metaLines.length > 0 ? 4 + metaLines.length * 18 : 0) + 10;
        return { person, nameLines, ageLines, metaLines, h };
      });
      const rowH = Math.max(measured[0]?.h ?? 0, measured[1]?.h ?? 0);

      for (let col = 0; col < 2; col += 1) {
        const entry = measured[col];
        if (!entry) continue;
        const boxX = CONTENT_X + col * (colW + colGap);
        parts.push(
          `<rect x="${n(boxX)}" y="${n(y)}" width="${n(colW)}" height="${n(rowH)}" rx="6" fill="${CARD_BG}" stroke="${BORDER}" stroke-width="1"/>`,
        );
        parts.push(
          svgText(boxX + 14, y + 12, entry.nameLines[0] ?? entry.person.name, {
            size: 15,
            fill: INK,
            font: SERIF_FONT,
            weight: 600,
          }),
        );
        parts.push(
          svgText(boxX + colW - 14, y + 13, entry.ageLines[0] ?? entry.person.ageText, {
            size: 13,
            fill: CINNABAR,
            font: MONO_FONT,
            weight: 600,
            anchor: 'end',
          }),
        );
        if (entry.metaLines.length > 0) {
          pushLines(parts, entry.metaLines, boxX + 14, y + 36, 18, {
            size: 12.5,
            fill: INK_SECONDARY,
            font: SANS_FONT,
          });
        }
      }
      y += rowH + 10;
    }
  }

  return y;
}

function renderCompareBody(parts: string[], payload: CompareShareCardPayload, startY: number): number {
  let y = startY;

  const summaryLines = wrapCardLines(payload.overlapSummary, 44, 16);
  if (summaryLines.length > 0) {
    const boxH = summaryLines.length * 22 + 22;
    parts.push(
      `<rect x="${CONTENT_X}" y="${n(y)}" width="${CONTENT_W}" height="${n(boxH)}" rx="6" fill="${WASH_BG}" stroke="${BORDER}" stroke-width="1"/>`,
    );
    pushLines(parts, summaryLines, CONTENT_X + 16, y + 11, 22, {
      size: 14.5,
      fill: INK,
      font: SERIF_FONT,
    });
    y += boxH + 18;
  }

  y += renderSectionHeading(parts, CONTENT_X, y, '共时生命轴');
  const trackX = CONTENT_X + 206;
  const trackW = CONTENT_W - 206;
  const span = Math.max(1, payload.axisEnd - payload.axisStart);

  parts.push(
    svgText(trackX, y - 20, formatAxisYear(payload.axisStart), {
      size: 12,
      fill: INK_MUTED,
      font: MONO_FONT,
    }),
  );
  parts.push(
    svgText(trackX + trackW, y - 20, formatAxisYear(payload.axisEnd), {
      size: 12,
      fill: INK_MUTED,
      font: MONO_FONT,
      anchor: 'end',
    }),
  );

  y += 6;
  for (const person of payload.people.slice(0, 8)) {
    const nameText = wrapCardLines(person.name, 11, 1)[0] ?? person.name;
    const lifeText = wrapCardLines(person.lifeText, 16, 1)[0] ?? person.lifeText;
    const highlightLines = person.highlight ? wrapCardLines(person.highlight, 34, 3) : [];
    const rowH = Math.max(46, 36 + highlightLines.length * 18 + 8);

    parts.push(
      `<rect x="${CONTENT_X}" y="${n(y)}" width="${CONTENT_W}" height="${n(rowH)}" rx="6" fill="${CARD_BG}" stroke="${BORDER}" stroke-width="0.9"/>`,
    );
    parts.push(
      svgText(CONTENT_X + 14, y + 9, nameText, {
        size: 15,
        fill: INK,
        font: SERIF_FONT,
        weight: 600,
      }),
    );
    parts.push(
      svgText(CONTENT_X + 14, y + 29, lifeText, {
        size: 11.5,
        fill: INK_MUTED,
        font: SANS_FONT,
      }),
    );

    const barY = y + 13;
    parts.push(
      `<rect x="${n(trackX)}" y="${n(barY)}" width="${n(trackW - 14)}" height="14" rx="7" fill="${TRACK_BG}"/>`,
    );
    const usableW = trackW - 14;
    if (person.birth !== undefined && person.death !== undefined) {
      const clampedStart = Math.max(payload.axisStart, Math.min(payload.axisEnd, person.birth));
      const clampedEnd = Math.max(clampedStart, Math.min(payload.axisEnd, person.death));
      const barX = trackX + ((clampedStart - payload.axisStart) / span) * usableW;
      const barW = Math.min(usableW - (barX - trackX), Math.max(8, ((clampedEnd - clampedStart) / span) * usableW));
      parts.push(
        `<rect x="${n(barX)}" y="${n(barY)}" width="${n(Math.max(8, barW))}" height="14" rx="7" fill="${CINNABAR}"/>`,
      );
    } else if (person.birth !== undefined || person.death !== undefined) {
      const known = person.birth ?? person.death ?? payload.axisStart;
      const clamped = Math.max(payload.axisStart, Math.min(payload.axisEnd, known));
      const cx = trackX + ((clamped - payload.axisStart) / span) * usableW;
      parts.push(`<circle cx="${n(cx)}" cy="${n(barY + 7)}" r="5" fill="${CINNABAR}"/>`);
    }

    if (highlightLines.length > 0) {
      pushLines(parts, highlightLines, trackX, y + 34, 18, {
        size: 12.5,
        fill: INK_SECONDARY,
        font: SANS_FONT,
      });
    }

    y += rowH + 8;
  }

  const highlights = payload.highlights.slice(0, 5);
  if (highlights.length > 0) {
    y += 10;
    y += renderSectionHeading(parts, CONTENT_X, y, '同龄对照与关联要点');
    y += 4;
    for (const item of highlights) {
      const lines = wrapCardLines(item, 43, 6);
      if (lines.length === 0) continue;
      parts.push(`<circle cx="${CONTENT_X + 8}" cy="${n(y + 10)}" r="3" fill="${CINNABAR}"/>`);
      y += pushLines(parts, lines, CONTENT_X + 20, y, 21, {
        size: 14,
        fill: INK,
        font: SANS_FONT,
      });
      y += 6;
    }
  }

  return y;
}

function renderCollectionBody(parts: string[], payload: CollectionShareCardPayload, startY: number): number {
  let y = startY;

  const badges = [payload.listTypeLabel ?? '', payload.periodLabel ?? ''].filter(Boolean);
  if (badges.length > 0) {
    const pillsH = renderPills(parts, badges, CONTENT_X, y, CONTENT_W, {
      fill: '#f7ece9',
      stroke: '#dfbfb8',
      textFill: CINNABAR,
    });
    y += pillsH + 14;
  }

  const summaryLines = wrapCardLines(payload.summary, 44, 120);
  if (summaryLines.length > 0) {
    y += pushLines(parts, summaryLines, CONTENT_X, y, 24, {
      size: 15,
      fill: INK,
      font: SERIF_FONT,
    });
    y += 14;
  }

  const stats = payload.stats;
  if (stats.length > 0) {
    const perRow = Math.min(4, stats.length);
    const gap = 12;
    const cellW = (CONTENT_W - gap * (perRow - 1)) / perRow;
    for (let i = 0; i < stats.length; i += perRow) {
      const slice = stats.slice(i, i + perRow);
      const cellH = 56;
      for (let col = 0; col < slice.length; col += 1) {
        const stat = slice[col];
        const cellX = CONTENT_X + col * (cellW + gap);
        parts.push(
          `<rect x="${n(cellX)}" y="${n(y)}" width="${n(cellW)}" height="${cellH}" rx="6" fill="${WASH_BG}" stroke="${BORDER}" stroke-width="1"/>`,
        );
        const valText = wrapCardLines(stat.value, 14, 1)[0] ?? stat.value;
        const lblText = wrapCardLines(stat.label, 14, 1)[0] ?? stat.label;
        parts.push(
          svgText(cellX + 14, y + 10, valText, {
            size: 17,
            fill: CINNABAR,
            font: MONO_FONT,
            weight: 700,
          }),
        );
        parts.push(
          svgText(cellX + 14, y + 34, lblText, {
            size: 12,
            fill: INK_SECONDARY,
            font: SANS_FONT,
          }),
        );
      }
      y += cellH + 10;
    }
    y += 8;
  }

  y += renderSectionHeading(parts, CONTENT_X, y, '代表成员分工');
  y += 4;
  const members = payload.members.slice(0, 6);
  if (members.length === 0) {
    parts.push(svgText(CONTENT_X, y, '暂无收录成员条目', { size: 14, fill: INK_MUTED, font: SANS_FONT }));
    y += 28;
  } else {
    for (const member of members) {
      const nameText = wrapCardLines(member.name, 16, 1)[0] ?? member.name;
      const lifeText = wrapCardLines(member.lifeText, 22, 1)[0] ?? member.lifeText;
      const roleLines = member.role ? wrapCardLines(member.role, 43, 6) : [];
      const rowH = 32 + (roleLines.length > 0 ? roleLines.length * 19 + 6 : 4) + 8;

      parts.push(
        `<rect x="${CONTENT_X}" y="${n(y)}" width="${CONTENT_W}" height="${n(rowH)}" rx="6" fill="${CARD_BG}" stroke="${BORDER}" stroke-width="0.9"/>`,
      );
      parts.push(
        svgText(CONTENT_X + 14, y + 10, nameText, {
          size: 15,
          fill: INK,
          font: SERIF_FONT,
          weight: 600,
        }),
      );
      parts.push(
        svgText(CONTENT_X + CONTENT_W - 14, y + 12, lifeText, {
          size: 12.5,
          fill: INK_MUTED,
          font: SANS_FONT,
          anchor: 'end',
        }),
      );
      if (roleLines.length > 0) {
        pushLines(parts, roleLines, CONTENT_X + 14, y + 34, 19, {
          size: 13,
          fill: INK_SECONDARY,
          font: SANS_FONT,
        });
      }
      y += rowH + 8;
    }
  }

  if (payload.relatedSummary && payload.relatedSummary.trim()) {
    y += 6;
    const relLines = wrapCardLines(payload.relatedSummary, 43, 16);
    const boxH = relLines.length * 20 + 20;
    parts.push(
      `<rect x="${CONTENT_X}" y="${n(y)}" width="${CONTENT_W}" height="${n(boxH)}" rx="6" fill="${WASH_BG}" stroke="${BORDER}" stroke-width="0.9"/>`,
    );
    pushLines(parts, relLines, CONTENT_X + 14, y + 10, 20, {
      size: 13,
      fill: INK_SECONDARY,
      font: SANS_FONT,
    });
    y += boxH + 10;
  }

  return y;
}

function renderComparisonBody(parts: string[], payload: ComparisonShareCardPayload, startY: number): number {
  let y = startY;

  const colGap = 24;
  const colW = (CONTENT_W - colGap) / 2;
  const leftX = CONTENT_X;
  const rightX = CONTENT_X + colW + colGap;

  const leftHeader = ['正史直载（确载）'];
  const rightHeader = wrapCardLines(payload.alternateLabel, 19, 3);
  const headerLinesCount = Math.max(leftHeader.length, rightHeader.length, 1);
  const headerH = headerLinesCount * 22 + 16;

  const leftBody = wrapCardLines(payload.historyText, 21, 200);
  const rightBody = wrapCardLines(payload.alternateText, 21, 200);
  const bodyLinesCount = Math.max(leftBody.length, rightBody.length, 1);
  const boxH = headerH + bodyLinesCount * 22 + 24;

  // 左栏：正史直载（确载）
  parts.push(
    `<rect x="${n(leftX)}" y="${n(y)}" width="${n(colW)}" height="${n(boxH)}" rx="6" fill="${CARD_BG}" stroke="${CINNABAR}" stroke-width="1.2"/>`,
  );
  parts.push(`<rect x="${n(leftX)}" y="${n(y)}" width="${n(colW)}" height="${n(headerH)}" rx="6" fill="#f7ece9"/>`);
  parts.push(
    `<line x1="${n(leftX)}" y1="${n(y + headerH)}" x2="${n(leftX + colW)}" y2="${n(y + headerH)}" stroke="#dfbfb8" stroke-width="1"/>`,
  );
  pushLines(parts, leftHeader, leftX + 16, y + 10, 22, {
    size: 14,
    fill: CINNABAR,
    font: SANS_FONT,
    weight: 700,
  });
  pushLines(parts, leftBody, leftX + 16, y + headerH + 12, 22, {
    size: 14,
    fill: INK,
    font: SERIF_FONT,
  });

  // 右栏：对照异说/演义/别传
  parts.push(
    `<rect x="${n(rightX)}" y="${n(y)}" width="${n(colW)}" height="${n(boxH)}" rx="6" fill="${WASH_BG}" stroke="${BORDER}" stroke-width="1.2"/>`,
  );
  parts.push(`<rect x="${n(rightX)}" y="${n(y)}" width="${n(colW)}" height="${n(headerH)}" rx="6" fill="#ebe3d4"/>`);
  parts.push(
    `<line x1="${n(rightX)}" y1="${n(y + headerH)}" x2="${n(rightX + colW)}" y2="${n(y + headerH)}" stroke="${BORDER}" stroke-width="1"/>`,
  );
  pushLines(parts, rightHeader, rightX + 16, y + 10, 22, {
    size: 14,
    fill: INK_SECONDARY,
    font: SANS_FONT,
    weight: 700,
  });
  pushLines(parts, rightBody, rightX + 16, y + headerH + 12, 22, {
    size: 14,
    fill: INK_SECONDARY,
    font: SERIF_FONT,
  });

  return y + boxH + 14;
}

/**
 * 渲染高密度宣纸朱砂风格 SVG 分享卡，高度按实际折行内容动态伸展，确保无重叠与无截断。
 */
export function renderShareCardSvg(payload: ShareCardPayload): RenderedShareCard {
  const parts: string[] = [];
  const title = cardTitle(payload);
  const filename = cardFilename(payload);
  const urlPath = normalizeUrlPath(payload.urlPath);
  const fullBacklink = `lantai.0xenzyme.dev${urlPath}`;

  let y = OUTER_MARGIN + 26;

  // 顶部眉题与标识
  const eyebrow =
    payload.kind === 'comparison' ? `兰台 · ${payload.collectionTitle}` : `兰台 · ${cardKindBadge(payload.kind)}`;
  const eyebrowText = wrapCardLines(eyebrow, 34, 1)[0] ?? eyebrow;
  parts.push(
    svgText(CONTENT_X, y, eyebrowText, {
      size: 13,
      fill: CINNABAR,
      font: SANS_FONT,
      weight: 600,
    }),
  );
  parts.push(
    svgText(CONTENT_X + CONTENT_W, y + 1, 'LANTAI · 史历切片', {
      size: 11.5,
      fill: INK_MUTED,
      font: MONO_FONT,
      anchor: 'end',
    }),
  );
  y += 28;

  // 主标题
  const titleLines = wrapCardLines(title, 23, 6);
  y += pushLines(parts, titleLines.length > 0 ? titleLines : ['兰台切片'], CONTENT_X, y, 38, {
    size: 28,
    fill: INK,
    font: SERIF_FONT,
    weight: 700,
  });
  y += 12;

  // 主分隔线
  parts.push(
    `<line x1="${CONTENT_X}" y1="${n(y)}" x2="${CONTENT_X + CONTENT_W}" y2="${n(y)}" stroke="${CINNABAR}" stroke-width="1.5"/>`,
  );
  y += 20;

  // 各类别正文主体
  switch (payload.kind) {
    case 'year':
      y = renderYearBody(parts, payload, y);
      break;
    case 'compare':
      y = renderCompareBody(parts, payload, y);
      break;
    case 'collection':
      y = renderCollectionBody(parts, payload, y);
      break;
    case 'comparison':
      y = renderComparisonBody(parts, payload, y);
      break;
  }

  // 底部「出处与口径」与回链区块
  y += 10;
  parts.push(
    `<line x1="${CONTENT_X}" y1="${n(y)}" x2="${CONTENT_X + CONTENT_W}" y2="${n(y)}" stroke="${BORDER}" stroke-width="1"/>`,
  );
  y += 16;

  parts.push(
    svgText(CONTENT_X, y, '出处与口径', {
      size: 13,
      fill: CINNABAR,
      font: SANS_FONT,
      weight: 600,
    }),
  );
  y += 22;

  const sourceList = payload.sources.map((s) => s.trim()).filter(Boolean);
  const sourceText = sourceList.length > 0 ? sourceList.join('；') : '据兰台史历既有整理条目汇总';
  const sourceLines = wrapCardLines(sourceText, 46, 24);
  y += pushLines(parts, sourceLines, CONTENT_X, y, 19, {
    size: 12.5,
    fill: INK_SECONDARY,
    font: SANS_FONT,
  });
  y += 12;

  // 回链与朱砂印章
  const linkLines = wrapCardLines(fullBacklink, 44, 3);
  const linkHeight = Math.max(24, linkLines.length * 18);
  pushLines(parts, linkLines, CONTENT_X, y + 3, 18, {
    size: 12,
    fill: INK_MUTED,
    font: MONO_FONT,
  });

  const sealW = 54;
  const sealH = 24;
  const sealX = CONTENT_X + CONTENT_W - sealW;
  const sealY = y;
  parts.push(`<rect x="${n(sealX)}" y="${n(sealY)}" width="${sealW}" height="${sealH}" rx="3" fill="${CINNABAR}"/>`);
  parts.push(
    svgText(sealX + sealW / 2, sealY + 5, '兰台印', {
      size: 12,
      fill: CARD_BG,
      font: SERIF_FONT,
      weight: 700,
      anchor: 'middle',
    }),
  );
  y += linkHeight + 18;

  const height = Math.max(320, Math.ceil(y + OUTER_MARGIN));
  const innerH = height - OUTER_MARGIN * 2;

  const frameMarkup = [
    `<rect x="0" y="0" width="${CARD_WIDTH}" height="${height}" fill="${PAPER_BG}"/>`,
    `<rect x="${OUTER_MARGIN}" y="${OUTER_MARGIN}" width="${INNER_W}" height="${innerH}" rx="8" fill="${CARD_BG}" stroke="${BORDER}" stroke-width="1.5"/>`,
    `<rect x="${OUTER_MARGIN + 5}" y="${OUTER_MARGIN + 5}" width="${INNER_W - 10}" height="${innerH - 10}" rx="5" fill="none" stroke="${BORDER}" stroke-width="0.6"/>`,
    `<rect x="${OUTER_MARGIN}" y="${OUTER_MARGIN}" width="${INNER_W}" height="5" rx="2" fill="${CINNABAR}"/>`,
  ].join('');

  const svg =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${height}" viewBox="0 0 ${CARD_WIDTH} ${height}" role="img" aria-label="${escapeHtml(title)}">` +
    frameMarkup +
    parts.join('') +
    `</svg>`;

  return {
    svg,
    width: CARD_WIDTH,
    height,
    filename,
    title,
  };
}

function stripFileExtension(filename: string, ext: string): string {
  const clean = filename.trim() || 'lantai-share-card';
  return clean.replace(new RegExp(`\\.${ext}$`, 'i'), '');
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** 生成用于页面预览的 SVG Blob URL。 */
export function createShareCardPreviewUrl(svg: string): string {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  return URL.createObjectURL(blob);
}

/** 触发 SVG 文件下载。 */
export function downloadShareCardSvg(card: RenderedShareCard): void {
  const blob = new Blob([card.svg], { type: 'image/svg+xml;charset=utf-8' });
  triggerDownload(blob, `${stripFileExtension(card.filename, 'svg')}.svg`);
}

/** 将 SVG 分享卡按指定缩放倍率光栅化到宣纸底离屏 Canvas 并导出 PNG 下载。 */
export async function downloadShareCardPng(card: RenderedShareCard, scale = 2): Promise<void> {
  const previewUrl = createShareCardPreviewUrl(card.svg);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('无法加载分享卡 SVG 图像'));
      image.src = previewUrl;
    });

    const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 2;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(card.width * safeScale));
    canvas.height = Math.max(1, Math.round(card.height * safeScale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('无法创建分享卡 PNG 导出画布');

    ctx.fillStyle = PAPER_BG;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((out) => {
        if (out) resolve(out);
        else reject(new Error('无法生成分享卡 PNG'));
      }, 'image/png');
    });

    triggerDownload(blob, `${stripFileExtension(card.filename, 'png')}.png`);
  } finally {
    URL.revokeObjectURL(previewUrl);
  }
}
