---
id: lidai-nvzuozhe
status: published
name: 历代女性作者
aliases:
  - 历代女诗人
category: literature
listType: curated
listBasis: 从站内已有原典著录或史传保存作品的女性作者中选录十人，兼收史书、训诫、赋、诗、词与词学评论。本题读著述怎样留下，不以“才女”名次排序，也不把存目等同于作品全文尚存。成员按著述留存的形态分组，不再按时代排列。
summary: 班昭续史又作《女诫》，蔡文姬把乱离写入诗，李清照既有词作也有《词论》。从宫廷、家集到个人文集，十位女性留下的文字并不属于同一种文体。
tags:
  - 女性
  - 诗词
  - 古文
featuredOrder: 66
memberGroups:
  - id: shizhuan-shifu
    name: 史传保存的赋与诗
    basis: 三人的作品由史书整篇保存：《汉书·外戚传》存班婕妤退居东宫后所作的赋，《后汉书·列女传》存蔡琰的悲愤诗二章；隋炀帝萧皇后见帝失德，作《述志赋》以自寄。
    sources:
      - work: 汉书
        part: 卷九十七下《外戚传下·孝成班倢伃》
        kind: classic
      - work: 后汉书
        part: 卷八十四《列女传·董祀妻》
        kind: classic
      - work: 隋书
        part: 卷三十六《后妃传·炀帝愍皇后萧氏》
        kind: classic
  - id: xushi-jizhu
    name: 续史与记注
    basis: 班昭奉诏入东观，续成兄长班固留下的《汉书》表、志，另有《女诫》《东征赋》；东汉明德马皇后自撰《显宗起居注》。两人都动了史笔。
    sources:
      - work: 后汉书
        part: 卷八十四《列女传·曹世叔妻》、卷十上《皇后纪上·明德马皇后》
        kind: classic
  - id: xunjie-zhengjiao
    name: 训诫与政教之书
    basis: 两人的著述是训诫与政教之书：武则天自制《臣轨》，令贡举人为业；明仁孝皇后徐氏撰《内训》《劝善书》，作品与明代宫廷教育相连。
    sources:
      - work: 旧唐书
        part: 卷四十七《经籍志》
        kind: classic
      - work: 明史
        part: 卷一百一十三《后妃传·仁孝皇后徐氏》
        kind: classic
  - id: shumu-zhuci
    name: 书目著录与词论
    basis: 三人的作品多见于书目著录：《晋书》记谢道韫咏雪对答，又有文集著录；《上官昭容集》二十卷见《新唐书·艺文志》；《宋史·艺文志》分录李清照的文集与词集，她另有《词论》。
    sources:
      - work: 晋书
        part: 卷九十六《列女传·王凝之妻谢氏》
        kind: classic
      - work: 新唐书
        part: 卷六十《艺文志》
        kind: classic
      - work: 宋史
        part: 卷二百零八《艺文志》、卷四百四十四《文苑传·李格非》
        kind: classic
members:
  - id: ban-jieyu
    order: 1
    groupId: shizhuan-shifu
    role: 《汉书》保存其退居东宫后所作赋
  - id: cai-wenji
    order: 2
    groupId: shizhuan-shifu
    featured: true
    role: 《后汉书》保存悲愤诗二章
  - id: xiao-huanghou
    order: 3
    groupId: shizhuan-shifu
    role: 《述志赋》保存其宫廷处境中的自述
  - id: ban-zhao
    order: 4
    groupId: xushi-jizhu
    featured: true
    role: 续成《汉书》，另有《女诫》《东征赋》
  - id: ma-hou-mingde
    order: 5
    groupId: xushi-jizhu
    role: 《显宗起居注》见史传所载著述
  - id: wu-zetian
    order: 6
    groupId: xunjie-zhengjiao
    role: 有诗与《臣轨》存目，兼读政治身份与作者身份
  - id: xu-huanghou
    order: 7
    groupId: xunjie-zhengjiao
    role: 撰《内训》《劝善书》，作品与明代宫廷教育相连
  - id: xie-daoyun
    order: 8
    groupId: shumu-zhuci
    role: 咏雪对答见于《晋书》，又有文集著录
  - id: shangguan-wan-er
    order: 9
    groupId: shumu-zhuci
    role: 《上官昭容集》见书目著录
  - id: li-qingzhao
    order: 10
    groupId: shumu-zhuci
    featured: true
    role: 词作之外又有《词论》，《宋史》分录文集与词集
relations:
  - source: wu-zetian
    target: shangguan-wan-er
    type: ruler-subject
events:
  - fei-wang-li-wu
  - hanshu-chengshu
  - shenlong-zhibian
  - wuzhou-jianli
dynasties:
  - western-han
  - eastern-han
  - eastern-jin
  - tang
  - sui
  - song
  - ming
views:
  - overview
  - members
  - timeline
  - events
  - works
defaultView: overview
path:
  - label: 班婕妤：长信宫的庭草
    person: ban-jieyu
    view: works
  - label: 班昭：续史、赋与《女诫》
    person: ban-zhao
    view: works
  - label: 班固撰《汉书》、班昭等续成
    event: hanshu-chengshu
    view: events
  - label: 蔡文姬：史传怎样保存诗声
    person: cai-wenji
    view: works
  - label: 谢道韫：柳絮因风起
    person: xie-daoyun
    view: works
  - label: 上官婉儿：掌诏命，身后有文集二十卷
    person: shangguan-wan-er
    view: works
  - label: 李清照：词作与《词论》并读
    person: li-qingzhao
    view: works
sources:
  - work: 汉书
    part: 外戚传、艺文志
    kind: classic
  - work: 后汉书
    part: 皇后纪、列女传
    kind: classic
  - work: 晋书
    part: 列女传·王凝之妻谢氏
    kind: classic
  - work: 隋书
    part: 经籍志
    kind: classic
  - work: 宋史
    part: 艺文志、李格非传
    kind: classic
  - work: 明史
    part: 后妃传、艺文志
    kind: classic
  - work: 旧唐书
    part: 卷五十一·后妃上·上官昭容传
    kind: classic
  - work: 新唐书
    part: 卷六十·艺文志四·上官昭容集
    kind: classic
---

女性作者的名字常先以皇后、母亲、妻子或女儿的身分进入史传，作品却提供了另一种阅读入口。班昭的《汉书》续修与《女诫》不是同一类写作，蔡文姬的诗也不能只作为乱世遭遇的证词。把文体分开，才能看见每位作者实际留下了什么。

本题还保留“文本”与“书目”的差别。《后汉书》整篇保存蔡文姬诗，《宋史·艺文志》则用一行目录分别记录李清照文集和词集。前者可以引读，后者首先证明著述曾被著录；不把存目自动说成全文传世，也不因作品只存片语便抹去作者。
