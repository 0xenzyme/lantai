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

`_template.md` 与 `_template-full.md` 都不带 `polity`，要自己补上：显式 `profile` 缺 `polity` 会被校验拒绝。模板里的 `gender: male` 和「待填」都是占位，要改成这个人自己的。模板没有年份。缺年份不能编译上轴。

- `content/collections/`：每个群像一份 Markdown，维护成员、阅读顺序和选用的关系、事件。群像页和完整年表共用这份数据，不另建人物专题。
- `content/concepts/`：每个制度或概念一份 Markdown，说明其含义、演变和相关人物。
- `content/paths/`：每条导读一份 Markdown，围绕一个问题，按阅读顺序串起人物、事件等站内条目。

不要手改 `public/data`。卡片 `cards/` 仍是草稿，不参与编译。
