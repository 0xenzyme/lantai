import type { Accuracy, EventRecord } from '../types';
import { pageBanner } from './banner';
import { credibilityBadge, entityLink, eventDates, lifeDates, type CredibilityTier } from './components';
import { categoryName, personName, polityName, type SiteLibrary } from './data';
import { escapeHtml } from './escape';
import { formatYear } from './format';
import { icon } from './icons';
import type { CompareShareCardPayload } from './share-cards';
import {
  buildComparison,
  MAX_COMPARE_PEOPLE,
  MAX_RELATION_HOPS,
  shiftYear,
  yearSpan,
  type ComparePersonEntry,
  type ComparisonResult,
  type RelationPathResult,
} from './synchronicity';

interface ComparePreset {
  title: string;
  subtitle: string;
  people: readonly string[];
}

const COMPARE_PRESETS: readonly ComparePreset[] = [
  {
    title: '苏轼 vs 王安石',
    subtitle: '熙宁变法中的政见交锋与文坛双璧',
    people: ['su-shi', 'wang-anshi'],
  },
  {
    title: '曹操 vs 刘备 vs 孙权',
    subtitle: '汉末三国鼎立者的生命交叠与战役交集',
    people: ['cao-cao', 'liu-bei', 'sun-quan'],
  },
  {
    title: '李白 vs 杜甫 vs 高适',
    subtitle: '盛唐诗坛与安史之乱前后的同代交游',
    people: ['li-bai', 'du-fu', 'gao-shi'],
  },
  {
    title: '卫青 vs 霍去病 vs 李广',
    subtitle: '西汉武帝朝漠北、河西战场的名将对照',
    people: ['wei-qing', 'huo-qubing', 'li-guang'],
  },
];

function accuracyBadge(accuracy: Accuracy, unknownLabel = '年份未详'): string {
  if (accuracy === 'unknown') return credibilityBadge('disputed', unknownLabel);
  return credibilityBadge(accuracy as CredibilityTier);
}

function parsePeopleQuery(search: string): { ids: string[]; truncated: boolean } {
  const query = new URLSearchParams(search);
  const unique: string[] = [];
  let truncated = false;
  for (const raw of query.getAll('people')) {
    for (const part of raw.split(',')) {
      const id = part.trim();
      if (!id || unique.includes(id)) continue;
      if (unique.length >= MAX_COMPARE_PEOPLE) {
        truncated = true;
        continue;
      }
      unique.push(id);
    }
  }
  return { ids: unique, truncated };
}

function presetCard(preset: ComparePreset): string {
  const href = `/compare?people=${preset.people.map((id) => encodeURIComponent(id)).join(',')}`;
  return `<article class="lt-compare-preset-card">
    <a href="${href}" data-site-link>
      <h3>${escapeHtml(preset.title)}</h3>
      <p>${escapeHtml(preset.subtitle)}</p>
      <span class="lt-compare-preset-cta">立即对比 ${icon('arrow-right')}</span>
    </a>
  </article>`;
}

function renderSelectedChip(entry: ComparePersonEntry, library: SiteLibrary): string {
  const { person } = entry;
  const name = person.display || person.name;
  const primaryCat = person.primary ?? person.categories?.[0];
  const polities = (person.polity ?? []).map((id) => polityName(library, id)).join('、');
  const life = lifeDates({
    birth: entry.birth,
    birthAccuracy: entry.birthAccuracy,
    death: entry.death,
    deathAccuracy: entry.deathAccuracy,
  });
  return `<li class="lt-compare-chip" data-compare-id="${escapeHtml(person.id)}">
    <div class="lt-compare-chip-copy">
      <div class="lt-compare-chip-head">
        ${entityLink('person', person.id, name, 'lt-compare-chip-name')}
        ${primaryCat ? `<span class="lt-tag">${escapeHtml(categoryName(library, primaryCat))}</span>` : ''}
        ${polities ? `<span class="lt-tag lt-compare-chip-polity">${escapeHtml(polities)}</span>` : ''}
      </div>
      <span class="lt-data lt-compare-chip-life">${life}</span>
    </div>
    <button type="button" class="lt-compare-chip-remove" data-compare-remove="${escapeHtml(person.id)}" aria-label="从对比台移除 ${escapeHtml(name)}">移除 ×</button>
  </li>`;
}

function missingOverlapReason(people: readonly ComparePersonEntry[]): string {
  const latestBirth = Math.max(...people.map((entry) => entry.birth ?? -Infinity));
  const earliestDeath = Math.min(...people.map((entry) => entry.death ?? Infinity));
  return latestBirth > earliestDeath ? '没有重叠' : '生卒记载不全，无法确定';
}

function buildCompareSharePayload(comparison: ComparisonResult, library: SiteLibrary): CompareShareCardPayload {
  const names = comparison.people.map((entry) => entry.person.display || entry.person.name);
  const title = names.length <= 4 ? names.join(' · ') : `${names.slice(0, 4).join(' · ')} 等 ${names.length} 人`;
  const overlapSummary = comparison.commonOverlap
    ? `全体共同在世区间：${formatYear(comparison.commonOverlap.from)} — ${formatYear(
        comparison.commonOverlap.to,
      )}（跨度 ${comparison.commonOverlap.span} 年，含首尾 ${comparison.commonOverlap.inclusiveYears} 年）；共同直接参与 ${comparison.sharedParticipatedEvents.length} 项事件，同世大事件 ${comparison.sharedLifetimeEvents.length} 项。`
    : `全体共同在世区间：${missingOverlapReason(comparison.people)}；共同直接参与 ${comparison.sharedParticipatedEvents.length} 项事件。`;

  const people = comparison.people.slice(0, 8).map((entry) => ({
    name: entry.person.display || entry.person.name,
    birth: entry.birth,
    death: entry.death,
    lifeText: lifeDates({
      birth: entry.birth,
      birthAccuracy: entry.birthAccuracy,
      death: entry.death,
      deathAccuracy: entry.deathAccuracy,
    }),
    highlight: entry.person.title || undefined,
  }));

  const highlights: string[] = [];
  for (const shared of comparison.sharedParticipatedEvents.slice(0, 2)) {
    const who = shared.participantIds.map((id) => personName(library, id)).join('、');
    highlights.push(`共同参与「${shared.event.display || shared.event.name}」（${eventDates(shared.event)} · ${who}）`);
  }
  for (const path of comparison.relationPaths.filter((p) => p.connected).slice(0, 2)) {
    const fromName = personName(library, path.fromId);
    const toName = personName(library, path.toId);
    const edgeTypes = [...new Set(path.steps.map((s) => s.edge.type))].join(' → ');
    highlights.push(
      `${fromName} ↔ ${toName}：${path.hops === 1 ? '1 跳直接关系' : `${path.hops} 跳路径`}${edgeTypes ? `（${edgeTypes}）` : ''}`,
    );
  }
  for (const pair of comparison.pairwiseOverlaps.filter((p) => p.overlap !== null)) {
    if (highlights.length >= 5) break;
    const aName = personName(library, pair.aId);
    const bName = personName(library, pair.bId);
    highlights.push(
      `${aName} 与 ${bName} 共存区间：${formatYear(pair.overlap!.from, 'exact', false)}—${formatYear(pair.overlap!.to)}（${pair.overlap!.inclusiveYears} 年）`,
    );
  }

  const sourceSet = new Set<string>();
  for (const shared of comparison.sharedParticipatedEvents) {
    for (const s of shared.event.sources) {
      sourceSet.add(s.part ? `${s.work}·${s.part}` : s.work);
    }
  }
  const sources = [...sourceSet].slice(0, 5);
  if (sources.length === 0) {
    sources.push('据兰台人物生卒年表、显式关系图谱与共同纪事索引汇算');
  }

  const urlPath = `/compare?people=${comparison.personIds.map((id) => encodeURIComponent(id)).join(',')}`;

  return {
    kind: 'compare',
    title,
    overlapSummary,
    axisStart: comparison.timelineRange?.minYear,
    axisEnd: comparison.timelineRange?.maxYear,
    people,
    highlights: highlights.slice(0, 5),
    sources,
    urlPath,
  };
}

function renderToolbar(comparison: ComparisonResult, library: SiteLibrary): string {
  const atLimit = comparison.personIds.length >= MAX_COMPARE_PEOPLE;
  const currentCsv = comparison.personIds.join(',');
  const canSaveOrShare = comparison.people.length >= 2;
  const compareLabels = comparison.people.map((entry) => entry.person.display || entry.person.name);
  const comparePayload = canSaveOrShare ? buildCompareSharePayload(comparison, library) : null;
  return `<section class="lt-section lt-compare-toolbar" aria-labelledby="compare-picker-title">
    <div class="lt-compare-toolbar-head">
        <h2 id="compare-picker-title">对比人物（${comparison.personIds.length} / ${MAX_COMPARE_PEOPLE}）</h2>
        <p class="lt-section-note">选两位人物即可对比，最多 ${MAX_COMPARE_PEOPLE} 位。</p>
    </div>

    <form class="lt-compare-picker" data-compare-picker data-compare-current="${escapeHtml(currentCsv)}" role="search" aria-label="添加对比人物">
      <label for="compare-person-input">添加人物到对比台</label>
      <div class="lt-compare-picker-box">
        <input
          id="compare-person-input"
          type="search"
          autocomplete="off"
          data-compare-input
          placeholder="${atLimit ? `已达 ${MAX_COMPARE_PEOPLE} 人对比上限` : '姓名、字号或拼音'}"
          ${atLimit ? 'disabled' : ''}
        />
        <button type="submit" class="lt-button" ${atLimit ? 'disabled' : ''}>添加</button>
      </div>
      <ul class="lt-compare-suggestions" data-compare-suggestions aria-label="候选人物"></ul>
      <p class="lt-compare-picker-status" data-compare-status role="status" aria-live="polite"></p>
    </form>

    ${
      comparison.people.length
        ? `<ul class="lt-compare-chips" aria-label="已选对比人物">${comparison.people
            .map((entry) => renderSelectedChip(entry, library))
            .join('')}</ul>`
        : ''
    }
    ${
      comparison.people.length
        ? `<div class="lt-compare-toolbar-actions">
        ${
          canSaveOrShare && comparePayload
            ? `<button type="button" class="lt-button lt-button-secondary" data-study-save-compare data-compare-ids="${escapeHtml(currentCsv)}" data-compare-labels="${escapeHtml(JSON.stringify(compareLabels))}">保存到书房</button><button type="button" class="lt-button lt-button-secondary" data-share-card="compare" data-share-payload="${escapeHtml(JSON.stringify(comparePayload))}">生成对比分享卡</button>`
            : ''
        }
        <button type="button" class="lt-button lt-button-secondary" data-compare-copy>复制对比链接</button>
        <a class="lt-button lt-button-secondary" href="/compare" data-site-link>清空重选</a>
        <span class="lt-compare-copy-status" data-compare-copy-status role="status" aria-live="polite"></span>
      </div>`
        : ''
    }
  </section>`;
}

function renderLifelinesPanel(comparison: ComparisonResult): string {
  const dated = comparison.people.filter(
    (entry): entry is ComparePersonEntry & { birth: number; death: number } =>
      entry.birth !== undefined && entry.death !== undefined,
  );
  const incomplete = comparison.people.filter((entry) => entry.birth === undefined || entry.death === undefined);

  const range = comparison.timelineRange;
  const totalSpan = range ? Math.max(1, yearSpan(range.minYear, range.maxYear)) : 1;
  const position = (year: number): number => {
    if (!range) return 0;
    return Math.max(0, Math.min(100, (yearSpan(range.minYear, year) / totalSpan) * 100));
  };
  const ticks = range
    ? [
        ...new Set(
          Array.from({ length: 5 }, (_, index) =>
            shiftYear(range.minYear, Math.round((yearSpan(range.minYear, range.maxYear) * index) / 4)),
          ),
        ),
      ]
    : [];

  const commonOverlapBanner = comparison.commonOverlap
    ? `<div class="lt-compare-overlap-summary is-overlapping">
        <strong>全体共同在世区间：${escapeHtml(formatYear(comparison.commonOverlap.from))} — ${escapeHtml(
          formatYear(comparison.commonOverlap.to),
        )}</strong>
        <span>跨度 ${comparison.commonOverlap.span} 年（含首尾共 ${comparison.commonOverlap.inclusiveYears} 个年份）</span>
        <a href="/year/${comparison.commonOverlap.from}" data-site-link>切片：${escapeHtml(formatYear(comparison.commonOverlap.from))} ${icon('arrow-right')}</a>
      </div>`
    : `<div class="lt-compare-overlap-summary is-disjoint">
        <strong>全体共同在世区间：${missingOverlapReason(comparison.people)}</strong>
      </div>`;

  const overlapBand =
    comparison.commonOverlap && range
      ? `<div class="lt-compare-overlap-area" aria-hidden="true"><div class="lt-compare-overlap-band" style="left:${position(comparison.commonOverlap.from).toFixed(2)}%;width:${Math.max(
          0.6,
          position(comparison.commonOverlap.to) - position(comparison.commonOverlap.from),
        ).toFixed(2)}%"></div></div>`
      : '';

  const chart =
    dated.length && range
      ? `<div class="lt-compare-lifeline-chart">
          <div class="lt-compare-axis" aria-hidden="true">
            ${ticks
              .map(
                (y, idx) =>
                  `<span class="${idx === ticks.length - 1 ? 'is-end' : ''}" style="left:${position(y).toFixed(2)}%">${escapeHtml(
                    formatYear(y, 'exact', false),
                  )}</span>`,
              )
              .join('')}
          </div>
          <div class="lt-compare-lifeline-rows">
            ${overlapBand}
            ${dated
              .map((entry) => {
                const name = entry.person.display || entry.person.name;
                const left = position(entry.birth);
                const width = Math.max(1.5, position(entry.death) - left);
                const lifespanText = entry.lifespan !== undefined ? `相隔 ${entry.lifespan} 年` : '';
                return `<div class="lt-compare-lifeline-row">
                  <div class="lt-compare-lifeline-label">
                    ${entityLink('person', entry.person.id, name)}
                    <div class="lt-compare-lifeline-meta">
                      <span class="lt-data">${escapeHtml(formatYear(entry.birth, entry.birthAccuracy, false))}—${escapeHtml(
                        formatYear(entry.death, entry.deathAccuracy),
                      )}</span>
                      ${lifespanText ? `<span class="lt-muted">${escapeHtml(lifespanText)}</span>` : ''}
                    </div>
                    <div class="lt-compare-lifeline-badges">
                      <span>生：${accuracyBadge(entry.birthAccuracy, '生年未详')}</span>
                      <span>卒：${accuracyBadge(entry.deathAccuracy, '卒年未详')}</span>
                    </div>
                  </div>
                  <div class="lt-compare-lifeline-track">
                    <span class="lt-compare-lifeline-bar" style="left:${left.toFixed(2)}%;width:${width.toFixed(2)}%" title="${escapeHtml(
                      `${name}：${formatYear(entry.birth, entry.birthAccuracy)} — ${formatYear(entry.death, entry.deathAccuracy)}`,
                    )}"></span>
                  </div>
                </div>`;
              })
              .join('')}
          </div>
        </div>`
      : '<p class="lt-empty">所选人物均缺少完整生卒年份，暂无法绘制水平生命条。</p>';

  const nameMap = new Map(
    comparison.people.map((entry) => [entry.person.id, entry.person.display || entry.person.name]),
  );
  const pairwiseList = `<div class="lt-compare-pairwise">
    <h3>两两生命重叠</h3>
    <ul>
      ${comparison.pairwiseOverlaps
        .map((pair) => {
          const aName = nameMap.get(pair.aId) ?? pair.aId;
          const bName = nameMap.get(pair.bId) ?? pair.bId;
          return `<li><span>${escapeHtml(aName)} ↔ ${escapeHtml(bName)}</span><strong>${
            pair.overlap
              ? `${escapeHtml(formatYear(pair.overlap.from, 'exact', false))}—${escapeHtml(
                  formatYear(pair.overlap.to),
                )}（共 ${pair.overlap.inclusiveYears} 年）`
              : missingOverlapReason(
                  comparison.people.filter((entry) => [pair.aId, pair.bId].includes(entry.person.id)),
                )
          }</strong></li>`;
        })
        .join('')}
    </ul>
  </div>`;

  const incompleteList = incomplete.length
    ? `<aside class="lt-compare-incomplete">
        <h3>生卒记载不全的人物</h3>
        <ul>
          ${incomplete
            .map((entry) => {
              const name = entry.person.display || entry.person.name;
              const birthText =
                entry.birth !== undefined ? `生于 ${formatYear(entry.birth, entry.birthAccuracy)}` : '生年不详';
              const deathText =
                entry.death !== undefined ? `卒于 ${formatYear(entry.death, entry.deathAccuracy)}` : '卒年不详';
              return `<li>${entityLink('person', entry.person.id, name)}：<span class="lt-data">${escapeHtml(
                `${birthText} · ${deathText}`,
              )}</span> ${accuracyBadge(entry.birthAccuracy, '生年未详')} ${accuracyBadge(
                entry.deathAccuracy,
                '卒年未详',
              )}</li>`;
            })
            .join('')}
        </ul>
      </aside>`
    : '';

  return `<section class="lt-section lt-compare-lifelines" aria-labelledby="compare-lifelines-title">
    <div class="lt-section-heading">
      <div>
        <h2 id="compare-lifelines-title">生命条与重叠区间</h2>
        <p>每条横带代表一人的一生，底色标出所有人同时在世的年份。</p>
      </div>
    </div>
    ${commonOverlapBanner}
    ${chart}
    ${incompleteList}
    ${pairwiseList}
  </section>`;
}

/** 余项留在本组原位；合上后仍从同一处继续阅读。 */
function eventDisclosure(remaining: number, content: string): string {
  return `<details class="lt-compare-more-events">
    <summary><span class="lt-compare-expand">展开其余 ${remaining} 项</span><span class="lt-compare-collapse">收起 ${remaining} 项</span></summary>
    ${content}
  </details>`;
}

function renderMilestonesPanel(comparison: ComparisonResult): string {
  return `<section class="lt-section lt-compare-milestones" aria-labelledby="compare-milestones-title">
    <div class="lt-section-heading">
      <div>
        <h2 id="compare-milestones-title">同龄对照表</h2>
        <p>按实岁对照每个人当时的年份与大事。</p>
      </div>
    </div>
    <div class="lt-compare-table-wrap" role="group" aria-label="横向查看同龄对照表" tabindex="0">
      <table class="lt-compare-table" aria-labelledby="compare-milestones-title">
        <thead>
          <tr>
            <th scope="col">年龄</th>
            ${comparison.people
              .map(
                (entry) =>
                  `<th scope="col">${entityLink('person', entry.person.id, entry.person.display || entry.person.name)}</th>`,
              )
              .join('')}
          </tr>
        </thead>
        <tbody>
          ${comparison.milestones
            .map(
              (row) => `<tr>
                <th scope="row">${row.age} 岁</th>
                ${row.entries
                  .map((cell) => {
                    if (cell.year === undefined) {
                      return `<td><span class="lt-muted">生年不详</span></td>`;
                    }
                    const yearLink = `<a class="lt-compare-milestone-year" href="/year/${cell.year}" data-site-link>${escapeHtml(
                      formatYear(cell.year),
                    )}</a>`;
                    if (!cell.alive) {
                      return `<td>${yearLink}<span class="lt-muted">（已故）</span></td>`;
                    }
                    const links = cell.events.map(
                      (ev) => `<li>${entityLink('event', ev.id, ev.display || ev.name)}</li>`,
                    );
                    const list = (items: string[]) => `<ul class="lt-compare-milestone-events">${items.join('')}</ul>`;
                    return `<td>
                      <div class="lt-compare-milestone-head">${yearLink}</div>
                      ${links.length ? list(links.slice(0, 3)) : '<span class="lt-muted">当年无收录大事件</span>'}
                      ${links.length > 3 ? eventDisclosure(links.length - 3, list(links.slice(3))) : ''}
                    </td>`;
                  })
                  .join('')}
              </tr>`,
            )
            .join('')}
        </tbody>
      </table>
    </div>
  </section>`;
}

function renderSharedEventsPanel(comparison: ComparisonResult, library: SiteLibrary): string {
  const row = (event: EventRecord, participantIds: string[] = []) => `<li>
    <div class="lt-compare-event-heading"><h4>${entityLink('event', event.id, event.display || event.name)}</h4>
      <span class="lt-data">${escapeHtml(eventDates(event))}</span></div>
    ${participantIds.length ? `<p class="lt-compare-participants">直接参与：${participantIds.map((id) => entityLink('person', id, personName(library, id))).join('、')}</p>` : ''}
  </li>`;
  const participated = [...comparison.sharedParticipatedEvents]
    .sort(
      (a, b) =>
        b.participantIds.length - a.participantIds.length ||
        b.event.importance - a.event.importance ||
        a.event.year - b.event.year,
    )
    .map(({ event, participantIds }) => row(event, participantIds));
  const background = comparison.sharedLifetimeEvents.map((event) => row(event));
  const renderGroup = (items: string[]) => {
    const list = (entries: string[]) => `<ul class="lt-compare-event-list">${entries.join('')}</ul>`;
    return list(items.slice(0, 3)) + (items.length > 3 ? eventDisclosure(items.length - 3, list(items.slice(3))) : '');
  };

  return `<section class="lt-section lt-compare-events" aria-labelledby="compare-events-title">
    <div class="lt-section-heading"><h2 id="compare-events-title">共同经历事件</h2></div>
    <div class="lt-compare-events-grid">
      <div class="lt-compare-events-block">
        <h3>共同直接参与 <span>${participated.length}</span></h3>
        <p class="lt-section-note">至少两位所选人物有参与记录。</p>
        ${participated.length ? renderGroup(participated) : '<p class="lt-empty">所选人物尚无共同直接参与的已收录事件。</p>'}
      </div>
      <div class="lt-compare-events-block">
        <h3>共同在世期间大事件 <span>${background.length}</span></h3>
        <p class="lt-section-note">所有人同时在世时的时代背景，不代表他们共同参与。</p>
        ${
          comparison.commonOverlap === null
            ? `<p class="lt-empty">全体共同在世区间：${missingOverlapReason(comparison.people)}。</p>`
            : background.length
              ? renderGroup(background)
              : '<p class="lt-empty">共同在世区间内暂无其余已收录事件。</p>'
        }
      </div>
    </div>
  </section>`;
}

function renderRelationPathItem(path: RelationPathResult, library: SiteLibrary): string {
  const fromName = personName(library, path.fromId);
  const toName = personName(library, path.toId);
  if (!path.connected) {
    const reasonText =
      path.reason === 'no-graph'
        ? '关系图谱尚未载入，暂无法检索关联路径。'
        : path.reason === 'exceeds-max-hops'
          ? `在 ${MAX_RELATION_HOPS} 跳以内未找到显式关系路径。`
          : '站内显式史料关系中暂无连通路径。';
    return `<article class="lt-compare-relation-card is-disconnected">
      <div class="lt-compare-relation-pair">
        ${entityLink('person', path.fromId, fromName)}
        <span aria-hidden="true">↔</span>
        ${entityLink('person', path.toId, toName)}
        <span class="lt-tag">暂无连通</span>
      </div>
      <p class="lt-muted">${escapeHtml(reasonText)}</p>
    </article>`;
  }

  return `<article class="lt-compare-relation-card is-connected">
    <div class="lt-compare-relation-pair">
      ${entityLink('person', path.fromId, fromName)}
      <span aria-hidden="true">↔</span>
      ${entityLink('person', path.toId, toName)}
      <span class="lt-tag lt-compare-hop-badge">${path.hops === 1 ? '1 跳直接关系' : `${path.hops} 跳最短路径`}</span>
    </div>
    <ol class="lt-compare-relation-chain">
      <li class="lt-compare-chain-node">${entityLink('person', path.fromId, fromName)}</li>
      ${path.steps
        .map((step) => {
          const targetName = personName(library, step.to);
          const arrow = step.edge.directed ? (step.edge.source === step.from ? '→' : '←') : '—';
          const meta = [step.edge.type, step.edge.since !== undefined ? formatYear(step.edge.since) : '']
            .filter(Boolean)
            .join(' · ');
          return `<li class="lt-compare-chain-edge" title="${escapeHtml(step.edge.note ?? meta)}">
            <span class="lt-compare-edge-label">${escapeHtml(arrow)} ${escapeHtml(meta)}</span>
            ${step.edge.note ? `<small>${escapeHtml(step.edge.note)}</small>` : ''}
          </li>
          <li class="lt-compare-chain-node">${entityLink('person', step.to, targetName)}</li>`;
        })
        .join('')}
    </ol>
  </article>`;
}

function renderRelationsPanel(comparison: ComparisonResult, library: SiteLibrary): string {
  return `<section class="lt-section lt-compare-relations" aria-labelledby="compare-relations-title">
    <div class="lt-section-heading">
      <div>
        <h2 id="compare-relations-title">显式关系路径</h2>
        <p>仅基于站内显式史料关系，无记录不臆造连线（最多检索 ${MAX_RELATION_HOPS} 跳最短 BFS 路径）。</p>
      </div>
    </div>
    <div class="lt-compare-relations-grid">
      ${comparison.relationPaths.map((path) => renderRelationPathItem(path, library)).join('')}
    </div>
  </section>`;
}

export function comparePage(library: SiteLibrary, search: string): string {
  const { ids, truncated } = parsePeopleQuery(search);
  const comparison = buildComparison(ids, library);

  const notices: string[] = [];
  if (truncated) {
    notices.push(`对比台最多同时容纳 ${MAX_COMPARE_PEOPLE} 位人物，超出部分已忽略。`);
  }
  if (comparison.missingIds.length > 0) {
    notices.push(`未在人物库中找到以下编号，已自动跳过：${comparison.missingIds.join('、')}。`);
  }

  const noticeHtml = notices.length
    ? `<aside class="lt-notice" role="status">${escapeHtml(notices.join(' '))}</aside>`
    : '';

  const needsMore = comparison.people.length < 2;
  const guideSection = `<section class="lt-section lt-compare-guide" aria-labelledby="compare-guide-title">
    <div class="lt-section-heading">
      <div>
        <h2 id="compare-guide-title">${
          comparison.people.length === 0 ? '选择至少两位人物开始对比' : '再添加至少一位人物即可生成对比'
        }</h2>
        <p>${
          comparison.people.length === 0
            ? '在上方输入任意人物姓名加入对比台，或直接从以下历史组合切入：'
            : `当前已选中「${escapeHtml(
                comparison.people[0].person.display || comparison.people[0].person.name,
              )}」，请继续添加至少一位人物，或切换下列经典对比组合：`
        }</p>
      </div>
    </div>
    <div class="lt-compare-presets-grid">
      ${COMPARE_PRESETS.map(presetCard).join('')}
    </div>
  </section>`;

  const panels = !needsMore
    ? `<nav class="lt-compare-sections" aria-label="对比结果">
        <a href="#compare-lifelines-title">生卒重叠</a>
        <a href="#compare-milestones-title">同龄对照</a>
        <a href="#compare-events-title">共同经历</a>
        <a href="#compare-relations-title">人物关系</a>
      </nav>${renderLifelinesPanel(comparison)}${renderMilestonesPanel(comparison)}${renderSharedEventsPanel(
        comparison,
        library,
      )}${renderRelationsPanel(comparison, library)}`
    : guideSection;

  return `<main class="lt-page lt-compare-page" id="main-content" tabindex="-1">
    ${pageBanner({
      image: 'people',
      title: '自由对比台',
      subtitle: '并排比较 2 至 8 位历史人物的生命区间、同龄际遇、共同经历与显式史料关系路径。',
      breadcrumb: `<p class="lt-page-banner-breadcrumb"><a href="/" data-site-link>兰台</a> / 自由对比台</p>`,
    })}
    ${noticeHtml}
    ${renderToolbar(comparison, library)}
    ${panels}
  </main>`;
}
