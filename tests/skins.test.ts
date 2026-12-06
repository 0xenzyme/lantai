import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PALETTE_VARS, invalidatePalette, paletteFor } from '../src/app/skins';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

interface GlobalStubs {
  document?: unknown;
  getComputedStyle?: unknown;
}

const globals = globalThis as unknown as GlobalStubs;

function stubDom(bodyHasSkin: boolean, variableValue: string): void {
  globals.document = { body: { classList: { contains: () => bodyHasSkin } } };
  globals.getComputedStyle = () => ({ getPropertyValue: () => variableValue });
}

function clearDom(): void {
  delete globals.document;
  delete globals.getComputedStyle;
}

test('body 没有皮肤 class 时 paletteFor 抛错，不画错配色', () => {
  invalidatePalette();
  stubDom(false, '#ffffff');
  try {
    assert.throws(() => paletteFor(), /skin-voyage/);
  } finally {
    clearDom();
    invalidatePalette();
  }
});

test('styles.css 缺变量时 paletteFor 抛错并列出缺失变量', () => {
  invalidatePalette();
  stubDom(true, '');
  try {
    assert.throws(() => paletteFor(), /缺少变量/);
    assert.throws(() => paletteFor(), /--bg/);
  } finally {
    clearDom();
    invalidatePalette();
  }
});

test('变量齐全时 paletteFor 读回全部 token 并带上事件透明度', () => {
  invalidatePalette();
  stubDom(true, '#abcdef');
  try {
    const palette = paletteFor();
    assert.equal(palette.paper, '#abcdef');
    assert.equal(palette.accent, '#abcdef');
    assert.equal(palette.eventAlpha, 0.1);
    assert.equal(palette.eventAlphaDim, 0.03);
  } finally {
    clearDom();
    invalidatePalette();
  }
});

test('src/styles.css 保持单皮肤 body.skin-voyage 且定义 PALETTE_VARS 全部变量', () => {
  const css = readFileSync(join(repoRoot, 'src', 'styles.css'), 'utf8');
  const skinSelectors = [...new Set([...css.matchAll(/body\.skin-[a-z0-9-]+/g)].map((match) => match[0]))];
  assert.deepEqual(skinSelectors, ['body.skin-voyage'], '站内只允许单一皮肤 body.skin-voyage');

  const blockMatch = css.match(/body\.skin-voyage\s*\{([^}]*)\}/s);
  assert.ok(blockMatch, 'src/styles.css 必须包含 body.skin-voyage 色板定义');
  const bodyBlock = blockMatch[1]!;
  for (const [token, varName] of Object.entries(PALETTE_VARS)) {
    assert.match(
      bodyBlock,
      new RegExp(`${varName}\\s*:\\s*[^;\\s][^;]*;`),
      `body.skin-voyage 缺少 ${token} 对应的变量 ${varName}`,
    );
  }
});
