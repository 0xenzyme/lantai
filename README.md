# 兰台 · 四千年中国历史时间轴

[![CI](https://github.com/0xenzyme/lantai/actions/workflows/ci.yml/badge.svg)](https://github.com/0xenzyme/lantai/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/Code-MIT-blue)](LICENSE)
[![Content: CC BY-SA 4.0](https://img.shields.io/badge/Content-CC%20BY--SA%204.0-orange)](LICENSE-CONTENT.md)

**3,864 位历史人物 · 857 条纪事 · 122 组群像专题 · 165 座历史重镇 · 公元前 2070 — 1949**，放在同一条可缩放、可检索的时间轴上。
人物生平、战事典章、地缘脉络与传世作品彼此对齐——把李白拉到安史之乱旁边，历史就成了一张网。

> **在线体验：<https://lantai.0xenzyme.dev>**
> 纯静态站点，无需登录，加载即用。英文说明见 [README.en.md](README.en.md)。

![李白与同时代的战事、事件同轴](.github/assets/timeline-tang.jpg)

## 核心体验

- **全景时间画布**：人物与事件同轴呈现，支持个人活动点（`personalActivity`，覆盖 2,075 人，生卒不详人物也可凭有年活动登轴）；选中任意条目即以金色年份线锚定同时代切面，并支持年表同屏对比（`?compare=` URL 深链分享与搜索框多人直达同屏对比）；全景与窄窗间自动切换密度，任何视野、章节与选中态都是可分享的深链 URL。
- **「那一年」与「自由对比台」**：输入公元年份或年号（覆盖 570 个年号与 16 项精选年份切片），一键查看当年各政权在位君主、在世人物年龄与同期大事；对比台内置 12 组精选预设，支持 2–8 人并排生命重叠、同龄对照、共同事件、10,050 条人物关系边与 80 条跨专题亲缘（`cross-topic-kin`）最短路径，并可一键切入年表同屏对比（`?compare=`）。
- **122 组群像与正史 / 演义对照**：涵盖 80 组专题与 42 组世家大族（支持「专题｜世家大族」一级切换与郡望地域筛选），串联名臣将相、党争学派、诗坛艺苑与 6 组漫游路线；按分组（`memberGroups`）组织长名册，标注 `roster` / `traditional` / `curated` 口径，并内置 22 组「正史 vs 演义 / 异说对照」与成员时间轴、作品视图。
- **「一城千年」历史重镇**：结构化收录 165 座古今地名重镇（`coords` 与 `eraRoles` 全量 165/165），按朝代纵览一城大事与往来人物（覆盖 2,076 位地理锚点人物），支持古今地名互查，并配按经纬投影的空间形势图。
- **制度概念、断代与问题切片导读**：34 项核心制度与概念、32 篇全员 4–5 步的结构化问题导读路径、1,665 部传世作品与 26 个附带叙事导语的朝代分期，配合传记正文内链（`bioLinks`）与 ⌘K 自然意图搜索（年份、年号、古今地名、制度、作品及多人同屏对比直达）。
- **本地书房与高密度分享卡**：纯前端 localStorage「我的书房」（支持 JSON 导入/导出备份，无痕模式优雅降级）；支持导出时间轴 PNG / 矢量 SVG，以及「那一年」、对比台、群像图谱、正史对照 4 类高密度分享卡。
- **四档可信度与原典溯源**：全站显式标注生卒与纪年的 `exact` / `approx` / `disputed` / `unknown` 精度与考证依据，依托本地二十四史等原典核验，不臆造无据关系。

![唐全览：数百人生平同轴](.github/assets/timeline-overview.jpg)

![缩放、平移与选中交互演示](.github/assets/timeline-demo.webm)

## 技术亮点

- **Canvas 时间轴引擎**：[d3-zoom](https://d3js.org/d3-zoom) 手势 + 自研泳道布局，全库 4,000+ 条目流畅缩放平移。
- **Canvas 无障碍**：维护与视口实时同步的 DOM 实体列表，键盘 Tab 与读屏用户可遍历当前时间窗内的真实条目；375px 移动端主路径完整可用，44px 触控目标。
- **瘦索引首包与静态预渲染**：首屏加载瘦索引与目录（N9 首包 gzip 222,238 B），其余数据按需拉取；构建期自动预渲染 11 个索引页与 381 个详情页（涵盖 26 个朝代分期、165 座重镇、34 项制度、122 组群像与 32 篇导读），并生成完整 `sitemap.xml`。
- **轻依赖、纯静态**：运行时无服务端、无数据库、无外部字体或第三方脚本，`dist/` 可自托管到任意静态服务（CSP 全开）；宣纸与暗色两套典籍皮肤共用同一套色板 token。
- **内容即代码**：人物、事件、群像、制度与导读均以 Markdown 管理，编译期 JSON Schema 校验、关系与时序 lint 门禁与前端代码走同一套 CI。

## 快速开始

要求 Node.js 22+。

```bash
npm ci
npm run dev        # http://localhost:5180
```

构建与测试：

```bash
npm run build      # 类型检查 + 内容校验 + 预渲染产出 dist/
npm test
```

## 贡献内容与文档

新增一位人物只需一个 Markdown 文件：

```bash
npm run people:new -- <topic> <id>   # 生成 content/<topic>/<id>.md 模板
# 编辑身份、生卒、出处后：
npm run people:format && npm run content && npm run content:check
```

事件与群像同理（`events:new` / `collections:new`）。更多规范与规划文档见：

- [content/README.md](content/README.md)：人物、事件、群像、制度与导读的目录约定及编译命令
- [AGENTS.md](AGENTS.md)：`polity` 叙事归属口径、原典核验与年份精度规则
- [产品形态总纲](docs/产品形态总纲.md) · [开发演进计划](docs/开发演进计划.md)：产品架构与 Wave 0–5 演进路线
- [内容规划](docs/内容规划.md) · [群像专题策划](docs/群像专题策划.md)：内容补齐策略与专题设计

发现内容错漏，欢迎通过 Issue 提供条目、问题与可核查出处；安全问题请见 [SECURITY.md](SECURITY.md)，社区行为准则见 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。

本项目是开放协作的历史可视化，不替代专业历史研究或原始史料。

## 许可证

- 代码：[MIT](LICENSE)
- 原创历史文案、结构化历史内容与说明文档：[CC BY-SA 4.0](LICENSE-CONTENT.md)
- 古籍原文、第三方材料与依赖仍遵循各自原有条款
