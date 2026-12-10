# 人物内容

按专题分目录。秦朝是 `content/qin/ying-zheng.md` 这样的一人一文件，文件名就是 id。`content/qin.md` 是这个目录的索引。

`content/_template.md` 和 `content/_template-full.md` 是模板，不进编译。不要把模板放进朝代目录。

同一人物只建一份档案。唯一保留的旧格式人物档案是 `pipeline/registry/people/kuai-zhong.json`：`pipeline/lint.ts` 通过白名单保留它，供 `tests/m15-samples.test.ts` 回归测试缺省字段的兼容性。新人物一律写在专题目录下。专题配置（含泳道、关系和章节）及 `candidates.json` 仍用 JSON；独立事件写在 `content/events/<id>.md`。

亲缘优先写在两人共同入选的专题。若父子、祖孙等分属不同专题，在 `pipeline/registry/cross-topic-kin.json` 写双方 ID、具体辈分或史书所能确定的称谓，并用 `citation` 注明书卷。无需为一条关系增设专题席位。群像的 `relations` 只引用这份关系，不再抄写说明。

```bash
npm run people:new -- qin <id>   # 在该专题目录按简表模板建文件，并更新索引
npm run people:format            # 文首收成规定顺序，bio 放回正文，重写索引
npm run people:check             # 格式、模板锁、索引，以及与登记相同的年份和出处规则
npm run content                  # 编译进 public/data
```

索引由 `people:format` 生成，不要手改。顺序跟 `pipeline/topics/<id>/topic.json` 的收录一致。

人物专题要选入已有纪事时，在 `topic.json` 的 `eventIds` 列出已刊纪事的 ID。例如「商与周初」引用 `pangeng-qiandu`，时间轴便沿用纪事正文的名称、约年和参与者。不要把它再抄一份到旧的 `events` 内联列表。

文首字段顺序以 `content/_template.md` 为准。`bio` 只写在第二个 `---` 之后的正文。新文件必须写 `profile`（`brief` 或 `full`）、`gender`，以及每条出处的 `kind`（`classic`、`modern` 或 `database`）。

传记正文直接写人名，不写 Markdown 链接。编译时，会把正文中能与本传已登记的关系人物、同一事件参与者对应的姓名或别名链接到列传；同一人物只链接首次提及。重名、笼统称谓和书名不自动加链。需要人工消歧或补充时，在文首的 `bioLinks` 写下正文原词和目标人物 ID，人工标注优先。例如 [刘启](han/liu-qi.md) 传的「窦太后」指景帝生母，写作 `{ text: 窦太后, personId: dou-yifang }`。只标明在本篇中指代唯一、且已有列传的词。

地名、纪事等也直接写原词。编译器逐段比对已发布条目的名称，只有指代明确才加链：如「收复长安」中的「长安」指城市，「长安三年」和「长安君」不是。纪事全称优先于其中的人名或地名；没有专页的词、书名和引文不自动加跨条目链接。同一段里前一次用词含混、后一次指代明确时，链接落在后一次。

`_template.md` 与 `_template-full.md` 都不带 `polity`，要自己补上：显式 `profile` 缺 `polity` 会被校验拒绝。模板里的 `gender: male` 和「待填」都是占位，要改成这个人自己的。模板不预设年份。能从原典辨明其人的，就可以收录：材料能支撑生平叙述时用详表；只记得一条关键事实或亲缘时用简表，写清身份、出处，在关系或经历里说明具体事实。笼统称谓只保留在原文叙述中，不给身份未明者另建人物档。

生卒可以只知一端，也可以两端都填 `unknown` 并省略年份。入仕、受封、被罢、最后见于年表等是活动，不是约生年或约卒年；保留有据的经历和系年，不拿它们画生命线或算年龄。有明确享年和卒年的，可逆推约生年，写明算法。经历能由出处定位为本人当年的作为时，可标 `personalActivity: true`，从经历链接「那一年」。若该经历已引用公共事件，保留 `event` 和 `personalActivity: true` 即可；年份和精度取自该事件，不在人物文件重抄。追赠、后人记述和只能落到整个时期的经历不标。

- `content/collections/`：每个群像一份 Markdown，维护成员、阅读顺序和选用的关系、事件。群像页和完整年表共用这份数据，不另建人物专题。
- `content/concepts/`：每个制度或概念一份 Markdown，说明其含义、演变和相关人物。
- `content/paths/`：每条导读一份 Markdown，围绕一个问题，按阅读顺序串起人物、事件等站内条目。

不要手改 `public/data`。卡片 `cards/` 仍是草稿，不参与编译。

## 增加一篇世家群像

在 `content/collections/` 的群像条目给 `tags` 加上「世家大族」，它就会出现在群像目录的世家筛选中。保留原有主分类，例如「时代群像」仍用 `category: era`。人物只引用已有列传的 ID，不在人物文件里反填所属世家。

- **本族成员**写入 `members`，每人一条。`order` 是阅读顺序，不是世代。姻亲等**关联人物**另写在 `relatedPeople`，用 `role` 说明与本族的关系，例如「姻亲：王凝之之妻」。两份名单互斥，只有前者计入人数。
- **可选分组**写入 `memberGroups`：每组给出唯一的 `id`、显示用的 `name`、说明分组依据的 `basis` 和可核对的 `sources`。在对应成员上填 `groupId` 即可，无需再抄一份名单。有分组时，未指定组的成员显示在「其他成员」中。只有人物之间的具体关系需要连线时，才在 `relations` 引用有据可查的关系。

可对照[琅琊王氏](collections/langya-wangshi.md)的父子分组与姻亲标注，以及[陈郡谢氏](collections/chenjun-xieshi.md)的无分组写法。编辑完运行 `npm run collections:format`、`npm run content`、`npm run content:check`，然后从世家目录打开专题和列传，核对身份与人数。
