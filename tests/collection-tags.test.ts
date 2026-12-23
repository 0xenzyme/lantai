import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { compileCatalog } from '../pipeline/compile';
import { collectionTagIndex } from '../pipeline/lint';
import { lintCatalogSchema } from '../pipeline/lint-schema';
import { COLLECTION_TAG_GROUP_IDS, loadPipeline, parseCollectionTagVocabulary } from '../pipeline/load';
import { FAMILY_COLLECTION_TAG, FAMILY_COLLECTION_TAG_ID, type CollectionTagVocabulary } from '../src/types';
import { createContentFixture } from './content-fixture';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const vocabularyPath = 'pipeline/vocab/collection-tags.json';
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

test('受控标签词表：四组齐备，体系组正好是世家大族，词条 id 与 name 全表唯一，规划点名的标签都在', () => {
  const vocabulary = loadPipeline(join(repoRoot, 'pipeline')).collectionTags!;
  assert.deepEqual(vocabulary.map((group) => group.id).sort(), [...COLLECTION_TAG_GROUP_IDS].sort());
  assert.deepEqual(
    vocabulary.find((group) => group.id === 'system')!.tags.map(({ id, name }) => [id, name]),
    [[FAMILY_COLLECTION_TAG_ID, FAMILY_COLLECTION_TAG]],
  );
  const terms = vocabulary.flatMap((group) => group.tags.map((tag) => ({ ...tag, group: group.id })));
  assert.equal(new Set(terms.map((tag) => tag.id)).size, terms.length, '词条 id 兼作目录的 query 参数值，不能重复');
  assert.equal(new Set(terms.map((tag) => tag.name)).size, terms.length, '词条 name 就是 tags 里的写法，不能重复');
  for (const tag of terms) assert.match(tag.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, tag.name);

  // docs/内容规划.md Q2 与群像专题策划「目录怎么分」点名的标签。
  const groupsByName = new Map(terms.map((tag) => [tag.name, tag.group]));
  for (const [group, names] of [
    ['identity', '帝王 名臣 名将 诗人 功臣 思想家 学者 科学家 医家 女性 书画家 出使与远行'],
    ['theme', '变法与党争 统一战争 民族关系 诗词 书画 戏曲 史学 治水与农工'],
    ['region', '中原 山东 河北 关中 河东 江东'],
  ] as const) {
    for (const name of names.split(' ')) assert.equal(groupsByName.get(name), group, name);
  }
});

test('词表加载时自检：重复的 id 或 name、体系组不是世家大族、缺地域组、未知分组都会让加载失败', () => {
  const valid = loadPipeline(join(repoRoot, 'pipeline')).collectionTags!;
  assert.deepEqual(parseCollectionTagVocabulary(clone(valid), vocabularyPath), valid);
  assert.throws(() => parseCollectionTagVocabulary({ id: 'identity' }, vocabularyPath), /必须是分组数组/);

  const dupId = clone(valid);
  dupId.find((group) => group.id === 'theme')!.tags.push({ id: 'diwang', name: '新词' });
  assert.throws(() => parseCollectionTagVocabulary(dupId, vocabularyPath), /词条 id 重复：diwang/);

  const dupName = clone(valid);
  dupName.find((group) => group.id === 'theme')!.tags.push({ id: 'xin-ci', name: '帝王' });
  assert.throws(() => parseCollectionTagVocabulary(dupName, vocabularyPath), /词条 name 重复：帝王/);

  const renamedFamily = clone(valid);
  renamedFamily.find((group) => group.id === 'system')!.tags[0]!.name = '世家';
  assert.throws(() => parseCollectionTagVocabulary(renamedFamily, vocabularyPath), /体系组必须正好是 family／世家大族/);

  const strayGroup = clone(valid) as CollectionTagVocabulary;
  strayGroup.push({ id: 'genre', name: '体裁', tags: [{ id: 'a', name: '甲' }] });
  assert.throws(
    () => parseCollectionTagVocabulary(strayGroup, vocabularyPath),
    /的 id 必须是 system、identity、theme、region 之一/,
  );

  const noRegion = clone(valid).filter((group) => group.id !== 'region');
  assert.throws(() => parseCollectionTagVocabulary(noRegion, vocabularyPath), /缺少地域组 region/);

  const upperId = clone(valid);
  upperId.find((group) => group.id === 'identity')!.tags.push({ id: 'MingChen', name: '新词' });
  assert.throws(() => parseCollectionTagVocabulary(upperId, vocabularyPath), /的 id 必须是小写 kebab-case/);
});

test('管线目录缺词表文件时不影响加载，collectionTags 为 undefined，标签门禁随之不查', (t) => {
  const root = createContentFixture('lantai-collection-tags-');
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const pipelineRoot = join(root, 'pipeline');
  assert.ok(loadPipeline(pipelineRoot).collectionTags);
  rmSync(join(pipelineRoot, 'vocab', 'collection-tags.json'));
  assert.equal(loadPipeline(pipelineRoot).collectionTags, undefined);
});

test('编译进目录的词表只带 id 与 name，不带口径说明与体系组；通过目录 schema，且与已编译的 index.json 一致', () => {
  const data = loadPipeline(join(repoRoot, 'pipeline'));
  const catalog = compileCatalog(data);
  assert.deepEqual(
    catalog.collectionTags?.map((group) => group.id),
    ['identity', 'theme', 'region'],
  );
  for (const group of catalog.collectionTags!) {
    assert.deepEqual(Object.keys(group).sort(), ['id', 'name', 'tags']);
    for (const tag of group.tags) assert.deepEqual(Object.keys(tag).sort(), ['id', 'name']);
  }
  // 目录 schema 对 editorial.events 另有口径（lintPipeline 校验前会摘掉它），这里只看词表字段。
  const schemaMessages = lintCatalogSchema(catalog, 'public/data/index.json');
  assert.deepEqual(
    schemaMessages.filter((message) => message.path.includes('collectionTags')),
    [],
  );
  // schema 确实在管这个字段：形状不对会被拦下。
  const malformed = lintCatalogSchema(
    {
      ...catalog,
      collectionTags: [
        { id: 'Bad_Id', name: '词表', tags: [{ id: 'ok', name: '甲', note: '多出的字段' }] },
      ] as unknown as typeof catalog.collectionTags,
    },
    'public/data/index.json',
  ).filter((message) => message.path.includes('collectionTags'));
  assert.ok(malformed.length >= 2);
  assert.deepEqual(
    malformed.map(({ level }) => level),
    malformed.map(() => 'error'),
  );
  // 改了词表要重新 npm run content，否则目录读到的是旧词表。
  assert.deepEqual(
    JSON.parse(readFileSync(join(repoRoot, 'public/data/index.json'), 'utf8')).collectionTags,
    catalog.collectionTags,
  );

  const index = collectionTagIndex(data.collectionTags)!;
  assert.ok(index.names.has(FAMILY_COLLECTION_TAG));
  assert.ok(index.names.has('帝王'));
  assert.ok(index.names.has('变法与党争'));
  assert.equal(index.regions.at(-1), '闽');
  assert.ok(index.regions.includes('关中') && !index.names.has('不在词表'));
});
