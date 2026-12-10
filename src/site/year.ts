import type { EventRecord } from '../types';
import { pageBanner } from './banner';
import {
  credibilityBadge,
  entityLink,
  eventSummary,
  lifeDates,
  sectionHeading,
  type CredibilityTier,
} from './components';
import { categoryName, polityName, type SiteLibrary } from './data';
import { escapeHtml } from './escape';
import { formatEventRange, formatYear } from './format';
import { icon } from './icons';
import type { YearShareCardPayload } from './share-cards';
import {
  buildYearSnapshot,
  shiftYear,
  type YearLivingPerson,
  type YearReignEntry,
  type YearSnapshot,
} from './synchronicity';

interface CuratedYearSlice {
  year: number;
  title: string;
  note: string;
}

const CURATED_YEAR_SLICES: readonly CuratedYearSlice[] = [
  { year: -221, title: '秦统一六国', note: '嬴政称始皇帝，分天下为三十六郡，书同文、车同轨。' },
  { year: 208, title: '建安十三年 · 赤壁之战', note: '曹操南下荆州，孙刘联军于赤壁拒曹，三国格局渐成。' },
  { year: 627, title: '贞观元年', note: '唐太宗李世民即位改元，贞观之治由此发端。' },
  { year: 755, title: '天宝十四载 · 安史之乱', note: '范阳节度使安禄山起兵，李白、杜甫、颜真卿同世亲历盛衰转折。' },
  { year: 1069, title: '熙宁二年 · 熙宁变法', note: '宋神宗任用王安石行新法，苏轼、司马光等名臣同朝激辩。' },
  { year: 1279, title: '至元十六年 / 祥兴二年 · 崖山海战', note: '元军与南宋军决战崖山，南宋倾覆而天下一统。' },
  { year: 1368, title: '洪武元年 · 明代建立', note: '朱元璋于应天府即帝位建元洪武，徐达北伐攻克大都。' },
  { year: 1840, title: '道光二十年 · 鸦片战争', note: '林则徐虎门销烟后战事起，中国近代史由此转折。' },
];

function yearJumpForm(initialValue = ''): string {
  return `<form class="lt-year-jump-form" action="/year" method="get" role="search" aria-label="年份或年号跳转" data-year-jump-form>
    <label for="year-jump-input">${initialValue ? '年份或年号' : '输入公元年份或年号'}</label>
    <div class="lt-year-jump-box">
      <input id="year-jump-input" name="q" type="search" value="${escapeHtml(initialValue)}" placeholder="如 755、前221、天宝十四载" required />
      <button class="lt-button" type="submit">${initialValue ? '跳转' : '跳转那一年'}</button>
    </div>
    <p class="lt-year-jump-status" data-year-jump-status role="status" aria-live="polite"></p>
  </form>`;
}

function yearStepLinks(snapshot: YearSnapshot): string {
  const { prevYear, nextYear, prevEventYear, nextEventYear } = snapshot;
  const link = (year: number, text: string) => `<a href="/year/${year}" data-site-link>${text}</a>`;
  const prev = link(prevYear, `← 前一年（${formatYear(prevYear)}）${prevEventYear === prevYear ? ' · 有大事' : ''}`);
  const next = link(nextYear, `后一年（${formatYear(nextYear)}）${nextEventYear === nextYear ? ' · 有大事' : ''} →`);
  const milestones = [
    prevEventYear !== undefined && prevEventYear !== prevYear
      ? link(prevEventYear, `上一大事年（${formatYear(prevEventYear)}）`)
      : '',
    nextEventYear !== undefined && nextEventYear !== nextYear
      ? link(nextEventYear, `下一大事年（${formatYear(nextEventYear)}）`)
      : '',
  ].join('');
  return `<div class="lt-year-nav-steps"><div class="lt-year-adjacent">${prev}${next}</div>${milestones ? `<div class="lt-year-milestones">${milestones}</div>` : ''}</div>`;
}

function yearEventGroup(phase: 'started' | 'ongoing', events: EventRecord[]): string {
  if (!events.length) return '';
  return `<div class="lt-year-events-column lt-year-${phase}">
    <h3>${phase === 'started' ? '当年发生' : '持续进行'} <span>${events.length}</span></h3>
    <div class="lt-year-event-list">${events.map((event) => eventSummary(event, { excerpt: 'sentence' })).join('')}</div>
  </div>`;
}

function curatedSliceCard(slice: CuratedYearSlice, library: SiteLibrary): string {
  const snapshot = buildYearSnapshot(slice.year, library);
  const eventCount = snapshot.started.length + snapshot.ongoing.length;
  const reignText = snapshot.reigns
    .slice(0, 2)
    .map((r) => `${r.name}第${r.reignYear}年`)
    .join(' · ');
  return `<article class="lt-year-slice-card">
    <a href="/year/${slice.year}" data-site-link>
      <div class="lt-year-slice-head">
        <span class="lt-year-slice-year">${escapeHtml(snapshot.label)}</span>
        ${reignText ? `<span class="lt-tag">${escapeHtml(reignText)}</span>` : ''}
      </div>
      <h3>${escapeHtml(slice.title)}</h3>
      <p>${escapeHtml(slice.note)}</p>
      <p class="lt-data lt-year-slice-meta">${eventCount} 条当年/持续事件 · ${snapshot.livingPeople.length} 位在世人物</p>
    </a>
  </article>`;
}

function renderReignItem(reign: YearReignEntry, library: SiteLibrary): string {
  const polity = polityName(library, reign.polity);
  const ruler = reign.rulerId
    ? entityLink('person', reign.rulerId, reign.rulerName, 'lt-year-reign-ruler')
    : `<span class="lt-year-reign-ruler">${escapeHtml(reign.rulerName)}</span>`;
  const range = `${formatYear(reign.from, 'exact', false)}—${formatYear(reign.to, 'exact', false)} 年`;
  return `<li class="lt-year-reign-item">
    <div class="lt-year-reign-main">
      <span class="lt-tag">${escapeHtml(polity)}</span>
      <strong class="lt-year-reign-title">${escapeHtml(reign.name)} 第 ${reign.reignYear} 年${reign.reignYear === 1 ? '（元年）' : ''}</strong>
      <span class="lt-year-reign-sep" aria-hidden="true">·</span>
      ${ruler}
    </div>
    <div class="lt-year-reign-meta">
      <span class="lt-data">年号起止：${escapeHtml(range)}</span>
      ${reign.note ? `<p class="lt-year-reign-note">${escapeHtml(reign.note)}</p>` : ''}
    </div>
  </li>`;
}

function renderLivingPersonItem(item: YearLivingPerson, library: SiteLibrary): string {
  const { person } = item;
  const name = person.display || person.name;
  const badge =
    item.ageAccuracy === 'unknown'
      ? credibilityBadge('disputed', '生年未详')
      : credibilityBadge(item.ageAccuracy as CredibilityTier);
  const catTags = item.categories.map((id) => `<span class="lt-tag">${escapeHtml(categoryName(library, id))}</span>`);
  const polityTags = (person.polity ?? []).map(
    (id) => `<span class="lt-tag lt-year-polity-tag">${escapeHtml(polityName(library, id))}</span>`,
  );
  return `<article class="lt-year-person-card">
    <div class="lt-year-person-head">
      <div>
        <h3>${entityLink('person', person.id, name)}</h3>
        <p class="lt-data lt-year-person-life">${lifeDates({
          birth: person.birth,
          birthAccuracy: item.birthAccuracy,
          death: person.death,
          deathAccuracy: item.deathAccuracy,
        })}</p>
      </div>
      <div class="lt-year-person-age">
        <span class="lt-year-age-pill">${escapeHtml(item.ageLabel)}</span>
        ${badge}
      </div>
    </div>
    ${person.title ? `<p class="lt-year-person-title">${escapeHtml(person.title)}</p>` : ''}
    ${catTags.length || polityTags.length ? `<div class="lt-tags">${catTags.join('')}${polityTags.join('')}</div>` : ''}
    <div class="lt-year-person-actions">
      <a class="lt-year-compare-link" href="/compare?people=${encodeURIComponent(person.id)}" data-site-link>以此人开始对比 ${icon('arrow-right')}</a>
    </div>
  </article>`;
}

function invalidYearPage(rawYear: string): string {
  const isZero = rawYear.trim() === '0';
  return `<main class="lt-page lt-year-page lt-year-invalid" id="main-content" tabindex="-1">
    ${pageBanner({
      image: 'events',
      title: isZero ? '不存在公元 0 年' : '无法识别该年份',
      subtitle: isZero
        ? '历史纪年从公元前 1 年直接衔接公元 1 年，中间不存在公元 0 年。'
        : `路由参数「${rawYear}」不是有效的非零整数年份。`,
      breadcrumb: `<p class="lt-page-banner-breadcrumb"><a href="/" data-site-link>兰台</a> / <a href="/year" data-site-link>那一年</a> / 年份无效</p>`,
      body: yearJumpForm(),
    })}
    <section class="lt-section lt-year-invalid-guide">
      <h2>重新选择年份</h2>
      <p>请输入非零整数年份（如 <code>755</code>、<code>-221</code>、<code>前221</code>）或年号（如 <code>贞观十七年</code>、<code>天宝十四载</code>），也可以返回切片索引挑选精选年份。</p>
      <div class="lt-actions">
        <a class="lt-button" href="/year" data-site-link>返回「那一年」索引</a>
        <a class="lt-button lt-button-secondary" href="/year/755" data-site-link>查看 755 年切片</a>
        <a class="lt-button lt-button-secondary" href="/year/-221" data-site-link>查看前 221 年切片</a>
      </div>
    </section>
  </main>`;
}

export function yearDirectoryPage(library: SiteLibrary): string {
  return `<main class="lt-page lt-year-page lt-year-directory-page" id="main-content" tabindex="-1">
    ${pageBanner({
      image: 'events',
      title: '那一年 · 历史共时切片',
      subtitle:
        '输入任意公元年份或帝王年号，横切同一历史瞬间：当朝政权年号、当年发生与持续中的大事、以及同世在世人物与年龄。',
      breadcrumb: `<p class="lt-page-banner-breadcrumb"><a href="/" data-site-link>兰台</a> / 那一年</p>`,
      body: yearJumpForm(),
    })}
    <section class="lt-section" aria-labelledby="year-curated-title">
      ${sectionHeading('精选历史切片', {
        id: 'year-curated-title',
        description: '挑选转折性年份进入共时显微镜，观察同一时刻的历史横截面。',
      })}
      <div class="lt-year-slices-grid">
        ${CURATED_YEAR_SLICES.map((slice) => curatedSliceCard(slice, library)).join('')}
      </div>
      <p class="lt-year-section-more"><a href="/compare" data-site-link>想把同一时刻的人物并排细看？前往自由对比台 →</a></p>
    </section>
  </main>`;
}

function buildYearSharePayload(
  snapshot: YearSnapshot,
  filteredPeople: YearLivingPerson[],
  library: SiteLibrary,
  urlPath: string,
): YearShareCardPayload {
  const yearLabel = snapshot.label.startsWith('前') ? `公元${snapshot.label}` : `公元 ${snapshot.label}`;
  const reignTitles = snapshot.reigns.map(
    (r) =>
      `${polityName(library, r.polity)} · ${r.name}${r.reignYear === 1 ? '元年' : `第 ${r.reignYear} 年`}（${r.rulerName}）`,
  );
  const allEvents = [...snapshot.started, ...snapshot.ongoing];
  const events = allEvents.slice(0, 4).map((ev) => {
    const phase = ev.year === snapshot.year ? '当年立始' : `跨年持续（${formatEventRange(ev)}）`;
    const meta = [phase, ev.place, ev.desc?.split('\n')[0]?.trim()].filter(Boolean).join(' · ');
    return {
      title: ev.display || ev.name,
      meta: meta || undefined,
    };
  });
  const people = filteredPeople.slice(0, 8).map((item) => {
    const ageText =
      item.ageAccuracy === 'approx'
        ? `约 ${item.actualAge} 岁`
        : item.ageAccuracy === 'disputed'
          ? `${item.actualAge} 岁（异说）`
          : `${item.actualAge} 岁`;
    const polities = (item.person.polity ?? []).map((id) => polityName(library, id)).join('、');
    const meta = [item.person.title, polities].filter(Boolean).join(' · ');
    return {
      name: item.person.display || item.person.name,
      ageText,
      meta: meta || undefined,
    };
  });
  const sourceSet = new Set<string>();
  for (const ev of allEvents) {
    for (const s of ev.sources) {
      sourceSet.add(s.part ? `${s.work}·${s.part}` : s.work);
    }
  }
  const sources = [...sourceSet].slice(0, 6);
  if (sources.length === 0) {
    sources.push('据兰台年号词表、事件索引与人物生卒口径汇算');
  }

  return {
    kind: 'year',
    year: snapshot.year,
    yearLabel,
    reignTitles,
    events,
    people,
    sources,
    urlPath,
  };
}

export function yearSnapshotPage(rawYear: string, library: SiteLibrary, search: string): string {
  const trimmed = rawYear.trim();
  const parsed = /^-?\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
  if (!Number.isSafeInteger(parsed) || parsed === 0) {
    return invalidYearPage(rawYear);
  }

  const snapshot = buildYearSnapshot(parsed, library);
  const query = new URLSearchParams(search);
  const activities = [...new Map(library.people.map((person) => [person.id, person])).values()].flatMap((person) =>
    (person.activityPoints ?? [])
      .filter((point) => point.year === parsed)
      .map((point) => {
        const when =
          point.yearAccuracy === 'approx' ? '（约年）' : point.yearAccuracy === 'disputed' ? '（系年有异说）' : '';
        return `<li><a href="/people/${encodeURIComponent(person.id)}#experience-${encodeURIComponent(point.id)}" data-site-link>${escapeHtml(person.display || person.name)}：${escapeHtml(point.label)}${when}</a></li>`;
      }),
  );
  const rawCategory = query.get('category')?.trim() ?? '';
  const validCategory = rawCategory && snapshot.categoryStats.some((stat) => stat.id === rawCategory);
  const invalidCategoryNotice =
    rawCategory && !validCategory
      ? `<aside class="lt-notice" role="status">当前年份没有「${escapeHtml(categoryName(library, rawCategory))}」分类的在世人物记录，已展示全部在世人物。</aside>`
      : '';

  const filteredPeople = validCategory
    ? snapshot.livingPeople.filter((item) => item.categories.includes(rawCategory))
    : snapshot.livingPeople;

  const topCompareIds = filteredPeople.slice(0, 4).map((item) => item.person.id);
  const compareTopHref =
    topCompareIds.length >= 2 ? `/compare?people=${topCompareIds.map((id) => encodeURIComponent(id)).join(',')}` : '';

  const timelineFrom = shiftYear(snapshot.year, -30);
  const timelineTo = shiftYear(snapshot.year, 30);
  const nearbyTimelineHref = `/timeline?line=history&from=${timelineFrom}&to=${timelineTo}`;

  const totalEvents = snapshot.started.length + snapshot.ongoing.length;
  const reignSummary = snapshot.reigns.length ? `${snapshot.reigns.length} 个政权年号` : '无在位年号记录';
  const sharePath = validCategory
    ? `/year/${snapshot.year}?category=${encodeURIComponent(rawCategory)}`
    : `/year/${snapshot.year}`;
  const yearPayload = buildYearSharePayload(snapshot, filteredPeople, library, sharePath);

  return `<main class="lt-page lt-year-page lt-year-snapshot-page" id="main-content" tabindex="-1">
    ${pageBanner({
      image: 'events',
      title: `${snapshot.label} · 那一年`,
      subtitle: `${totalEvents} 条事件 · ${snapshot.livingPeople.length} 位在世人物 · ${reignSummary}`,
      breadcrumb: `<p class="lt-page-banner-breadcrumb"><a href="/" data-site-link>兰台</a> / <a href="/year" data-site-link>那一年</a> / ${escapeHtml(snapshot.label)}</p>`,
      actions: `<a class="lt-button lt-button-secondary" href="${escapeHtml(nearbyTimelineHref)}" data-timeline-link>${icon('timeline')}<span>查看附近年表</span></a><button type="button" class="lt-button lt-button-secondary" data-share-card="year" data-share-payload="${escapeHtml(JSON.stringify(yearPayload))}">生成年份分享卡</button>`,
    })}
    <nav class="lt-year-nav" aria-label="年份切换与快速跳转">
      ${yearStepLinks(snapshot)}
      ${yearJumpForm(String(snapshot.year))}
    </nav>

    <section class="lt-section lt-year-events-section" aria-labelledby="year-events-title">
      <h2 id="year-events-title">当年事件</h2>
      ${
        totalEvents
          ? `<div class="lt-year-events-grid">${yearEventGroup('started', snapshot.started)}${yearEventGroup('ongoing', snapshot.ongoing)}</div>`
          : '<p class="lt-empty">这一年暂无收录的事件。</p>'
      }
    </section>

    <section class="lt-section lt-year-reigns-section" aria-labelledby="year-reigns-title">
      <h2 id="year-reigns-title">当年政权与年号</h2>
      ${
        snapshot.reigns.length
          ? `<ul class="lt-year-reign-list">${snapshot.reigns.map((reign) => renderReignItem(reign, library)).join('')}</ul>`
          : `<p class="lt-empty">该年暂无已录入的年号纪年（中国年号制度始于前 140 年汉武帝建元元年，或该时期资料尚未补齐）。</p>`
      }
    </section>

    ${activities.length ? `<section class="lt-section" aria-labelledby="year-activities"><h2 id="year-activities">当年见于记载的人物活动</h2><ul>${activities.join('')}</ul></section>` : ''}

    <section class="lt-section lt-year-people-section" aria-labelledby="year-people-title">
      <div class="lt-section-heading">
        <div>
          <h2 id="year-people-title">当年在世人物 <span>${filteredPeople.length}</span></h2>
          <p>按实岁从长到幼排列；实岁与虚岁均依生年精度标注。</p>
        </div>
        <div class="lt-year-people-head-actions">
          ${
            compareTopHref
              ? `<a class="lt-button" href="${escapeHtml(compareTopHref)}" data-site-link>在对比台对比前 ${topCompareIds.length} 人 ${icon('arrow-right')}</a>`
              : ''
          }
          <a class="lt-button lt-button-secondary" href="${escapeHtml(nearbyTimelineHref)}" data-timeline-link>前往年代相近时间轴</a>
        </div>
      </div>
      ${invalidCategoryNotice}
      ${
        snapshot.categoryStats.length
          ? `<nav class="lt-year-category-chips" aria-label="按身份分类过滤在世人物">
              <a href="/year/${snapshot.year}#year-people-title" data-site-link ${!validCategory ? 'aria-current="page"' : ''}>全部（${snapshot.livingPeople.length}）</a>
              ${snapshot.categoryStats
                .map(
                  (stat) =>
                    `<a href="/year/${snapshot.year}?category=${encodeURIComponent(stat.id)}#year-people-title" data-site-link ${
                      validCategory && rawCategory === stat.id ? 'aria-current="page"' : ''
                    }>${escapeHtml(stat.name)}（${stat.count}）</a>`,
                )
                .join('')}
            </nav>`
          : ''
      }
      ${
        filteredPeople.length
          ? `<div class="lt-year-people-grid" data-reading-links>${filteredPeople.map((item) => renderLivingPersonItem(item, library)).join('')}</div>`
          : '<p class="lt-empty">该年份暂无生卒明确且可定位的在世人物记录。</p>'
      }
    </section>
  </main>`;
}
