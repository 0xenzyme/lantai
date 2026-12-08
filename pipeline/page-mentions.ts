import type { BioLink, PageMention } from '../src/types';
import type { PipelineData } from './types';

type Page = Pick<PageMention, 'kind' | 'id'>;
export type MentionSource = {
  kind: Page['kind'] | 'person';
  id: string;
  year?: number;
  eventIds?: readonly string[];
  placeIds?: readonly string[];
};
interface Term {
  text: string;
  pages: Page[];
  person: boolean;
  work: boolean;
  reign: boolean;
}

// 这些别名在地理语境明确指向同城；籍贯、辖区、邻城之间的近似对应不在此列。
const citySpellings = new Set(['金陵', '姑苏', '汴梁', '锦官城']);
// 城市别名表还包括辖区、邻城和后世广域名；不能在自由正文中把「荆州」一律指向江陵。
const spatialBefore =
  /(?:迁都|建都|定都|都于|还都|西京|东都|西都|京师|故都|出生于|生于|卒于|家于|葬于|移居|定居|寓居|客居|回到|抵达|奔赴|前往|逃往|退守|攻陷|攻破|攻克|攻取|围攻|收复|进驻|驻守|驻扎|移镇|驻跸|途经|路过|返回|[在于自赴往至返抵出入驻迁徙守攻陷围逃奔过离镇经居])$/u;
const spatialAfter =
  /^(?:城|县|郡|府|人氏|人[，。、；]|一带|附近|以[东西南北]|城外|城中|失守|陷落|告急|为都|为京|（今)/u;
const titleAfter =
  /^(?:(?:开国|国|郡|县|乡|亭)(?:开国)?(?:公|侯|伯|子|男|王)|长公主|公主|郡主|县主|王|侯|公|君|伯|子爵|男爵)/u;
const calendarAfter =
  /^(?:[元正〇零一二三四五六七八九十百廿卅\d]+载|[元正〇零一二三四五六七八九十百廿卅\d]+年|年间|初年|末年|中叶|末叶)/u;
const eventAlias = /(?:之[战役乱变围盟治祸难狱]|战争|战役|兵变|政变|起义|变法|条约|会盟|和议|大战)$/u;
const genericEvent = /^(?:长征|捻军|伪齐|文字狱|郑国渠|都江堰|开皇律)$/u;
const dynastic =
  /^(?:东汉|西汉|前汉|东晋|西晋|西周|西夏|南北朝|五代十国|十六国|五胡十六国|大蒙古国|蒙古帝国|民国|中华民国|殷商|大清|(?:[夏商秦隋唐辽宋金元清]朝)|.+时期)$/u;

function isPlaceMention(term: Term, page: Page, source: MentionSource, before: string, after: string): boolean {
  if (titleAfter.test(after) || /^(?:节度使|太守|刺史|都督|令尹|公主|宫|观|谷|桥|殿|赋)/u.test(after)) return false;
  if (calendarAfter.test(after) || /(?:改元|年号|建元|改称年号)[为曰]?$/u.test(before)) return false;
  // 古武昌（今鄂州）与元以后今武汉的武昌不是同城；跨时代文章没有可用年份时宁缺。
  if (page.id === 'wuchang' && (source.year === undefined || source.year >= 1277)) return false;
  if (term.text === '大理') {
    // 唐宋的简称可能是官署、官名或政权；仅在明示城市、府县的语境下连到这座城。
    return (
      /^(?:城|府|县|人氏)/u.test(after) ||
      (source.year !== undefined && source.year >= 1300 && /(?:亲赴|抵达|定居|驻守|攻克|收复|退守)$/u.test(before))
    );
  }
  // 晋时刘曜受尊号的赤壁、苏轼所游黄州赤壁，都不等于站内的蒲圻古战场。
  if (
    page.id === 'chibi' &&
    !source.placeIds?.includes(page.id) &&
    !source.eventIds?.includes('chibi-zhizhan') &&
    !/(?:湖北|蒲圻)$/u.test(before)
  )
    return false;
  if (term.text === '天津' && before.endsWith('洛阳')) return false;
  if (term.text === '会宁' && before.endsWith('甘肃')) return false;
  if (term.text === '昆明' && /^(?:池|湖)/u.test(after)) return false;
  if (term.text === '绍兴' && /(?:和议|北伐|议和|初|中|末)/u.test(after.slice(0, 3))) return false;
  const spatial = spatialBefore.test(before) || spatialAfter.test(after);
  if (citySpellings.has(term.text)) return spatial;
  // 年号兼地名时，「至长安元年」也不是行至长安，日期已在上面优先排除。
  return spatial || (!term.reign && (term.text.length >= 3 || source.placeIds?.includes(page.id) === true));
}

export function pageMentionIndex(data: PipelineData) {
  const terms = new Map<string, Term>();
  const termFor = (text: string) => {
    let term = terms.get(text);
    if (!term) {
      term = { text, pages: [], person: false, work: false, reign: false };
      terms.set(text, term);
    }
    return term;
  };
  const add = (kind: Page['kind'], id: string, text?: string) => {
    if (!text || text.length < 2) return;
    const term = termFor(text);
    if (!term.pages.some((page) => page.id === id && page.kind === kind)) term.pages.push({ kind, id });
  };
  for (const p of data.people.values()) {
    for (const text of [p.name, p.display, ...(p.aliases ?? [])]) if (text?.length >= 2) termFor(text).person = true;
    for (const work of p.works ?? [])
      if (work.title.length >= 2) termFor(work.title.replace(/^《|》$/gu, '')).work = true;
  }
  for (const place of data.places ?? []) {
    add('place', place.id, place.name);
    for (const alias of place.aliases) if (citySpellings.has(alias)) add('place', place.id, alias);
  }
  const restrictedEvents = new Set<string>();
  for (const event of data.events.values()) {
    // 年表图面短标签并非事件专名：「世宗即位」「复科举」「三峰山」均不能据此定史事。
    const names = [
      event.name,
      ...[event.display, ...(event.aliases ?? [])].filter((s): s is string => !!s && eventAlias.test(s)),
    ];
    for (const text of names) {
      if (!text || text.length < 3 || genericEvent.test(text)) continue;
      add('event', event.id, text);
      // 「泰山封禅」这类反复发生的行动，不因目录里只有一条同名纪事就跨时代指认。
      const namesAnActor = [...(event.people ?? []), ...(event.commanders ?? []).map((p) => p.id)].some((id) => {
        const actor = data.people.get(id);
        return actor && [actor.name, actor.display].some((name) => name.length >= 2 && text.includes(name));
      });
      if ((!eventAlias.test(text) && !namesAnActor) || text === '辽东之役') restrictedEvents.add(event.id + ':' + text);
    }
  }
  for (const concept of data.concepts?.values() ?? []) {
    add('concept', concept.id, concept.name);
    for (const text of concept.aliases ?? []) if (text.length >= 3) add('concept', concept.id, text);
  }
  for (const collection of data.collections.values()) {
    // 有传统名称的群体如「三苏」与「唐宋八大家」本身就是指称；「开国皇帝」只是编者选题。
    if (collection.listType === 'traditional' || collection.listType === 'roster') {
      for (const text of [collection.name, ...(collection.aliases ?? [])]) add('collection', collection.id, text);
    }
  }
  for (const era of data.dynasties) {
    for (const text of [era.name, ...(data.dynastyProfiles?.get(era.id)?.aliases ?? [])]) {
      if (dynastic.test(text)) add('era', era.id, text);
    }
  }
  for (const path of data.paths?.values() ?? []) add('path', path.id, path.title);
  for (const title of data.reignTitles ?? []) if (title.name.length >= 2) termFor(title.name).reign = true;
  const groups = new Map<string, Term[]>();
  for (const term of terms.values()) {
    const list = groups.get(term.text[0]) ?? [];
    list.push(term);
    groups.set(term.text[0], list);
  }
  for (const group of groups.values()) group.sort((a, b) => b.text.length - a.text.length);

  return (text: string, source: MentionSource, authored: readonly BioLink[] = []): PageMention[] => {
    const reserved = [...text.matchAll(/《[^》]*》|「[^」]*」|『[^』]*』|“[^”]*”|‘[^’]*’/gu)].map((m) => [
      m.index,
      m.index + m[0].length,
    ]);
    for (const link of authored) {
      const at = text.indexOf(link.text);
      if (at >= 0) reserved.push([at, at + link.text.length]);
    }
    const found: PageMention[] = [];
    for (let i = 0; i < text.length; i++) {
      const term = groups.get(text[i])?.find((t) => text.startsWith(t.text, i));
      if (!term) continue;
      const start = i;
      i += term.text.length - 1;
      if (!term.pages.length || term.person || reserved.some(([a, b]) => start < b && i >= a)) continue;
      const before = text.slice(Math.max(0, start - 8), start);
      const after = text.slice(i + 1, i + 12);
      let pages = term.pages;
      if (pages.length > 1) {
        // 同名制度与颁布该制度的纪事，只有明确叙述行动时才导向纪事。
        if (!/(?:颁布|颁行|发布|下诏施行|颁下)$/u.test(before)) continue;
        pages = pages.filter((p) => p.kind === 'event');
      }
      if (pages.length !== 1) continue;
      const page = pages[0];
      if (source.kind === page.kind && source.id === page.id) continue;
      if (term.work && !(page.kind === 'place' && (spatialBefore.test(before) || spatialAfter.test(after)))) continue;
      if (page.kind === 'era' && /^(?:桥|寺|宫|阁|律例|律集|实录|会典|一统志|[公君]陵)/u.test(after)) continue;
      if (page.kind === 'era' && term.text === '西周') {
        // 战国晚期还有西周君及其封国。没有断代语义的「攻西周」「迁居西周」不作朝代链接。
        if (titleAfter.test(after) || after.startsWith('国')) continue;
        const westernZhou = data.dynasties.find((era) => era.id === page.id)!;
        if (
          !(source.year !== undefined && source.year >= westernZhou.from && source.year <= westernZhou.to) &&
          !/^(?:王室|王朝|时期|时代|初年|中期|早期|晚期|末年|末期|灭亡|金文|青铜)/u.test(after)
        )
          continue;
      }
      if (
        page.kind === 'event' &&
        restrictedEvents.has(page.id + ':' + term.text) &&
        !source.eventIds?.includes(page.id)
      )
        continue;
      if (page.kind === 'place' && !isPlaceMention(term, page, source, before, after)) continue;
      if (page.kind !== 'place' && term.reign) continue;
      if (found.some((link) => link.kind === page.kind && link.id === page.id)) continue;
      let occurrence = 0;
      for (let at = text.indexOf(term.text); at < start; at = text.indexOf(term.text, at + term.text.length)) {
        if (at < 0) break;
        occurrence++;
      }
      found.push({ text: term.text, ...page, ...(occurrence ? { occurrence } : {}) });
    }
    return found;
  };
}
