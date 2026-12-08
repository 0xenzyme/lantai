import type { PlaceDetail, PlacePersonRef, PlacePersonRole } from '../types';
import { entityLink, lifeDates, sectionHeading } from './components';
import { escapeHtml } from './escape';
import { formatYear } from './format';
import { icon } from './icons';
import { rosterSearchBar } from './person-roster';

const PLACE_PERSON_ROLE_NAMES: Record<PlacePersonRole, string> = {
  event: '事件参与',
  experience: '个人经历',
  active: '主要活动',
  origin: '籍贯出身',
};

function renderPlacePersonCard(ref: PlacePersonRef): string {
  const { person } = ref;
  const name = person.display || person.name;
  const roleBadges = ref.roles
    .map(
      (role) =>
        `<span class="lt-tag lt-place-role-tag" data-place-person-role="${escapeHtml(role)}">${escapeHtml(PLACE_PERSON_ROLE_NAMES[role])}</span>`,
    )
    .join('');
  const sampleYear =
    ref.sampleYear !== undefined && ref.sampleYear !== 0
      ? `<a class="lt-place-sample-year" href="/year/${ref.sampleYear}" data-site-link>${escapeHtml(formatYear(ref.sampleYear))}</a>`
      : ref.sampleYear !== undefined
        ? `<span class="lt-data">${escapeHtml(formatYear(ref.sampleYear))}</span>`
        : '';
  return `<article class="lt-place-person-card" data-roster-name="${escapeHtml(person.name)}" data-roster-aliases="${escapeHtml(JSON.stringify(ref.aliases ?? []))}">
    <div class="lt-place-person-head">
      <div>
        <h3>${entityLink('person', person.id, name)}</h3>
        <p class="lt-roster-match" hidden></p>
        <p class="lt-data">${lifeDates(person)}</p>
      </div>
      <div class="lt-tags">${roleBadges}</div>
    </div>
    ${person.title ? `<p class="lt-place-person-title">${escapeHtml(person.title)}</p>` : ''}
    ${
      sampleYear || ref.sampleNote
        ? `<p class="lt-place-person-sample">${sampleYear}${sampleYear && ref.sampleNote ? ' · ' : ''}${ref.sampleNote ? escapeHtml(ref.sampleNote) : ''}</p>`
        : ''
    }
    <div class="lt-place-person-actions">
      <a class="lt-place-compare-link" href="/compare?people=${encodeURIComponent(person.id)}" data-site-link>以此人开始对比 ${icon('arrow-right')}</a>
    </div>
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
  return `<section class="lt-section lt-detail-card lt-place-people-section" aria-labelledby="place-people-title" data-person-roster="place">
    ${sectionHeading('走过此城的人物', {
      id: 'place-people-title',
      description: eraName ? '按生卒和活动年份，列出与此地有关的同期人物。' : '按籍贯、活动足迹与参与的事件收录。',
      href: compare,
      linkLabel: '对比前几位人物',
    })}
    ${
      people.length
        ? `${rosterSearchBar('place-roster-list', '本地人物名录', scope, people.length)}
    <div class="lt-place-people-grid" id="place-roster-list" data-reading-links>${people.map(renderPlacePersonCard).join('')}</div>`
        : `<p class="lt-empty">${eraName && place.people.length ? `这个时期暂无可确定年代的关联人物。<a href="/places/${encodeURIComponent(place.id)}#place-people-title" data-site-link>查看全部时期的人物</a>` : '暂未收录与此地直接关联的人物。'}</p>`
    }
  </section>`;
}
