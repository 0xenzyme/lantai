import { datedPersonExperiences } from '../activity-dates';
import { pageBanner } from './banner';
import { WORK_KIND_NAMES } from './collection';
import { escapeHtml } from './escape';
import {
  accuracyNote,
  credibilityBadge,
  detailMeta,
  entityLink,
  expandableSources,
  lifeDates,
  linkedBiography,
  linkedProse,
  metaYearNote,
  pageError,
  sourceList,
  studyBookmarkButton,
} from './components';
import { categoryName, eventRecords, loadPerson, polityName, type SiteLibrary } from './data';
import { directoryFallback } from './context';
import { eventRow } from './detail-rows';
import { formatEventRange, formatYear } from './format';
import { icon } from './icons';
import { localGraphSize, RELATION_TYPE_NAMES, renderPersonLocalGraph, SPARSE_RELATIONS } from './person-relation-graph';
import type { EventRecord, PersonDetail, PersonExperience, PersonWork } from '../types';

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

function personEvents(person: PersonDetail, records: Map<string, EventRecord>): EventRecord[] {
  return person.events.flatMap((ref) => {
    const event = records.get(ref.id);
    return event ? [event] : [];
  });
}

/** 分区只有标题和正文，靠一条细线分隔；没有内容的分区由调用方不渲染。 */
function section(id: string, title: string, body: string): string {
  return `<section class="lt-section lt-person-panel" aria-labelledby="${id}"><h2 id="${id}">${escapeHtml(title)}</h2>${body}</section>`;
}

function placeName(person: PersonDetail, library: SiteLibrary, id: string): string {
  return person.placeNames?.[id] ?? library.places?.find((item) => item.id === id)?.name ?? id;
}

function placeLink(id: string, person: PersonDetail, library: SiteLibrary): string {
  return `<a class="lt-person-place-link" href="/places/${encodeURIComponent(id)}" data-site-link>${escapeHtml(placeName(person, library, id))}</a>`;
}

/** 小档只收标签里没有的信息：朝代与领域已经是信息行里的标签链接，不再重复一遍。 */
function identityFacts(person: PersonDetail, library: SiteLibrary): string[] {
  const facts: string[] = [];
  if (person.display !== person.name) facts.push(`姓名 ${escapeHtml(person.name)}`);
  const birthPlaceId = person.birthPlaceId?.trim();
  if (birthPlaceId) facts.push(`籍贯出身 ${placeLink(birthPlaceId, person, library)}`);
  const activePlaces = [...new Set((person.activePlaces ?? []).map((id) => id.trim()).filter(Boolean))];
  if (activePlaces.length) {
    facts.push(`主要活动地 ${activePlaces.map((id) => placeLink(id, person, library)).join('、')}`);
  }
  return facts;
}

/** 关系列表一人一行：左栏姓名与关系，右栏年份与注记。 */
function relationList(person: PersonDetail, library: SiteLibrary): string {
  const embeddedPeers = new Map((person.relationPeople ?? []).map((peer) => [peer.id, peer]));
  return person.relations
    .map((relation) => {
      const otherId = relation.source === person.id ? relation.target : relation.source;
      const other =
        embeddedPeers.get(otherId) ?? library.people.find((item) => item.id === otherId && item.kind !== 'event');
      const otherName = other?.display || other?.name || otherId;
      const direction = relation.directed
        ? relation.source === person.id
          ? `→ ${otherName}`
          : `← ${otherName}`
        : `与 ${otherName}`;
      const since =
        relation.since !== undefined
          ? `<span class="lt-data lt-person-relation-since">${formatYear(relation.since)}</span>`
          : '';
      return `<li data-relation-person="${escapeHtml(otherId)}" data-relation-type="${escapeHtml(relation.type)}" data-person-name="${escapeHtml(other?.name || otherId)}" data-person-display="${escapeHtml(otherName)}" data-person-aliases="${escapeHtml(JSON.stringify(other?.aliases ?? []))}"><div class="lt-person-relation-heading"><div class="lt-person-relation-copy">${other ? entityLink('person', other.id, otherName, 'lt-person-relation-name') : `<span class="lt-person-relation-name">${escapeHtml(otherName)}</span>`}<span class="lt-relation-type">${escapeHtml(RELATION_TYPE_NAMES[relation.type] ?? relation.type)}<span class="lt-relation-direction"> · ${escapeHtml(direction)}</span></span></div></div><p class="lt-person-relation-note">${since}${relation.notes
        .filter((note) => note.trim())
        .map((note) => escapeHtml(note))
        .join('')}</p></li>`;
    })
    .join('');
}

/** 关系出自本传人物所属专题以外的专题时，在列表后面点明；与自己专题相同的不必逐条重复。 */
function relationTopicNote(person: PersonDetail, library: SiteLibrary): string {
  const own = new Set(person.topics.map((topic) => topic.id));
  const topics = [
    ...new Set(
      person.relations.flatMap((relation) =>
        relation.topicIds
          .filter((id) => !own.has(id))
          .map((id) => library.catalog?.topics.find((topic) => topic.id === id)?.title ?? id),
      ),
    ),
  ];
  return topics.length ? `<p class="lt-section-note">注记出处专题：${topics.map(escapeHtml).join('、')}</p>` : '';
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

/** 年份与精度并作一格：有注记时整格是展开项，展开后注记通栏；禁止在 summary 内嵌套链接。 */
function experienceWhen(item: PersonExperience, date: string, yearHref?: string): string {
  const accuracy = item.yearAccuracy && item.yearAccuracy !== 'unknown' ? item.yearAccuracy : undefined;
  const mark = accuracy ? credibilityBadge(accuracy) : '';
  if (item.yearNote) {
    const yearJump = yearHref ? ` <a href="${yearHref}" data-site-link>查看当年</a>` : '';
    return `<details class="lt-year-note lt-experience-year"><summary>${date}${mark}</summary><p>${escapeHtml(item.yearNote)}${yearJump}</p></details>`;
  }
  const yearLabel = yearHref ? `<a href="${yearHref}" data-site-link>${date}</a>` : date;
  return `<div class="lt-experience-year">${yearLabel}${mark}</div>`;
}

/** 经历一人一事一行：年份与精度、标题与地点、事由与出处各占一栏；标题就是事件名时，标题直接链到事件。 */
function experienceItem(item: PersonExperience, dated: boolean, eventName?: string): string {
  const date = dated ? formatEventRange(item) : '';
  const yearHref = item.personalActivity && dated ? `/year/${item.year}#year-activities` : undefined;
  const event = eventName
    ? entityLink(
        'event',
        item.event!,
        eventName === item.label ? item.label : `相关事件：${eventName}`,
        'lt-person-event-link',
      )
    : '';
  const title = eventName === item.label ? event : escapeHtml(item.label);
  // 年份待考的条目没有年份栏；说明为何不可考的注记跟着事由走，不再是一个空标题的展开项。
  const undatedNote =
    !dated && item.yearNote
      ? `<details class="lt-year-note"><summary>年份说明</summary><p>${escapeHtml(item.yearNote)}</p></details>`
      : '';
  return `<li id="experience-${escapeHtml(item.id)}">${dated ? experienceWhen(item, date, yearHref) : ''}<div class="lt-person-experience-heading"><h3>${title}</h3>${item.place ? `<p class="lt-data lt-person-experience-place">${escapeHtml(item.place)}</p>` : ''}${title === event ? '' : event}</div><div class="lt-person-experience-copy"><p class="lt-person-experience-note">${linkedProse(item, 'note', item.note)}</p>${undatedNote}${accuracyNote(item.endYearAccuracy, item.endYearNote, '结束')}${expandableSources(item.sources)}</div></li>`;
}

/** 作品一件一行：书名与体裁、年份与精度、说明与出处；没有年份时说明紧接书名。 */
function workItem(work: PersonWork): string {
  const accuracy = work.yearAccuracy && work.yearAccuracy !== 'unknown' ? work.yearAccuracy : undefined;
  const mark = accuracy ? credibilityBadge(accuracy) : '';
  const year =
    work.year !== undefined
      ? `<span class="lt-data">${escapeHtml(formatYear(work.year, work.yearAccuracy))}</span>`
      : '';
  const meta =
    work.year === undefined
      ? ''
      : work.yearNote
        ? `<details class="lt-year-note lt-person-work-meta"><summary>${year}${mark}</summary><p>${escapeHtml(work.yearNote)}</p></details>`
        : `<div class="lt-person-work-meta">${year}${mark}</div>`;
  return `<article${work.year === undefined ? ' class="lt-person-work-no-year"' : ''}><div class="lt-person-work-heading"><h3>《${escapeHtml(work.title)}》</h3>${work.kind ? `<span class="lt-person-work-kind">${escapeHtml(WORK_KIND_NAMES[work.kind] ?? work.kind)}</span>` : ''}</div>${meta}<div class="lt-person-work-body">${work.note ? `<p>${linkedProse(work, 'note', work.note)}</p>` : ''}${expandableSources(work.sources)}</div></article>`;
}

/** 本页内容：主栏各分区一行文字页签，跟随滚动标出当前分区；右栏的世家、群像、出处与生平同排，不进页签。 */
function anchorNavigation(sections: Array<[id: string, label: string]>): string {
  if (sections.length < 2) return '';
  const links = sections
    .map(
      ([id, label], index) =>
        `<a class="lt-event-anchor" href="#${id}"${index === 0 ? ' aria-current="location"' : ''}><span>${label}</span></a>`,
    )
    .join('');
  return `<nav class="lt-anchor-nav" aria-label="本页内容"><strong>本页内容</strong>${links}</nav><details class="lt-event-mobile-nav"><summary><span>本页内容</span><strong>${sections[0][1]}</strong></summary><nav aria-label="本页内容（移动端）">${links}</nav></details>`;
}

export function renderPersonDetail(person: PersonDetail, library: SiteLibrary): string {
  const timeline = timelineUrl(person);
  const works = person.works ?? [];
  const experiences = datedPersonExperiences(person);
  const datedExperiences = experiences
    .filter((item) => item.year !== undefined && item.yearAccuracy !== 'unknown')
    .sort((a, b) => (a.year ?? 0) - (b.year ?? 0));
  const undatedExperiences = experiences.filter((item) => item.year === undefined || item.yearAccuracy === 'unknown');
  const eventName = (item: PersonExperience) =>
    item.event ? eventRecordsById.get(item.event)?.display || eventRecordsById.get(item.event)?.name : undefined;
  const eventRecordsById = new Map<string, EventRecord>(
    [...eventRecords(library), ...(person.eventRecords ?? [])].map((event) => [event.id, event]),
  );
  const events = personEvents(person, eventRecordsById);
  const collectionIndex = new Map<
    string,
    { id: string; name: string; summary: string; proseLinks?: PersonDetail['proseLinks'] }
  >([...library.collections, ...(person.collectionRecords ?? [])].map((item) => [item.id, item]));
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
    // 身份与归属直接链到对应筛选视图，识别优于回忆。
    ...(person.categories ?? []).map(
      (id) =>
        `<a href="/people?category=${encodeURIComponent(id)}" data-site-link>${escapeHtml(categoryName(library, id))}</a>`,
    ),
    ...(person.polity ?? []).map((id) =>
      topicIds.has(id)
        ? `<a href="/people?dynasty=${encodeURIComponent(id)}" data-site-link>${escapeHtml(polityName(library, id))}</a>`
        : `<span>${escapeHtml(polityName(library, id))}</span>`,
    ),
  ];
  const breadcrumb = `<div class="lt-detail-breadcrumb"><a class="lt-detail-return" href="/people" data-return-fallback="${escapeHtml(timeline ?? directoryFallback('person'))}">← 返回</a><nav aria-label="面包屑"><ol><li><a href="/" data-site-link>首页</a></li><li><a href="/people" data-site-link>列传</a></li><li aria-current="page">${escapeHtml(person.display)}</li></ol></nav></div>`;
  const bookmarkBtn = studyBookmarkButton({
    kind: 'person',
    id: person.id,
    title: person.display || person.name,
    href: `/people/${encodeURIComponent(person.id)}`,
    subtitle: [lifeDates(person), person.title].filter(Boolean).join(' · ') || undefined,
  });
  const lifeEnds = [
    { label: '生年', accuracy: person.birthAccuracy, note: person.birthNote },
    { label: '卒年', accuracy: person.deathAccuracy, note: person.deathNote },
  ];
  const lifeNote = metaYearNote(lifeEnds, 'lt-person-life-note');
  // 页头只留一行：生卒与精度、朝代与类别、籍贯与活动地并作一行文字；小像有画像才出现。
  const meta = `<div class="lt-person-meta"><span class="lt-person-monogram" data-person-image="${escapeHtml(person.id)}" data-person-image-size="400" aria-hidden="true"></span>${detailMeta(
    [`<span>${escapeHtml(lifeDates(person))}${lifeNote.toggle}</span>`, ...tags, ...identityFacts(person, library)],
    lifeNote.notes,
  )}</div>`;
  const actions = `${timeline ? `<a class="lt-button lt-person-timeline-button" href="${escapeHtml(timeline)}">${icon('timeline')}<span>在年表中查看</span></a>` : ''}<a class="lt-button lt-button-secondary lt-person-compare-button" href="/compare?people=${encodeURIComponent(person.id)}" data-site-link><span>以此人开始对比</span>${icon('arrow-right')}</a>${bookmarkBtn}`;

  const biography = person.bio?.trim()
    ? `<section class="lt-section lt-person-panel lt-person-bio-panel" aria-labelledby="person-bio"><h2 id="person-bio" class="sr-only">生平简介</h2>${bioHtml(person)}</section>`
    : '';
  const experiencePanel = experiences.length
    ? section(
        'person-experiences',
        '个人经历',
        `${datedExperiences.length ? `<ol class="lt-experience-list lt-person-experience-list">${datedExperiences.map((item) => experienceItem(item, true, eventName(item))).join('')}</ol>` : ''}${undatedExperiences.length ? `<h3 class="lt-person-undated-title">年份待考</h3><ol class="lt-experience-list lt-person-experience-list${datedExperiences.length ? '' : ' lt-person-experience-list-undated'}">${undatedExperiences.map((item) => experienceItem(item, false, eventName(item))).join('')}</ol>` : ''}`,
      )
    : '';
  const workPanel = works.length
    ? section(
        'person-works',
        '代表作品',
        `<div class="lt-work-list lt-person-work-list">${works.map(workItem).join('')}</div>`,
      )
    : '';
  // 时代事件在列传里只带首句，全文在事件页；行式与纪事目录、事件页同一种。
  const eventPanel = events.length
    ? section(
        'person-events',
        '时代事件',
        `<ol class="lt-event-rows lt-person-event-list">${events.map((event) => `<li>${eventRow(event, { excerpt: true })}</li>`).join('')}</ol>`,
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
  // 几条关系直接用列表读；关系多才先看图，并给分类筛选。图与列表是同一份关系的两种读法。
  const listFirst = person.relations.length <= SPARSE_RELATIONS;
  const relationSize = localGraphSize(person);
  const relationListHeader = `<div class="lt-local-graph-header lt-list-graph-header"><div class="lt-graph-header-top"><span class="lt-graph-stat"><strong>${relationSize.people}</strong> 位关联人物 · <strong>${relationSize.relations}</strong> 条关系</span></div></div>`;
  const relationPanel = person.relations.length
    ? `<section class="lt-section lt-person-panel lt-person-relations-panel" aria-labelledby="person-relations"${listFirst ? ' data-relation-sparse' : ''}>
        <div class="lt-section-heading"><h2 id="person-relations"><span>重要关系</span></h2><div class="lt-segmented" aria-label="关系呈现方式"><button type="button" data-person-relation-mode="graph" aria-pressed="${!listFirst}">关系图</button><button type="button" data-person-relation-mode="list" aria-pressed="${listFirst}">列表</button></div></div>
        ${relationFinder}
        <div class="lt-person-relation-graph-container"${listFirst ? ' hidden' : ''}>${renderPersonLocalGraph(person, library)}</div>
        <div class="lt-person-relation-list-container"${listFirst ? '' : ' hidden'}>${relationListHeader}<ul class="lt-relation-list lt-person-relation-list">${relationList(person, library)}</ul>${relationTopicNote(person, library)}</div>
      </section>`
    : '';
  const familyPanel = familyItems
    ? section(
        'person-family',
        '世家大族',
        `<ul class="lt-person-family-links" aria-label="世家大族" data-reading-links>${familyItems}</ul>`,
      )
    : '';
  const collectionPanel = collections.length
    ? section(
        'person-collections',
        '所属群像',
        `<ul class="lt-linked-list lt-person-collection-list">${collections
          .map(
            (collection) =>
              `<li><a href="/collections/${encodeURIComponent(collection.id)}" data-site-link>${escapeHtml(collection.name)}${icon('arrow-up-right')}</a><p>${linkedProse(collection, 'summary', collection.summary)}</p></li>`,
          )
          .join('')}</ul>`,
      )
    : '';
  const sourcesPanel = person.sources.length ? section('person-sources', '人物出处', sourceList(person.sources)) : '';
  const aside = [familyPanel, collectionPanel, sourcesPanel].filter(Boolean).join('');
  const navigation = anchorNavigation([
    ...(biography ? [['person-bio', '生平简介'] as [string, string]] : []),
    ...(relationPanel ? [['person-relations', '重要关系'] as [string, string]] : []),
    ...(experiencePanel ? [['person-experiences', '个人经历'] as [string, string]] : []),
    ...(workPanel ? [['person-works', '代表作品'] as [string, string]] : []),
    ...(eventPanel ? [['person-events', '时代事件'] as [string, string]] : []),
  ]);

  return `<main class="lt-page lt-person-page" id="main-content" tabindex="-1">${pageBanner({
    image: 'people',
    title: person.display,
    subtitle: person.title,
    breadcrumb,
    tone: 'paper',
    body: meta,
    actions,
    compact: true,
  })}${navigation}<div class="lt-detail-grid lt-person-layout${biography ? '' : ' lt-person-layout-flat'}">${biography}${relationPanel}${experiencePanel}${workPanel}${eventPanel}${aside ? `<aside class="lt-detail-aside lt-person-aside" aria-label="人物关联">${aside}</aside>` : ''}</div></main>`;
}

export async function personPage(
  id: string,
  library: SiteLibrary,
  prefetched?: Promise<PersonDetail>,
): Promise<string> {
  try {
    const person = await (prefetched ?? loadPerson(id));
    return renderPersonDetail(person, library);
  } catch (error) {
    const notFound = error instanceof Error && error.message.includes('404');
    return pageError('person', id, notFound);
  }
}
