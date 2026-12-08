import assert from 'node:assert/strict';
import test from 'node:test';

import { trackEvent } from '../src/analytics';

function setUmami(value: unknown): void {
  (globalThis as { umami?: unknown }).umami = value;
}

test('trackEvent 在 umami 未加载时静默跳过', () => {
  setUmami(undefined);
  assert.doesNotThrow(() => trackEvent('search-open'));
});

test('trackEvent 转发事件名与属性给 umami.track', () => {
  const calls: Array<[string, unknown]> = [];
  setUmami({ track: (name: string, data?: unknown) => calls.push([name, data]) });
  try {
    trackEvent('bookmark-toggle', { kind: 'person', id: 'li-bai', action: 'add' });
    assert.deepEqual(calls, [['bookmark-toggle', { kind: 'person', id: 'li-bai', action: 'add' }]]);
  } finally {
    setUmami(undefined);
  }
});

test('trackEvent 吞掉统计通道异常，不影响功能代码', () => {
  setUmami({
    track: () => {
      throw new Error('blocked');
    },
  });
  try {
    assert.doesNotThrow(() => trackEvent('study-clear'));
  } finally {
    setUmami(undefined);
  }
});
