import assert from 'node:assert/strict';
import test from 'node:test';

import {
  clearStudyState,
  emptyStudyState,
  exportStudyBackup,
  importStudyBackup,
  isBookmarked,
  isStudyStorageAvailable,
  loadStudyState,
  migrateStudyState,
  recordFootprint,
  removeBookmark,
  removeComparison,
  saveComparison,
  STUDY_SCHEMA_VERSION,
  STUDY_STORAGE_KEY,
  toggleBookmark,
  type StudyStorageLike,
} from '../src/site/study-store';
import {
  renderShareCardSvg,
  wrapCardLines,
  type CollectionShareCardPayload,
  type CompareShareCardPayload,
  type ComparisonShareCardPayload,
  type YearShareCardPayload,
} from '../src/site/share-cards';

function createMemoryStorage(): StudyStorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key) {
      return store.get(key) ?? null;
    },
    setItem(key, value) {
      store.set(key, value);
    },
    removeItem(key) {
      store.delete(key);
    },
  };
}

function createFaultyStorage(errorName: 'SecurityError' | 'QuotaExceededError', failGet = false): StudyStorageLike {
  const makeError = () => {
    const err = new Error(`Simulated ${errorName}`);
    err.name = errorName;
    return err;
  };
  return {
    getItem() {
      if (failGet) throw makeError();
      return null;
    },
    setItem() {
      throw makeError();
    },
    removeItem() {
      throw makeError();
    },
  };
}

test('study-store: 存储探测在 Node SSR 与故障存储下返回 false 绝不抛错', () => {
  assert.equal(isStudyStorageAvailable(), false);
  const mem = createMemoryStorage();
  assert.equal(isStudyStorageAvailable(mem), true);
  assert.equal(mem.store.size, 0, '探测完成后应清理探针键');

  assert.equal(isStudyStorageAvailable(createFaultyStorage('SecurityError', true)), false);
  assert.equal(isStudyStorageAvailable(createFaultyStorage('QuotaExceededError', false)), false);
});

test('study-store: 收藏增删、排序、去重与 500 条上限保护', () => {
  const storage = createMemoryStorage();

  const first = toggleBookmark(
    { kind: 'person', id: 'li-bai', title: '李白', href: '/people/li-bai', subtitle: '唐代诗人' },
    storage,
  );
  assert.equal(first.bookmarked, true);
  assert.equal(isBookmarked('person', 'li-bai', storage), true);

  const second = toggleBookmark({ kind: 'event', id: 'an-shi', title: '安史之乱', href: '/events/an-shi' }, storage);
  assert.equal(second.bookmarked, true);
  assert.deepEqual(
    second.state.bookmarks.map((b) => `${b.kind}:${b.id}`),
    ['event:an-shi', 'person:li-bai'],
  );

  // 同 id 不同 kind 应独立存在
  const sameIdDifferentKind = toggleBookmark(
    { kind: 'collection', id: 'li-bai', title: '李白专题', href: '/collections/li-bai' },
    storage,
  );
  assert.equal(sameIdDifferentKind.bookmarked, true);
  assert.equal(sameIdDifferentKind.state.bookmarks.length, 3);

  // 再次 toggle 取消收藏
  const toggledOff = toggleBookmark({ kind: 'person', id: 'li-bai', title: '李白', href: '/people/li-bai' }, storage);
  assert.equal(toggledOff.bookmarked, false);
  assert.equal(isBookmarked('person', 'li-bai', storage), false);

  const afterRemove = removeBookmark('event', 'an-shi', storage);
  assert.deepEqual(
    afterRemove.bookmarks.map((b) => `${b.kind}:${b.id}`),
    ['collection:li-bai'],
  );

  // migrateStudyState 去重、按 savedAt 排序并限制 <= 500
  const many = Array.from({ length: 520 }, (_, i) => ({
    kind: 'person',
    id: `p-${i}`,
    title: `人物 ${i}`,
    href: `/people/p-${i}`,
    savedAt: new Date(1_700_000_000_000 + i * 1000).toISOString(),
  }));
  // 注入重复条目
  many.unshift({
    kind: 'person',
    id: 'p-519',
    title: '人物 519 重复',
    href: '/people/p-519',
    savedAt: new Date(1_700_000_000_000 + 519 * 1000).toISOString(),
  });
  const migrated = migrateStudyState({ version: 1, bookmarks: many });
  assert.equal(migrated.bookmarks.length, 500);
  assert.equal(migrated.bookmarks[0].id, 'p-519');
  assert.equal(new Set(migrated.bookmarks.map((b) => `${b.kind}:${b.id}`)).size, 500);
});

test('study-store: 合并超过容量时保留已存收藏，导入的书签指向本站篇目', () => {
  const storage = createMemoryStorage();
  toggleBookmark({ kind: 'person', id: 'su-shi', title: '苏轼', href: '/people/su-shi' }, storage);
  const before = storage.getItem(STUDY_STORAGE_KEY);
  const bookmarks = Array.from({ length: 500 }, (_, i) => ({
    kind: 'person',
    id: `person-${i}`,
    title: `人物 ${i}`,
    href: `/people/person-${i}`,
  }));
  const backup = JSON.stringify({ version: 1, state: { bookmarks } });
  assert.equal(importStudyBackup(backup, 'merge', storage).ok, false);
  assert.equal(storage.getItem(STUDY_STORAGE_KEY), before);
  const restored = migrateStudyState({ bookmarks: [{ ...bookmarks[0], href: 'https://example.org/unrelated' }] });
  assert.equal(restored.bookmarks[0].href, '/people/person-0');
  const full = createMemoryStorage();
  assert.ok(importStudyBackup(backup, 'merge', full).ok);
  assert.throws(
    () => toggleBookmark({ kind: 'person', id: 'extra', title: '新收藏', href: '/people/extra' }, full),
    RangeError,
  );
  assert.equal(loadStudyState(full).bookmarks.length, 500);
  assert.ok(isBookmarked('person', 'person-0', full));
});

test('study-store: 对比保存、同组合覆盖、最多 8 人截断与足迹幂等追加', () => {
  const storage = createMemoryStorage();

  assert.throws(() => saveComparison({ people: ['li-bai'], labels: ['李白'] }, storage));

  const tenPeople = Array.from({ length: 10 }, (_, i) => `p${i + 1}`);
  const tenLabels = Array.from({ length: 10 }, (_, i) => `人物${i + 1}`);
  const first = saveComparison({ people: ['p1', 'p2', 'p1', ...tenPeople.slice(2)], labels: tenLabels }, storage);
  assert.equal(first.updated, false);
  assert.equal(first.item.people.length, 8);
  assert.equal(first.item.id, 'p1,p2,p3,p4,p5,p6,p7,p8');

  const two = saveComparison({ people: ['li-bai', 'du-fu'], labels: ['李白', '杜甫'] }, storage);
  assert.equal(two.updated, false);
  assert.equal(two.item.id, 'li-bai,du-fu');

  const updated = saveComparison(
    { people: ['li-bai', 'du-fu'], labels: ['太白', '子美'], title: '李杜诗坛双璧' },
    storage,
  );
  assert.equal(updated.updated, true);
  assert.equal(updated.item.title, '李杜诗坛双璧');
  assert.deepEqual(updated.item.labels, ['太白', '子美']);
  assert.equal(updated.state.comparisons.length, 2);

  const afterRemove = removeComparison('p1,p2,p3,p4,p5,p6,p7,p8', storage);
  assert.equal(afterRemove.comparisons.length, 1);

  // 足迹幂等追加
  recordFootprint('eras', 'tang', storage);
  recordFootprint('eras', 'tang', storage);
  recordFootprint('places', 'chang-an', storage);
  recordFootprint('concepts', 'shi-shuo', storage);
  recordFootprint('paths', 'silk-road', storage);
  const state = recordFootprint('collections', 'chu-han', storage);
  assert.deepEqual(state.footprints, {
    eras: ['tang'],
    collections: ['chu-han'],
    places: ['chang-an'],
    concepts: ['shi-shuo'],
    paths: ['silk-road'],
  });
});

test('study-store: JSON 备份导出、merge/replace 导入与非法结构防御', () => {
  const storageA = createMemoryStorage();
  toggleBookmark({ kind: 'person', id: 'su-shi', title: '苏轼', href: '/people/su-shi' }, storageA);
  saveComparison({ people: ['su-shi', 'wang-anshi'], labels: ['苏轼', '王安石'] }, storageA);
  recordFootprint('eras', 'song', storageA);
  const backupJson = exportStudyBackup(storageA);
  const parsedBackup = JSON.parse(backupJson) as { format: string; version: number; state: unknown };
  assert.equal(parsedBackup.format, 'lantai-study-backup');
  assert.equal(parsedBackup.version, STUDY_SCHEMA_VERSION);

  const storageB = createMemoryStorage();
  toggleBookmark({ kind: 'person', id: 'li-bai', title: '李白', href: '/people/li-bai' }, storageB);
  recordFootprint('eras', 'tang', storageB);
  const beforeRaw = storageB.getItem(STUDY_STORAGE_KEY);

  // 非法导入不能破坏原存储
  assert.equal(importStudyBackup('not-json{{{', 'merge', storageB).ok, false);
  assert.equal(
    importStudyBackup('{"format":"lantai-study-backup","version":2,"state":{}}', 'merge', storageB).ok,
    false,
  );
  assert.equal(importStudyBackup('{"version":1,"state":"bad"}', 'merge', storageB).ok, false);
  assert.equal(storageB.getItem(STUDY_STORAGE_KEY), beforeRaw);

  // merge 导入保留现有并追加新项
  const merged = importStudyBackup(backupJson, 'merge', storageB);
  assert.equal(merged.ok, true);
  if (merged.ok) {
    assert.equal(merged.addedBookmarks, 1);
    assert.equal(merged.addedComparisons, 1);
    assert.equal(merged.addedFootprints, 1);
    assert.equal(merged.state.bookmarks.length, 2);
    assert.deepEqual(merged.state.footprints.eras, ['tang', 'song']);
  }

  // 重复 merge 不会增加计数
  const mergedAgain = importStudyBackup(backupJson, 'merge', storageB);
  assert.equal(mergedAgain.ok, true);
  if (mergedAgain.ok) {
    assert.equal(mergedAgain.addedBookmarks, 0);
    assert.equal(mergedAgain.addedComparisons, 0);
  }

  // replace 导入覆盖旧内容
  const replaced = importStudyBackup(backupJson, 'replace', storageB);
  assert.equal(replaced.ok, true);
  if (replaced.ok) {
    assert.equal(replaced.state.bookmarks.length, 1);
    assert.equal(replaced.state.bookmarks[0].id, 'su-shi');
    assert.deepEqual(replaced.state.footprints.eras, ['song']);
  }
});

test('study-store: 防御原型污染与畸形字段，且故障存储回退到内存会话', () => {
  const pollutedJson =
    '{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"version":1,"bookmarks":[{"kind":"person","id":"__proto__","title":"bad","href":"/bad"},{"kind":"person","id":"du-fu","title":"杜甫","href":"/people/du-fu"}],"footprints":{"eras":["tang","constructor","prototype"]}}';
  const migrated = migrateStudyState(pollutedJson);
  assert.equal(({} as { polluted?: unknown }).polluted, undefined);
  assert.deepEqual(
    migrated.bookmarks.map((b) => b.id),
    ['du-fu'],
  );
  assert.deepEqual(migrated.footprints.eras, ['tang']);

  const empty = emptyStudyState();
  assert.equal(empty.version, 1);
  assert.deepEqual(migrateStudyState('malformed').bookmarks, []);
  assert.deepEqual(migrateStudyState(null).comparisons, []);

  // 模拟 SecurityError 故障存储
  const faulty = createFaultyStorage('SecurityError', true);
  assert.equal(isStudyStorageAvailable(faulty), false);
  const res = toggleBookmark({ kind: 'place', id: 'luoyang', title: '洛阳', href: '/places/luoyang' }, faulty);
  assert.equal(res.bookmarked, true);
  assert.equal(isBookmarked('place', 'luoyang', faulty), true);
  assert.equal(loadStudyState(faulty).bookmarks.length, 1);
  assert.match(exportStudyBackup(faulty), /luoyang/);
  const cleared = clearStudyState(faulty);
  assert.equal(cleared.bookmarks.length, 0);
  assert.equal(isBookmarked('place', 'luoyang', faulty), false);
});

test('share-cards: wrapCardLines 中英文混排折行、显式换行与省略号截断', () => {
  // 4 个汉字 = 4 单位，刚好 2 行不加省略号
  assert.deepEqual(wrapCardLines('太白青莲居士诗仙', 4, 2), ['太白青莲', '居士诗仙']);
  // 超出 2 行在末行加省略号，且不越界
  assert.deepEqual(wrapCardLines('太白青莲居士诗仙也', 4, 2), ['太白青莲', '居士诗…']);
  // ASCII 计 0.55 单位：6 个 ASCII = 3.30 > 3 单位，5 个 = 2.75 <= 3 单位
  assert.deepEqual(wrapCardLines('HelloWorld', 3, 3), ['Hello', 'World']);
  // 混合文本与显式换行
  assert.deepEqual(wrapCardLines('A李白\nB杜甫', 5, 4), ['A李白', 'B杜甫']);
  assert.deepEqual(wrapCardLines('第一行\n第二行\n第三行', 10, 2), ['第一行', '第二行…']);
});

test('share-cards: 4 类切片卡正确产出 SVG、viewBox、核心字段与出处回链', () => {
  const yearPayload: YearShareCardPayload = {
    kind: 'year',
    year: 755,
    yearLabel: '公元 755 年',
    reignTitles: ['唐 · 天宝十四载', '南诏 · 赞普钟四年'],
    events: [{ title: '安禄山范阳起兵', meta: '十一月 · 渔阳鼙鼓动地来' }, { title: '封常清、高仙芝守潼关' }],
    people: [
      { name: '李白', ageText: '55 岁', meta: '翰林供奉退居漫游' },
      { name: '杜甫', ageText: '44 岁', meta: '赴奉先县途中写《自京赴奉先县咏怀五百字》' },
    ],
    sources: ['《旧唐书·玄宗纪》', '《资治通鉴·唐纪三十三》'],
    urlPath: '/year/755',
  };
  const yearCard = renderShareCardSvg(yearPayload);
  assert.equal(yearCard.width, 880);
  assert.ok(yearCard.svg.includes('<svg'));
  assert.ok(yearCard.svg.includes(`viewBox="0 0 880 ${yearCard.height}"`));
  assert.ok(yearCard.svg.includes('公元 755 年'));
  assert.ok(yearCard.svg.includes('安禄山范阳起兵'));
  assert.ok(yearCard.svg.includes('出处与口径'));
  assert.ok(yearCard.svg.includes('lantai.0xenzyme.dev/year/755'));

  const comparePayload: CompareShareCardPayload = {
    kind: 'compare',
    title: '李白 · 杜甫共时对照',
    overlapSummary: '二人同历开元盛世与安史之乱，天宝三载于洛阳初遇并同游梁宋。',
    axisStart: 700,
    axisEnd: 780,
    people: [
      { name: '李白', birth: 701, death: 762, lifeText: '701—762 年', highlight: '天宝三载洛阳遇杜甫' },
      { name: '杜甫', birth: 712, death: 770, lifeText: '712—770 年', highlight: '长安十载后入蜀' },
    ],
    highlights: ['李白年长杜甫十一岁，二人相交二十余年。'],
    sources: ['《新唐书·文艺传》'],
    urlPath: '/compare?people=li-bai,du-fu',
  };
  const compareCard = renderShareCardSvg(comparePayload);
  assert.ok(compareCard.svg.includes(`viewBox="0 0 880 ${compareCard.height}"`));
  assert.ok(compareCard.svg.includes('李白 · 杜甫共时对照'));
  assert.ok(compareCard.svg.includes('lantai.0xenzyme.dev/compare?people=li-bai,du-fu'));
  assert.ok(compareCard.svg.includes('<rect'));

  const collectionPayload: CollectionShareCardPayload = {
    kind: 'collection',
    title: '汉初三杰',
    listTypeLabel: '史家合论',
    periodLabel: '秦末汉初',
    summary: '刘邦自评运筹帷幄、镇国家抚百姓、战必胜攻必取三人，各有不可替代之功。',
    stats: [
      { label: '核心人物', value: '3 人' },
      { label: '跨度', value: '前 256—前 185 年' },
    ],
    members: [
      { name: '张良', lifeText: '？—前 186 年', role: '运筹帷幄之中，决胜千里之外' },
      { name: '萧何', lifeText: '前 257—前 193 年', role: '镇国家，抚百姓，给馈饷，不绝粮道' },
      { name: '韩信', lifeText: '约前 231—前 196 年', role: '连百万之军，战必胜，攻必取' },
    ],
    relatedSummary: '同脉关联：项羽、陈平、周勃。',
    sources: ['《史记·高祖本纪》'],
    urlPath: '/collections/han-chu-san-jie',
  };
  const collectionCard = renderShareCardSvg(collectionPayload);
  assert.ok(collectionCard.svg.includes(`viewBox="0 0 880 ${collectionCard.height}"`));
  assert.ok(collectionCard.svg.includes('汉初三杰'));
  assert.ok(collectionCard.svg.includes('史家合论'));
  assert.ok(collectionCard.svg.includes('lantai.0xenzyme.dev/collections/han-chu-san-jie'));

  const comparisonPayload: ComparisonShareCardPayload = {
    kind: 'comparison',
    collectionTitle: '三国正史与演义对照',
    topic: '赤壁火攻主导权',
    historyText: '《三国志》载周瑜部将黄盖建策火攻，诸葛亮主要出使结盟。',
    alternateLabel: '《三国演义》叙事',
    alternateText: '演义增设借东风、草船借箭等桥段，强化诸葛亮神机妙算。',
    sources: ['《三国志·吴书·周瑜传》'],
    urlPath: '/collections/three-kingdoms-compare',
  };
  const comparisonCard = renderShareCardSvg(comparisonPayload);
  assert.ok(comparisonCard.svg.includes(`viewBox="0 0 880 ${comparisonCard.height}"`));
  assert.ok(comparisonCard.svg.includes('正史直载（确载）'));
  assert.ok(comparisonCard.svg.includes('《三国演义》叙事'));
  assert.ok(comparisonCard.svg.includes('lantai.0xenzyme.dev/collections/three-kingdoms-compare'));
});

test('share-cards: 超长正文动态增高不截断关键尾注，且彻底转义 XSS 载荷', () => {
  const shortCard = renderShareCardSvg({
    kind: 'comparison',
    collectionTitle: '专题',
    topic: '短正文测试',
    historyText: '正史短载。',
    alternateLabel: '异说',
    alternateText: '别传短记。',
    sources: ['《史记》'],
    urlPath: '/collections/short',
  });

  const longParagraph = '汉武帝元狩四年漠北之战，卫青、霍去病分道出塞千里，深入大漠决战匈奴主力。'.repeat(18);
  const longCard = renderShareCardSvg({
    kind: 'comparison',
    collectionTitle: '专题',
    topic: '超长正文测试',
    historyText: longParagraph,
    alternateLabel: '别传异说',
    alternateText: `${longParagraph}\n关键尾注保留验证`,
    sources: ['《汉书·卫青霍去病传》', '口径：以《汉书》本传为基准补注'],
    urlPath: '/collections/long-note-check',
  });

  const plainSvgText = longCard.svg.replace(/<[^>]+>/g, '');
  assert.ok(longCard.height > shortCard.height + 400, '超长正文应驱动 SVG 高度显著增长');
  assert.ok(plainSvgText.includes('关键尾注保留验证'), '超长正文不应截断末尾正文');
  assert.ok(plainSvgText.includes('口径：以《汉书》本传为基准补注'), '超长正文不应截断关键出处尾注');
  assert.ok(longCard.svg.includes('出处与口径'));
  assert.ok(longCard.svg.includes('lantai.0xenzyme.dev/collections/long-note-check'));

  // XSS 转义验证
  const xss = '<script>alert("xss")</script>';
  const xssCard = renderShareCardSvg({
    kind: 'year',
    year: 755,
    yearLabel: `标题 ${xss}`,
    reignTitles: [`年号 ${xss}`],
    events: [{ title: `事件 ${xss}`, meta: `备注 ${xss}` }],
    people: [{ name: `人物 ${xss}`, ageText: `50 ${xss}`, meta: `身份 ${xss}` }],
    sources: [`出处 ${xss}`],
    urlPath: `/year/755?q=${xss}`,
  });

  assert.equal(xssCard.svg.includes('<script>'), false, 'SVG 中绝不允许出现未转义 <script> 标签');
  assert.equal(xssCard.svg.includes('alert("xss")'), false, '双引号与脚本片段必须经过转义');
  assert.ok(xssCard.svg.includes('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'));
});
