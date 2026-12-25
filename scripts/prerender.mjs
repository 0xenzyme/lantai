import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SiteHeader } from '../src/react/SiteHeader';
import { loadCollection, loadConcept, loadEra, loadEvent, loadPath, loadPerson, loadPlace } from '../src/site/data';
import { escapeHtml } from '../src/site/escape';
import { loadSitePage, sitePageTitle } from '../src/site/page-loader';

const origin = 'https://lantai.0xenzyme.dev';
const dist = new URL('../dist/', import.meta.url);
const template = await readFile(new URL('index.html', dist), 'utf8');
const metadataSlot = /<!-- page metadata -->[\s\S]*?<!-- \/page metadata -->/;
const contentSlot = '<!-- page content -->';
if (!metadataSlot.test(template) || !template.includes(contentSlot)) {
  throw new Error('构建产物缺少页面预渲染标记。');
}

// 这个独立构建进程读取 Vite 已复制的 JSON，沿用浏览器加载器和数据校验。
globalThis.fetch = async (path) => {
  if (typeof path !== 'string' || !/^\/data\/[a-z0-9-]+(?:\/[a-z0-9-]+)?\.json$/.test(path)) {
    throw new Error(`无法预渲染数据请求：${path}`);
  }
  const json = await readFile(new URL(path.slice(1), dist), 'utf8');
  return new Response(json, { headers: { 'Content-Type': 'application/json' } });
};

const directories = [
  ['/', '在兰台浏览中国历史人物、事件、朝代和群像，沿时间轴了解它们的联系。'],
  ['/people', '浏览中国历史人物列传，查看人物生卒、生平、相关事件与出处。'],
  ['/events', '浏览中国历史纪事，按年代查阅事件经过、相关人物与出处。'],
  ['/eras', '按历史分期、朝代别名或公元年份查找朝代与时期，比较并行政权的起讫年代，阅读相关人物与纪事。'],
  ['/collections', '按历史人物群像阅读专题，了解同一时代、学派或事件中的人物。'],
  ['/places', '按历史重镇、都城与古战场浏览中国历史事件与人物脉络。'],
  ['/concepts', '按政治、经济赋役、选官科举、军事与思想脉络浏览中国历史制度与概念。'],
  ['/paths', '带着历史问题进入正史，以四步导读串联人物、事件、年份与对比台。'],
  ['/year', '按公元年份或年号切片浏览中国历史：同屏查看当年政权年号、历史事件与在世人物。'],
  ['/compare', '自由对比多位中国历史人物：并排查看生命区间重叠、同龄对照、共同事件与显式关系路径。'],
  ['/study', '查看本机保存的历史收藏、自定义人物对比组合与探索足迹，并支持 JSON 备份导入与导出。'],
];

const eras = JSON.parse(await readFile(new URL('data/eras.json', dist), 'utf8'));
const { places } = JSON.parse(await readFile(new URL('data/places.json', dist), 'utf8'));
const { concepts } = JSON.parse(await readFile(new URL('data/concepts.json', dist), 'utf8'));
const collections = JSON.parse(await readFile(new URL('data/collections.json', dist), 'utf8'));
const { paths } = JSON.parse(await readFile(new URL('data/paths.json', dist), 'utf8'));
const details = [
  ...new Set([
    '/people/li-bai',
    '/events/anshi-zhiluan',
    ...eras.map(({ id }) => `/eras/${id}`),
    ...places.map(({ id }) => `/places/${id}`),
    ...concepts.map(({ id }) => `/concepts/${id}`),
    ...paths.map(({ id }) => `/paths/${id}`),
    ...collections.map(({ id }) => `/collections/${id}`),
  ]),
];

const detailMetadata = new Map([
  [
    'people',
    async (id) => {
      const person = await loadPerson(id);
      return { heading: person.display, description: person.bio };
    },
  ],
  [
    'events',
    async (id) => {
      const event = await loadEvent(id);
      return { heading: event.display, description: event.desc };
    },
  ],
  [
    'eras',
    async (id) => {
      const era = await loadEra(id);
      return {
        heading: era.name,
        description: era.summary?.trim() || `浏览${era.name}时期的年代范围、历史事件与人物脉络。`,
      };
    },
  ],
  [
    'collections',
    async (id) => {
      const collection = await loadCollection(id);
      return { heading: collection.name, description: collection.summary };
    },
  ],
  [
    'places',
    async (id) => {
      const place = await loadPlace(id);
      return {
        heading: place.name,
        description: place.summary?.trim() || `了解${place.name}的历史沿革，浏览与此地相关的事件和人物。`,
      };
    },
  ],
  [
    'concepts',
    async (id) => {
      const concept = await loadConcept(id);
      return {
        heading: concept.name,
        description: concept.summary?.trim() || `了解${concept.name}的历史背景，浏览相关人物与事件。`,
      };
    },
  ],
  [
    'paths',
    async (id) => {
      const path = await loadPath(id);
      return { heading: path.title, description: path.summary };
    },
  ],
]);

function metadata(path, heading, description, indexable) {
  const title = escapeHtml(sitePageTitle(path, heading));
  const excerpt = description?.trim().split(/\r?\n/, 1)[0];
  if (!excerpt) throw new Error(`缺少页面摘要：${path}`);
  const summary = escapeHtml(excerpt.length > 150 ? `${excerpt.slice(0, 149)}…` : excerpt);
  const url = escapeHtml(new URL(path, origin).href);
  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${summary}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${summary}" />`,
    `<meta property="og:url" content="${url}" />`,
    ...(path === '/timeline'
      ? ['<link rel="preload" as="image" href="/media/banners/banner-timeline-1440.webp" fetchpriority="high" />']
      : []),
    ...(indexable ? [] : ['<meta name="robots" content="noindex" />']),
  ].join('\n    ');
}

function documentFor(path, { heading, description, section, content, indexable }) {
  const body = renderToStaticMarkup(createElement(SiteHeader, { section }));
  return template
    .replace(metadataSlot, () => metadata(path, heading, description, indexable))
    .replace(contentSlot, () => `${body}<div id="site-page">${content}</div>`);
}

async function writePage(path, page) {
  const output = new URL(path === '/' ? 'index.html' : `${path.slice(1)}.html`, dist);
  await mkdir(new URL('.', output), { recursive: true });
  await writeFile(output, documentFor(path, page));
}

async function renderPage(path) {
  const page = await loadSitePage(path, '');
  if (page.library.failures.length || page.content.includes('lt-state-page')) {
    throw new Error(`无法生成完整页面：${path} ${page.library.failures.join(', ')}`);
  }
  return page;
}

for (const [path, description] of directories) {
  await writePage(path, { ...(await renderPage(path)), description, indexable: true });
}
for (const path of details) {
  const page = await renderPage(path);
  const id = path.split('/').at(-1);
  const loadMetadata = detailMetadata.get(page.section);
  if (!id || !loadMetadata) throw new Error(`无法解析详情路径：${path}`);
  await writePage(path, { ...page, ...(await loadMetadata(id)), indexable: true });
}

await writePage('/timeline', {
  heading: '年表',
  description: '在交互年表中查看中国历史人物、战事和事件的年代坐标。',
  section: 'timeline',
  content:
    '<main class="lt-page lt-state-page" id="main-content"><h1>年表</h1><p>请启用 JavaScript，使用交互年表浏览人物、战事和事件。</p></main>',
  indexable: false,
});
await writePage('/search', {
  ...(await renderPage('/search')),
  heading: '搜索',
  description: '搜索兰台的人物、事件、群像和朝代。',
  indexable: false,
});

const locations = [...directories.map(([path]) => path), ...details].map(
  (path) => `  <url><loc>${escapeHtml(new URL(path, origin).href)}</loc></url>`,
);
const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...locations,
  '</urlset>',
  '',
].join('\n');
await writeFile(new URL('sitemap.xml', dist), sitemap);
console.log(`预渲染 ${directories.length} 个索引页、${details.length} 个详情页及年表、搜索，已生成 sitemap.xml。`);
