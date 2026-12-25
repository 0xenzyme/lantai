---
id: taishanghuang
status: published
name: 太上皇
category: politics
listType: curated
listBasis: 选取南北朝、唐、宋、明、清十位在生前交出帝位成为太上皇（或天元皇帝）的君主，将传位经过与退位后的军政裁决分开比较。成员按传位的缘由分三类，不再按时代排列。
summary: 北齐高湛、北周宇文赟传位幼子仍握实权；唐高祖、玄宗因变故退位，睿宗主动禅让；宋徽宗避敌仓促内禅，高宗与孝宗先后退居德寿、重华宫；明英宗被俘遥尊又复辟，乾隆授玺后仍亲裁军国重务。
tags:
  - 帝王
  - 帝位传承
featuredOrder: 49
memberGroups:
  - id: reng-wo-shiquan
    name: 传位幼子仍握实权
    basis: 北齐武成帝高湛河清四年传位太子高纬，自称太上皇帝，军国大事咸以闻；北周宣帝宇文赟即位次年传位幼子宇文阐，自称天元皇帝仍揽大权；清乾隆帝预定传位日期，授玺后仍裁决军国重务。
    sources:
      - work: 北齐书
        part: 卷七《武成帝纪》
        kind: classic
      - work: 周书
        part: 卷七《宣帝纪》
        kind: classic
      - work: 清史稿
        part: 卷十五《高宗本纪六》、卷十六《仁宗本纪》
        kind: classic
  - id: beipo-tuiwei
    name: 因变故退位
    basis: 唐高祖李渊在玄武门之变后先交政务，后传帝位；唐玄宗李隆基入蜀后得知太子已在灵武即位，遣使册命肃宗；宋徽宗赵佶在金兵南下之际仓促传位钦宗；明英宗朱祁镇土木之变被俘后由景泰帝遥尊为太上皇，回京居南宫，后夺门复辟。
    sources:
      - work: 旧唐书
        part: 卷一《高祖本纪》、卷九《玄宗本纪下》
        kind: classic
      - work: 宋史
        part: 卷二十二《徽宗本纪四》
        kind: classic
      - work: 明史
        part: 卷十《英宗前纪》、卷十二《英宗后纪》
        kind: classic
  - id: zhudong-neishan
    name: 主动让位
    basis: 唐睿宗李旦先天元年禅位于太子李隆基，退为太上皇，旋即尽归朝政；宋高宗赵构绍兴三十二年面谕太子受位，退居德寿宫二十五年；宋孝宗赵昚淳熙十六年内禅光宗，退居重华宫。
    sources:
      - work: 旧唐书
        part: 卷七《睿宗本纪》
        kind: classic
      - work: 宋史
        part: 卷三十二《高宗本纪九》、卷三十五《孝宗本纪三》
        kind: classic
members:
  - id: gao-zhan
    order: 1
    groupId: reng-wo-shiquan
    role: 北齐武成帝，河清四年传位太子高纬自称太上皇帝，军国大事咸以闻
  - id: yuwen-yun
    order: 2
    groupId: reng-wo-shiquan
    role: 北周宣帝，即位次年传位幼子宇文阐，自称天元皇帝仍揽大权
  - id: qian-long
    order: 3
    groupId: reng-wo-shiquan
    featured: true
    role: 预定传位日期，授玺后仍裁决军国重务
  - id: li-yuan
    order: 4
    groupId: beipo-tuiwei
    featured: true
    role: 玄武门之变后立秦王为太子，先交政务，后传帝位
  - id: li-long-ji
    order: 5
    groupId: beipo-tuiwei
    role: 入蜀后得知太子已在灵武即位，遣使册命肃宗
  - id: zhao-ji
    order: 6
    groupId: beipo-tuiwei
    role: 宋徽宗，金兵南下之际仓促传位钦宗，退为教主道君太上皇帝
  - id: zhu-qizhen
    order: 7
    groupId: beipo-tuiwei
    role: 明英宗，土木之变被俘后由景泰帝遥尊为太上皇，回京居南宫，后夺门复辟
  - id: li-dan
    order: 8
    groupId: zhudong-neishan
    role: 唐睿宗，先天元年禅位于太子李隆基，退为太上皇，旋即尽归朝政
  - id: zhao-gou
    order: 9
    groupId: zhudong-neishan
    featured: true
    role: 绍兴三十二年面谕太子受位，退居德寿宫二十五年
  - id: zhao-shen
    order: 10
    groupId: zhudong-neishan
    role: 宋孝宗，淳熙十六年内禅光宗，退居重华宫，寿皇晚年与光宗失和
relatedPeople:
  - id: li-shimin
    role: 玄武门之变后成为太子，继而受禅为唐太宗
  - id: li-heng
    role: 在灵武即位为唐肃宗，遣使入蜀报知玄宗
  - id: jia-qing
    role: 嘉庆元年受位，军国重务仍须奏报上皇
relations:
  - source: li-yuan
    target: li-shimin
    type: kin
  - source: li-long-ji
    target: li-heng
    type: kin
  - source: zhao-gou
    target: zhao-shen
    type: kin
  - source: qian-long
    target: jia-qing
    type: kin
  - source: li-dan
    target: li-long-ji
    type: kin
  - source: zhao-gou
    target: zhao-ji
    type: kin
  - source: li-yuan
    target: li-shimin
    type: ruler-subject
  - source: li-dan
    target: li-long-ji
    type: ruler-subject
  - source: li-long-ji
    target: li-heng
    type: ruler-subject
  - source: zhao-gou
    target: zhao-shen
    type: ruler-subject
events:
  - xuanwu-zhibian
  - anshi-zhiluan
  - mawei-zhibian
dynasties:
  - northern-southern
  - tang
  - song
  - ming
  - qing
views:
  - overview
  - members
  - timeline
  - relations
  - events
  - works
defaultView: overview
path:
  - label: 玄武门之后：李渊怎样交出政务
    event: xuanwu-zhibian
    view: events
  - label: 马嵬坡到灵武：玄宗怎样成了太上皇
    event: mawei-zhibian
    view: events
  - label: 高宗与孝宗：两次主动内禅
    person: zhao-gou
    view: relations
  - label: 乾隆：授玺之后还管什么
    person: qian-long
    view: members
sources:
  - work: 北齐书
    part: 卷七《武成帝纪》
    kind: classic
  - work: 周书
    part: 卷七《宣帝纪》
    kind: classic
  - work: 旧唐书
    part: 卷一《高祖本纪》、卷二《太宗本纪上》、卷七《睿宗本纪》、卷九《玄宗本纪下》、卷十《肃宗本纪》
    kind: classic
  - work: 宋史
    part: 卷二十二《徽宗本纪四》、卷三十二《高宗本纪九》、卷三十五《孝宗本纪三》
    kind: classic
  - work: 明史
    part: 卷十《英宗前纪》、卷十二《英宗后纪》
    kind: classic
  - work: 清史稿
    part: 卷十五《高宗本纪六》、卷十六《仁宗本纪》
    kind: classic
---

生前退为太上皇，大体可分为主动内禅、变故被迫与仍握实权三类。南北朝时期，北齐武成帝高湛传位幼子高纬、北周宣帝宇文赟传位幼子宇文阐自称天元皇帝，名义退位而实权尽在己手。清代乾隆帝亦预定在嘉庆元年元旦授玺，但此后军国重务仍须奏请上皇裁决。

变故迫使退位的情形最为惊险：唐高祖李渊在玄武门之变后先交政务再传位；唐玄宗李隆基入蜀后方知太子李亨已在灵武即位，只得遣使册命；宋徽宗赵佶在金军逼近时仓促禅位钦宗，终遭靖康北狩；明英宗朱祁镇更在土木之变被俘后由景泰帝遥尊为太上皇，回京幽居南宫七年，最终借夺门之变复辟。

相较之下，唐睿宗李旦禅位李隆基、宋高宗赵构退居德寿宫与宋孝宗赵昚内禅退居重华宫，皆属主动让位。但交权之后的父子相处仍各有冷暖：高宗与孝宗之间尚维持礼数，孝宗晚年却因光宗长期不过宫朝见而郁郁终老。
