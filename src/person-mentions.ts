import type { BioLink } from './types';

interface NamedPerson {
  id: string;
  name?: string;
  display?: string;
  aliases?: readonly string[];
}

interface Spelling {
  text: string;
  owners: Set<string>;
  eligible: boolean;
}

// 目录可用官衔、宗族称呼作别名，正文中这些词本身却不足以指向同一个人。
const generalTitle =
  /^(?:皇太后|太皇太后|皇太子|大将军|大单于|大可汗|太上皇|皇太妃|家父|皇父|.+(?:将军|刺史|太守|都督|丞相|尚书|侍郎|节度使|单于)|[一-龥](?:氏|王|公|帝|后|妃|侯|君|伯))$/u;

/** 全目录拼写用于阻止截取长人名；只有本段语境提供的人物才是可选目标。 */
export function createPersonMentionIndex(people: Iterable<NamedPerson>, nonPersonTerms: Iterable<string> = []) {
  const spellings = new Map<string, Spelling>();
  for (const person of people) {
    for (const label of new Set([person.name, person.display, ...(person.aliases ?? [])])) {
      if (!label || label.length < 2) continue;
      const spelling = spellings.get(label) ?? { text: label, owners: new Set<string>(), eligible: false };
      spelling.owners.add(person.id);
      spelling.eligible ||=
        !generalTitle.test(label) && (label.length >= 3 || label === person.name || label === person.display);
      spellings.set(label, spelling);
    }
  }
  for (const term of nonPersonTerms) {
    if (term.length >= 2) spellings.set(term, { text: term, owners: new Set(), eligible: false });
  }
  const byInitial = new Map<string, Spelling[]>();
  for (const spelling of spellings.values()) {
    const group = byInitial.get(spelling.text[0]) ?? [];
    group.push(spelling);
    byInitial.set(spelling.text[0], group);
  }
  for (const group of byInitial.values()) group.sort((a, b) => b.text.length - a.text.length);

  return {
    links(
      text: string,
      contextIds: ReadonlySet<string>,
      explicit: readonly BioLink[] = [],
      selfId?: string,
      { skipQuotes = false } = {},
    ): BioLink[] {
      const links = [...explicit];
      if (!contextIds.size) return links;
      const linked = new Set(links.map((link) => link.personId));
      // 即使自动候选更长，相交处仍以人工标注为准。
      const reserved = [...text.matchAll(/《[^》]*》/gu)].map((match) => [match.index, match.index + match[0].length]);
      if (skipQuotes) {
        for (const quote of text.matchAll(/「[^」]*」|『[^』]*』|“[^”]*”|‘[^’]*’|"[^"]*"/gu)) {
          reserved.push([quote.index, quote.index + quote[0].length]);
        }
      }
      for (const { text: word } of explicit) {
        if (!word) continue;
        for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + word.length)) {
          reserved.push([at, at + word.length]);
        }
      }
      for (let at = 0; at < text.length; at++) {
        const match = byInitial.get(text[at])?.find((entry) => text.startsWith(entry.text, at));
        if (!match) continue;
        const end = at + match.text.length;
        if (match.eligible && match.owners.size === 1) {
          const [id] = match.owners;
          // 展示端按原词标第一次。不能因后文出现独立姓名，就给前文书名或长姓名中的相同字串加链。
          if (
            id !== selfId &&
            contextIds.has(id) &&
            !linked.has(id) &&
            text.indexOf(match.text) === at &&
            !reserved.some(([start, stop]) => at < stop && end > start)
          ) {
            links.push({ text: match.text, personId: id });
            linked.add(id);
          }
        }
        at = end - 1;
      }
      return links;
    },
  };
}
