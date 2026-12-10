import { matchingWindowItems } from './render';
import { selectedPersonId, state, type Selection } from './runtime';
import { TYPE_NAMES } from './skins';
import { fmtYear } from './util';

function yearLabel(year: number | undefined): string {
  return year === undefined ? '年份不详' : fmtYear(year);
}

export function visibleEntitySelections(): Array<Selection & { label: string; meta: string; activityId?: string }> {
  const selected = selectedPersonId();
  return matchingWindowItems()
    .filter(
      (item) =>
        item.kind === 'event' ||
        item.activity !== undefined ||
        state.chip !== 'all' ||
        item.id === selected ||
        state.dynastyId ||
        (item.person.birth !== undefined && (item.person.death ?? item.person.birth) >= state.domain[0]),
    )
    .map((item) => {
      if (item.kind === 'person') {
        const { person, activity } = item;
        if (activity)
          return {
            kind: item.kind,
            id: person.id,
            activityId: activity.id,
            label: (person.display || person.name) + ' · ' + activity.label,
            meta:
              (activity.yearAccuracy === 'approx' ? '约' : '') +
              yearLabel(activity.year) +
              '年' +
              (activity.yearAccuracy === 'disputed' ? '（纪年有异说）' : '') +
              ' · 活动',
          };
        return {
          kind: item.kind,
          id: person.id,
          label: person.display || person.name,
          meta: `${yearLabel(person.birth)}—${yearLabel(person.death)}${person.birthAccuracy === 'approx' || person.deathAccuracy === 'approx' ? ' · 含约略年份' : ''}`,
        };
      }
      const { event } = item;
      return {
        kind: item.kind,
        id: event.id,
        label: event.display || event.name,
        meta: `${TYPE_NAMES[event.type]} · ${yearLabel(event.year)}${event.endYear ? `—${yearLabel(event.endYear)}` : ''}`,
      };
    });
}

let entitySyncTimer = 0;
let lastEntitySignature = '';

/** 连续缩放和平移时合并列表更新，避免每个指针帧销毁整批按钮。 */
export function syncAccessibleEntities(): void {
  window.clearTimeout(entitySyncTimer);
  entitySyncTimer = window.setTimeout(renderAccessibleEntities, 80);
}

function renderAccessibleEntities(): void {
  const list = document.querySelector<HTMLElement>('#timeline-entity-list');
  if (!list) return;
  const entities = visibleEntitySelections();
  const signature = JSON.stringify([
    entities.map((entity) => [entity.kind, entity.id, entity.label, entity.meta]),
    state.selected?.kind,
    state.selected?.id,
  ]);
  if (signature === lastEntitySignature && list.childElementCount > 0) return;
  lastEntitySignature = signature;

  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const focused =
    active && list.contains(active) ? active.closest<HTMLButtonElement>('button[data-kind][data-id]') : null;
  const focusedKind = focused?.dataset.kind;
  const focusedId = focused?.dataset.id;
  const fragment = document.createDocumentFragment();
  if (entities.length === 0) {
    const item = document.createElement('li');
    item.textContent = '没有符合当前条件的实体。';
    fragment.append(item);
  }
  for (const entity of entities) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.kind = entity.kind;
    button.dataset.id = entity.id;
    if (entity.activityId) button.dataset.activity = entity.activityId;
    button.setAttribute(
      'aria-pressed',
      String(state.selected?.kind === entity.kind && state.selected.id === entity.id),
    );
    const name = document.createElement('span');
    name.textContent = entity.label;
    const meta = document.createElement('small');
    meta.textContent = entity.meta;
    button.append(name, meta);
    item.append(button);
    fragment.append(item);
  }
  list.replaceChildren(fragment);
  if (focusedKind && focusedId) {
    const equivalent = [...list.querySelectorAll<HTMLButtonElement>('button[data-kind][data-id]')].find(
      (button) =>
        button.dataset.kind === focusedKind &&
        button.dataset.id === focusedId &&
        button.dataset.activity === focused?.dataset.activity,
    );
    equivalent?.focus({ preventScroll: true });
  }
}
