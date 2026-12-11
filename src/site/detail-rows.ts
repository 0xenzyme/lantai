import { TYPE_NAMES } from '../app/skins';
import type { EventRecord, Person } from '../types';
import { entityLink, eventDates, lifeAccuracy, lifeDates, linkedParagraphs, linkedProse } from './components';
import { escapeHtml } from './escape';

type PersonRowSource = Pick<
  Person,
  'id' | 'name' | 'display' | 'birth' | 'death' | 'birthAccuracy' | 'deathAccuracy' | 'birthNote' | 'deathNote'
> &
  Partial<Pick<Person, 'title'>>;

/** 人物逐条成行：姓名与生卒占左栏，身份或事由占右栏。 */
export function personRows(people: PersonRowSource[], noteFor?: (person: PersonRowSource) => string): string {
  const rows = people
    .map((person) => {
      const note = noteFor ? noteFor(person) : escapeHtml(person.title ?? '');
      return `<li><div class="lt-person-rows-who"><h3>${entityLink('person', person.id, person.display || person.name)}</h3><span class="lt-data">${escapeHtml(lifeDates(person))}</span>${lifeAccuracy(person)}</div>${note ? `<p class="lt-person-rows-note">${note}</p>` : ''}</li>`;
    })
    .join('');
  return `<ul class="lt-person-rows">${rows}</ul>`;
}

function firstParagraph(event: EventRecord): string {
  return event.desc?.split('\n')[0] ?? '';
}

/** 摘要只留到第一个自然断句，其余留在「续读」里。 */
function splitLead(paragraph: string): [string, string] {
  const match = paragraph.match(/^.*?[。！？][”’」』]*/u);
  return match ? [match[0], paragraph.slice(match[0].length)] : [paragraph, ''];
}

interface EventRowOptions {
  /** 有注记时用注记代替摘要。 */
  note?: string;
  /** 跟在摘要后面的出处等已渲染内容。 */
  sources?: string;
  /** 摘要只留到第一个自然断句，其余收进「续读」。 */
  excerpt?: boolean;
  level?: 3 | 4;
  /** 名称后的事实；字符串时由调用方给出。 */
  facts?: boolean | string;
  /** 相关人物的已渲染链接，跟在摘要后面。 */
  people?: string;
  /** 年代一栏改放调用方给出的内容，例如跳到那一年的链接。 */
  dateHtml?: string;
  titleClass?: string;
  /** 摘要后面补充的已渲染内容，例如年份说明。 */
  extra?: string;
  /** 结果另起一行。 */
  result?: boolean;
}

/** 纪事逐条成行：年代占左栏，名称、类型与地点、首段占右栏。 */
export function eventRow(
  event: EventRecord,
  {
    note,
    sources,
    excerpt = false,
    level = 3,
    facts = true,
    people,
    dateHtml,
    titleClass,
    extra,
    result = false,
  }: EventRowOptions = {},
): string {
  const [lead, rest] = excerpt ? splitLead(firstParagraph(event)) : [firstParagraph(event), ''];
  const [leadHtml, restHtml] = linkedParagraphs([lead, rest], event.proseLinks?.desc ?? []);
  const name = event.display || event.name;
  const text = note ? escapeHtml(note) : leadHtml;
  const readOn = rest
    ? `<details class="lt-ev-excerpt" data-disclosure="event-excerpt-${escapeHtml(event.id)}"><summary><span class="lt-ev-read-on">续读</span><span class="lt-ev-fold">收起</span><span class="sr-only">${escapeHtml(name)}的摘要</span></summary> ${restHtml}</details>`
    : '';
  const factLine =
    typeof facts === 'string'
      ? facts
      : facts
        ? `<span class="lt-data">${[TYPE_NAMES[event.type], event.place].filter(Boolean).map(escapeHtml).join(' · ')}</span>`
        : '';
  return `<article class="lt-event-row"><span class="lt-data lt-event-row-date">${dateHtml ?? eventDates(event)}</span><div class="lt-event-row-body"><h${level} class="lt-event-row-title">${entityLink('event', event.id, event.display || event.name, titleClass)}${factLine}</h${level}>${text || readOn ? `<div class="lt-event-row-text">${text}${readOn}</div>` : ''}${result && event.result ? `<p class="lt-event-row-result"><span>结果</span> ${linkedProse(event, 'result', event.result)}</p>` : ''}${people ? `<p class="lt-event-row-people"><span>相关人物</span> ${people}</p>` : ''}${extra ?? ''}${sources ?? ''}</div></article>`;
}

/** 相关人物的链接，最多五人，其余写作「等 N 人」；查不到姓名的编号不输出。 */
export function relatedPeople(ids: string[], nameOf: (id: string) => string | undefined, limit = 5): string {
  const names = ids.flatMap((id) => {
    const name = nameOf(id);
    return name ? [entityLink('person', id, name)] : [];
  });
  if (!names.length) return '';
  return `${names.slice(0, limit).join('、')}${names.length > limit ? ` 等 ${names.length} 人` : ''}`;
}
