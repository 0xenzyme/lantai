---
id: chushi-xiyu
status: published
name: 出使西域
category: era
listType: curated
listBasis: 选取自两汉至隋、蒙元间奉使、经营或西行西域的十位代表人物，按先后顺序串读通使、设官都护、用兵探路、掌市撰图与万里赴召的不同西域行迹。
summary: 从张骞凿空、郑吉首任西域都护、班超与甘英远至疏勒与条支，到隋代裴矩在张掖访录西域撰《西域图记》，再到丘处机历时四载西行雪山觐见成吉思汗，十人呈现出中原与西域往来的多元形态。
tags:
  - 出使与远行
  - 中外交流
  - 民族关系
featuredOrder: 34
memberGroups:
  - id: zao-kong
    name: 凿空与使节
    basis: 张骞应募出使月氏，由大宛人引路西行；傅介子出使大宛，后再赴楼兰刺杀楼兰王；常惠出使乌孙，向汉廷转达乌孙出兵夹击匈奴之议。三人都以使者行事。
    sources:
      - work: 史记
        part: 卷一百二十三《大宛列传》
        kind: classic
      - work: 汉书
        part: 卷七十《傅常郑甘陈段传》、卷九十六上《西域传上》
        kind: classic
  - id: duhu
    name: 西域都护与西域用兵
    basis: 郑吉屯田渠黎、破车师，迎日逐王降汉，任首任西域都护，治乌垒城；陈汤与甘延寿领兵至都赖水畔的郅支城，斩郅支单于；段会宗两任西域都护，以三十弩深入乌孙诛番丘，卒于乌孙任上。
    sources:
      - work: 汉书
        part: 卷七十《傅常郑甘陈段传》、卷九十六上《西域传上》
        kind: classic
  - id: donghan
    name: 东汉经营西域
    basis: 班超奉使鄯善，经于窴抵疏勒，经营西域三十余年；甘英奉班超之命出使大秦，行至条支临西海而还。
    sources:
      - work: 后汉书
        part: 卷四十七《班梁列传》、卷八十八《西域传》
        kind: classic
  - id: sui-yuan
    name: 隋元西行
    basis: 裴矩在隋炀帝时掌张掖关市，访录西域四十四国撰《西域图记》；丘处机应成吉思汗之召率弟子西行四载至雪山，进言止杀爱民。
    sources:
      - work: 隋书
        part: 卷六十七《裴矩传》
        kind: classic
      - work: 元史
        part: 卷二百零二《释老传》
        kind: classic
members:
  - id: zhang-qian
    order: 1
    groupId: zao-kong
    featured: true
    role: 应募出使月氏，由大宛人引路西行，凿空西域
  - id: fu-jiezi
    order: 2
    groupId: zao-kong
    featured: true
    role: 曾出使大宛，后再赴楼兰刺杀楼兰王
  - id: chang-hui
    order: 3
    groupId: zao-kong
    featured: true
    role: 出使乌孙，向汉廷转达乌孙出兵夹击匈奴之议
  - id: zheng-ji
    order: 4
    groupId: duhu
    role: 屯田渠黎破车师、迎日逐王降汉，任首任西域都护治乌垒城
  - id: chen-tang
    order: 5
    groupId: duhu
    featured: true
    role: 与甘延寿领兵至都赖水畔的郅支城，斩郅支单于
  - id: duan-hui-zong
    order: 6
    groupId: duhu
    role: 两任西域都护，以三十弩深入乌孙诛番丘，卒于乌孙任上
  - id: ban-chao
    order: 7
    groupId: donghan
    featured: true
    role: 奉使鄯善，经于窴抵疏勒，经营西域三十余年
  - id: gan-ying
    order: 8
    groupId: donghan
    featured: true
    role: 奉班超之命出使大秦，行至条支临西海而还
  - id: pei-ju
    order: 9
    groupId: sui-yuan
    role: 隋炀帝时掌张掖关市，访录西域四十四国撰《西域图记》
  - id: qiu-chuji
    order: 10
    groupId: sui-yuan
    role: 应成吉思汗之召率弟子西行四载至雪山，进言止杀爱民
relatedPeople:
  - id: liu-che
    role: 汉武帝招募能出使月氏的人，选中张骞
  - id: su-wu
    role: 常惠早年随苏武出使匈奴，二人一同被留，后归汉
relations:
  - source: liu-che
    target: zhang-qian
    type: ruler-subject
  - source: su-wu
    target: chang-hui
    type: peer
  - source: ban-chao
    target: gan-ying
    type: ruler-subject
  - source: chen-tang
    target: zheng-ji
    type: peer
  - source: chen-tang
    target: duan-hui-zong
    type: peer
events:
  - zhangqian-tong-xiyu
  - xiyu-duhu
  - chen-tang-gong-zhizhi
  - yongping-xiyu-kaifu
  - banchao-jingying-xiyu
  - ganying-shi-daqin
dynasties:
  - western-han
  - eastern-han
  - sui
  - mongol
views:
  - overview
  - members
  - timeline
  - relations
  - events
  - route
defaultView: overview
path:
  - label: 张骞：路走通了，盟约却没有成
    event: zhangqian-tong-xiyu
    view: events
  - label: 郑吉：从屯田到首任西域都护
    person: zheng-ji
    view: members
  - label: 甘英：临海为何折返
    event: ganying-shi-daqin
    view: events
  - label: 从长安到条支：十人的西行路线
    view: route
route:
  - order: 1
    placeId: changan
    placeName: 长安
    modernName: 今陕西西安
    year: -138
    yearAccuracy: approx
    label: 张骞应募出使月氏
    note: 武帝想联络月氏夹击匈奴。张骞在长安应募，与甘父从陇西出塞，途中被匈奴扣留。
    personIds:
      - zhang-qian
      - liu-che
    eventId: zhangqian-tong-xiyu
  - order: 2
    placeId: jiuquan
    placeName: 酒泉至玉门关
    modernName: 今甘肃酒泉至敦煌西北
    year: -108
    yearAccuracy: exact
    label: 河西的亭障连到玉门关
    note: 张骞出使以后，武帝遣兵击楼兰、车师。至元封三年，从酒泉到玉门关已有一线亭障，往西的使者有了沿途接应的据点。
    personIds:
      - liu-che
  - order: 3
    placeId: loulan
    placeName: 楼兰
    modernName: 今新疆罗布泊一带
    year: -77
    yearAccuracy: exact
    label: 傅介子再入楼兰
    note: 傅介子早先赴大宛，经过楼兰时曾责问其王拦杀汉使之事。元凤四年，他再携金帛入境，楼兰王来会，被随行士卒刺杀。
    personIds:
      - fu-jiezi
  - order: 4
    placeId: wusun
    placeName: 乌孙
    modernName: 今伊犁河流域一带
    year: -72
    yearAccuracy: exact
    label: 常惠从乌孙带回出兵之议
    note: 本始二年，常惠奉使乌孙。匈奴连年进逼，乌孙公主与昆弥派人随常惠向汉廷求援，并提出由乌孙出骑兵从西面进击。
    personIds:
      - chang-hui
  - order: 5
    placeId: zhizhicheng
    placeName: 郅支城（都赖水畔）
    modernName: 今中亚塔拉斯河流域，城址未定
    year: -36
    yearAccuracy: exact
    label: 陈汤与甘延寿兵至郅支城
    note: 建昭三年，陈汤与甘延寿率汉军及西域诸国兵进入康居，抵都赖水，在离郅支城三里处列阵，继而攻下城池。
    personIds:
      - chen-tang
  - order: 6
    placeId: kashgar
    placeName: 疏勒
    modernName: 今新疆喀什一带
    year: 74
    yearAccuracy: exact
    label: 班超从小路进入疏勒
    note: 龟兹攻破疏勒，另立兜题为王。班超由小路赶到，先遣田虑入城，随后召集疏勒将吏，拥立故王的侄子。
    personIds:
      - ban-chao
  - order: 7
    placeId: tiaozhi
    placeName: 条支（西海之滨）
    modernName: 今西亚，甘英所至海岸的确址未定
    year: 97
    yearAccuracy: exact
    label: 甘英临海折返
    note: 永元九年，班超派甘英出使大秦。甘英到了条支，本想渡海，听安息西界的船人说起风信与备粮之难，便止步于此。
    personIds:
      - gan-ying
sources:
  - work: 史记
    part: 卷一百二十三《大宛列传》
    note: 张骞出陇西、大宛为他安排向导与翻译、月氏无意与汉结盟。
    kind: classic
  - work: 汉书
    part: 卷七十《傅常郑甘陈段传》、卷九十六上《西域传上》
    note: 傅介子经楼兰、常惠使乌孙、郑吉首置西域都护、陈汤兵至都赖水、段会宗两任都护安辑乌孙。
    kind: classic
  - work: 资治通鉴
    part: 卷十八元朔三年、卷二十一元封三年
    note: 前条追叙张骞离汉十三年；后条记酒泉亭障延至玉门。
    kind: classic
  - work: 后汉书
    part: 卷四十七《班梁列传》、卷八十八《西域传》
    note: 班超抵疏勒、甘英临海而还。
    kind: classic
  - work: 隋书
    part: 卷六十七《裴矩传》
    note: 掌张掖交市、撰《西域图记》三卷合四十四国。
    kind: classic
  - work: 元史
    part: 卷二百零二《释老传》
    note: 丘处机应成吉思汗之召西行四载至雪山进言。
    kind: classic
---

张骞从匈奴逃出后，大宛人为他找了向导和翻译，经康居送他到大月氏。路走通了，月氏却已在新地安居，不愿回头攻打匈奴。到常惠出使乌孙时，情形恰好相反：这一次是乌孙借汉使来往的机会，主动向长安提出两面出兵。

汉廷对西域的经略也由临时通使演进为常设官府：傅介子刺楼兰、常惠护乌孙尚以使者行事，至郑吉破车师、迎日逐王并兼护南北二道，始置西域都护、治乌垒城；其后陈汤万里诛郅支，段会宗两任都护、以三十弩深入乌孙定乱，东汉又有班超重开西域、遣甘英探路大秦至条支而还。

两汉之后，西域往来并未断绝。隋大业年间，裴矩在张掖掌关市，访求西域四十四国山川风俗撰成《西域图记》；蒙元初年，全真掌教丘处机应成吉思汗之召，率弟子西行四载抵达雪山，以止杀爱民相劝。十人的行迹横跨千余年，串联起使者、都护、文臣与方外之士的西行图景。
