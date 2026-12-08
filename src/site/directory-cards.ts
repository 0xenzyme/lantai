import type { CollectionSummary, EventRecord, SearchRecord } from '../types';
import { COLLECTION_LIST_TYPE_NAMES } from './collection-views';
import {
  linkedProse,
  linkedParagraphs,
  entityLink,
  eventDates,
  eventType,
  lifeDates,
  linkedBiography,
} from './components';
import { categoryName, collectionCategoryName, personName, polityName, type SiteLibrary } from './data';
import { escapeHtml } from './escape';
import { icon } from './icons';

export function collectionCard(collection: CollectionSummary, categoryLabel: string): string {
  const featured = collection.featuredMembers.slice(0, 3);
  const href = `/collections/${encodeURIComponent(collection.id)}`;
  return `<article class="lt-collection-card"><div class="lt-collection-mark" aria-hidden="true">${escapeHtml(categoryLabel.slice(0, 1))}</div><div class="lt-collection-copy"><div class="lt-collection-card-meta"><span class="lt-tag">${escapeHtml(categoryLabel)}</span>${collection.listType ? `<span class="lt-list-type">${escapeHtml(COLLECTION_LIST_TYPE_NAMES[collection.listType])}</span>` : ''}<span class="lt-collection-count">系列人物 ${collection.memberCount} 位</span></div><a class="lt-card-primary" href="${href}"><h3>${escapeHtml(collection.name)}</h3></a><p class="lt-collection-summary">${linkedProse(collection, 'summary', collection.summary)}</p>${featured.length ? `<p class="lt-collection-members">代表人物：${featured.map((person) => entityLink('person', person.id, person.display || person.name)).join(' · ')}</p>` : ''}<footer class="lt-directory-card-footer"><a href="${href}" aria-label="进入${escapeHtml(collection.name)}系列">进入系列 ${icon('arrow-up-right')}</a></footer></div></article>`;
}

export function personDirectoryCard(person: SearchRecord, library: SiteLibrary): string {
  const collections = library.collections.filter((collection) =>
    collection.featuredMembers.some((member) => member.id === person.id),
  );
  const name = person.display || person.name;
  const href = `/people/${encodeURIComponent(person.id)}`;
  return `<article class="lt-person-card"><a class="lt-person-card-monogram lt-card-primary" href="${href}" data-person-image="${escapeHtml(person.id)}" data-person-image-size="400" data-entity-kind="person" data-entity-id="${escapeHtml(person.id)}" aria-label="查看${escapeHtml(name)}详情">${escapeHtml(name.slice(0, 1))}</a><div class="lt-person-card-copy"><h3>${entityLink('person', person.id, name)}</h3><p class="lt-data">${lifeDates({ birth: person.birth, birthAccuracy: person.birthAccuracy ?? 'unknown', death: person.death, deathAccuracy: person.deathAccuracy ?? 'unknown' })}</p>${person.title ? `<p class="lt-person-card-title">${escapeHtml(person.title)}</p>` : ''}${person.bio ? `<p class="lt-card-summary">${linkedBiography(person, [person.bio.split('\n')[0]])[0]}</p>` : ''}<div class="lt-tags">${(person.categories ?? []).map((id) => `<span class="lt-tag">${escapeHtml(categoryName(library, id))}</span>`).join('')}${(person.polity ?? []).map((id) => `<span class="lt-tag">${escapeHtml(polityName(library, id))}</span>`).join('')}</div>${collections.length ? `<p class="lt-card-collections">代表群像：${collections.map((collection) => `<a href="/collections/${encodeURIComponent(collection.id)}">${escapeHtml(collection.name)}</a>`).join('、')}</p>` : ''}<footer class="lt-directory-card-footer"><a href="${href}" data-entity-kind="person" data-entity-id="${escapeHtml(person.id)}" aria-label="查看${escapeHtml(name)}列传">查看列传 ${icon('arrow-up-right')}</a></footer></div></article>`;
}

/** 只在真实断句处截取；可展开的后文仍属于同一段，沿用该段的链接落点。 */
function splitRosterParagraph(text: string): [string, string] {
  if (text.length <= 48) return [text, ''];
  const stops = [...text.matchAll(/[，。！？；][”’」』]?/gu)];
  const firstSentence = stops.find((stop) => /[。！？]/u.test(stop[0]) && stop.index < 48);
  const clauses = stops.filter((stop) => stop.index < 48);
  const lastClause = clauses[clauses.length - 1];
  const stop = firstSentence ?? lastClause;
  if (!stop) return ['', text];
  const end = stop.index + stop[0].length;
  return [text.slice(0, end), text.slice(end)];
}

function rosterRecord(person: SearchRecord, library: SiteLibrary, grid: boolean): string {
  const name = person.display || person.name;
  const dates =
    person.birth === undefined && person.death === undefined
      ? '生卒年不详'
      : lifeDates({
          birth: person.birth,
          birthAccuracy: person.birthAccuracy ?? 'unknown',
          death: person.death,
          deathAccuracy: person.deathAccuracy ?? 'unknown',
        });
  const roles = (person.categories ?? []).map((id) => categoryName(library, id));
  const polities = (person.polity ?? []).map((id) => polityName(library, id));
  const affiliations = [...new Set([person.topicTitle, ...polities].filter(Boolean))];
  const collections = library.collections.filter((collection) =>
    collection.featuredMembers.some((member) => member.id === person.id),
  );
  const paragraph = person.bio?.split('\n', 1)[0] ?? '';
  const [lead, rest] = splitRosterParagraph(paragraph);
  const leadHtml = linkedBiography(person, [lead])[0];
  const fullHtml = rest ? linkedBiography(person, [paragraph])[0] : '';
  const portrait = grid
    ? `<span class="lt-person-card-monogram lt-roster-seal" aria-hidden="true" data-person-image="${escapeHtml(person.id)}" data-person-image-size="400">${escapeHtml(name.slice(0, 1))}</span>`
    : '';
  return `<article class="lt-person-card lt-roster-record">
    <div class="lt-roster-who"><h3><a class="lt-roster-name" href="/people/${encodeURIComponent(person.id)}" data-entity-kind="person" data-entity-id="${escapeHtml(person.id)}">${portrait}${escapeHtml(name)}</a></h3>${person.name && person.name !== name ? `<span class="lt-roster-given">${escapeHtml(person.name)}</span>` : ''}</div>
    <p class="lt-roster-dates">${escapeHtml(dates)}</p>
    <div class="lt-roster-meta">${affiliations.length ? `<span class="lt-roster-period">${escapeHtml(affiliations.join(' · '))}</span>` : ''}${roles.length ? `<span class="lt-roster-roles">${escapeHtml(roles.join('、'))}</span>` : ''}</div>
    <div class="lt-roster-intro">
      ${fullHtml ? `<details class="lt-roster-more" data-disclosure="roster-${escapeHtml(person.id)}"><summary class="lt-roster-title">${escapeHtml(person.title || '生平摘录')}</summary><p>${fullHtml}</p></details>` : person.title ? `<p class="lt-roster-title">${escapeHtml(person.title)}</p>` : ''}
      ${leadHtml ? `<p class="lt-roster-lead${fullHtml && person.title ? ' lt-roster-preview' : ''}">${leadHtml}</p>` : ''}
      ${collections.length ? `<p class="lt-roster-groups"><span>群像</span> ${collections.map((collection) => `<a href="/collections/${encodeURIComponent(collection.id)}" data-site-link>${escapeHtml(collection.name)}</a>`).join('、')}</p>` : ''}
    </div>
  </article>`;
}

export function peopleDirectoryResults(people: SearchRecord[], library: SiteLibrary, view: string): string {
  const grid = view === 'grid';
  return `<section class="lt-person-directory lt-people-roster ${grid ? 'lt-roster-grid' : 'lt-roster-list lt-directory-list'}" aria-label="人物名录">
    ${grid ? '' : '<div class="lt-roster-columns" aria-hidden="true"><span>人物</span><span>生卒年</span><span>时期与身份</span><span>生平简介</span></div>'}
    ${people.map((person) => rosterRecord(person, library, grid)).join('')}
  </section>`;
}

export function eventDirectoryCard(event: EventRecord, library: SiteLibrary, view: string): string {
  const people = [
    ...new Set([...(event.people ?? []), ...(event.commanders ?? []).map((commander) => commander.id)]),
  ].slice(0, 5);
  const place = event.place ? `<div><dt>地点</dt><dd>${escapeHtml(event.place)}</dd></div>` : '';
  const dynasties = (event.dynasties ?? [])
    .map((id) => escapeHtml(library.eras.find((era) => era.id === id)?.name ?? id))
    .join('、');
  const dynasty = dynasties ? `<div><dt>朝代</dt><dd>${dynasties}</dd></div>` : '';
  return `<article class="lt-event-directory-card ${view === 'list' ? 'lt-event-directory-row' : ''}"><div class="lt-event-card-main"><h3>${entityLink('event', event.id, event.display || event.name)}</h3><p class="lt-data">${eventDates(event)}</p>${event.desc ? `<p class="lt-card-summary">${linkedProse(event, 'desc', event.desc.split('\n')[0])}</p>` : ''}</div><dl class="lt-event-card-facts">${place}<div><dt>类型</dt><dd>${eventType(event)}</dd></div>${dynasty}</dl>${people.length ? `<div class="lt-event-card-people">相关人物：${people.map((id) => entityLink('person', id, personName(library, id))).join(' · ')}</div>` : ''}</article>`;
}

/** 简表按年代对读。摘要显示自然断句，展开时仍可循原段的注链接续阅读。 */
export function eventDirectoryList(events: EventRecord[], library: SiteLibrary): string {
  const items = events.map((event) => {
    const name = event.display || event.name;
    const ids = [...new Set([...(event.people ?? []), ...(event.commanders ?? []).map((commander) => commander.id)])];
    const people = ids
      .slice(0, 3)
      .map((id) => entityLink('person', id, personName(library, id)))
      .join('、');
    const paragraph = event.desc?.split('\n', 1)[0] ?? '';
    const [lead, rest] = splitRosterParagraph(paragraph);
    const [leadHtml, restHtml] = linkedParagraphs([lead, rest], event.proseLinks?.desc);
    const note = rest
      ? `<details class="lt-ev-excerpt" data-disclosure="event-excerpt-${escapeHtml(event.id)}"><summary><span class="lt-ev-read-on">续读</span><span class="lt-ev-fold">收起</span><span class="sr-only">${escapeHtml(name)}的摘要</span></summary> ${restHtml}</details>`
      : '';
    return `<article class="lt-event-directory-card lt-ev-record">
      <p class="lt-ev-date">${escapeHtml(eventDates(event))}</p>
      <h3 class="lt-ev-name">${entityLink('event', event.id, name)}</h3>
      <div class="lt-ev-context"><div class="lt-ev-meta">${eventType(event)}${event.place ? `<span>${escapeHtml(event.place)}</span>` : ''}</div>
      <div class="lt-ev-intro">${leadHtml}${note}</div></div>
      ${people ? `<p class="lt-ev-people"><span class="lt-ev-people-label">相关人物 </span>${people}${ids.length > 3 ? `<span> 等 ${ids.length} 人</span>` : ''}</p>` : ''}
    </article>`;
  });
  return `<section class="lt-ev-ledger" aria-label="纪事名录"><div class="lt-ev-columns" aria-hidden="true"><span>年代</span><span>纪事</span><span>类型与地点</span><span>纪事摘要</span><span>相关人物</span></div>${items.join('')}</section>`;
}

export function collectionSummaryCard(id: string, library: SiteLibrary): string {
  const collection = library.collections.find((item) => item.id === id);
  return collection ? collectionCard(collection, collectionCategoryName(library, collection.category)) : '';
}
