import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_TIMELINE_LAYERS, parseTimelineState, timelinePath, type TimelineState } from '../src/timeline-state';
import { formatEventRange, formatLifeRange, formatYear } from '../src/site/format';

test('年表 query 保留实体、时间窗、筛选和分类状态', () => {
  const state = parseTimelineState(
    '?topic=tang&view=tianbao&person=li-bai&from=710&to=770&chip=female&hide=lane%3Ageneral%2Clane%3Akin&strip=1&scroll=420',
  );
  assert.deepEqual(state, {
    topic: 'tang',
    view: 'tianbao',
    person: 'li-bai',
    from: 710,
    to: 770,
    chip: 'female',
    hidden: ['lane:general', 'lane:kin'],
    strip: true,
    scroll: 420,
  });
  assert.equal(parseTimelineState('?from=bad&to=770').from, undefined);
  assert.equal(parseTimelineState('?from=0&to=770').from, undefined);
  assert.equal(parseTimelineState('?line=unknown').line, undefined);
});

test('新快照明确记录八种图层组合，与当前章节、精确视窗独立往返；旧地址不补造图层', () => {
  const viewport: TimelineState = {
    topic: 'tang',
    view: 'tianbao',
    line: 'people',
    chip: 'political',
    hidden: ['lane:kin'],
    from: 718.5714285714286,
    to: 761.4285714285714,
    scroll: 122.5,
  };
  for (const people of [false, true]) {
    for (const war of [false, true]) {
      for (const history of [false, true]) {
        const layers = { people, war, history };
        const url = new URL(timelinePath({ ...viewport, layers }), 'https://example.org');
        const enabled = Object.entries(layers)
          .filter(([, on]) => on)
          .map(([key]) => key);
        assert.equal(url.searchParams.get('layers'), enabled.join(',') || 'none');
        const { layers: restored, ...state } = parseTimelineState(url.search);
        assert.deepEqual(restored, layers);
        assert.deepEqual(state, viewport);
      }
    }
  }
  const oldUrl = new URL(timelinePath(viewport), 'https://example.org');
  assert.equal(oldUrl.searchParams.has('layers'), false);
  assert.equal(parseTimelineState(oldUrl.search).layers, undefined);
  assert.deepEqual(parseTimelineState('?layers=history,people').layers, { people: true, war: false, history: true });
  for (const search of ['', '?layers=', '?layers=military', '?layers=none,people', '?layers=people,typo']) {
    assert.deepEqual(parseTimelineState(search).layers ?? DEFAULT_TIMELINE_LAYERS, {
      people: true,
      war: true,
      history: true,
    });
  }
});

test('跨公元的连续视窗可精确落在零点，保留旧链接无效年份的解析口径', () => {
  for (const [from, to] of [
    [-20.125, 0],
    [0, 18.75],
    [-1e-8, 12.25],
  ]) {
    const url = new URL(timelinePath({ from, to }), 'https://example.org');
    assert.deepEqual(parseTimelineState(url.search), { from, to });
  }
  assert.equal(parseTimelineState('?from=0').from, undefined);
  assert.equal(parseTimelineState('?from=99e999').from, undefined);
});

test('选中人物后滚回顶部，显式零位与旧人物深链的自动定位有别', () => {
  const url = new URL(timelinePath({ person: 'li-bai', scroll: 0 }), 'https://example.org');
  assert.equal(parseTimelineState(url.search).scroll, 0);
  assert.equal(parseTimelineState('?person=li-bai').scroll, undefined);
});

test('年代定位分享不需要专题，上下文、并行朝代和精确视窗可分别恢复', () => {
  for (const state of [
    { dynasty: 'liao', from: 965.25, to: 1099.5 },
    { dynasty: 'shiliuguo', topic: 'liangjin', view: 'overview', from: 304, to: 439 },
    { dynasty: 'shang', line: 'military', from: -1600, to: -1046 },
  ] satisfies TimelineState[]) {
    const url = new URL(timelinePath(state), 'https://example.org');
    assert.deepEqual(parseTimelineState(url.search), state);
  }
});

test('日期精度与 BCE 不从缺失字段推断', () => {
  assert.equal(formatYear(742, 'approx'), '约 742 年');
  assert.equal(formatYear(-551, 'disputed'), '前 551 年（异说）');
  assert.equal(
    formatLifeRange({ birth: 701, birthAccuracy: 'exact', death: 762, deathAccuracy: 'exact' }),
    '701—762 年',
  );
  assert.equal(
    formatEventRange({ year: 755, yearAccuracy: 'exact', endYear: 763, endYearAccuracy: 'exact' }),
    '755—763 年',
  );
  assert.equal(formatEventRange({ yearAccuracy: 'unknown' }), '年份待考');
});
