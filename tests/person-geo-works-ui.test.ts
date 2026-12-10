import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { WORK_KIND_NAMES } from '../src/site/collection';
import { retrySiteData, type SiteLibrary } from '../src/site/data';
import { loadSitePage } from '../src/site/page-loader';
import { renderPersonDetail } from '../src/site/person';
import type { PersonDetail, PlaceSummary, WorkKind } from '../src/types';
import { catalog } from './fixtures';

function baseLibrary(places?: PlaceSummary[]): SiteLibrary {
  return {
    catalog: catalog({
      categories: [{ id: 'literati', name: '文人', rank: 1 }],
      polities: [{ id: 'tang', name: '唐' }],
    }),
    people: [],
    events: [],
    collections: [],
    eras: [],
    ...(places ? { places } : {}),
    failures: [],
  };
}

function basePerson(overrides: Partial<PersonDetail> = {}): PersonDetail {
  return {
    contractVersion: 1,
    id: 'li-long-ji',
    name: '李隆基',
    display: '李隆基',
    birth: 685,
    death: 762,
    birthAccuracy: 'exact',
    deathAccuracy: 'exact',
    profile: 'full',
    topics: [{ id: 'tang', title: '唐', lane: 'emperor' }],
    relations: [],
    events: [],
    collections: [],
    sources: [],
    ...overrides,
  };
}

function samplePlace(id: string, name: string): PlaceSummary {
  return {
    id,
    name,
    modernName: `今${name}`,
    aliases: [],
    kind: 'capital',
    region: '中原',
    dynasties: [],
    summary: `${name}简介`,
    eventCount: 1,
    personCount: 1,
  };
}

test('人物详情页渲染籍贯出身与主要活动地锚点（含去重、保留 origin/active 口径与 ID 兜底）', () => {
  const lib = baseLibrary([samplePlace('luoyang', '洛阳'), samplePlace('changan', '长安')]);
  const detail = basePerson({
    birthPlaceId: 'luoyang',
    activePlaces: ['luoyang', 'changan', 'changan', 'unknown-town'],
  });
  const html = renderPersonDetail(detail, lib);

  assert.match(html, /<dt>籍贯出身<\/dt>[\s\S]*?href="\/places\/luoyang" data-site-link>洛阳<\/a>/);
  assert.match(html, /<dt>主要活动地<\/dt>/);

  const activeBlock = html.match(/<dt>主要活动地<\/dt><dd>([\s\S]*?)<\/dd>/)?.[1] ?? '';
  assert.match(activeBlock, /href="\/places\/luoyang" data-site-link>洛阳<\/a>/);
  assert.match(activeBlock, /href="\/places\/changan" data-site-link>长安<\/a>/);
  assert.match(activeBlock, /href="\/places\/unknown-town" data-site-link>unknown-town<\/a>/);
  assert.equal((activeBlock.match(/href="\/places\/changan"/g) ?? []).length, 1, '主要活动地应去重');
});

test('无地理字段时不渲染地理空区块或空行', () => {
  const lib = baseLibrary([samplePlace('changan', '长安')]);
  const detail = basePerson({
    birthPlaceId: undefined,
    activePlaces: [],
  });
  const html = renderPersonDetail(detail, lib);

  assert.equal(html.includes('籍贯出身'), false);
  assert.equal(html.includes('主要活动地'), false);
  assert.equal(html.includes('lt-person-place-links'), false);
  assert.equal(html.includes('lt-person-facts'), false);
});

test('人物代表作品类型全部映射为中文标签，不再输出裸英文', () => {
  const kinds: WorkKind[] = ['book', 'prose', 'poetry', 'calligraphy', 'painting', 'music', 'drama', 'other'];
  const lib = baseLibrary();
  const detail = basePerson({
    works: kinds.map((kind, idx) => ({
      id: `work-${idx}`,
      title: `作品-${kind}`,
      kind,
      sources: [],
    })),
  });
  const html = renderPersonDetail(detail, lib);

  for (const kind of kinds) {
    const expectedLabel = WORK_KIND_NAMES[kind];
    assert.ok(expectedLabel, `${kind} 应有中文映射`);
    assert.match(html, new RegExp(`<span class="lt-tag">${expectedLabel}</span>`));
    assert.equal(html.includes(`<span class="lt-tag">${kind}</span>`), false, `不应直接输出裸英文 ${kind}`);
  }
});

test('地理锚点与作品标签正确转义 HTML 特殊字符', () => {
  const xss = '<script>alert("xss")</script>';
  const lib = baseLibrary([samplePlace('bad-place', xss)]);
  const detail = basePerson({
    birthPlaceId: 'bad-place',
    activePlaces: [xss],
    works: [
      {
        id: 'w-xss',
        title: `集${xss}`,
        kind: xss as WorkKind,
        note: xss,
        sources: [],
      },
    ],
  });
  const html = renderPersonDetail(detail, lib);

  assert.equal(html.includes('<script>'), false);
  assert.ok(html.includes('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'));
  assert.ok(html.includes(`href="/places/${encodeURIComponent(xss)}"`));
});

test('page-loader 为 /people/:id 按需加载 places.json，而 /people 目录页不加载 places.json', async () => {
  const previousFetch = globalThis.fetch;
  const requests: string[] = [];
  retrySiteData();
  globalThis.fetch = async (input) => {
    const url = String(input);
    requests.push(url);
    if (!/^\/data\/[a-z0-9-]+(?:\/[a-z0-9-]+)?\.json$/.test(url)) {
      return new Response('invalid path', { status: 404 });
    }
    try {
      const raw = readFileSync(join(process.cwd(), 'public', url.slice(1)), 'utf8');
      return new Response(raw, { status: 200, headers: { 'Content-Type': 'application/json' } });
    } catch {
      return new Response('missing', { status: 404 });
    }
  };

  try {
    await loadSitePage('/people', '');
    assert.equal(requests.includes('/data/places.json'), false, '/people 目录页不应多余请求 places.json');

    retrySiteData();
    requests.length = 0;
    const personResult = await loadSitePage('/people/li-long-ji', '');
    assert.equal(requests.includes('/data/places.json'), true, '/people/:id 详情页应加载 places.json');
    assert.match(personResult.content, /<dt>籍贯出身<\/dt>[\s\S]*?href="\/places\/luoyang" data-site-link>洛阳<\/a>/);
    assert.match(personResult.content, /<dt>主要活动地<\/dt>[\s\S]*?href="\/places\/changan" data-site-link>长安<\/a>/);
  } finally {
    globalThis.fetch = previousFetch;
    retrySiteData();
  }
});
