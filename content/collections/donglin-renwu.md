---
id: donglin-renwu
status: published
name: 东林党人物
category: politics
listType: curated
listBasis: 顾宪成、高攀龙在东林书院共讲学，赵南星与顾宪成并称「三君」并在天启朝执掌吏部，叶向高、孙承宗分别在中枢与辽东护持大局，杨涟、左光斗、魏大中同为东林六君子，周顺昌因援助魏大中获罪，钱谦益则为后期东林领袖。十人分属讲学、执政、督边、议政与党祸不同角色，不能据党名一概视为书院门人。
summary: 在无锡，东林原是顾宪成、高攀龙讲学的书院。到万历末与天启朝，赵南星执掌铨政、叶向高在中枢调护、孙承宗督师辽东、杨涟与左光斗、魏大中直斥阉党、周顺昌仗义饯行、钱谦益接续东林声气，一场讲学运动演为明末最剧烈的朝野党争。
tags:
  - 名臣
  - 变法与党争
  - 谏诤与辅政
featuredOrder: 54
memberGroups:
  - id: jiangxue
    name: 东林讲学
    basis: 顾宪成削籍还乡，倡修无锡东林书院并邀同道讲学，讽议朝政；高攀龙与顾宪成同在书院讲学，主张静修；赵南星与顾宪成并称「三君」。
    sources:
      - work: 明史
        part: 卷二百三十一《顾宪成传》、卷二百四十三《赵南星传》《高攀龙传》
        kind: classic
  - id: zhongshu-liaodong
    name: 中枢与辽东
    basis: 叶向高在万历末与天启初两任首辅，在中枢屡次调护东林士大夫；孙承宗以大学士督师蓟辽，筑关宁防线，后遭阉党排挤去职。
    sources:
      - work: 明史
        part: 卷二百四十《叶向高传》、卷二百五十《孙承宗传》
        kind: classic
  - id: danghuo
    name: 直斥阉党与党祸
    basis: 杨涟、左光斗同争移宫，并称「杨左」，后同死于诏狱；魏大中从高攀龙受业，与杨左同死诏狱，为东林六君子之一；周顺昌因在吴门为被捕的魏大中饯行并订婚约，遭阉党弹劾下狱被害。
    sources:
      - work: 明史
        part: 卷二百四十四《杨涟传》《左光斗传》《魏大中传》、卷二百四十五《周顺昌传》
        kind: classic
members:
  - id: gu-xiancheng
    order: 1
    groupId: jiangxue
    featured: true
    role: 在无锡倡修东林书院，邀同道讲学，讽议朝政
  - id: zhao-nanxing
    order: 2
    groupId: jiangxue
    role: 与顾宪成并称「三君」，天启朝任吏部尚书澄汰铨政，忤魏忠贤戍死代州
  - id: gao-panlong
    order: 3
    groupId: jiangxue
    featured: true
    role: 与顾宪成同在东林书院讲学，主张静修，天启六年赴水殉节
  - id: ye-xianggao
    order: 4
    groupId: zhongshu-liaodong
    role: 万历末与天启初两任首辅，在中枢屡次调护东林士大夫
  - id: sun-chengzong
    order: 5
    groupId: zhongshu-liaodong
    role: 东林重臣，以大学士督师蓟辽、筑关宁防线，后遭阉党排挤去职
  - id: yang-lian
    order: 6
    groupId: danghuo
    featured: true
    role: 与左光斗同争移宫，后上疏列魏忠贤二十四大罪，死于诏狱
  - id: zuo-guangdou
    order: 7
    groupId: danghuo
    role: 上疏请李选侍移出乾清宫，与杨涟并称「杨左」，死于诏狱
  - id: wei-dazhong
    order: 8
    groupId: danghuo
    role: 从高攀龙受业，任吏科都给事中直斥阉党，与杨左同死诏狱，为东林六君子之一
  - id: zhou-shunchang
    order: 9
    groupId: danghuo
    role: 在吴门为被捕的魏大中饯行并订婚约，遭阉党弹劾下狱被害
  - id: qian-qianyi
    order: 10
    role: 东林后期领袖，天启间遭阉党削籍，崇祯初争相受挫，晚节降清
relations:
  - source: gu-xiancheng
    target: gao-panlong
    type: peer
  - source: yang-lian
    target: zuo-guangdou
    type: peer
  - source: gao-panlong
    target: yang-lian
    type: peer
  - source: zhao-nanxing
    target: gao-panlong
    type: mentor
  - source: gao-panlong
    target: wei-dazhong
    type: mentor
  - source: gu-xiancheng
    target: zhao-nanxing
    type: peer
  - source: zhao-nanxing
    target: zuo-guangdou
    type: peer
  - source: yang-lian
    target: zhao-nanxing
    type: peer
  - source: wei-dazhong
    target: zhao-nanxing
    type: peer
  - source: wei-dazhong
    target: yang-lian
    type: peer
  - source: wei-dazhong
    target: zuo-guangdou
    type: peer
  - source: wei-dazhong
    target: zhou-shunchang
    type: contact
events:
  - donglin-dangjin
dynasties:
  - ming
views:
  - overview
  - members
  - timeline
  - relations
  - events
  - works
defaultView: overview
path:
  - label: 顾宪成：东林书院怎样讲学
    person: gu-xiancheng
    view: members
  - label: 杨左：移宫与二十四大罪
    person: yang-lian
    view: relations
  - label: 党禁：谁在诏狱中死去
    event: donglin-dangjin
    view: events
comparisons:
  - topic: 东林党籍与实际结社之别
    kind: variant
    history: 顾宪成、高攀龙罢官后在无锡东林书院讲学，讽议朝政、臧否人物；天启间魏忠贤一党以《东林点将录》等榜书罗织异己，凡反对阉党的官员多被指为东林党人，其中列名者不少从未到过东林书院讲学。
    alternateLabel: 通俗叙述中的「东林书院成员即东林党」
    alternate: 凡被列入东林党籍者都是无锡东林书院的学生或讲学同道，党籍与书院师承完全等同。
    sources:
      - work: 明史
        part: 卷二百三十一《顾宪成传》、卷二百四十三《高攀龙传》
        kind: classic
sources:
  - work: 明史
    part: 卷二百三十一《顾宪成传》、卷二百四十《叶向高传》、卷二百四十三《赵南星传》《高攀龙传》、卷二百四十四《杨涟传》《左光斗传》《魏大中传》、卷二百四十五《周顺昌传》、卷二百五十《孙承宗传》
    kind: classic
  - work: 明史
    part: 卷二十二《熹宗本纪》、卷三百零五《魏忠贤传》
    kind: classic
  - work: 清史稿
    part: 卷四百八十四《文苑一·钱谦益传》
    kind: classic
---

顾宪成削籍回乡，与弟弟倡修无锡东林书院，高攀龙等人与之共讲学，也评议朝中官员贤否。曾与顾宪成并称「三君」的赵南星里居近三十年，光宗、熹宗朝复起，天启三年任吏部尚书，锐意澄汰铨政、广起东林正人；同期首辅叶向高在中枢屡次调护东林诸臣，大学士孙承宗督师蓟辽、经营关宁防线，使东林声望由江南书院延展至中枢与边疆。

移宫案中，杨涟当面催促、左光斗上疏力争，二人并称「杨左」；曾从高攀龙受业的魏大中任吏科都给事中，亦屡疏直斥权阉与邪党。魏忠贤得势后，阉党编造《东林点将录》，将不肯依附者一概打入东林党。赵南星忤魏忠贤与魏广微，先遭放归削籍，继而戍死代州；杨涟上疏列魏忠贤二十四大罪，与左光斗、魏大中同夕死于诏狱；高攀龙闻捕赴水自尽；孙承宗遭排挤去职；周顺昌因在吴门为被捕的魏大中饯行并订下儿孙婚约，亦遭逮治被害。

崇祯初虽平反阉党之狱，东林后期领袖钱谦益仍在争相与党争中受挫。从讲学清议到中枢执掌、边防经略，再到惨烈党祸与明清易代的分途，十人的经历折射出东林群体内部的多重面相。
