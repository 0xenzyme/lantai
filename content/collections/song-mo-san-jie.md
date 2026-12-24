---
id: song-mo-san-jie
status: published
name: 宋末三杰
aliases:
  - 南宋三杰
category: era
listType: traditional
listBasis: 依后世通行合称收全南宋末年抗元死节的文天祥、陆秀夫、张世杰三人，对照出使、护持行朝与海上抗元三种经历。
summary: 临安危急时，文天祥出使元营；朝廷辗转海上，陆秀夫护持幼主，张世杰统领舟师。沿临安、崖山两处读三人的去向。
tags:
  - 名臣
  - 王朝兴亡
  - 民族关系
featuredOrder: 7
members:
  - id: wen-tianxiang
    order: 1
    featured: true
    role: 奉命赴元营议和，在皋亭山与伯颜抗辩被拘
  - id: lu-xiufu
    order: 2
    featured: true
    role: 在海上行朝维持朝仪，崖山兵败时负幼主赴海
  - id: zhang-shijie
    order: 3
    featured: true
    role: 率舟师抗元，崖山兵败后突围
relations:
  - source: lu-xiufu
    target: wen-tianxiang
    type: peer
  - source: wen-tianxiang
    target: zhang-shijie
    type: peer
  - source: lu-xiufu
    target: zhang-shijie
    type: peer
events:
  - linan-xiangbiao
  - yashan-zhizhan
dynasties:
  - song
views:
  - overview
  - members
  - timeline
  - relations
  - events
  - route
defaultView: overview
path:
  - label: 临安城外：文天祥出使元营
    person: wen-tianxiang
    view: members
  - label: 朝廷移到海上：陆秀夫仍执笏上朝
    person: lu-xiufu
    view: members
  - label: 崖山兵败：陆秀夫与张世杰的去向
    event: yashan-zhizhan
    view: events
route:
  - order: 1
    placeId: hangzhou
    placeName: 临安（皋亭山）
    modernName: 今浙江杭州
    year: 1276
    yearAccuracy: exact
    label: 临安议和受拘
    note: 德祐二年正月元军至皋亭山，文天祥以右丞相出使元营与伯颜抗辩被拘；陆秀夫奉益王、卫王泛海奔温州，张世杰提兵入定海。
    personIds:
      - wen-tianxiang
      - lu-xiufu
      - zhang-shijie
    eventId: linan-xiangbiao
  - order: 2
    placeId: zhenjiang
    placeName: 镇江
    modernName: 今江苏镇江
    year: 1276
    yearAccuracy: exact
    label: 镇江夜亡南归
    note: 德祐二年二月文天祥被押解北至镇江，与客杜浒等十二人夜亡入真州，辗转高邮泛海至温州南归。
    personIds:
      - wen-tianxiang
  - order: 3
    placeId: fuzhou
    placeName: 福州
    modernName: 今福建福州
    year: 1276
    yearAccuracy: exact
    label: 福州拥立端宗
    note: 德祐二年五月陆秀夫、张世杰等共立益王赵昰于福州，改元景炎，文天祥亦被召至福拜右丞相。
    personIds:
      - lu-xiufu
      - zhang-shijie
      - wen-tianxiang
  - order: 4
    placeId: yashan
    placeName: 崖山
    modernName: 今广东江门新会崖门
    year: 1279
    yearAccuracy: exact
    label: 崖山海战覆亡
    note: 祥兴二年二月张弘范合围崖山，张世杰结大舶千余作水砦抗元，兵败突围后遇飓风覆舟；陆秀夫负幼帝赵昺赴海，被拘元舰的文天祥目睹覆亡。
    personIds:
      - lu-xiufu
      - zhang-shijie
      - wen-tianxiang
    eventId: yashan-zhizhan
  - order: 5
    placeId: beijing
    placeName: 大都
    modernName: 今北京
    year: 1283
    yearAccuracy: exact
    label: 柴市从容就义
    note: 文天祥被押送大都囚于兵马司土牢三年，作《正气歌》明志，至元十九年十二月在柴市南向拜而死。
    personIds:
      - wen-tianxiang
sources:
  - work: 宋史
    part: 卷四百一十八《文天祥传》、卷四百五十一《忠义六·陆秀夫传》《忠义六·张世杰传》
    kind: classic
---

临安将降时，文天祥在元营被拘，北行至镇江才脱身。朝廷辗转海滨，陆秀夫仍在朝会时执笏而立。到崖山兵败，陆秀夫负幼主赴海，张世杰则乘舟突围，后来遇风覆舟而死。三人虽被后世并称，却各有各的最后一程。
