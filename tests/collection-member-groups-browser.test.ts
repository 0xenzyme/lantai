import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import type { CollectionDetail } from '../src/types';

test('分组长名单共用姓名和别名搜索，返回后保持命中组，清空后恢复全表', { timeout: 60_000 }, async (t) => {
  const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  t.after(() => server.close());
  await server.listen();
  const [origin] = server.resolvedUrls!.local;
  const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ?? (process.platform === 'darwin' && existsSync(chrome) ? chrome : undefined),
    headless: true,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  // 王、谢两家都是短名单；用原有云台名录的次序分段，覆盖十人以上才启用的搜索。
  await page.route('**/data/collections/yuntai-ershiba-jiang.json', async (route) => {
    const response = await route.fetch();
    const detail: CollectionDetail = await response.json();
    detail.memberGroups = [
      { id: 'first', name: '前十二位', basis: '按名录次序。', sources: detail.sources },
      { id: 'next', name: '第十三至二十四位', basis: '按名录次序。', sources: detail.sources },
    ];
    for (const member of detail.members) {
      if (member.order <= 12) member.groupId = 'first';
      else if (member.order <= 24) member.groupId = 'next';
      else delete member.groupId;
    }
    await route.fulfill({ response, json: detail });
  });

  await page.goto(new URL('/collections/yuntai-ershiba-jiang?tab=members', origin).href);
  const section = page.locator('[data-person-roster="collection"]');
  const query = section.getByRole('searchbox');
  const groupNames = () => section.locator('[data-roster-group]:visible > h3').allTextContents();
  const people = section.locator('[data-roster-name]:visible');
  await query.waitFor();
  assert.deepEqual(await groupNames(), ['前十二位', '第十三至二十四位', '其他成员']);
  assert.equal(await people.count(), 28);
  assert.equal(await section.locator('#collection-member-liu-long').count(), 1);

  await query.fill('王');
  assert.deepEqual(await groupNames(), ['第十三至二十四位', '其他成员']);
  assert.deepEqual(await people.locator('.lt-member-heading a').allTextContents(), ['王梁', '王霸']);
  await query.fill('没有这位');
  assert.deepEqual(await groupNames(), []);
  await section.getByText(/没有匹配的人物/).waitFor();
  await query.fill('刘元伯');
  assert.deepEqual(await groupNames(), ['第十三至二十四位']);
  assert.match(await section.getByRole('status').innerText(), /1 \/ 28/);
  await people.getByText('别名：刘元伯').waitFor();
  await people.getByRole('link', { name: '刘隆', exact: true }).click();
  await page.waitForURL('**/people/liu-long');
  await page.goBack();
  await query.waitFor();
  assert.equal(await query.inputValue(), '刘元伯');
  assert.deepEqual(await groupNames(), ['第十三至二十四位']);
  await section.getByRole('button', { name: '清空查找' }).click();
  assert.deepEqual(await groupNames(), ['前十二位', '第十三至二十四位', '其他成员']);
  assert.equal(await people.count(), 28);
});
