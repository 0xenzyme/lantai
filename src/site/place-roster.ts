import type { PlaceDetail, PlacePersonRef, PlacePersonRole } from '../types';
import { entityLink, lifeDates, sectionHeading } from './components';
import { escapeHtml } from './escape';
import { formatYear } from './format';
import { rosterSearchBar } from './person-roster';

const PLACE_PERSON_ROLE_NAMES: Record<PlacePersonRole, string> = {
  event: '事件参与',
  experience: '个人经历',
  active: '主要活动',
  origin: '籍贯出身',
};

/** 人物逐条成行：姓名与生卒、身份、在此的年份与事由、对比入口，一人约 56px。 */
function renderPlacePersonCard(ref: PlacePersonRef): string {
  const { person } = ref;
  const name = person.display || person.name;
  const roles = ref.roles.map((role) => PLACE_PERSON_ROLE_NAMES[role]).join('、');
  const sampleYear =
    ref.sampleYear !== undefined && ref.sampleYear !== 0
      ? `<a class="lt-place-sample-year" href="/year/${ref.sampleYear}" data-site-link>${escapeHtml(formatYear(ref.sampleYear))}</a>`
      : ref.sampleYear !== undefined
        ? `<span>${escapeHtml(formatYear(ref.sampleYear))}</span>`
        : '';
  const sample = [sampleYear, ref.sampleNote ? escapeHtml(ref.sampleNote) : ''].filter(Boolean).join(' · ');
  return `<article class="lt-place-person-card" data-roster-name="${escapeHtml(person.name)}" data-roster-aliases="${escapeHtml(JSON.stringify(ref.aliases ?? []))}">
    <div class="lt-place-person-who"><h3>${entityLink('person', person.id, name)}</h3><p class="lt-roster-match" hidden></p><span class="lt-data">${lifeDates(person)}</span></div>
    <p class="lt-place-person-note"><span class="lt-place-person-roles">${escapeHtml(roles)}</span>${person.title ? escapeHtml(person.title) : ''}</p>
    <p class="lt-place-person-sample">${sample}</p>
    <a class="lt-place-compare-link" href="/compare?people=${encodeURIComponent(person.id)}" data-site-link>以此人开始对比</a>
  </article>`;
}

export function renderPlaceRoster(people: PlacePersonRef[], place: PlaceDetail, eraName?: string): string {
  const compare =
    people.length >= 2
      ? '/compare?people=' +
        people
          .slice(0, 4)
          .map(({ person }) => encodeURIComponent(person.id))
          .join(',')
      : undefined;
  const scope = eraName ?? '历代';
  return `<section class="lt-section lt-place-people-section" aria-labelledby="place-people-title" data-person-roster="place">
    ${sectionHeading('走过此城的人物', {
      id: 'place-people-title',
      href: compare,
      linkLabel: '对比前几位人物',
    })}
    ${
      people.length
        ? `${rosterSearchBar('place-roster-list', '本地人物名录', scope, people.length)}
    <div class="lt-place-people-rows" id="place-roster-list" data-reading-links><div class="lt-place-people-columns" aria-hidden="true"><span>人物</span><span>身份</span><span>在此的年份与事由</span><span>对比</span></div>${people.map(renderPlacePersonCard).join('')}</div>`
        : `<p class="lt-empty">${eraName && place.people.length ? `这个时期暂无可确定年代的关联人物。<a href="/places/${encodeURIComponent(place.id)}#place-people-title" data-site-link>查看全部时期的人物</a>` : '暂未收录与此地直接关联的人物。'}</p>`
    }
  </section>`;
}
