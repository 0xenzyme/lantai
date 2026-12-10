import { datedPersonExperiences } from '../activity-dates';
import { pageBanner } from './banner';
import { WORK_KIND_NAMES } from './collection';
import { escapeHtml } from './escape';
import {
  linkedProse,
  accuracyNote,
  entityLink,
  linkedBiography,
  eventDates,
  expandableSources,
  lifeDates,
  pageError,
  sourceList,
  studyBookmarkButton,
} from './components';
import { categoryName, eventRecords, loadPerson, polityName, type SiteLibrary } from './data';
import { directoryFallback } from './context';
import { formatEventRange, formatYear } from './format';
import { icon, type IconId } from './icons';
import { RELATION_TYPE_NAMES, renderPersonLocalGraph } from './person-relation-graph';
import type { EventRecord, PersonDetail, PersonExperience } from '../types';

function timelineUrl(person: PersonDetail): string | null {
  const years = [
    person.birth,
    person.death,
    ...datedPersonExperiences(person)
      .filter((item) => item.personalActivity)
      .map((item) => item.year),
  ].filter((year): year is number => year !== undefined);
  if (!years.length) return null;
  const start = Math.min(...years),
    end = Math.max(...years);
  const padding = Math.max(8, Math.round((end - start) * 0.15));
  const topic = person.topics[0]?.id;
  if (!topic) return null;
  return `/timeline?topic=${encodeURIComponent(topic)}&person=${encodeURIComponent(person.id)}&from=${start - padding}&to=${end + padding}`;
}

function personEvents(person: PersonDetail, library: SiteLibrary): EventRecord[] {
  const records = new Map(eventRecords(library).map((event) => [event.id, event]));
  return person.events.flatMap((ref) => {
    const event = records.get(ref.id);
    return event ? [event] : [];
  });
}

function panel(id: string, title: string, iconId: IconId, body: string): string {
  return `<section class="lt-section lt-person-panel" aria-labelledby="${id}"><h2 id="${id}">${icon(iconId)}<span>${escapeHtml(title)}</span></h2>${body}</section>`;
}

function placeName(library: SiteLibrary, id: string): string {
  return library.places?.find((item) => item.id === id)?.name ?? id;
}

function placeLink(id: string, library: SiteLibrary): string {
  return `<a class="lt-person-place-link lt-event-place-link" href="/places/${encodeURIComponent(id)}" data-site-link>${escapeHtml(placeName(library, id))}</a>`;
}

function identityFacts(person: PersonDetail, library: SiteLibrary): string {
  const facts: Array<{ label: string; valueHtml: string }> = [];
  if (person.display !== person.name) facts.push({ label: '姓名', valueHtml: escapeHtml(person.name) });
  const polities = (person.polity ?? []).map((id) => polityName(library, id));
  const categories = (person.categories ?? []).map((id) => categoryName(library, id));
  if (polities.length) facts.push({ label: '朝代', valueHtml: escapeHtml(polities.join('、')) });
  if (categories.length) facts.push({ label: '领域', valueHtml: escapeHtml(categories.join('、')) });
  const birthPlaceId = person.birthPlaceId?.trim();
  if (birthPlaceId) {
    facts.push({
      label: '籍贯出身',
      valueHtml: `<span class="lt-person-place-links lt-event-place-links">${placeLink(birthPlaceId, library)}</span>`,
    });
  }
  const activePlaces = [...new Set((person.activePlaces ?? []).map((id) => id.trim()).filter(Boolean))];
  if (activePlaces.length) {
    facts.push({
      label: '主要活动地',
      valueHtml: `<span class="lt-person-place-links lt-event-place-links">${activePlaces
        .map((id) => placeLink(id, library))
        .join('')}</span>`,
    });
  }
  if (!facts.length) return '';
  return `<dl class="lt-person-facts">${facts
    .map(({ label, valueHtml }) => `<div><dt>${escapeHtml(label)}</dt><dd>${valueHtml}</dd></div>`)
    .join('')}</dl>`;
}

function relationList(person: PersonDetail, library: SiteLibrary): string {
  return person.relations
    .map((relation) => {
      const otherId = relation.source === person.id ? relation.target : relation.source;
      const other = library.people.find((item) => item.id === otherId && item.kind !== 'event');
      const otherName = other?.display || other?.name || otherId;
      const direction = relation.directed
        ? relation.source === person.id
          ? `→ ${otherName}`
          : `← ${otherName}`
        : `与 ${otherName}`;
      const topics = relation.topicIds.map(
        (id) => library.catalog?.topics.find((topic) => topic.id === id)?.title ?? id,
      );
      return `<li data-relation-person="${escapeHtml(otherId)}" data-relation-type="${escapeHtml(relation.type)}" data-person-name="${escapeHtml(other?.name || otherId)}" data-person-display="${escapeHtml(otherName)}" data-person-aliases="${escapeHtml(JSON.stringify(other?.aliases ?? []))}"><div class="lt-person-relation-heading"><span class="lt-person-relation-monogram" ${other?.id ? `data-person-image="${escapeHtml(other.id)}" data-person-image-size="400"` : ''} aria-hidden="true">${escapeHtml(otherName.slice(0, 1))}</span><div class="lt-person-relation-copy">${other ? entityLink('person', other.id, otherName, 'lt-person-relation-name') : `<span class="lt-person-relation-name">${escapeHtml(otherName)}</span>`}<span class="lt-relation-type">${escapeHtml(RELATION_TYPE_NAMES[relation.type] ?? relation.type)}<span class="lt-relation-direction"> · ${escapeHtml(direction)}</span></span></div></div>${relation.since !== undefined ? `<span class="lt-data lt-person-relation-since">${formatYear(relation.since)}</span>` : ''}${relation.notes
        .filter((note) => note.trim())
        .map((note) => `<p class="lt-person-relation-note">${escapeHtml(note)}</p>`)
        .join('')}${topics.length ? `<small>来源专题：${escapeHtml(topics.join('、'))}</small>` : ''}</li>`;
    })
    .join('');
}

/** bio 只写正文段落，按空行分段；这里不渲染 Markdown，保留正文的分段。 */
export function bioParagraphs(bio: string | undefined): string[] {
  return (bio ?? '')
    .split(/\n\s*\n/)
    .map((text) => text.trim())
    .filter(Boolean);
}

function bioHtml(person: PersonDetail): string {
  const paragraphs = linkedBiography(person, bioParagraphs(person.bio));

  return `<div class="lt-person-bio">${paragraphs.map((text) => `<p class="lt-prose">${text}</p>`).join('')}</div>`;
}

function experienceItem(item: PersonExperience): string {
  const dated = item.year !== undefined && item.yearAccuracy !== 'unknown';
  const date = dated ? formatEventRange(item) : '年份待考';
  const yearLink =
    item.personalActivity && dated ? `<a href="/year/${item.year}#year-activities" data-site-link>${date}</a>` : date;
  return `<li id="experience-${escapeHtml(item.id)}"><div class="lt-experience-year">${yearLink}</div><div class="lt-person-experience-copy"><h3>${escapeHtml(item.label)}</h3>${item.place ? `<p class="lt-data lt-person-experience-place">${escapeHtml(item.place)}</p>` : ''}<p class="lt-person-experience-note">${linkedProse(item, 'note', item.note)}</p>${accuracyNote(item.yearAccuracy, item.yearNote)}${accuracyNote(item.endYearAccuracy, item.endYearNote, '结束')}${item.event ? entityLink('event', item.event, '相关公共事件', 'lt-person-event-link') : ''}${expandableSources(item.sources)}</div></li>`;
}

export function renderPersonDetail(person: PersonDetail, library: SiteLibrary): string {
  const timeline = timelineUrl(person);
  const works = person.works ?? [];
  const experiences = datedPersonExperiences(person);
  const datedExperiences = experiences
    .filter((item) => item.year !== undefined && item.yearAccuracy !== 'unknown')
    .sort((a, b) => (a.year ?? 0) - (b.year ?? 0));
  const undatedExperiences = experiences.filter((item) => item.year === undefined || item.yearAccuracy === 'unknown');
  const events = personEvents(person, library);
  const collectionIndex = new Map(library.collections.map((item) => [item.id, item]));
  const familyLinks = new Map(person.familyLinks?.map((link) => [link.collectionId, link]));
  const familyItems = [...familyLinks.values()]
    .sort((a, b) => Number(a.kind === 'related') - Number(b.kind === 'related'))
    .map((link) => {
      const collection = collectionIndex.get(link.collectionId);
      if (!collection) return '';
      const role = link.kind === 'member' ? '本族成员' : link.role;
      return `<li><a href="/collections/${encodeURIComponent(collection.id)}" data-site-link><span>${escapeHtml(collection.name)} ${icon('arrow-up-right')}</span><small>${escapeHtml(role)}</small></a></li>`;
    })
    .join('');
  const collections = person.collections
    .filter((id) => !familyLinks.has(id))
    .flatMap((id) => {
      const collection = collectionIndex.get(id);
      return collection ? [collection] : [];
    });
  const topicIds = new Set((library.catalog?.topics ?? []).map((topic) => topic.id));
  const tags = [
    // 身份与归属 chips 直接链到对应筛选视图，识别优于回忆。
    ...(person.categories ?? []).map(
      (id) =>
        `<a class="lt-tag" href="/people?category=${encodeURIComponent(id)}" data-site-link>${escapeHtml(categoryName(library, id))}</a>`,
    ),
    ...(person.polity ?? []).map((id) =>
      topicIds.has(id)
        ? `<a class="lt-tag lt-person-era-tag" href="/people?dynasty=${encodeURIComponent(id)}" data-site-link>${escapeHtml(polityName(library, id))}</a>`
        : `<span class="lt-tag lt-person-era-tag">${escapeHtml(polityName(library, id))}</span>`,
    ),
  ];
  const relationJump = person.relations.length
    ? `<a class="lt-person-relation-jump" href="#person-relations">查看人物关系 ${icon('arrow-right')}</a>`
    : '';
  const breadcrumb = `<div class="lt-page-banner-breadcrumb lt-return-row lt-person-breadcrumb"><button class="lt-return" type="button" data-return-fallback="${escapeHtml(timeline ?? directoryFallback('person'))}">← 返回</button><span class="lt-person-breadcrumb-separator" aria-hidden="true">/</span><nav aria-label="面包屑"><ol><li><a href="/people" data-site-link>列传</a></li><li aria-current="page">${escapeHtml(person.display)}</li></ol></nav></div>`;
  const bookmarkBtn = studyBookmarkButton({
    kind: 'person',
    id: person.id,
    title: person.display || person.name,
    href: `/people/${encodeURIComponent(person.id)}`,
    subtitle: [lifeDates(person), person.title].filter(Boolean).join(' · ') || undefined,
  });
  const facts = identityFacts(person, library);
  const identity = `<aside class="lt-person-identity" aria-label="人物身份">
    <div class="lt-person-monogram" data-person-image="${escapeHtml(person.id)}" data-person-image-size="800" aria-hidden="true">${escapeHtml(person.display.slice(0, 1))}</div>
    <div class="lt-identity-copy"><p class="lt-life-dates">${lifeDates(person)}</p>${accuracyNote(person.birthAccuracy, person.birthNote, '生')}${accuracyNote(person.deathAccuracy, person.deathNote, '卒')}${tags.length || relationJump ? `<div class="lt-tags">${tags.join('')}${relationJump}</div>` : ''}</div>
    ${familyItems ? `<ul class="lt-person-family-links" aria-label="世家大族" data-reading-links>${familyItems}</ul>` : ''}
    <div class="lt-identity-actions">${timeline ? `<a class="lt-button lt-person-timeline-button" href="${escapeHtml(timeline)}">${icon('timeline')}<span>在年表中查看</span>${icon('arrow-right')}</a>` : ''}<a class="lt-button lt-button-secondary lt-person-compare-button" href="/compare?people=${encodeURIComponent(person.id)}" data-site-link><span>以此人开始对比</span>${icon('arrow-right')}</a>${bookmarkBtn}</div>
    ${facts ? `<details class="lt-person-facts-disclosure" data-disclosure="facts" open><summary>人物小档</summary>${facts}</details>` : ''}
  </aside>`;
  const biography = person.bio?.trim() ? panel('person-bio', '生平简介', 'book', bioHtml(person)) : '';
  const experiencePanel = experiences.length
    ? panel(
        'person-experiences',
        '个人经历',
        'calendar',
        `${datedExperiences.length ? `<ol class="lt-experience-list lt-person-experience-list">${datedExperiences.map(experienceItem).join('')}</ol>` : ''}${undatedExperiences.length ? `<h3 class="lt-person-undated-title">年份待考</h3><ol class="lt-experience-list lt-person-experience-list">${undatedExperiences.map(experienceItem).join('')}</ol>` : ''}`,
      )
    : '';
  const workPanel = works.length
    ? panel(
        'person-works',
        '代表作品',
        'book',
        `<div class="lt-work-list lt-person-work-list">${works
          .map(
            (work) =>
              `<article><div class="lt-person-work-heading"><h3><span class="lt-person-work-chip">《${escapeHtml(work.title)}》</span></h3>${work.kind ? `<span class="lt-tag">${escapeHtml(WORK_KIND_NAMES[work.kind] ?? work.kind)}</span>` : ''}${work.year !== undefined ? `<span class="lt-data">${formatYear(work.year, work.yearAccuracy)}</span>` : ''}</div>${work.note ? `<p>${linkedProse(work, 'note', work.note)}</p>` : ''}${accuracyNote(work.yearAccuracy, work.yearNote)}${expandableSources(work.sources)}</article>`,
          )
          .join('')}</div>`,
      )
    : '';
  const relationFinder = `<div class="lt-relation-finder" data-relation-finder>
    <div class="lt-relation-finder-field">
      ${icon('search')}
      <input type="search" role="combobox" aria-label="查找关系人物" placeholder="查找姓名或别名" autocomplete="off" aria-autocomplete="list" aria-expanded="false" aria-controls="relation-options" enterkeyhint="search">
      <button type="button" data-relation-clear aria-label="清空查找" hidden>清空</button>
      <div class="lt-relation-options" id="relation-options" role="listbox" aria-label="匹配的关系人物" hidden></div>
    </div>
    <div class="lt-relation-feedback">
      <span class="lt-relation-status" data-relation-status role="status" aria-atomic="true"></span>
      <button type="button" data-relation-switch hidden></button>
    </div>
  </div>`;
  const relationPanel = person.relations.length
    ? `<section class="lt-section lt-person-panel lt-person-relations-panel" aria-labelledby="person-relations"><div class="lt-section-heading"><h2 id="person-relations">${icon('people')}<span>重要关系</span></h2><div class="lt-segmented" aria-label="关系呈现方式"><button type="button" data-person-relation-mode="graph" aria-pressed="true">关系图</button><button type="button" data-person-relation-mode="list" aria-pressed="false">列表</button></div></div>${relationFinder}<div class="lt-person-relation-graph-container">${renderPersonLocalGraph(person, library)}</div><div class="lt-person-relation-list-container" hidden><ul class="lt-relation-list lt-person-relation-list">${relationList(person, library)}</ul></div></section>`
    : '';
  const collectionPanel = collections.length
    ? panel(
        'person-collections',
        '所属群像',
        'collections',
        `<ul class="lt-linked-list lt-person-collection-list">${collections
          .map(
            (collection) =>
              `<li><a href="/collections/${encodeURIComponent(collection.id)}" data-site-link>${escapeHtml(collection.name)}${icon('arrow-up-right')}</a><p>${linkedProse(collection, 'summary', collection.summary)}</p></li>`,
          )
          .join('')}</ul>`,
      )
    : '';
  const eventPanel = panel(
    'person-events',
    '时代事件',
    'events',
    events.length
      ? `<ul class="lt-linked-list lt-person-event-list">${events
          .map(
            (event) =>
              `<li>${entityLink('event', event.id, event.display || event.name)}<span class="lt-data">${eventDates(event)}</span>${event.desc ? `<p>${linkedProse(event, 'desc', event.desc)}</p>` : ''}</li>`,
          )
          .join('')}</ul>`
      : '<p class="lt-empty">尚无直接关联事件。</p>',
  );
  const sourcesPanel = person.sources.length
    ? panel('person-sources', '人物出处', 'book', sourceList(person.sources))
    : '';

  return `<main class="lt-page lt-person-page" id="main-content" tabindex="-1">${pageBanner({
    image: 'people',
    title: person.display,
    subtitle: person.title,
    breadcrumb,
    tone: 'paper',
  })}<div class="lt-detail-grid lt-person-layout">${identity}<div class="lt-detail-main">${biography}${experiencePanel}${workPanel}${eventPanel}</div><aside class="lt-detail-aside" aria-label="人物关联">${relationPanel}${collectionPanel}${sourcesPanel}</aside></div></main>`;
}

export async function personPage(id: string, library: SiteLibrary): Promise<string> {
  try {
    const person = await loadPerson(id);
    return renderPersonDetail(person, library);
  } catch (error) {
    const notFound = error instanceof Error && error.message.includes('404');
    return pageError('person', id, notFound);
  }
}
