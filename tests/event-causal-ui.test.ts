import assert from 'node:assert/strict';
import test from 'node:test';

import type { SiteLibrary } from '../src/site/data';
import { renderEventDetail } from '../src/site/event';
import type { EventDetail, EventRecord } from '../src/types';
import { catalog, event, eventLine } from './fixtures';

function buildLibrary(records: EventRecord[]): SiteLibrary {
  return {
    catalog: catalog(),
    people: [],
    events: [
      eventLine({
        id: 'history',
        title: '历史事件',
        events: records,
      }),
    ],
    collections: [],
    eras: [],
    failures: [],
  };
}

function buildDetail(overrides: Partial<EventDetail> & { id: string }): EventDetail {
  return {
    ...event(overrides),
    contractVersion: 1,
    children: [],
    components: [],
    personRecords: [],
    collections: [],
    ...overrides,
  };
}

test('event-causal-ui: 同时有 causes 与 consequences 时渲染两组链接、年份（升序）与锚点', () => {
  const causeEarly = event({
    id: 'cause-early',
    name: '早因事件',
    display: '早因事件',
    type: 'political',
    year: 742,
    desc: '早期前因第一段。\n第二段补充细节。',
  });
  const causeLate = event({
    id: 'cause-late',
    name: '近因事件',
    display: '近因事件',
    type: 'institutional',
    year: 750,
    desc: '较晚前因摘要。',
  });
  const conseqLate = event({
    id: 'conseq-late',
    name: '远期后果',
    display: '远期后果',
    type: 'institutional',
    year: 780,
    desc: '远期制度变革。',
  });
  const conseqEarly = event({
    id: 'conseq-early',
    name: '直接后果',
    display: '直接后果',
    type: 'rebellion',
    year: 756,
    desc: '次年突发变故。',
  });
  const current = buildDetail({
    id: 'center-event',
    name: '核心事件',
    display: '核心事件',
    type: 'rebellion',
    year: 755,
    endYear: 763,
    result: '产生深远影响',
    causes: ['cause-late', 'cause-early', 'cause-late', 'missing-cause-id'],
    consequences: ['conseq-late', 'conseq-early', 'missing-conseq-id'],
  });

  const html = renderEventDetail(current, buildLibrary([causeEarly, causeLate, current, conseqEarly, conseqLate]));

  assert.match(html, /id="event-causality"/);
  assert.match(html, /aria-labelledby="event-causality-title"/);
  assert.match(
    html,
    /<h2 id="event-causality-title">[\s\S]*前因与后续[\s\S]*<span class="lt-event-count">4<\/span><\/h2>/,
  );
  assert.match(html, /data-causality-role="causes"/);
  assert.match(html, /data-causality-role="consequences"/);
  assert.match(
    html,
    /<h3 id="event-causality-causes-title"><span>直接前因<\/span><span class="lt-event-count">2<\/span><\/h3>/,
  );
  assert.match(
    html,
    /<h3 id="event-causality-consequences-title"><span>后续事件<\/span><span class="lt-event-count">2<\/span><\/h3>/,
  );
  assert.match(html, /lt-event-causality-grid is-split/);

  // 两组可点击事件链接、年份、类型与摘要均正确渲染，且无效 ID 已过滤
  assert.match(html, /href="\/events\/cause-early"[^>]*>早因事件<\/a>/);
  assert.match(html, /href="\/events\/cause-late"[^>]*>近因事件<\/a>/);
  assert.match(html, /href="\/events\/conseq-early"[^>]*>直接后果<\/a>/);
  assert.match(html, /href="\/events\/conseq-late"[^>]*>远期后果<\/a>/);
  assert.match(html, /742 年/);
  assert.match(html, /750 年/);
  assert.match(html, /756 年/);
  assert.match(html, /780 年/);
  assert.match(html, /早期前因第一段。/);
  assert.equal(html.includes('第二段补充细节。'), false);
  assert.equal(html.includes('missing-cause-id'), false);
  assert.equal(html.includes('missing-conseq-id'), false);

  // 按年份升序排序（早因在前、近因在后；直接后果在前、远期后果在后）
  assert.ok(html.indexOf('href="/events/cause-early"') < html.indexOf('href="/events/cause-late"'));
  assert.ok(html.indexOf('href="/events/conseq-early"') < html.indexOf('href="/events/conseq-late"'));

  // 桌面左侧锚点栏与移动端折叠导航均包含前因与后续锚点
  const anchorMatches = html.match(/href="#event-causality"/g) ?? [];
  assert.equal(anchorMatches.length, 2);
  assert.match(html, /<a class="lt-event-anchor" href="#event-causality">[\s\S]*<span>前因与后续<\/span><\/a>/);
});

test('event-causal-ui: 仅有单侧（如只有 consequences）时只渲染对应组', () => {
  const conseq = event({
    id: 'only-conseq',
    name: '后续改革',
    display: '后续改革',
    type: 'institutional',
    year: 780,
    desc: '催生后续制度改革。',
  });
  const current = buildDetail({
    id: 'anshi-sample',
    name: '安史样本',
    display: '安史样本',
    year: 755,
    consequences: ['only-conseq'],
  });

  const html = renderEventDetail(current, buildLibrary([current, conseq]));

  assert.match(html, /id="event-causality"/);
  assert.match(html, /data-causality-role="consequences"/);
  assert.equal(html.includes('data-causality-role="causes"'), false);
  assert.equal(html.includes('直接前因'), false);
  assert.equal(html.includes('is-split'), false);
  assert.match(html, /href="\/events\/only-conseq"[^>]*>后续改革<\/a>/);
  assert.match(html, /href="#event-causality"/);
});

test('event-causal-ui: causes 与 consequences 均为空或全为无效 ID 时不渲染因果区块和锚点', () => {
  const emptyEvent = buildDetail({
    id: 'isolated-event',
    name: '孤立事件',
    display: '孤立事件',
    year: 600,
  });
  const emptyHtml = renderEventDetail(emptyEvent, buildLibrary([emptyEvent]));

  assert.equal(emptyHtml.includes('id="event-causality"'), false);
  assert.equal(emptyHtml.includes('href="#event-causality"'), false);
  assert.equal(emptyHtml.includes('前因与后续'), false);

  const invalidOnlyEvent = buildDetail({
    id: 'invalid-ref-event',
    name: '无效引用事件',
    display: '无效引用事件',
    year: 601,
    causes: ['non-existent-1'],
    consequences: ['non-existent-2'],
  });
  const invalidHtml = renderEventDetail(invalidOnlyEvent, buildLibrary([invalidOnlyEvent]));

  assert.equal(invalidHtml.includes('id="event-causality"'), false);
  assert.equal(invalidHtml.includes('href="#event-causality"'), false);
});

test('event-causal-ui: 标题与摘要中的 HTML 特殊字符正确转义', () => {
  const xssTitle = '<script>alert("title")</script> & 战端';
  const xssDesc = '<img src=x onerror=alert(1)> "引文" & \'注释\'';
  const cause = event({
    id: 'xss-cause',
    name: xssTitle,
    display: xssTitle,
    type: 'political',
    year: 740,
    desc: xssDesc,
  });
  const current = buildDetail({
    id: 'safe-target',
    name: '目标事件',
    display: '目标事件',
    year: 750,
    causes: ['xss-cause'],
  });

  const html = renderEventDetail(current, buildLibrary([cause, current]));

  assert.equal(html.includes('<script>'), false);
  assert.equal(html.includes('<img src=x'), false);
  assert.ok(html.includes('&lt;script&gt;alert(&quot;title&quot;)&lt;/script&gt; &amp; 战端'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt; &quot;引文&quot; &amp; &#39;注释&#39;'));
});
