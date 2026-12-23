import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { spawn, type ChildProcess } from 'node:child_process';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { chromium, type Browser, type Page } from 'playwright';

import {
  hitTarget,
  nextSelectedIndex,
  QuickSearch,
  searchHits,
  type QuickHit,
  type QuickIndex,
} from '../src/react/QuickSearch';
import {
  CONTRACT_VERSION,
  type CollectionSummary,
  type ConceptSummary,
  type EraSummary,
  type PlaceSummary,
  type ReadingPathSummary,
  type TimelineEventRecord,
  type TimelinePersonRecord,
  type WorkKind,
  type WorkSearchRecord,
} from '../src/types';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

function person(id: string, name: string): TimelinePersonRecord {
  return { id, name, display: name, birthAccuracy: 'exact', deathAccuracy: 'exact', topicId: 'tang', topicTitle: '唐' };
}

function event(id: string, name: string): TimelineEventRecord {
  return { id, name, display: name, year: 755, type: 'political', importance: 2, catalogs: ['history'] };
}

function collection(id: string, name: string, views: CollectionSummary['views']): CollectionSummary {
  return {
    contractVersion: CONTRACT_VERSION,
    id,
    name,
    category: 'thought',
    summary: '摘要',
    views,
    memberCount: 1,
    featuredMembers: [],
  };
}

function era(id: string, name: string, from: number, to: number, aliases: string[]): EraSummary {
  return {
    contractVersion: CONTRACT_VERSION,
    id,
    name,
    from,
    to,
    aliases,
    group: 'sui-tang-wudai',
    personCount: 0,
    eventCount: 0,
  };
}

function work(
  id: string,
  title: string,
  authorId: string,
  authorName: string,
  collectionIds: string[],
  kind?: WorkKind,
): WorkSearchRecord {
  return { id, title, authorId, authorName, collectionIds, ...(kind ? { kind } : {}) };
}

function makeIndex(overrides: Partial<QuickIndex> = {}): QuickIndex {
  return {
    incomplete: false,
    people: [person('li-yuan', '唐高祖李渊'), person('cao-xueqin', '曹雪芹')],
    events: [event('xuanwu', '玄武门之变')],
    reignTitles: [],
    collections: [
      collection('lidai-shijia', '历代史家', ['overview', 'members', 'works']),
      collection('qing-wenxue', '清代文学', ['overview', 'members']),
    ],
    eras: [era('tang', '唐', 618, 907, ['唐朝']), era('shang', '商', -1600, -1046, ['商朝', '殷商'])],
    places: [],
    concepts: [],
    paths: [],
    works: [
      work('shiji', '史记', 'sima-qian', '司马迁', ['lidai-shijia'], 'book'),
      work('hongloumeng', '红楼梦', 'cao-xueqin', '曹雪芹', ['qing-wenxue'], 'book'),
      work('mingshi', '明史', 'zhang-tingyu', '张廷玉', ['lidai-shijia', 'qing-wenxue'], 'book'),
      work('wuming', '无名氏之作', 'no-such-author', '佚名', []),
    ],
    ...overrides,
  };
}

const kinds = (query: string, index: QuickIndex): QuickHit['kind'][] => searchHits(query, index).map((hit) => hit.kind);

test('快捷搜索按断代名与别名命中断代，精确匹配排在最前', () => {
  const index = makeIndex();
  const hits = searchHits('唐', index);
  assert.deepEqual(hits[0], { kind: 'era', id: 'tang', title: '唐', meta: '断代 · 618—907 年' });
  assert.deepEqual(kinds('唐', index), ['era', 'person'], '人物、纪事等原有结果照旧跟在后面');

  assert.deepEqual(searchHits('殷商', index), [
    { kind: 'era', id: 'shang', title: '商', meta: '断代 · 前 1600—前 1046 年' },
  ]);
  assert.deepEqual(
    searchHits('唐朝', index).map((hit) => hit.id),
    ['tang'],
  );
  assert.deepEqual(
    searchHits('殷', index).map((hit) => hit.id),
    ['shang'],
    '别名里包含关键词也算',
  );
  assert.deepEqual(searchHits('宋徽宗诸事', index), [], '没有匹配的断代不硬凑');
});

test('快捷搜索按作品名与作者命中作品，导读正文不参与匹配', () => {
  const index = makeIndex();
  assert.deepEqual(searchHits('红楼梦', index), [
    { kind: 'work', id: 'hongloumeng', title: '红楼梦', meta: '著述 · 曹雪芹' },
  ]);
  assert.deepEqual(
    searchHits('无名氏之作', index),
    [{ kind: 'work', id: 'wuming', title: '无名氏之作', meta: '作品 · 佚名' }],
    '缺门类时写作「作品」',
  );
  assert.deepEqual(
    searchHits('史', index).map((hit) => `${hit.kind}:${hit.id}`),
    ['collection:lidai-shijia', 'work:shiji', 'work:mingshi'],
    '书名包含关键词即命中，群像等原有结果按类目顺序排在前',
  );

  // 输入作者名：人物精确匹配在前，其作品跟在后面；不带作者的索引不算命中。
  assert.deepEqual(kinds('司马迁', index), ['work']);
  const withAuthor = makeIndex({ people: [...index.people, person('sima-qian', '司马迁')] });
  assert.deepEqual(
    searchHits('司马迁', withAuthor).map((hit) => `${hit.kind}:${hit.id}`),
    ['person:sima-qian', 'work:shiji'],
  );
});

test('作品直达：有作品导读去群像作品页签，否则去作者，再不行交给全站搜索', () => {
  const index = makeIndex();
  const target = (id: string) => hitTarget({ kind: 'work', id, title: '', meta: '' }, index);
  assert.deepEqual(target('shiji'), { url: '/collections/lidai-shijia?tab=works' });
  assert.deepEqual(target('mingshi'), { url: '/collections/lidai-shijia?tab=works' }, '只认开着作品视图的群像');
  assert.deepEqual(target('hongloumeng'), { entity: 'person', id: 'cao-xueqin' }, '没有可读的导读就去作者');
  assert.deepEqual(target('wuming'), { url: `/search?q=${encodeURIComponent('无名氏之作')}&type=work` });
});

test('断代与其余条目直达各自的详情页', () => {
  const index = makeIndex();
  assert.deepEqual(hitTarget({ kind: 'era', id: 'tang', title: '', meta: '' }, index), { url: '/eras/tang' });
  assert.deepEqual(hitTarget({ kind: 'era', id: 'song liao', title: '', meta: '' }, index), {
    url: '/eras/song%20liao',
  });
  assert.deepEqual(hitTarget({ kind: 'person', id: 'li-yuan', title: '', meta: '' }, index), {
    entity: 'person',
    id: 'li-yuan',
  });
  assert.deepEqual(hitTarget({ kind: 'event', id: 'xuanwu', title: '', meta: '' }, index), {
    entity: 'event',
    id: 'xuanwu',
  });
  assert.deepEqual(hitTarget({ kind: 'collection', id: 'lidai-shijia', title: '', meta: '' }, index), {
    url: '/collections/lidai-shijia',
  });
});

test('各类结果沿用全站搜索页的类目顺序，只有精确匹配提到最前', () => {
  const index = makeIndex({
    people: [person('p', '测人')],
    events: [event('e', '测事')],
    collections: [collection('c', '测群', ['overview'])],
    eras: [era('a', '测代', 1, 2, [])],
    places: [
      {
        id: 'l',
        name: '测地',
        modernName: '今测地',
        aliases: [],
        region: 'r',
        kind: 'city',
        summary: 's',
        eventCount: 0,
        personCount: 0,
        dynasties: [],
      } satisfies PlaceSummary,
    ],
    concepts: [
      {
        id: 'k',
        name: '测制',
        category: 'thought',
        summary: 's',
        dynasties: [],
        proponentCount: 0,
        opponentCount: 0,
        eventCount: 0,
      } satisfies ConceptSummary,
    ],
    works: [work('w', '测作', 'a', '某', [], 'book'), work('w-exact', '测', 'a', '某', [], 'book')],
    paths: [
      {
        id: 't',
        title: '测读',
        question: '为何？',
        summary: 's',
        readingMinutes: 5,
        stepCount: 3,
      } satisfies ReadingPathSummary,
    ],
  });
  assert.deepEqual(kinds('测', index), [
    'work',
    'person',
    'event',
    'collection',
    'era',
    'place',
    'concept',
    'work',
    'path',
  ]);
});

test('↑↓ 在结果行间移动，到头即停；新增的断代、作品行与人物行一视同仁', () => {
  assert.equal(nextSelectedIndex('ArrowDown', 0, 5), 1);
  assert.equal(nextSelectedIndex('ArrowDown', 4, 5), 4, '到末行停住');
  assert.equal(nextSelectedIndex('ArrowUp', 0, 5), 0, '到首行停住');
  assert.equal(nextSelectedIndex('ArrowUp', 3, 5), 2);
  assert.equal(nextSelectedIndex('ArrowDown', 0, 0), 0, '没有结果时不动');
  assert.equal(nextSelectedIndex('Enter', 2, 5), 2);
});

test('快速查找的无障碍属性齐全，可搜索的类目写进输入框标签', () => {
  const html = renderToStaticMarkup(createElement(QuickSearch));
  assert.match(html, /<dialog[^>]*aria-label="快速查找"/);
  assert.match(
    html,
    /<input[^>]*id="lt-quick-query"[^>]*role="combobox"[^>]*aria-autocomplete="list"[^>]*aria-controls="lt-quick-results"/,
  );
  assert.match(html, /aria-label="查找人物、纪事、年份\/年号、群像、断代、地名、制度、作品或导读"/);
  assert.match(html, /<ul[^>]*id="lt-quick-results" role="listbox" aria-label="查找结果"/);
});

test('QuickSearch 经 loader 加载作品与断代索引，不越过数据读取边界', () => {
  const source = readFileSync(join(repoRoot, 'src', 'react', 'QuickSearch.tsx'), 'utf8');
  for (const loaderName of ['loadWorkIndex', 'loadEraIndex']) {
    assert.ok(source.includes(loaderName), `QuickSearch 必须复用 src/loader.ts 的 ${loaderName}`);
  }
  for (const jsonPath of ['/data/works.json', '/data/eras.json']) {
    assert.ok(source.includes(jsonPath), `QuickSearch 应加载 ${jsonPath}`);
  }
  assert.equal(/\bfetch\s*\(/.test(source), false, 'QuickSearch 不得裸写 fetch()');
  assert.equal(/public\/data/.test(source), false, 'QuickSearch 不得直接引用 public/data');
});

test('用真实索引核对：输入「唐」首行是断代，「史记」直达历代史家的作品导读', () => {
  const read = <T>(name: string): T => JSON.parse(readFileSync(join(repoRoot, 'public', 'data', name), 'utf8')) as T;
  const index: QuickIndex = {
    incomplete: false,
    people: read<{ people: TimelinePersonRecord[] }>('timeline-people.json').people,
    events: read<{ events: TimelineEventRecord[] }>('timeline-events.json').events,
    reignTitles: [],
    collections: read<CollectionSummary[]>('collections.json'),
    eras: read<EraSummary[]>('eras.json'),
    places: [],
    concepts: [],
    paths: [],
    works: read<{ works: WorkSearchRecord[] }>('works.json').works,
  };
  assert.equal(searchHits('唐', index)[0]?.kind, 'era');
  const shiji = searchHits('史记', index).find((hit) => hit.kind === 'work');
  assert.ok(shiji, '应能搜到《史记》');
  assert.deepEqual(hitTarget(shiji, index), { url: '/collections/lidai-shijia?tab=works' });
});

function launchOptions(): { executablePath?: string; headless: boolean; args: string[] } {
  return {
    executablePath:
      process.env.CHROME_PATH ??
      (process.platform === 'darwin' && existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
        ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
        : undefined),
    headless: true,
    args: ['--no-sandbox'],
  };
}

async function openQuickSearch(page: Page, query: string): Promise<void> {
  await page.keyboard.press('ControlOrMeta+k');
  await page.locator('dialog.lt-quick-search[open]').waitFor();
  await page.locator('#lt-quick-query').fill(query);
}

/** 当前选中行的 id 写在输入框的 aria-activedescendant 上；参数要显式传进页面，不能靠闭包。 */
async function waitActiveOption(page: Page, index: number): Promise<void> {
  await page.waitForFunction(
    (id) => document.querySelector('#lt-quick-query')?.getAttribute('aria-activedescendant') === id,
    `lt-quick-option-${index}`,
  );
}

test('快捷搜索在页面上搜到断代与作品，键盘选择后直达对应页面', { timeout: 120_000 }, async (context) => {
  const origin = 'http://127.0.0.1:5206';
  const server: ChildProcess | undefined = spawn(
    process.execPath,
    [
      join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js'),
      '--host',
      '127.0.0.1',
      '--port',
      '5206',
      '--strictPort',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let browser: Browser | undefined;
  context.after(async () => {
    await browser?.close();
    server.kill('SIGTERM');
  });
  const deadline = Date.now() + 20_000;
  for (;;) {
    try {
      if ((await fetch(origin)).ok) break;
    } catch {
      // Vite 启动期间继续等待。
    }
    if (Date.now() > deadline || server.exitCode !== null) throw new Error('Vite 启动失败');
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  browser = await chromium.launch(launchOptions());
  const page = await browser.newPage();
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto(`${origin}/`);
  await page.waitForSelector('#site-page[aria-busy="false"] main h1');
  // 记下「没有直接匹配」是否在作品索引到位前抢先出现过。
  await page.evaluate(() => {
    (window as unknown as { prematureNoMatch: boolean }).prematureNoMatch = false;
    new MutationObserver(() => {
      if (
        [...document.querySelectorAll('.lt-quick-search-empty')].some((node) =>
          node.textContent?.includes('没有直接匹配'),
        )
      ) {
        (window as unknown as { prematureNoMatch: boolean }).prematureNoMatch = true;
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });

  // 断代「唐」是精确匹配，排第一行；↑↓ 移动的是 aria-activedescendant 与 aria-selected。
  await openQuickSearch(page, '唐');
  await page.waitForFunction(() => document.querySelectorAll('#lt-quick-results [role="option"]').length > 1);
  const options = page.locator('#lt-quick-results [role="option"]');
  assert.equal(await options.first().locator('.lt-quick-search-title').innerText(), '唐');
  assert.match(await options.first().locator('.lt-quick-search-meta').innerText(), /^断代 · /);
  await waitActiveOption(page, 0);
  assert.equal(await options.first().getAttribute('aria-selected'), 'true');
  await page.keyboard.press('ArrowDown');
  await waitActiveOption(page, 1);
  assert.equal(await options.nth(1).getAttribute('aria-selected'), 'true');
  await page.keyboard.press('ArrowUp');
  await waitActiveOption(page, 0);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.pathname === '/eras/tang');

  // 《史记》晚于瘦索引到位；到位前不误报「没有匹配」，回车直达作品导读。
  await openQuickSearch(page, '史记');
  await page.waitForFunction(() =>
    [...document.querySelectorAll('#lt-quick-results .lt-quick-search-title')].some(
      (node) => node.textContent === '史记',
    ),
  );
  await waitActiveOption(page, 0);
  assert.equal(
    await page.evaluate(() => (window as unknown as { prematureNoMatch: boolean }).prematureNoMatch),
    false,
    '作品索引未到位时不应显示「没有直接匹配」',
  );
  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => location.pathname === '/collections/lidai-shijia' && location.search === '?tab=works',
  );

  assert.deepEqual(pageErrors, []);
  await page.close();
});
