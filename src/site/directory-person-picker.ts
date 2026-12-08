import type { SearchRecord } from '../types';
import { openSiteUrl } from './context';
import { escapeHtml } from './escape';
import { matchPersonName } from './person-name-match';

let pendingFocusUrl: string | undefined;

interface PersonField {
  id: string;
  selected: string;
  name: string;
  candidates: Set<string>;
  suggestOnFocus: boolean;
}

export function directoryPersonField({ id, selected, name, candidates, suggestOnFocus }: PersonField): string {
  return `<fieldset class="lt-directory-person" data-person-picker data-selected-person="${escapeHtml(selected)}" data-candidates="${escapeHtml([...candidates].join(' '))}"${suggestOnFocus ? ' data-suggest-on-focus' : ''}><legend><label for="${id}">相关人物</label></legend>
    <div class="lt-person-choice-field"><input id="${id}" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}-options" autocomplete="off" placeholder="输入姓名或别名" value="${escapeHtml(name)}" />
    <button type="button" data-person-action${selected ? '' : ' hidden'}>清除</button></div>
    <p class="lt-person-choice-status" role="status" aria-live="polite" aria-atomic="true"></p>
    <div class="lt-person-choice-options" id="${id}-options" role="listbox" aria-label="匹配的人物" hidden></div></fieldset>`;
}

export function wireDirectoryPersonPickers(root: HTMLElement, records: SearchRecord[], signal: AbortSignal): void {
  const fields = root.querySelectorAll<HTMLElement>('[data-person-picker]');
  const focusUrl = pendingFocusUrl;
  pendingFocusUrl = undefined;
  if (!fields.length) return;
  const people = new Map(records.filter((row) => row.kind !== 'event').map((row) => [row.id, row]));
  for (const field of fields) {
    const candidates = (field.dataset.candidates ?? '').split(' ').flatMap((id) => people.get(id) ?? []);
    const suggestOnFocus = field.hasAttribute('data-suggest-on-focus');
    const input = field.querySelector<HTMLInputElement>('[role="combobox"]')!;
    const appliedId = field.dataset.selectedPerson!;
    const action = field.querySelector<HTMLButtonElement>('[data-person-action]')!;
    const list = field.querySelector<HTMLElement>('[role="listbox"]')!;
    const status = field.querySelector<HTMLElement>('[role="status"]')!;
    const tools = field.closest<HTMLDetailsElement>('.lt-ev-tools')!;
    const trigger = tools.querySelector<HTMLElement>('summary')!;
    if (focusUrl === location.href && !root.contains(document.activeElement)) trigger.focus({ preventScroll: true });
    const viewport = window.visualViewport;
    const fitKeyboard = () => {
      if (!tools.open || document.activeElement !== input || !viewport) return;
      const first = list.firstElementChild ?? input;
      const below = first.getBoundingClientRect().bottom + 8 - viewport.offsetTop - viewport.height;
      if (below > 0) window.scrollBy(0, below);
    };
    viewport?.addEventListener('resize', fitKeyboard, { signal });
    let active = -1;
    let editing = false;
    let composing = false;

    function close(): void {
      active = -1;
      editing = false;
      const person = people.get(appliedId);
      input.value = person?.display || person?.name || '';
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      list.hidden = true;
      list.replaceChildren();
      status.textContent = '';
      action.hidden = !appliedId;
      action.textContent = '清除';
    }

    function finishInput(event?: MouseEvent): void {
      if (event?.detail && window.matchMedia('(pointer: coarse)').matches) input.blur();
      else input.focus({ preventScroll: true });
    }

    function apply(id: string): void {
      close();
      tools.open = false;
      trigger.focus({ preventScroll: true });
      if (id === appliedId) return;
      const url = new URL(location.href);
      if (id) url.searchParams.set('person', id);
      else url.searchParams.delete('person');
      url.searchParams.delete('page');
      pendingFocusUrl = url.href;
      openSiteUrl(url.href);
    }

    function showMatches(): void {
      editing = true;
      active = -1;
      input.removeAttribute('aria-activedescendant');
      action.hidden = false;
      action.textContent = '取消';
      const query = input.value.trim();
      const matches = query
        ? candidates
            .flatMap((person) => {
              const match = matchPersonName(query, person);
              return match ? [{ person, ...match }] : [];
            })
            .sort((a, b) => a.rank - b.rank || a.person.display.localeCompare(b.person.display, 'zh-CN'))
        : suggestOnFocus
          ? candidates.slice(0, 6).map((person) => ({ person, label: '' }))
          : [];
      list.innerHTML = matches
        .map(
          ({ person, label }, i) =>
            `<button type="button" role="option" aria-selected="${person.id === appliedId}" tabindex="-1" id="${input.id}-option-${i}" data-id="${escapeHtml(person.id)}">${escapeHtml(person.display || person.name)}${label ? `<small>${escapeHtml(label)}</small>` : ''}</button>`,
        )
        .join('');
      list.hidden = !matches.length;
      status.textContent = query
        ? matches.length
          ? `${matches.length} 位匹配人物`
          : '当前纪事中没有匹配的人物'
        : suggestOnFocus
          ? candidates.length > matches.length
            ? `共 ${candidates.length} 位相关人物，可输入姓名或别名查找`
            : candidates.length
              ? `${candidates.length} 位相关人物`
              : '当前纪事没有收录相关人物'
          : '';
      input.setAttribute('aria-expanded', String(!list.hidden));
      fitKeyboard();
    }

    input.addEventListener(
      'focus',
      () => {
        if (appliedId && !editing) input.select();
        else if (suggestOnFocus && !editing) showMatches();
      },
      { signal },
    );
    input.addEventListener(
      'click',
      () => {
        if (!editing && appliedId) input.select();
        else if (suggestOnFocus && !editing) showMatches();
      },
      { signal },
    );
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
        showMatches();
      },
      { signal },
    );
    input.addEventListener(
      'input',
      () => {
        if (!composing) showMatches();
      },
      { signal },
    );
    input.addEventListener(
      'keydown',
      (event) => {
        if (composing || event.isComposing || event.keyCode === 229) return;
        if (event.key === 'Escape' && editing) {
          event.preventDefault();
          event.stopPropagation();
          close();
          return;
        }
        if (!editing) return;
        const options = list.children;
        if (event.key === 'Enter') {
          event.preventDefault();
          const selected = options[active < 0 ? 0 : active] as HTMLElement | undefined;
          if (selected) apply(selected.dataset.id!);
        } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && options.length) {
          event.preventDefault();
          if (active >= 0) options[active].removeAttribute('data-active');
          active =
            event.key === 'ArrowDown'
              ? Math.min(options.length - 1, active + 1)
              : active < 0
                ? options.length - 1
                : Math.max(0, active - 1);
          const next = options[active];
          next.setAttribute('data-active', '');
          input.setAttribute('aria-activedescendant', next.id);
          next.scrollIntoView({ block: 'nearest' });
        }
      },
      { signal },
    );
    list.addEventListener(
      'click',
      (event) => {
        const option = (event.target as HTMLElement).closest<HTMLElement>('[role="option"]');
        if (option) apply(option.dataset.id!);
      },
      { signal },
    );
    // 保持输入焦点到点击完成，避免指针按下时收起选项。
    list.addEventListener('mousedown', (e) => e.preventDefault(), { signal });
    action.addEventListener('mousedown', (e) => e.preventDefault(), { signal });
    action.addEventListener(
      'click',
      (event) => {
        if (editing) {
          close();
          finishInput(event);
        } else {
          apply('');
        }
      },
      { signal },
    );
    field.addEventListener(
      'focusout',
      (event) => {
        if (editing && event.relatedTarget instanceof Node && !field.contains(event.relatedTarget)) close();
      },
      { signal },
    );
    document.addEventListener(
      'pointerdown',
      (event) => {
        if (!tools.contains(event.target as Node)) tools.open = false;
        if (editing && !field.contains(event.target as Node)) close();
      },
      { signal },
    );
    tools.addEventListener(
      'toggle',
      () => {
        if (!tools.open) close();
      },
      { signal },
    );
    tools.addEventListener(
      'keydown',
      (event) => {
        if (tools.open && event.key === 'Escape') {
          event.preventDefault();
          tools.open = false;
          trigger.focus({ preventScroll: true });
        }
      },
      { signal },
    );
    tools.addEventListener(
      'focusout',
      (event) => {
        if (event.relatedTarget instanceof Node && !tools.contains(event.relatedTarget)) tools.open = false;
      },
      { signal },
    );
  }
}
