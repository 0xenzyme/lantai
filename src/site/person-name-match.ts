interface PersonNames {
  name: string;
  display: string;
  aliases?: readonly string[];
}

export function matchPersonName(query: string, person: PersonNames): { rank: number; label: string } | undefined {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return { rank: 0, label: '' };

  let best: { rank: number; label: string } | undefined;
  const names = [person.display, person.name, ...(person.aliases ?? [])];
  for (const [index, value] of names.entries()) {
    const text = value.trim().toLocaleLowerCase();
    const offset = text.indexOf(needle);
    if (offset < 0) continue;

    // 先比精确、前缀、包含，再比展示名、姓名、别名。
    const rank = (text === needle ? 0 : offset === 0 ? 3 : 6) + Math.min(index, 2);
    if (!best || rank < best.rank) {
      best = { rank, label: index === 0 ? '' : (index === 1 ? '姓名：' : '别名：') + value };
    }
  }
  return best;
}
