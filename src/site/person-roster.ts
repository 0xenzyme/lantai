import { escapeHtml } from './escape';
import { icon } from './icons';
import { matchPersonName } from './person-name-match';

export function rosterSearchBar(listId: string, label: string, scope: string, count: number): string {
  return `<div class="lt-name-roster-bar" role="search" aria-label="${escapeHtml(label)}">
    <div class="lt-name-roster-field">
      ${icon('search')}
      <input type="search" aria-label="查找名录中的人物" aria-controls="${escapeHtml(listId)}" placeholder="查找姓名或别名" autocomplete="off" enterkeyhint="search">
      <button type="button" aria-label="清空查找" hidden>清空</button>
    </div>
    <span class="lt-name-roster-count" role="status" aria-atomic="true" data-roster-scope="${escapeHtml(scope)}">${escapeHtml(scope)} · ${count} 人</span>
  </div><p class="lt-name-roster-empty" hidden>没有匹配的人物。试试其他姓名或别名。</p>`;
}

interface ReadingPosition {
  scrollY: number;
  personId?: string;
  cardTop?: number;
}

export function wirePersonRoster(root: HTMLElement, signal: AbortSignal): void {
  const section = root.querySelector<HTMLElement>('[data-person-roster]');
  const bar = section?.querySelector<HTMLElement>('.lt-name-roster-bar');
  if (!section || !bar) return;

  const input = bar.querySelector('input')!;
  const clear = bar.querySelector('button')!;
  const count = bar.querySelector<HTMLElement>('[role="status"]')!;
  const empty = section.querySelector<HTMLElement>('.lt-name-roster-empty')!;
  const grid = section.querySelector<HTMLElement>('[data-reading-links]')!;
  const groups = grid.querySelectorAll<HTMLElement>('[data-roster-group]');
  const heading = section.querySelector<HTMLElement>('h2')!;
  const compare =
    section.dataset.personRoster === 'place'
      ? section.querySelector<HTMLAnchorElement>('.lt-section-heading > a')
      : null;
  const cards = [...grid.querySelectorAll<HTMLElement>('[data-roster-name]')].map((el) => {
    const link = el.querySelector<HTMLAnchorElement>('a[data-entity-kind="person"]')!;
    return {
      el,
      link,
      id: link.dataset.entityId!,
      display: link.textContent!,
      name: el.dataset.rosterName!,
      aliases: JSON.parse(el.dataset.rosterAliases!) as string[],
      match: el.querySelector<HTMLElement>('.lt-roster-match')!,
    };
  });
  const stateKey = section.dataset.personRoster === 'place' ? 'lantaiPlaceRoster' : 'lantaiCollectionRoster';
  const pageKey = location.pathname + location.search;
  let origin: ReadingPosition | undefined;
  let beforeFocus: ReadingPosition | undefined;

  function capturePosition(): ReadingPosition {
    const edge = bar!.getBoundingClientRect().bottom;
    const card = cards.find(({ el }) => {
      const rect = el.getBoundingClientRect();
      return rect.top >= edge && rect.top < window.innerHeight;
    });
    return { scrollY: window.scrollY, personId: card?.id, cardTop: card?.el.getBoundingClientRect().top };
  }

  function restorePosition(position: ReadingPosition, resumeReading: boolean): void {
    const card = cards.find(({ id }) => id === position.personId);
    if (resumeReading) (card?.link ?? input).focus({ preventScroll: true });
    const top =
      card && position.cardTop !== undefined
        ? window.scrollY + card.el.getBoundingClientRect().top - position.cardTop
        : position.scrollY;
    window.scrollTo({ top, behavior: 'instant' });
  }

  function filter(): void {
    const query = input.value.trim();
    const matches: string[] = [];
    for (const card of cards) {
      const match = matchPersonName(query, card);
      card.el.hidden = !match;
      card.match.hidden = !match?.label;
      card.match.textContent = match?.label ?? '';
      if (match) matches.push(card.id);
    }
    for (const group of groups) {
      group.hidden = !group.querySelector('[data-roster-name]:not([hidden])');
    }
    clear.hidden = !input.value;
    empty.hidden = matches.length > 0;
    count.textContent = `${count.dataset.rosterScope} · ${query ? matches.length + ' / ' : ''}${cards.length} 人`;
    if (compare) {
      compare.hidden = matches.length < 2;
      if (!compare.hidden) compare.href = '/compare?people=' + matches.slice(0, 4).map(encodeURIComponent).join(',');
    }
  }

  function apply(resumeReading = false): void {
    const searching = Boolean(input.value.trim());
    if (searching && !origin) origin = beforeFocus ?? capturePosition();
    beforeFocus = undefined;
    // 判断旧列表是否已经滚深；缩短列表后粘性栏可能随即离开视口。
    const firstRowTop = grid.getBoundingClientRect().top;
    const resultsOffscreen = firstRowTop < bar!.getBoundingClientRect().bottom || firstRowTop > window.innerHeight - 80;
    filter();
    if (searching && resultsOffscreen) {
      heading.scrollIntoView({ block: 'start', behavior: 'instant' });
    } else if (!searching && origin) {
      restorePosition(origin, resumeReading);
      origin = undefined;
    }
    history.replaceState(
      { ...history.state, [stateKey]: searching ? { pageKey, value: input.value, origin } : undefined },
      '',
    );
  }

  const saved = history.state?.[stateKey];
  if (saved?.pageKey === pageKey) {
    origin = saved.origin;
    input.value = saved.value;
    filter();
  }
  // 移动键盘弹起可能先滚动页面；保存触碰输入框之前的阅读位置。
  input.addEventListener(
    'pointerdown',
    () => {
      if (!input.value.trim()) beforeFocus = capturePosition();
    },
    { signal },
  );
  input.addEventListener(
    'blur',
    () => {
      beforeFocus = undefined;
    },
    { signal },
  );
  let composing = false;
  input.addEventListener(
    'compositionstart',
    () => {
      composing = true;
    },
    { signal },
  );
  input.addEventListener(
    'compositionend',
    () => {
      composing = false;
      apply();
    },
    { signal },
  );
  input.addEventListener(
    'input',
    () => {
      if (!composing) apply();
    },
    { signal },
  );
  input.addEventListener(
    'keydown',
    (event) => {
      if (event.isComposing || event.keyCode === 229 || composing) return;
      if (event.key === 'Enter' && input.value.trim()) {
        event.preventDefault();
        (cards.find(({ el }) => !el.hidden)?.link ?? clear).focus();
      }
      if (event.key === 'Escape' && input.value) {
        event.preventDefault();
        event.stopPropagation();
        input.value = '';
        apply(true);
      }
    },
    { signal },
  );
  clear.addEventListener(
    'click',
    () => {
      input.value = '';
      apply(true);
    },
    { signal },
  );
}
