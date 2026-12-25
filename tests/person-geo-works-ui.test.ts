import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { WORK_KIND_NAMES } from '../src/site/collection';
import { retrySiteData, type SiteLibrary } from '../src/site/data';
import { loadSitePage } from '../src/site/page-loader';
import { renderPersonDetail } from '../src/site/person';
import type { PersonDetail, PlaceSummary, WorkKind } from '../src/types';
import { catalog, event, eventLine } from './fixtures';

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

  assert.match(html, /籍贯出身 <a class="lt-person-place-link" href="\/places\/luoyang" data-site-link>洛阳<\/a>/);
  assert.match(html, /主要活动地 /);

  // 籍贯与活动地都是页头信息行里的一段文字，到下一个间隔点或行尾为止。
  const activeBlock =
    html.match(/主要活动地 ([\s\S]*?)(?=<span class="lt-meta-sep"|<\/span>(?:<\/div>|<div ))/)?.[1] ?? '';
  assert.match(activeBlock, /^<a class="lt-person-place-link" href="\/places\/luoyang" data-site-link>洛阳<\/a>/);
  assert.match(activeBlock, /、<a class="lt-person-place-link" href="\/places\/changan" data-site-link>长安<\/a>/);
  assert.match(
    activeBlock,
    /、<a class="lt-person-place-link" href="\/places\/unknown-town" data-site-link>unknown-town<\/a>/,
  );
  assert.equal((activeBlock.match(/href="\/places\/changan"/g) ?? []).length, 1, '主要活动地应去重');
  assert.equal(html.includes('籍贯出身'), true);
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
    // 体裁是书名后的一个词，不包胶囊。
    assert.match(html, new RegExp(`<span class="lt-person-work-kind">${expectedLabel}</span>`));
    assert.equal(
      html.includes(`<span class="lt-person-work-kind">${kind}</span>`),
      false,
      `不应直接输出裸英文 ${kind}`,
    );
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

test('页头是一行信息：生卒、精度、类别与朝代并作一行，小像位不留单字，分区进「本页内容」', () => {
  const lib = baseLibrary();
  lib.catalog = catalog({
    categories: [{ id: 'literati', name: '文人', rank: 1 }],
    polities: [{ id: 'tang', name: '唐' }],
    topics: [
      {
        id: 'tang',
        title: '唐',
        subtitle: '测试专题',
        file: 'tang.json',
        region: 'china',
        eras: ['han'],
        themes: ['unified'],
      },
    ],
  });
  const detail = basePerson({
    title: '唐玄宗',
    birthNote: '本纪载生于垂拱元年。',
    categories: ['literati'],
    polity: ['tang'],
    bio: '唐代皇帝，开元盛世的缔造者。',
    events: [{ id: 'anshi-zhiluan', roles: [] }],
  });
  lib.events = [
    eventLine({
      events: [
        event({
          id: 'anshi-zhiluan',
          name: '安史之乱',
          display: '安史之乱',
          kind: 'span',
          type: 'rebellion',
          importance: 3,
          year: 755,
          endYear: 763,
          desc: '安禄山起兵范阳。次年攻陷长安。',
          place: '范阳',
          sources: [],
        }),
      ],
    }),
  ];
  const html = renderPersonDetail(detail, lib);

  // 小像只是画像的位置：没有画像时不输出单字。
  assert.match(
    html,
    /<span class="lt-person-monogram" data-person-image="li-long-ji" data-person-image-size="400" aria-hidden="true"><\/span>/,
  );
  assert.equal(html.includes('lt-person-meta-tags'), false);
  assert.equal(html.includes('lt-person-facts'), false);

  const line =
    html.match(/<span class="lt-meta-line">([\s\S]*?)<\/span>(?:<div class="lt-meta-notes">|<\/div>)/)?.[1] ?? '';
  assert.match(
    line,
    /^<span>685—762 年<details class="lt-year-note lt-person-life-note"><summary>生年<span class="lt-credibility-badge" data-credibility="exact">正史直载<\/span>/,
  );
  assert.match(
    line,
    /<span class="lt-meta-sep" aria-hidden="true">·<\/span><a href="\/people\?dynasty=tang" data-site-link>唐<\/a>$/,
  );
  assert.match(line, /<a href="\/people\?category=literati" data-site-link>文人<\/a>/);
  assert.match(line, /<a href="\/people\?dynasty=tang" data-site-link>唐<\/a>/);
  // 年份说明展开后落到信息行下面，不留在行内。
  assert.match(html, /<div class="lt-meta-notes"><p>生年：本纪载生于垂拱元年。<\/p><\/div>/);

  // 时代事件与纪事同一种行式；本页内容列出主栏各分区。
  assert.match(html, /<ol class="lt-event-rows lt-person-event-list"><li><article class="lt-event-row">/);
  assert.match(html, /<nav class="lt-anchor-nav" aria-label="本页内容"><strong>本页内容<\/strong>/);
  assert.match(html, /<a class="lt-event-anchor" href="#person-events"[^>]*><span>时代事件<\/span><\/a>/);
  assert.match(html, /<a class="lt-event-anchor" href="#person-bio"[^>]*><span>生平简介<\/span><\/a>/);
  assert.equal((html.match(/href="#person-events"/g) ?? []).length, 2, '页签与窄屏折叠项各一条');
});

test('关系列表一人一行：不留头像位，方向仍写作「与 / ← / →」，与自己专题相同的出处不重复', () => {
  const lib = baseLibrary();
  const relation = {
    source: 'li-long-ji',
    target: 'gao-li-shi',
    type: 'peer',
    directed: false,
    topicIds: ['tang'],
    notes: ['晚年常侍左右'],
  };
  const html = renderPersonDetail(
    basePerson({ relations: [relation, { ...relation, directed: true, type: 'ruler-subject' }] }),
    lib,
  );

  assert.equal(html.includes('lt-person-relation-monogram'), false);
  assert.equal((html.match(/data-person-image=/g) ?? []).length, 1, '只有页头小像会请求画像');
  assert.equal(html.includes('来源专题'), false);
  assert.equal(html.includes('注记出处专题'), false);
  assert.match(html, /同僚<span class="lt-relation-direction"> · 与 gao-li-shi<\/span>/);
  assert.match(html, /君臣<span class="lt-relation-direction"> · → gao-li-shi<\/span>/);
  assert.match(html, /<p class="lt-person-relation-note">晚年常侍左右<\/p>/);

  // 关系出自本传人物所属专题以外的专题时，在列表后面点明一次。
  const other = renderPersonDetail(basePerson({ relations: [{ ...relation, topicIds: ['tang', 'qin'] }] }), lib);
  assert.match(other, /<p class="lt-section-note">注记出处专题：秦<\/p>/);
});

test('page-loader 为 /people/:id 自包含渲染地名且不拉取全站重型索引', async () => {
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
    for (const forbidden of [
      '/data/people.json',
      '/data/history.json',
      '/data/military.json',
      '/data/collections.json',
      '/data/places.json',
    ]) {
      assert.equal(requests.includes(forbidden), false, `/people/:id 详情页不应请求 ${forbidden}`);
    }
    assert.match(
      personResult.content,
      /籍贯出身 <a class="lt-person-place-link" href="\/places\/luoyang" data-site-link>洛阳<\/a>/,
    );
    assert.match(personResult.content, /主要活动地 [\s\S]{0,200}?href="\/places\/changan" data-site-link>长安<\/a>/);
  } finally {
    globalThis.fetch = previousFetch;
    retrySiteData();
  }
});
