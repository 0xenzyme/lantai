import { SCALE_NAMES } from '../app/skins';
import type { EventDetail, EventRecord } from '../types';
import { pageBanner } from './banner';
import {
  detailMeta,
  eventType,
  eventYearNote,
  expandableSources,
  linkedProse,
  pageError,
  sourceList,
  studyBookmarkButton,
} from './components';
import { loadEvent, polityName, type SiteLibrary } from './data';
import { eventRow, personRows } from './detail-rows';
import { escapeHtml } from './escape';
import { formatEventRange } from './format';
import { icon } from './icons';

interface EventAnchor {
  id: string;
  label: string;
}

function timelineUrl(event: EventRecord): string {
  const padding = Math.max(5, Math.round(((event.endYear ?? event.year) - event.year) * 0.5));
  const line = event.catalogs?.includes('history') ? 'history' : 'military';
  return `/timeline?line=${line}&event=${encodeURIComponent(event.id)}&from=${event.year - padding}&to=${(event.endYear ?? event.year) + padding}`;
}

function dynastyName(event: EventDetail, library: SiteLibrary, id: string): string | null {
  const embedded = event.dynastyNames?.[id];
  if (embedded) return embedded;
  const fromCatalog = library.catalog?.dynasties?.find((item) => item.id === id);
  if (fromCatalog) return fromCatalog.name;
  for (const line of library.events) {
    const dynasty = line.dynasties.find((item) => item.id === id);
    if (dynasty) return dynasty.name;
  }
  return null;
}

function compareEvents(a: EventRecord, b: EventRecord): number {
  return a.year - b.year || b.importance - a.importance || a.id.localeCompare(b.id);
}

function heading(id: string, label: string, count?: number): string {
  return `<h2 id="${id}"><span>${label}</span>${count === undefined ? '' : `<span class="lt-event-count">${count}</span>`}</h2>`;
}

function anchorLinks(items: EventAnchor[]): string {
  return items
    .map(
      (item, index) =>
        `<a class="lt-event-anchor" href="#${item.id}"${index === 0 ? ' aria-current="location"' : ''}><span>${item.label}</span></a>`,
    )
    .join('');
}

function resolveRelatedEvents(ids: readonly string[] | undefined, records: Map<string, EventRecord>): EventRecord[] {
  if (!ids?.length) return [];
  const seen = new Set<string>();
  const resolved: EventRecord[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const record = records.get(id);
    if (record) resolved.push(record);
  }
  return resolved.sort(compareEvents);
}

function relationGroup(kind: string | undefined, title: string, items: string[], listClass: string): string {
  if (items.length === 0) return '';
  const headingId = kind ? `event-causality-${kind}-title` : '';
  return `<section class="lt-event-relation-group${kind ? ' lt-event-causality-group' : ''}"${kind ? ` data-causality-role="${kind}"` : ''}${headingId ? ` aria-labelledby="${headingId}"` : ''}><h3${headingId ? ` id="${headingId}"` : ''}><span>${title}</span><span class="lt-event-count">${items.length}</span></h3><ol class="${listClass}">${items.join('')}</ol></section>`;
}

function causalitySection(event: EventDetail, records: Map<string, EventRecord>): string {
  const causes = resolveRelatedEvents(event.causes, records);
  const consequences = resolveRelatedEvents(event.consequences, records);
  const total = causes.length + consequences.length;
  if (total === 0) return '';
  const groups = [
    relationGroup(
      'causes',
      '直接前因',
      causes.map((item) => `<li class="lt-event-causality-item">${eventRow(item, { level: 4 })}</li>`),
      'lt-event-causality-list',
    ),
    relationGroup(
      'consequences',
      '后续事件',
      consequences.map((item) => `<li class="lt-event-causality-item">${eventRow(item, { level: 4 })}</li>`),
      'lt-event-causality-list',
    ),
  ].join('');
  return `<section class="lt-section lt-event-causality-module" id="event-causality" aria-labelledby="event-causality-title">${heading('event-causality-title', '前因与后续', total)}<div class="lt-event-causality-grid${causes.length && consequences.length ? ' is-split' : ''}">${groups}</div></section>`;
}

function peopleSection(event: EventDetail, library: SiteLibrary): string {
  if (event.personRecords.length === 0) return '';
  const commanders = new Map((event.commanders ?? []).map((item) => [item.id, item]));
  const rows = personRows(event.personRecords, (person) => {
    const commander = commanders.get(person.id);
    const role = commander
      ? `<span class="lt-person-rows-role">主将${commander.side ? ` · ${escapeHtml(polityName(library, commander.side))}方` : ''}</span>`
      : '';
    return `${role}${escapeHtml(person.title ?? '')}`;
  });
  return `<section class="lt-section" id="event-people" aria-labelledby="event-people-title">${heading('event-people-title', '相关人物', event.personRecords.length)}${rows}</section>`;
}

function collectionsSection(event: EventDetail, library: SiteLibrary): string {
  const embedded = new Map((event.collectionRecords ?? []).map((item) => [item.id, item]));
  const collections = event.collections.flatMap((id) => {
    const collection = embedded.get(id) ?? library.collections.find((item) => item.id === id);
    return collection ? [collection] : [];
  });
  if (collections.length === 0) return '';
  return `<section class="lt-section" id="event-collections" aria-labelledby="event-collections-title">${heading('event-collections-title', '相关群像')}<ul class="lt-event-collection-list">${collections
    .map(
      (collection) =>
        `<li><h3><a href="/collections/${encodeURIComponent(collection.id)}" data-site-link>${escapeHtml(collection.name)}</a></h3><p>${linkedProse(collection, 'summary', collection.summary)}</p></li>`,
    )
    .join('')}</ul></section>`;
}

export function renderEventDetail(event: EventDetail, library: SiteLibrary): string {
  const records = new Map<string, EventRecord>(
    [...library.events.flatMap((line) => line.events), ...(event.relatedEvents ?? [])].map((item) => [item.id, item]),
  );
  const parent = event.parent ? records.get(event.parent) : undefined;
  const children = event.children.flatMap((id) => {
    const child = records.get(id);
    return child ? [child] : [];
  });
  children.sort(compareEvents);
  const components = event.components.slice().sort((a, b) => compareEvents(a.event, b.event));
  const dynasties = (event.dynasties ?? []).flatMap((id) => {
    const name = dynastyName(event, library, id);
    return name ? [{ id, name }] : [];
  });
  const timeline = timelineUrl(event);
  const nature = event.scale ? SCALE_NAMES[event.scale] : event.kind === 'span' ? '跨年事件' : '单年事件';
  // 朝代已列在前面时，同一政权的「政权」一行不再重复。
  const listed = new Set(dynasties.map(({ id }) => id));
  const others = (ids?: string[]) => (ids ?? []).filter((id) => !listed.has(id));
  const sides = others(event.belligerents);
  const polities = others(event.polity);
  const parties = sides.length
    ? `交战方 ${sides.map((id) => escapeHtml(polityName(library, id))).join('、')}`
    : polities.length
      ? `政权 ${polities.map((id) => escapeHtml(polityName(library, id))).join('、')}`
      : '';
  const placeLinks = (event.placeIds ?? [])
    .map((id) => {
      const placeName = event.placeNames?.[id] ?? library.places?.find((item) => item.id === id)?.name ?? id;
      return `<a class="lt-event-place-link" href="/places/${encodeURIComponent(id)}" data-site-link>${escapeHtml(placeName)}</a>`;
    })
    .join('、');
  const place = event.place
    ? `${escapeHtml(event.place)}${event.placeNow ? `<small>${escapeHtml(event.placeNow)}</small>` : ''}${placeLinks ? ` ${placeLinks}` : ''}`
    : placeLinks;
  const accuracy = eventYearNote(event);
  const meta = detailMeta(
    [
      `<span>${formatEventRange(event)}${accuracy.toggle}</span>`,
      eventType(event),
      dynasties.length
        ? dynasties
            .map(
              ({ id, name }) =>
                `<a href="/events?dynasty=${encodeURIComponent(id)}" data-site-link>${escapeHtml(name)}</a>`,
            )
            .join('、')
        : '',
      escapeHtml(nature),
      place ? `地点 ${place}` : '',
      parties,
    ],
    accuracy.notes,
  );

  const chronology = [
    relationGroup(
      undefined,
      '组成事件',
      components.map(
        (part) =>
          `<li>${eventRow(part.event, { note: part.note, sources: expandableSources(part.sources ?? []), level: 4 })}</li>`,
      ),
      'lt-event-chronology',
    ),
    relationGroup(
      undefined,
      '下级军事行动',
      children.map((child) => `<li>${eventRow(child, { level: 4 })}</li>`),
      'lt-event-chronology',
    ),
  ].join('');
  const chronologySection = chronology
    ? `<section class="lt-section" id="event-chronology" aria-labelledby="event-chronology-title">${heading('event-chronology-title', '事件年表')}${chronology}</section>`
    : '';

  const relations = [
    parent
      ? relationGroup(
          undefined,
          '上级军事行动',
          [`<li>${eventRow(parent, { level: 4 })}</li>`],
          'lt-event-relation-list',
        )
      : '',
    event.partOf?.length
      ? relationGroup(
          undefined,
          '所属组合事件',
          event.partOf.flatMap((part) => {
            const combined = records.get(part.id);
            return combined
              ? [
                  `<li>${eventRow(combined, { note: part.note, sources: expandableSources(part.sources ?? []), level: 4 })}</li>`,
                ]
              : [];
          }),
          'lt-event-relation-list',
        )
      : '',
  ].join('');
  const relationsSection = relations
    ? `<section class="lt-section" id="event-relations" aria-labelledby="event-relations-title">${heading('event-relations-title', '相关战争或上级事件')}${relations}</section>`
    : '';
  const causality = causalitySection(event, records);
  const people = peopleSection(event, library);
  const collections = collectionsSection(event, library);

  const anchors: EventAnchor[] = [
    ...(event.desc ? [{ id: 'event-background', label: '背景与经过' }] : []),
    ...(event.result ? [{ id: 'event-result', label: '结果与影响' }] : []),
    ...(people ? [{ id: 'event-people', label: '相关人物' }] : []),
    ...(causality ? [{ id: 'event-causality', label: '前因与后续' }] : []),
    ...(chronologySection ? [{ id: 'event-chronology', label: '事件年表' }] : []),
    ...(relationsSection ? [{ id: 'event-relations', label: '相关战争或上级事件' }] : []),
    ...(collections ? [{ id: 'event-collections', label: '相关群像' }] : []),
    { id: 'event-sources', label: '出处' },
  ];
  const navigation = anchorLinks(anchors);
  const summary = event.desc?.split('\n')[0];

  return `<main class="lt-page lt-event-page lt-detail-page" id="main-content" tabindex="-1">
    ${pageBanner({
      image: event.id === 'anshi-zhiluan' ? 'event-anshi' : 'events',
      title: event.display,
      subtitle: summary,
      subtitleLinks: event.proseLinks?.desc,
      breadcrumb: `<div class="lt-detail-breadcrumb"><a class="lt-detail-return lt-event-return" href="/events" data-return-fallback="${escapeHtml(timeline)}">← 返回</a><nav aria-label="面包屑"><ol><li><a href="/" data-site-link>首页</a></li><li><a href="/events" data-site-link>纪事</a></li><li aria-current="page">${escapeHtml(event.display)}</li></ol></nav></div>`,
      body: meta,
      actions: `<a class="lt-button" href="${escapeHtml(timeline)}">${icon('timeline')}<span>在年表中查看</span></a>${studyBookmarkButton(
        {
          kind: 'event',
          id: event.id,
          title: event.display || event.name,
          href: `/events/${encodeURIComponent(event.id)}`,
          subtitle: [formatEventRange(event), event.place].filter(Boolean).join(' · ') || undefined,
        },
      )}`,
      compact: true,
    })}
    <nav class="lt-anchor-nav" aria-label="本页内容"><strong>本页内容</strong>${navigation}</nav>
    <details class="lt-event-mobile-nav"><summary><span>本页内容</span><strong>${anchors[0]?.label ?? ''}</strong></summary><nav aria-label="本页内容（移动端）">${navigation}</nav></details>
    <div class="lt-event-main">
      ${event.desc ? `<section class="lt-section" id="event-background" aria-labelledby="event-background-title">${heading('event-background-title', '背景与经过')}<p class="lt-prose">${linkedProse(event, 'desc', event.desc)}</p></section>` : ''}
      ${event.result ? `<section class="lt-section" id="event-result" aria-labelledby="event-result-title">${heading('event-result-title', '结果与影响')}<p class="lt-prose">${linkedProse(event, 'result', event.result)}</p></section>` : ''}
      ${people}
      ${causality}
      ${chronologySection}
      ${relationsSection}
      ${collections}
      <section class="lt-section" id="event-sources" aria-labelledby="event-sources-title">${heading('event-sources-title', '出处')}${sourceList(event.sources)}</section>
    </div>
  </main>`;
}

export async function eventPage(id: string, library: SiteLibrary, prefetched?: Promise<EventDetail>): Promise<string> {
  try {
    return renderEventDetail(await (prefetched ?? loadEvent(id)), library);
  } catch (error) {
    return pageError('event', id, error instanceof Error && error.message.includes('404'));
  }
}
