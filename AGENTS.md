# AGENTS.md

Vite + TypeScript 历史时间线应用。前端边界、单皮肤映射、schema、索引同步与内容格式均由自动化校验与测试强制执行；以下仅保留机器无法自动判定的口径与核心命令。

## 领域判断口径（机器不校验）

- **`polity` 叙事归属**：`pipeline/vocab/polities.json` 不含年份，填错不会报错。`polity` 记叙事主脉络而非生卒年代（如刘邦→`["han"]`、李靖→`["tang"]`、铁木真→`["yuan"]`、努尔哈赤→`["qing"]`）；多值仅用于同时占据两条主线者（如朱元璋→`["yuan","ming"]`、伍子胥→`["chu","wu-guo"]`）。
- **原典核验与年份精度**：新写姓名、年份、官职与引文先用 `npm run sources:search -- <繁体正则> --work <书名>`（原典正文与正则均为繁体）检索本地 `raw/`，查不到不写；不得仅因 `raw/` 未载而删除既有内容。原典未直载生年、仅据享年逆推时，`birthAccuracy` 必须标 `approx` 并在 `birthNote` 写明依据，不得标 `exact`。

## 核心命令

- 改 `content/` 或 `pipeline/` 后跑 `npm run people:format` / `npm run events:format` 更新索引，跑 `npm run content` 编译 `public/data/`，再跑 `npm run content:check`。
- 完整验收：`npm run format:check`、`npm run build`、`npm test`。
