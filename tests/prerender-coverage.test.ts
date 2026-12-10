import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const minimumCounts = { eras: 26, places: 80, concepts: 24, collections: 87, paths: 19 };
const directories = [
  '/',
  '/people',
  '/events',
  '/eras',
  '/collections',
  '/places',
  '/concepts',
  '/paths',
  '/year',
  '/compare',
  '/study',
];
const featured = ['/people/li-bai', '/events/anshi-zhiluan'];

function expectedPaths(): string[] {
  const paths = [...directories, ...featured];
  for (const [section, minimum] of Object.entries(minimumCounts)) {
    const data = JSON.parse(readFileSync(`public/data/${section}.json`, 'utf8'));
    const entries: { id: string }[] = section === 'eras' || section === 'collections' ? data : data[section];
    assert.ok(entries.length >= minimum, `${section} 至少应有 ${minimum} 项`);
    const detailIds = readdirSync(`public/data/${section}`)
      .filter((name) => name.endsWith('.json'))
      .map((name) => name.slice(0, -5))
      .sort();
    assert.deepEqual(entries.map((entry) => entry.id).sort(), detailIds, `${section} 索引和详情须一一对应`);
    paths.push(...entries.map(({ id }) => `/${section}/${id}`));
  }
  assert.equal(new Set(paths).size, paths.length, '页面路径不能重复');
  return paths;
}

test('预渲染从五份完整索引生成详情路径', () => {
  expectedPaths();
  const script = readFileSync('scripts/prerender.mjs', 'utf8');
  const details = script.match(/const details = \[([\s\S]*?)\n\];/)?.[1];
  assert.ok(details, '缺少预渲染详情路径列表');
  for (const section of Object.keys(minimumCounts)) {
    const binding = section === 'eras' || section === 'collections' ? section : `{ ${section} }`;
    assert.ok(
      script.includes(`const ${binding} = JSON.parse(await readFile(new URL('data/${section}.json', dist), 'utf8'))`),
      `未读取 ${section} 索引`,
    );
    assert.ok(details.includes(`...${section}.map(({ id }) => \`/${section}/\${id}\`)`), `未全量映射 ${section} 详情`);
  }
  for (const path of featured) assert.ok(details.includes(`'${path}'`), path);
});

test('构建后的 sitemap 不多不少覆盖目录、精选页和五类索引的全部 URL', (t) => {
  const sitemap = 'dist/sitemap.xml';
  if (!existsSync(sitemap)) return t.skip('尚未生成 sitemap.xml');
  const xml = readFileSync(sitemap, 'utf8');
  const actual = Array.from(xml.matchAll(/<loc>([^<]*)<\/loc>/g), ([, url]) => url);
  const expected = expectedPaths().map((path) => new URL(path, 'https://lantai.0xenzyme.dev').href);
  assert.deepEqual(actual.sort(), expected.sort());
});
