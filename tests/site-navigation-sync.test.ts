import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { EXPLORE_ITEMS, NAV_ITEMS, SiteFooter, SiteHeader, type SiteSection } from '../src/react/SiteHeader';
import { homePage } from '../src/site/home';
import { catalog } from './fixtures';

const NEW_ROUTES = ['/year', '/compare', '/places', '/concepts', '/paths', '/study'] as const;

function renderHeader(section: SiteSection, query = ''): string {
  return renderToStaticMarkup(createElement(SiteHeader, { section, query }));
}

function renderFooter(section: SiteSection): string {
  return renderToStaticMarkup(createElement(SiteFooter, { section }));
}

test('SiteHeader SSR 正常渲染且保留主导航 6 项并补齐 6 大新栏目入口', () => {
  const html = renderHeader('home');

  assert.match(html, /<nav class="lt-main-nav" aria-label="主导航">/);
  assert.match(html, /<nav[^>]*class="lt-site-menu"[^>]*id="lt-site-menu"/);
  assert.match(html, /id="lt-explore-menu"/);
  assert.match(html, /data-explore-toggle/);
  assert.match(html, /data-site-menu/);

  for (const [, href, label] of NAV_ITEMS) {
    assert.ok(html.includes(`href="${href}"`), `主导航缺少 ${href}`);
    assert.ok(html.includes(label), `主导航缺少 ${label}`);
  }

  for (const route of NEW_ROUTES) {
    const exploreMatches = html.match(new RegExp(`href="${route}"`, 'g')) ?? [];
    assert.ok(
      exploreMatches.length >= (route === '/study' ? 3 : 2),
      `${route} 应同时出现在桌面探索菜单与移动抽屉中（实际匹配 ${exploreMatches.length} 次）`,
    );
  }

  for (const item of EXPLORE_ITEMS) {
    assert.ok(html.includes(item.label), `导航应包含栏目名称「${item.label}」`);
  }
});

test('SiteHeader 移动菜单保留既有顺序与操作说明/GitHub，并包含深度探索分组', () => {
  const html = renderHeader('home');
  const menuStart = html.indexOf('id="lt-site-menu"');
  const dialogStart = html.indexOf('data-help-dialog');
  assert.ok(menuStart !== -1 && dialogStart > menuStart);
  const menuHtml = html.slice(menuStart, dialogStart);

  const navOrder = ['首页', '年表', '列传', '群像', '纪事', '断代'];
  let prevIndex = -1;
  for (const label of navOrder) {
    const idx = menuHtml.indexOf(`>${label}<`);
    assert.ok(idx > prevIndex, `#lt-site-menu 中 ${label} 顺序应保持稳定`);
    prevIndex = idx;
  }

  const exploreLabelIdx = menuHtml.indexOf('深度探索');
  assert.ok(exploreLabelIdx > prevIndex, '深度探索分组应位于基础主导航之后');
  for (const route of NEW_ROUTES) {
    assert.ok(menuHtml.includes(`href="${route}"`), `#lt-site-menu 应包含 ${route}`);
  }
  assert.ok(menuHtml.includes('data-help-open'), '#lt-site-menu 应保留操作说明按钮');
  assert.ok(menuHtml.includes('GitHub'), '#lt-site-menu 应保留 GitHub 链接');
});

test('SiteHeader 在命中新栏目时正确标记桌面探索触发器与链接激活态', () => {
  for (const section of ['year', 'places', 'study'] as const) {
    const html = renderHeader(section);
    assert.match(
      html,
      /data-explore-toggle="true"[^>]*data-active="true"|data-active="true"[^>]*data-explore-toggle="true"/,
    );
    const activeLinks =
      html.match(
        new RegExp(`href="/${section}"[^>]*aria-current="page"|aria-current="page"[^>]*href="/${section}"`, 'g'),
      ) ?? [];
    assert.ok(
      activeLinks.length >= (section === 'study' ? 3 : 2),
      `section=${section} 时桌面探索菜单与移动抽屉中对应链接均应标 aria-current="page"`,
    );
  }

  const peopleHtml = renderHeader('people');
  assert.doesNotMatch(peopleHtml, /data-active="true"/);
  assert.match(peopleHtml, /href="\/people"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/people"/);
});

test('顶栏、首页搜索框 placeholder 与操作说明弹窗文案已同步新版功能', () => {
  const headerHtml = renderHeader('home');
  assert.match(headerHtml, /id="lt-global-query"[^>]*placeholder="搜人物、事件、年份、地名、制度"/);

  for (const keyword of [
    '那一年',
    '自由对比台',
    '一城千年',
    '制度与概念',
    '问题切片',
    '我的书房',
    '分享卡',
    '公元年份',
    '帝王年号',
    '古今地名',
    '作品',
    '制度',
  ]) {
    assert.ok(headerHtml.includes(keyword), `操作说明弹窗应包含「${keyword}」`);
  }

  const homeHtml = homePage({
    catalog: catalog({ editorial: { dynasties: [], collections: [], events: [] }, homeEvents: [] }),
    people: [],
    events: [],
    collections: [],
    eras: [],
    failures: [],
  });
  assert.match(homeHtml, /id="home-query"[^>]*placeholder="搜索人物、事件、群像、年份\/年号、古今地名、制度或作品……"/);
});

test('SiteFooter 提供基础目录与深度工具结构化链接并正确标记当前栏目', () => {
  const html = renderFooter('concepts');

  assert.match(html, /<footer class="lt-site-footer" aria-label="全站导航">/);
  assert.ok(html.includes('基础目录'));
  assert.ok(html.includes('深度工具与切片'));

  for (const route of ['/timeline', '/people', '/collections', '/events', '/eras', '/search', ...NEW_ROUTES]) {
    assert.ok(html.includes(`href="${route}"`), `页脚应包含 ${route}`);
  }
  assert.match(html, /href="\/concepts"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/concepts"/);
});
