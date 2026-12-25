import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { Catalog, PersonDetail } from '../src/types';
import type { SiteLibrary } from '../src/site/data';
import { extractLocalGraph, relationNetworkFrame, renderPersonLocalGraph } from '../src/site/person-relation-graph';
import { layoutRelationNetwork } from '../src/site/person-relation-network-layout';
import { renderPersonDetail } from '../src/site/person';

const liBai = JSON.parse(readFileSync('public/data/people/li-bai.json', 'utf8')) as PersonDetail;
const liLongJi = JSON.parse(readFileSync('public/data/people/li-long-ji.json', 'utf8')) as PersonDetail;
const duFu = JSON.parse(readFileSync('public/data/people/du-fu.json', 'utf8')) as PersonDetail;

const library: SiteLibrary = {
  catalog: JSON.parse(readFileSync('public/data/index.json', 'utf8')) as Catalog,
  people: JSON.parse(readFileSync('public/data/people.json', 'utf8')),
  events: [],
  collections: [],
  eras: [],
  failures: [],
};

test('关系网画幅跟着容器走：宽屏姓名约 16px，窄容器降到约 12px，人物多的窄图加高', () => {
  const wide = relationNetworkFrame(38, 1120);
  assert.deepEqual([wide.width, wide.height, wide.boxWidth], [933, 505, 1120]);
  const laptop = relationNetworkFrame(38, 900);
  assert.equal(laptop.boxWidth, 900);
  assert.ok(Math.abs(laptop.boxWidth / laptop.width - 0.964) < 0.002, '容器变窄时按比例缩小姓名');
  assert.equal(
    relationNetworkFrame(38, 600).boxWidth / relationNetworkFrame(38, 600).width < 0.955,
    true,
    '最窄也保持约 12px',
  );
  const phone = relationNetworkFrame(38, 358);
  assert.deepEqual([phone.width, phone.height, phone.boxWidth], [377, 590, 358]);
  const crowded = relationNetworkFrame(84, 358);
  assert.equal(crowded.height, 705);
  assert.ok(crowded.height > phone.height, '人物更多的窄图要更高');
  const few = relationNetworkFrame(3, 1120);
  assert.deepEqual([few.width, few.height, few.boxWidth], [660, 335, 792], '人物少时不铺满整行');
  assert.deepEqual([relationNetworkFrame(2, 358).height, relationNetworkFrame(2, 1120).height], [200, 200]);
});

test('关系网布局把所有人物留在画幅内', () => {
  const { nodes } = extractLocalGraph(liLongJi, library);
  const frame = relationNetworkFrame(nodes.length, 358);
  const points = layoutRelationNetwork(
    nodes.map((node) => ({ id: node.id, halfWidth: node.display.length * 6.5, fixed: node.isCenter })),
    [],
    frame.width,
    frame.height,
  );
  for (const [index, node] of nodes.entries()) {
    const { x, y } = points[index];
    assert.ok(Number.isFinite(x) && Number.isFinite(y), `坐标非有限数字: ${node.id}`);
    assert.ok(x >= 0 && x <= frame.width && y >= 0 && y <= frame.height, `${node.id} 超出画幅: ${x}, ${y}`);
  }
});

test('李白局部图谱正确提取一度人物与关系连线', () => {
  const { nodes, edges } = extractLocalGraph(liBai, library);

  assert.equal(nodes[0].id, 'li-bai');
  assert.equal(nodes[0].isCenter, true);
  // 李白现在包含 9 条显式关联关系 (杜甫、唐玄宗、高适、永王李璘、孟浩然、王维、郭子仪、白居易、贺知章)
  assert.equal(nodes.length, 10); // 1 中心 + 9 关联
  assert.equal(edges.length, 9);

  const targetIds = new Set(nodes.map((n) => n.id));
  assert.ok(targetIds.has('du-fu'));
  assert.ok(targetIds.has('gao-shi'));
  assert.ok(targetIds.has('li-long-ji'));
  assert.ok(targetIds.has('li-lin-757'));
  assert.ok(targetIds.has('meng-hao-ran'));
  assert.ok(targetIds.has('wang-wei'));
  assert.ok(targetIds.has('guo-zi-yi'));
  assert.ok(targetIds.has('bai-ju-yi'));
  assert.ok(targetIds.has('he-zhizhang'));
});

test('杜甫局部图谱正确提取盛唐文人圈与政治圈多维关系网络', () => {
  const { nodes, edges } = extractLocalGraph(duFu, library);

  assert.equal(nodes[0].id, 'du-fu');
  assert.equal(nodes[0].isCenter, true);
  assert.equal(nodes.length, 12); // 杜甫与 11 位直接关联的人物
  assert.equal(edges.length, 11);
  assert.ok(edges.some((edge) => edge.type === 'peer' && [edge.source, edge.target].includes('cen-shen')));

  const targetIds = new Set(nodes.map((n) => n.id));
  assert.ok(targetIds.has('li-bai'));
  assert.ok(targetIds.has('gao-shi'));
  assert.ok(targetIds.has('fang-guan'));
  assert.ok(targetIds.has('li-heng'));
  assert.ok(targetIds.has('wang-wei'));
  assert.ok(targetIds.has('li-long-ji'));
  assert.ok(targetIds.has('meng-hao-ran'));
  assert.ok(targetIds.has('li-lin-fu'));
  assert.ok(targetIds.has('yang-guo-zhong'));
  assert.ok(targetIds.has('guo-zi-yi'));
});

test('李隆基关系网：节点记全关系类型，关系多的图给分类筛选', () => {
  const { nodes, edges } = extractLocalGraph(liLongJi, library);

  assert.equal(nodes[0].id, 'li-long-ji');
  assert.equal(nodes[0].isCenter, true);
  assert.equal(nodes[0].types.length, 4, '中心人物记全涉及的关系类型');
  assert.equal(nodes.length, 43); // 1 中心 + 42 关联人物（随专题关系编译增量更新）
  assert.equal(edges.length, 45);

  assert.ok(nodes.some((n) => n.id === 'gao-xian-zhi'));
  assert.ok(nodes.some((n) => n.id === 'ge-shu-han'));
  assert.ok(nodes.some((n) => n.id === 'gao-shi'));
  assert.ok(nodes.some((n) => n.id === 'meng-hao-ran'));
  const yang = nodes.find((n) => n.id === 'yang-yu-huan')!;
  assert.deepEqual(yang.types, ['kin', 'ruler-subject'], '同一人的多种关系记在同一个节点上');

  // 验证 HTML 渲染包含分类筛选
  const html = renderPersonLocalGraph(liLongJi, library);
  assert.ok(html.includes('data-graph-filter="ruler-subject"'));
  assert.ok(html.includes('data-graph-filter="kin"'));
});

test('关系图只有一种呈现：页内没有展开大图的入口，关系少的默认用列表', () => {
  const page = renderPersonDetail(liLongJi, library);
  const panel = page.match(
    /<section class="lt-section lt-person-panel lt-person-relations-panel"[\s\S]*?<\/section>/,
  )?.[0];
  assert.ok(panel, '关系分区应带标题');
  assert.match(
    panel,
    /<h2 id="person-relations"><span>重要关系<\/span><\/h2><div class="lt-segmented" aria-label="关系呈现方式">/,
  );
  assert.match(panel, /data-person-relation-mode="graph" aria-pressed="true"/);
  assert.match(panel, /<svg viewBox="0 0 933 505" class="lt-local-graph-svg"/, '关系多的先看图，图直接画在页内');
  assert.doesNotMatch(page, /expand-modal|展开大图|lt-person-graph-dialog|lt-graph-node-initial|lt-graph-node-halo/);

  // 只有几条关系的人物（如仅 6 条边的孟浩然）：先给列表，不给分类筛选，也不在页内放查找框。
  const mengHaoRan = JSON.parse(readFileSync('public/data/people/meng-hao-ran.json', 'utf8')) as PersonDetail;
  const sparse = renderPersonDetail(mengHaoRan, library);
  assert.match(sparse, /lt-person-relations-panel" aria-labelledby="person-relations" data-relation-sparse>/);
  assert.match(sparse, /data-person-relation-mode="list" aria-pressed="true"/);
  assert.doesNotMatch(sparse, /data-graph-filter=/);
  const hidden = sparse.match(/<div class="lt-person-relation-graph-container" hidden>/);
  assert.ok(hidden, '关系少的图收起，切到「关系图」再看');
});

test('李隆基与杨贵妃的亲族和君臣关系分两条平行线绘制', () => {
  const html = renderPersonLocalGraph(liLongJi, library);
  const pair = [
    ...html.matchAll(
      /data-source="li-long-ji" data-target="yang-yu-huan" data-edge-type="([^"]+)" data-edge-offset="([^"]+)"><line x1="([^"]+)" y1="([^"]+)"[^>]+>/g,
    ),
  ];
  assert.deepEqual(pair.map((line) => line[1]).sort(), ['kin', 'ruler-subject']);
  assert.equal(Number(pair[0][2]), -Number(pair[1][2]));
  assert.ok(Math.hypot(Number(pair[0][3]) - Number(pair[1][3]), Number(pair[0][4]) - Number(pair[1][4])) >= 8);
  assert.match(pair.find((line) => line[1] === 'ruler-subject')![0], /marker-end=/);
  assert.doesNotMatch(pair.find((line) => line[1] === 'kin')![0], /marker-end=/);
});

test('关系网首屏：圆点加姓名、直接关系细线、不随线宽变的箭头与关系注记', () => {
  const html = renderPersonLocalGraph(liBai, library);
  const liLongJiGraph = renderPersonLocalGraph(liLongJi, library);

  assert.match(html, /<div class="lt-local-graph-svg-box" style="--lt-network-width:1080px">/);
  assert.ok(html.includes('data-node-id="li-bai"'));
  assert.ok(html.includes('data-node-id="du-fu"'));
  assert.ok(html.includes('data-node-id="gao-shi"'));
  assert.match(
    liLongJiGraph,
    /<g class="lt-local-graph-node is-center" data-center-name="[^"]+" data-node-id="li-long-ji"[^>]*><circle cx="[^"]+" cy="[^"]+" r="12" class="lt-graph-node-circle"><\/circle><text/,
  );
  assert.match(liLongJiGraph, /<circle cx="[^"]+" cy="[^"]+" r="12" class="lt-graph-node-circle"><\/circle><text/);
  assert.match(html, /<circle cx="[^"]+" cy="[^"]+" r="6" class="lt-graph-node-circle"><\/circle><text/);
  assert.match(html, /class="lt-graph-node-name" text-anchor="middle">杜甫<\/text>/);
  assert.ok(html.includes('markerUnits="userSpaceOnUse"'));
  assert.ok(html.includes('local-graph-arrow-ruler-subject'));
  assert.match(html, /class="lt-local-graph-edge lt-network-direct"[^>]*><line [^>]*><\/line><title>同僚：/);
  assert.ok(html.includes('天宝初召见金銮殿'));
  assert.ok(html.includes('杜甫传载尝从白及高适过汴州，酒酣登吹台，慷慨怀古'));
  assert.match(html, /<p class="lt-graph-hint">点人物查看关系，点线读注记。<\/p>/);
  // 节点仍是去列传的链接：交互层挂上前点人物照常进入列传，挂上后改为原地看关系。
  assert.match(
    html,
    /<g class="lt-local-graph-node" data-node-id="du-fu"[^>]*><a href="\/people\/du-fu" data-entity-kind="person" data-entity-id="du-fu" aria-label="杜甫">/,
  );
});

test('局部关系图谱渲染输出合规的 SVG、箭头定义与节点结构', () => {
  const html = renderPersonLocalGraph(liBai, library);

  const bounds = html
    .match(/<svg viewBox="([^"]+)" class="lt-local-graph-svg"/)?.[1]
    .split(' ')
    .map(Number);
  assert.deepEqual(bounds, [0, 0, 933, 505]);
  for (const [, cx, cy] of html.matchAll(/<circle cx="([^"]+)" cy="([^"]+)" r="/g)) {
    assert.ok(
      Number(cx) >= 0 && Number(cx) <= 933 && Number(cy) >= 0 && Number(cy) <= 505,
      `圆点超出画幅: ${cx}, ${cy}`,
    );
  }
});
