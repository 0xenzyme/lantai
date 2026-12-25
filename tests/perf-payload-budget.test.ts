import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { gzipSync } from 'node:zlib';

import { retrySiteData } from '../src/site/data';
import { loadSitePage } from '../src/site/page-loader';

function gzipBytes(relPath: string): number {
  return gzipSync(readFileSync(join(process.cwd(), relPath))).length;
}

async function captureRequests(path: string): Promise<{ content: string; requests: string[] }> {
  const previousFetch = globalThis.fetch;
  const requests: string[] = [];
  retrySiteData();
  globalThis.fetch = async (input) => {
    const url = String(input);
    requests.push(url);
    const raw = readFileSync(join(process.cwd(), 'public', url.slice(1)), 'utf8');
    return new Response(raw, { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const result = await loadSitePage(path, '');
    return { content: result.content, requests };
  } finally {
    globalThis.fetch = previousFetch;
    retrySiteData();
  }
}

test('关键运行时 JSON 的 gzip 体积受预算保护，不重新膨胀', () => {
  const budgets: Array<[string, number]> = [
    ['public/data/collections.json', 80 * 1024],
    ['public/data/places/changan.json', 160 * 1024],
    ['public/data/eras/tang.json', 60 * 1024],
    ['public/data/people.json', 1700 * 1024],
  ];
  for (const [file, limit] of budgets) {
    const actual = gzipBytes(file);
    assert.ok(actual < limit, `${file} gzip 体积 ${actual} 字节应小于 ${limit} 字节`);
  }
});

test('详情页与纪事目录不拉取全站重型索引', async () => {
  const person = await captureRequests('/people/li-bai');
  assert.deepEqual(person.requests.sort(), ['/data/index.json', '/data/people/li-bai.json']);
  assert.match(person.content, /李白/);

  const event = await captureRequests('/events/anshi-zhiluan');
  assert.deepEqual(event.requests.sort(), ['/data/events/anshi-zhiluan.json', '/data/index.json']);
  assert.match(event.content, /安史之乱/);

  const era = await captureRequests('/eras/tang');
  assert.equal(era.requests.includes('/data/collections.json'), false, '/eras/:id 不应重复加载 collections.json');
  assert.equal(era.requests.includes('/data/people.json'), false, '/eras/:id 不应加载 people.json');

  const eventsDir = await captureRequests('/events');
  assert.equal(eventsDir.requests.includes('/data/people.json'), false, '/events 目录应使用瘦索引而非 people.json');
  assert.equal(
    eventsDir.requests.includes('/data/timeline-people.json'),
    true,
    '/events 目录应加载 timeline-people.json',
  );
});
