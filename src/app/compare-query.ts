export interface SearchablePerson {
  id: string;
  name: string;
  display?: string;
  aliases?: string[];
  tags?: string[];
  topicTitle?: string;
}

export interface SearchableEvent {
  id: string;
  name: string;
  display?: string;
  aliases?: string[];
}

export interface MultiCompareMatch {
  ids: string[];
  names: string[];
}

const MAX_TIMELINE_COMPARE = 8;
const EXPLICIT_COMPARE_SPLIT = /\s*(?:[、，,;；/＋+]|\bvs\.?\b|对比|比较|\s+)\s*/i;
const CONJUNCTION_COMPARE_SPLIT = /\s*(?:和|与|跟)\s*/;

function matchBestPersonForToken(
  token: string,
  people: readonly SearchablePerson[],
  allowSubstring: boolean,
): SearchablePerson | null {
  const needle = token.trim().toLowerCase();
  if (!needle) return null;
  let best: SearchablePerson | null = null;
  let bestRank = Infinity;
  for (const person of people) {
    const names = [person.display, person.name].filter((value): value is string => Boolean(value));
    const aliases = person.aliases ?? [];
    let rank = Infinity;
    if (names.some((value) => value.toLowerCase() === needle)) rank = 1;
    else if (aliases.some((value) => value.toLowerCase() === needle)) rank = 2;
    else if (needle.length >= 2 && names.some((value) => value.toLowerCase().startsWith(needle))) rank = 3;
    else if (needle.length >= 2 && aliases.some((value) => value.toLowerCase().startsWith(needle))) rank = 4;
    else if (
      allowSubstring &&
      needle.length >= 2 &&
      [...names, ...aliases].some((value) => value.toLowerCase().includes(needle))
    )
      rank = 5;
    if (rank < bestRank) {
      bestRank = rank;
      best = person;
      if (rank === 1) break;
    }
  }
  return best;
}

function isExactEntityQuery(
  query: string,
  people: readonly SearchablePerson[],
  events: readonly SearchableEvent[],
): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return false;
  for (const person of people) {
    if ([person.name, person.display, ...(person.aliases ?? [])].some((value) => value?.toLowerCase() === needle)) {
      return true;
    }
  }
  for (const event of events) {
    if ([event.name, event.display, ...(event.aliases ?? [])].some((value) => value?.toLowerCase() === needle)) {
      return true;
    }
  }
  return false;
}

/**
 * 解析年表搜索框的多人物对比输入（如「汉献帝 诸葛亮」「汉献帝 vs 诸葛亮」「汉献帝跟诸葛亮」）。
 * 先排除整串精确命中单个人物/事件的情况，再优先按空白/标点/vs 拆分，最后才尝试按中文连词拆分并要求强匹配。
 */
export function matchMultiPersonCompare(
  query: string,
  people: readonly SearchablePerson[],
  events: readonly SearchableEvent[] = [],
  anchorPersonId?: string,
): MultiCompareMatch | null {
  const trimmed = query.trim();
  if (!trimmed || isExactEntityQuery(trimmed, people, events)) return null;

  const explicitTokens = trimmed
    .split(EXPLICIT_COMPARE_SPLIT)
    .map((item) => item.trim())
    .filter(Boolean);
  let tokens = explicitTokens;
  let allowSubstring = true;
  if (tokens.length < 2) {
    const conjTokens = trimmed
      .split(CONJUNCTION_COMPARE_SPLIT)
      .map((item) => item.trim())
      .filter(Boolean);
    if (conjTokens.length < 2) return null;
    tokens = conjTokens;
    allowSubstring = false;
  }

  const matched: SearchablePerson[] = [];
  const seen = new Set<string>();
  if (anchorPersonId) {
    const anchor = people.find((person) => person.id === anchorPersonId);
    if (anchor) {
      matched.push(anchor);
      seen.add(anchor.id);
    }
  }
  let tokenMatchedCount = 0;
  for (const token of tokens) {
    const person = matchBestPersonForToken(token, people, allowSubstring);
    if (!person) return null;
    tokenMatchedCount += 1;
    if (!seen.has(person.id) && matched.length < MAX_TIMELINE_COMPARE) {
      seen.add(person.id);
      matched.push(person);
    }
  }
  if (tokenMatchedCount < 2 || matched.length < 2) return null;
  return {
    ids: matched.map((person) => person.id),
    names: matched.map((person) => person.display || person.name),
  };
}
