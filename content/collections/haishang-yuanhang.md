---
id: haishang-yuanhang
status: published
name: 海上远航
category: era
listType: curated
listBasis: 并读法显海路归国、义净自番禺泛海西行求法、鉴真赴日传戒与郑和首次奉使西洋四段海程，对照不同时代的登舟起点与远航使命。
summary: 同是出海，法显在师子国搭上东行商船，义净自番禺独航二十五年携梵本归洛阳，鉴真在广陵买舟携经东渡，郑和的船队则从刘家河先到福建，再向占城扬帆。
tags:
  - 出使与远行
  - 中外交流
featuredOrder: 35
members:
  - id: fa-xian
    order: 1
    featured: true
    role: 求律后随商人乘船东归，在青州海岸登陆
  - id: yi-jing
    order: 2
    featured: true
    role: 咸亨二年自番禺泛海西行求法，历二十五年携梵本归洛阳
  - id: jian-zhen
    order: 3
    featured: true
    role: 应日本僧人之请，携经律东渡传戒
  - id: zheng-he
    order: 4
    featured: true
    role: 奉命率船队通使西洋，首航先抵占城
relatedPeople:
  - id: zhu-di
    role: 明成祖，永乐三年命郑和、王景弘等通使西洋
relations:
  - source: zhu-di
    target: zheng-he
    type: ruler-subject
events:
  - zhenghe-xiayang
  - jianzhen-dongdu
dynasties:
  - eastern-jin
  - tang
  - ming
views:
  - overview
  - members
  - timeline
  - relations
  - events
  - route
defaultView: overview
path:
  - label: 法显：师子国登舟，牢山登陆
    person: fa-xian
    view: route
  - label: 义净：自番禺泛海西行，携梵本归洛阳
    person: yi-jing
    view: members
  - label: 鉴真东渡：买舟携经，离岸遇风涛
    event: jianzhen-dongdu
    view: events
  - label: 郑和下西洋：从刘家河到五虎门，再到占城
    event: zhenghe-xiayang
    view: events
  - label: 明成祖命郑和通使西洋
    person: zhu-di
    view: relations
route:
  - order: 1
    placeId: shiziguo
    placeName: 师子国
    modernName: 今斯里兰卡
    label: 法显随商船东归
    note: 法显从长安陆行求律，归途改走海道，在师子国随商人登舟东行。
    personIds:
      - fa-xian
  - order: 2
    placeId: laoshan
    placeName: 青州长广郡牢山
    modernName: 今山东青岛崂山
    year: 412
    yearAccuracy: disputed
    label: 法显在牢山南岸登陆
    note: 船到青州海岸，法显才结束海程。旧录及《高僧传》系义熙八年（412），本机已核《魏书》称此地为不其劳山，系于神瑞二年（415），两说并存。
    personIds:
      - fa-xian
  - order: 3
    placeId: yangzhou
    placeName: 广陵
    modernName: 今江苏扬州
    year: 743
    yearAccuracy: exact
    label: 鉴真买舟携经东渡
    note: 荣叡、普照来扬州请传戒法。鉴真应邀，募集同行僧人，买舟装载经律；天宝二载六月出海，刚离岸便遇风涛。
    personIds:
      - jian-zhen
  - order: 4
    placeId: nara
    placeName: 日本卢遮那殿
    modernName: 今日本奈良东大寺
    label: 鉴真在殿前设戒坛
    note: 历经多次尝试，鉴真终于抵达日本。《宋高僧传》记其在卢遮那殿前立坛，先为国王授菩萨戒，继而为王室成员及当地僧人传戒。
    personIds:
      - jian-zhen
    eventId: jianzhen-dongdu
  - order: 5
    placeId: suzhou
    placeName: 苏州刘家河
    modernName: 今江苏太仓浏河
    year: 1405
    yearAccuracy: approx
    label: 郑和从刘家河驶往福建
    note: 永乐三年六月，成祖命郑和、王景弘等通使西洋。《明史》记船队从刘家河泛海，先走到福建。
    personIds:
      - zheng-he
    eventId: zhenghe-xiayang
  - order: 6
    placeId: fuzhou
    placeName: 福建五虎门
    modernName: 今福建福州闽江口
    label: 船队从闽江口放洋
    note: 闽江流到五虎门入海。郑和的船队在这里重新扬帆，离开福建海岸，驶向占城。
    personIds:
      - zheng-he
  - order: 7
    placeId: zhancheng
    placeName: 占城
    modernName: 今越南中南部沿海
    label: 首航先到占城
    note: 《明史》在五虎门之后点出的第一站是占城。此后船队才陆续前往其他国家，宣读诏书，向各国君长分赠礼物。
    personIds:
      - zheng-he
sources:
  - work: 魏书
    part: 卷一百一十四《释老志》
    note: 师子国登舟及不其劳山登陆，登陆年与《高僧传》异。
    kind: classic
  - work: 高僧传
    part: 卷三《法显传》（本地典籍库未收该卷，沿用站内人物档案引述；已核《魏书·释老志》神瑞二年说）
    note: 义熙八年到青州长广郡牢山，本地暂依《魏书》核415年异说。
    kind: classic
  - work: 宋高僧传
    part: 卷一《唐京兆大荐福寺义净传》、卷十四《唐扬州大云寺鉴真传》
    note: 义净自番禺泛海西行二十五年携近四百部梵本归洛阳；鉴真从广陵登舟遇风、在日本卢遮那殿前授戒。
    kind: classic
  - work: 明史
    part: 卷三百零四《郑和传》、卷四十与卷四十五《地理志》
    note: 本传依次记刘家河、五虎门、占城；地理志可核刘家港与闽江入海处。
    kind: classic
---

法显陆行求法、海路东归抵达青州，带回的是一路访求的经律。唐代义净则全程走海道：咸亨二年自番禺登船，同行者皆退而独行不辍，在外二十五年、历三十余国，证圣元年携近四百部梵本回到洛阳。鉴真登舟时，经律已装在船上，日本僧人要请去的是能亲自主持授戒的人。郑和船上则载着朝廷的诏书与礼物；《明史》用刘家河与五虎门两个地名，把沿岸航行和向海外放洋分作了两程。
