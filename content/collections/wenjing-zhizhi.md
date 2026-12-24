---
id: wenjing-zhizhi
status: published
name: 文景之治
category: politics
listType: curated
listBasis: 围绕西汉文景两朝的休养生息、中枢承接与削藩平乱，并读两帝、两宫太后、平吕定策与守法诸相、议藩谋士以及七国之乱攻守双方共十二人。
summary: 诛诸吕迎立代王刘恒之后，文景两朝在薄太后、窦太后崇尚黄老的底色下减免田租，中枢则由陈平、周勃、申屠嘉维系法度。而贾谊、晁错的削藩之议，终因吴王刘濞起兵，由周亚夫、窦婴在战场上收束。
tags:
  - 西汉
  - 田租
  - 诸侯王
  - 削藩
featuredOrder: 19
memberGroups:
  - id: liangdi-lianggong
    name: 两帝与两宫太后
    basis: 汉文帝刘恒减免田租、废除肉刑，汉景帝刘启定三十税一；文帝生母薄姬谦退自守，皇后窦漪房崇尚黄老无为之术，形成两朝轻徭薄赋、与民休息的底色。
    sources:
      - work: 汉书
        part: 卷四《文帝纪》、卷五《景帝纪》、卷九十七上《外戚传上》
        kind: classic
  - id: pinglv-shoufa
    name: 平吕定策与守法诸相
    basis: 陈平、周勃共诛诸吕、迎立文帝，分任左、右丞相；申屠嘉在文帝末年为丞相，廉直守法，曾檄召宠臣邓通。
    sources:
      - work: 汉书
        part: 卷四十《张陈王周传》、卷四十二《申屠嘉传》
        kind: classic
  - id: xiaofan-zhiyi
    name: 削藩之议
    basis: 贾谊上《治安策》，建议众建诸侯而少其力；晁错上《削藩策》请按罪削诸侯支郡，与申屠嘉政见相左，七国以诛错为名起兵后，被景帝腰斩。
    sources:
      - work: 汉书
        part: 卷四十八《贾谊传》、卷四十九《爰盎晁错传》
        kind: classic
  - id: qiguo-gongshou
    name: 七国之乱的攻守双方
    basis: 吴王刘濞以「清君侧、诛晁错」为名联合七国起兵；文帝临终举荐的周亚夫任太尉，以梁国牵制吴楚并断其粮道；窦太后堂侄窦婴任大将军驻荥阳监齐赵兵。
    sources:
      - work: 汉书
        part: 卷三十五《荆燕吴传》、卷四十《张陈王周传》周亚夫、卷五十二《窦田灌韩传》
        kind: classic
members:
  - id: liu-heng
    order: 1
    groupId: liangdi-lianggong
    featured: true
    role: 汉文帝，减免田租、废除肉刑，听取贾谊关于诸侯强弱的分析
  - id: bo-ji
    order: 2
    groupId: liangdi-lianggong
    role: 汉文帝生母，谦退自守，尊为皇太后、太皇太后
  - id: dou-yifang
    order: 3
    groupId: liangdi-lianggong
    role: 汉文帝皇后、景帝之母，崇尚黄老无为之术，深刻影响两朝政风
  - id: liu-qi
    order: 4
    groupId: liangdi-lianggong
    featured: true
    role: 汉景帝，定三十税一，采纳削地之议并平定七国之乱
  - id: chen-ping
    order: 5
    groupId: pinglv-shoufa
    role: 与周勃共诛诸吕、迎立文帝，任左丞相主理朝政
  - id: zhou-bo
    order: 6
    groupId: pinglv-shoufa
    role: 诛诸吕安刘氏、迎立文帝的首功之臣，任右丞相
  - id: shen-tu-jia
    order: 7
    groupId: pinglv-shoufa
    role: 文帝末年丞相，廉直守法，曾檄召宠臣邓通，与晁错政见相左
  - id: jia-yi
    order: 8
    groupId: xiaofan-zhiyi
    featured: true
    role: 上《治安策》，建议众建诸侯而少其力
  - id: chao-cuo
    order: 9
    groupId: xiaofan-zhiyi
    role: 上《削藩策》请按罪削诸侯支郡，七国以诛错为名起兵，被景帝腰斩
  - id: zhou-yafu
    order: 10
    groupId: qiguo-gongshou
    role: 文帝临终举荐之将，七国之乱时任太尉，以梁国牵制吴楚并断其粮道
  - id: dou-ying
    order: 11
    groupId: qiguo-gongshou
    role: 窦太后堂侄，七国之乱时任大将军驻荥阳监齐赵兵，平乱封魏其侯
  - id: liu-pi
    order: 12
    groupId: qiguo-gongshou
    role: 吴王，因削藩之议联合楚、赵等七国起兵反汉，兵败被杀
relations:
  - source: liu-heng
    target: liu-qi
    type: kin
  - source: liu-heng
    target: jia-yi
    type: ruler-subject
  - source: liu-qi
    target: chao-cuo
    type: ruler-subject
  - source: liu-heng
    target: zhou-yafu
    type: ruler-subject
  - source: liu-qi
    target: zhou-yafu
    type: ruler-subject
  - source: bo-ji
    target: liu-heng
    type: kin
  - source: bo-ji
    target: dou-yifang
    type: kin
  - source: bo-ji
    target: liu-qi
    type: kin
  - source: dou-yifang
    target: liu-heng
    type: kin
  - source: dou-yifang
    target: liu-qi
    type: kin
  - source: dou-yifang
    target: dou-ying
    type: kin
  - source: zhou-bo
    target: zhou-yafu
    type: kin
  - source: liu-heng
    target: zhou-bo
    type: ruler-subject
  - source: liu-heng
    target: chao-cuo
    type: ruler-subject
  - source: liu-qi
    target: dou-ying
    type: ruler-subject
  - source: shen-tu-jia
    target: liu-heng
    type: ruler-subject
  - source: bo-ji
    target: zhou-bo
    type: peer
  - source: chen-ping
    target: zhou-bo
    type: peer
  - source: dou-ying
    target: zhou-yafu
    type: peer
  - source: jia-yi
    target: zhou-bo
    type: rival
  - source: chao-cuo
    target: shen-tu-jia
    type: rival
  - source: chao-cuo
    target: dou-ying
    type: rival
  - source: chao-cuo
    target: liu-pi
    type: rival
  - source: dou-ying
    target: liu-pi
    type: rival
  - source: liu-pi
    target: liu-qi
    type: rival
  - source: liu-pi
    target: zhou-yafu
    type: rival
events:
  - zhulv-zhiluan
  - qiguo-zhi-luan
dynasties:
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
  - label: 贾谊：众建诸侯而少其力
    person: jia-yi
    view: members
  - label: 诸吕既平：陈平、周勃迎立代王
    event: zhulv-zhiluan
    view: events
  - label: 七国之乱：周亚夫与窦婴
    event: qiguo-zhi-luan
    view: events
  - label: 两宫：薄姬与窦漪房
    person: dou-yifang
    view: relations
sources:
  - work: 汉书
    part: 卷四《文帝纪》、卷五《景帝纪》、卷二十四《食货志》、卷三十五《荆燕吴传》、卷四十《张陈王周传》、卷四十二《申屠嘉传》、卷四十八《贾谊传》、卷四十九《爰盎晁错传》、卷五十二《窦田灌韩传》、卷九十七上《外戚传上》
    kind: classic
---

文景之治的起点，是陈平、周勃等功臣诛灭诸吕、迎立代王刘恒。文帝生母薄太后以谦退见称，皇后窦漪房好黄老之术，上行下效，形成了两朝轻徭薄赋、与民休息的底色。文帝屡诏减免田租，景帝定三十税一，中枢则有陈平、周勃与刚直守法的丞相申屠嘉维系旧章。

休养生息背后，潜伏着同姓诸侯王尾大不掉的隐忧。贾谊在文帝时主张“众建诸侯而少其力”，将大国分小；晁错在景帝时则主张直截削去诸侯支郡，与守旧的申屠嘉屡起冲突。

吴王刘濞以“清君侧、诛晁错”为名联合七国起兵，景帝杀晁错仍未能止兵。最终，文帝临终举荐的周亚夫任太尉率师东征，以梁国牵制吴楚主力并断其粮道，大将军窦婴镇守荥阳扼住要冲，三个月平定七国之乱。此后诸侯王不再治民，西汉的中央集权才真正站稳。
