# 人物内容

按专题分目录。秦朝是 `content/qin/ying-zheng.md` 这样的一人一文件，文件名就是 id。`content/qin.md` 是这个目录的索引。

`content/_template.md` 和 `content/_template-full.md` 是模板，不进编译。不要把模板放进朝代目录。

同一人物只建一份档案。唯一保留的旧格式人物档案是 `pipeline/registry/people/kuai-zhong.json`：`pipeline/lint.ts` 通过白名单保留它，供 `tests/m15-samples.test.ts` 回归测试缺省字段的兼容性。新人物一律写在专题目录下。专题配置（含泳道、关系和章节）及 `candidates.json` 仍用 JSON；独立事件写在 `content/events/<id>.md`。

```bash
npm run people:new -- qin <id>   # 在该专题目录按简表模板建文件，并更新索引
npm run people:format            # 文首收成规定顺序，bio 放回正文，重写索引
npm run people:check             # 格式、模板锁、索引，以及与登记相同的年份和出处规则
npm run content                  # 编译进 public/data
```

索引由 `people:format` 生成，不要手改。顺序跟 `pipeline/topics/<id>/topic.json` 的收录一致。

文首字段顺序以 `content/_template.md` 为准。`bio` 只写在第二个 `---` 之后的正文。新文件必须写 `profile`（`brief` 或 `full`）、`gender`，以及每条出处的 `kind`（`classic`、`modern` 或 `database`）。

传记正文直接写人名，不写 Markdown 链接。编译时，会把正文中能与本传已登记的关系人物、同一事件参与者对应的姓名或别名链接到列传；同一人物只链接首次提及。重名、笼统称谓和书名不自动加链。需要人工消歧或补充时，在文首的 `bioLinks` 写下正文原词和目标人物 ID，人工标注优先。例如 [刘启](han/liu-qi.md) 传的「窦太后」指景帝生母，写作 `{ text: 窦太后, personId: dou-yifang }`。只标明在本篇中指代唯一、且已有列传的词。

地名、纪事等也直接写原词。编译器逐段比对已发布条目的名称，只有指代明确才加链：如「收复长安」中的「长安」指城市，「长安三年」和「长安君」不是。纪事全称优先于其中的人名或地名；没有专页的词、书名和引文不自动加跨条目链接。同一段里前一次用词含混、后一次指代明确时，链接落在后一次。

`_template.md` 与 `_template-full.md` 都不带 `polity`，要自己补上：显式 `profile` 缺 `polity` 会被校验拒绝。模板里的 `gender: male` 和「待填」都是占位，要改成这个人自己的。模板没有年份。缺年份不能编译上轴。

- `content/collections/`：每个群像一份 Markdown，维护成员、阅读顺序和选用的关系、事件。群像页和完整年表共用这份数据，不另建人物专题。
- `content/concepts/`：每个制度或概念一份 Markdown，说明其含义、演变和相关人物。
- `content/paths/`：每条导读一份 Markdown，围绕一个问题，按阅读顺序串起人物、事件等站内条目。

不要手改 `public/data`。卡片 `cards/` 仍是草稿，不参与编译。
