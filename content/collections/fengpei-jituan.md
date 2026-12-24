---
id: fengpei-jituan
status: published
name: 丰沛集团
aliases:
  - 沛丰集团
  - 丰沛故人
category: era
listType: curated
listBasis: 以刘邦为中心，选录他的丰沛故交、姻亲及起兵后不久来投的九位核心成员。灌婴本在睢阳贩缯，沛公还军砀时才加入，按从军经历收入；吕雉随父避仇居沛嫁刘邦，审食其为沛人舍人侍吕后，亦具沛县渊源。
summary: 萧何进咸阳先收秦律令图书，夏侯婴在败退车上救回刘邦儿女，吕雉与审食其从沛县家室与舍人一路入主汉廷，灌婴则领骑兵追至东城。十人合读，可见丰沛核心圈如何从县吏、乡党与姻亲演化为汉初权枢。
tags:
  - 秦末
  - 楚汉之争
  - 开国功臣
featuredOrder: 24
memberGroups:
  - id: gaohou-yixi
    name: 高后一系
    basis: 吕雉随父避仇居沛而嫁刘邦，惠帝死后以太后身份临朝称制；审食其为沛人，以舍人随侍吕后入楚为质，封辟阳侯，高后朝任左丞相。
    sources:
      - work: 史记
        part: 卷九《吕太后本纪》、卷十八《高祖功臣侯者年表》
        kind: classic
  - id: xiangguo
    name: 沛县吏出的两任相国
    basis: 萧何、曹参都出自沛县：萧何为主吏，入咸阳先收秦律令图书，留守关中转运军粮；曹参从沛起兵，汉朝建立后继萧何为相国，沿用其规制。
    sources:
      - work: 史记
        part: 卷五十三《萧相国世家》、卷五十四《曹相国世家》
        kind: classic
  - id: fengpei-wujiang
    name: 丰沛武将与故人
    basis: 樊哙、周勃都是沛人，夏侯婴本在沛县驾车，卢绾与刘邦同里；灌婴本在睢阳贩缯，沛公还军砀时才来投。五人从起兵到楚汉之交随军征战。
    sources:
      - work: 史记
        part: 卷九十五《樊郦滕灌列传》、卷五十七《绛侯周勃世家》、卷九十三《韩信卢绾列传》
        kind: classic
members:
  - id: liu-bang
    order: 1
    featured: true
    role: 丰邑人，在沛起兵，后受封汉王、建立汉朝
  - id: lv-zhi
    order: 2
    groupId: gaohou-yixi
    role: 随父避仇居沛并嫁刘邦，佐定天下，惠帝崩后临朝称制
  - id: shen-shiju
    order: 3
    groupId: gaohou-yixi
    role: 沛人，以舍人初起随侍吕后入楚为质，封辟阳侯，高后朝任左丞相
  - id: xiao-he
    order: 4
    groupId: xiangguo
    featured: true
    role: 沛县主吏出身，收秦律令图书，留守关中转运军粮
  - id: cao-can
    order: 5
    groupId: xiangguo
    featured: true
    role: 从沛起兵，后继萧何为相国，沿用其规制
  - id: fan-kuai
    order: 6
    groupId: fengpei-wujiang
    role: 沛县屠狗出身，鸿门宴中持盾入帐
  - id: xiahou-ying
    order: 7
    groupId: fengpei-wujiang
    role: 本在沛县驾车，后为刘邦驾车从军
  - id: zhou-bo
    order: 8
    groupId: fengpei-wujiang
    role: 家居沛县，刘邦初起时以中涓随军，后诛诸吕安刘氏
  - id: lu-wan
    order: 9
    groupId: fengpei-wujiang
    role: 与刘邦同里，在沛起兵时随行，后为燕王
  - id: guan-ying
    order: 10
    groupId: fengpei-wujiang
    role: 睢阳贩缯人，沛公还军砀时来投，后领车骑追击项羽
relations:
  - source: liu-bang
    target: xiao-he
    type: ruler-subject
  - source: liu-bang
    target: cao-can
    type: ruler-subject
  - source: liu-bang
    target: zhou-bo
    type: ruler-subject
  - source: liu-bang
    target: guan-ying
    type: ruler-subject
  - source: xiao-he
    target: cao-can
    type: peer
  - source: liu-bang
    target: lv-zhi
    type: kin
  - source: fan-kuai
    target: liu-bang
    type: kin
  - source: fan-kuai
    target: lv-zhi
    type: kin
  - source: liu-bang
    target: xiahou-ying
    type: ruler-subject
  - source: liu-bang
    target: lu-wan
    type: ruler-subject
  - source: liu-bang
    target: lu-wan
    type: peer
  - source: lv-zhi
    target: xiao-he
    type: peer
  - source: lv-zhi
    target: shen-shiju
    type: peer
  - source: xiahou-ying
    target: xiao-he
    type: peer
  - source: xiahou-ying
    target: zhou-bo
    type: peer
  - source: guan-ying
    target: zhou-bo
    type: peer
  - source: liu-bang
    target: lu-wan
    type: rival
events:
  - hanwang-fengjian
  - hongmen-yan
  - gaixia-zhizhan
  - han-jian-guo
dynasties:
  - qin
  - western-han
views:
  - overview
  - members
  - timeline
  - relations
  - events
  - works
defaultView: overview
path:
  - label: 鸿门宴：樊哙持盾入帐
    event: hongmen-yan
    view: events
  - label: 萧何守关中：败军如何得到粮食和补兵
    person: xiao-he
    view: members
  - label: 垓下之后：灌婴领车骑追击项羽
    person: guan-ying
    view: members
sources:
  - work: 史记
    part: 卷七《项羽本纪》、卷八《高祖本纪》、卷九《吕太后本纪》、卷十八《高祖功臣侯者年表》、卷五十三《萧相国世家》、卷五十四《曹相国世家》
    kind: classic
  - work: 史记
    part: 卷五十六《陈丞相世家》、卷五十七《绛侯周勃世家》、卷九十三《韩信卢绾列传》、卷九十五《樊郦滕灌列传》
    kind: classic
  - work: 汉书
    part: 卷三《高后纪》、卷三十九《萧何曹参传》、卷四十一《樊郦滕灌傅靳周传》
    kind: classic
---

刘邦到了咸阳，诸将争着去取金帛，萧何却先收起秦丞相、御史所藏的律令图书。有了这些文书，汉王才知道各地的险要、户口和百姓疾苦。后来汉军几次败退，是萧何从关中发兵补缺，把粮食送到前线。

同一场战争里，夏侯婴的本事在车上：彭城败退时，马已疲乏，后有追兵，刘邦把儿女推下车，他一次次将他们接回来。而同一役中，吕雉与太公落入楚军为质，沛人审食其以舍人随侍左右；楚汉定鼎之后，这对始于沛县的故旧关系延续到高后临朝称制与审食其任左丞相的汉初政局之中。灌婴则是在沛公还军砀时才来投军的睢阳商人，到垓下战后，已能奉命领车骑追击项羽。丰沛故交与姻亲之外，这支队伍也给后来者留下了位置。
