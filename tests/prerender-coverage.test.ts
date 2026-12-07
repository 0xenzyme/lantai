import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const counts = { eras: 26, places: 80, concepts: 24, collections: 71, paths: 16 };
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
  for (const [section, count] of Object.entries(counts)) {
    const data = JSON.parse(readFileSync(`public/data/${section}.json`, 'utf8'));
    const entries: { id: string }[] = section === 'eras' || section === 'collections' ? data : data[section];
    assert.equal(entries.length, count, section);
    paths.push(...entries.map(({ id }) => `/${section}/${id}`));
  }
  assert.equal(new Set(paths).size, 230);
  return paths;
}

test('预渲染从五份完整索引生成详情路径', () => {
  expectedPaths();
  const script = readFileSync('scripts/prerender.mjs', 'utf8');
  const details = script.match(/const details = \[([\s\S]*?)\n\];/)?.[1];
  assert.ok(details, '缺少预渲染详情路径列表');
  for (const section of Object.keys(counts)) {
    const binding = section === 'eras' || section === 'collections' ? section : `{ ${section} }`;
    assert.ok(
      script.includes(`const ${binding} = JSON.parse(await readFile(new URL('data/${section}.json', dist), 'utf8'))`),
      `未读取 ${section} 索引`,
    );
    assert.ok(details.includes(`...${section}.map(({ id }) => \`/${section}/\${id}\`)`), `未全量映射 ${section} 详情`);
  }
  for (const path of featured) assert.ok(details.includes(`'${path}'`), path);
});

test('构建后的 sitemap 精确覆盖全部 230 个 URL', (t) => {
  const sitemap = 'dist/sitemap.xml';
  if (!existsSync(sitemap)) return t.skip('尚未生成 sitemap.xml');
  const xml = readFileSync(sitemap, 'utf8');
  const actual = Array.from(xml.matchAll(/<loc>([^<]*)<\/loc>/g), ([, url]) => url);
  const expected = expectedPaths().map((path) => new URL(path, 'https://lantai.0xenzyme.dev').href);
  assert.deepEqual(actual.sort(), expected.sort());
});
