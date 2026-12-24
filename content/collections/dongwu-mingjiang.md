---
id: dongwu-mingjiang
status: published
name: 东吴名将
category: military
listType: curated
listBasis: 从《三国志·吴书》中选取孙吴自创业至末年镇守长江与经略南疆的十二位代表将领，既含程普、黄盖、太史慈、甘宁等创业与前线宿将，又以周瑜、鲁肃、吕蒙、陆逊四任都督的兵权交接为主线，兼及朱然、吕岱、丁奉与陆抗的守土与征伐。
summary: 东吴防线以长江与荆州为命脉：程普、黄盖、太史慈、甘宁撑起早期征伐与赤壁前锋，周瑜、鲁肃、吕蒙、陆逊先后接棒掌兵，中后期更有朱然守江陵、吕岱经略交广、丁奉东兴破魏、陆抗保西陵，支撑孙吴近百年基业。
tags:
  - 名将
  - 统一战争
featuredOrder: 43
memberGroups:
  - id: sujiang
    name: 创业宿将
    basis: 程普、黄盖自孙坚起兵时随军征战；太史慈勇里归孙策后任建昌都尉，督诸将拒刘磐；甘宁归吴献策先取黄祖，赤壁后径取夷陵。
    sources:
      - work: 三国志
        part: 卷四十九《刘繇太史慈士燮传》、卷五十五《程黄韩蒋周陈董甘凌徐潘丁传》
        kind: classic
  - id: sidu
    name: 四任都督
    basis: 周瑜、鲁肃、吕蒙、陆逊先后接掌兵权：周瑜临终举荐鲁肃，鲁肃之后由吕蒙接守陆口，吕蒙举荐陆逊代守。
    sources:
      - work: 三国志
        part: 卷五十四《周瑜鲁肃吕蒙传》、卷五十八《陆逊传》
        kind: classic
  - id: zhonghouqi
    name: 中后期守土
    basis: 朱然接替吕蒙镇江陵，守城抗曹真围攻六月；吕岱历任交州刺史、上大将军、大司马，平士徽、讨武陵蛮；丁奉在东兴之战雪中奋短兵破魏前屯；陆抗为陆逊之子，都督西陵与荆州诸军，围西陵诛步阐、击退晋军。
    sources:
      - work: 三国志
        part: 卷五十六《朱治朱然吕范朱桓传》、卷六十《贺全吕周钟离传》、卷五十五《程黄韩蒋周陈董甘凌徐潘丁传》、卷五十八《陆逊传》
        kind: classic
members:
  - id: cheng-pu
    order: 1
    groupId: sujiang
    role: 孙吴三世宿将，随孙坚、孙策征战，辅孙权平三郡，赤壁与周瑜分任左右督破曹于乌林
  - id: huang-gai
    order: 2
    groupId: sujiang
    role: 从孙坚起兵，历守九县平山越，赤壁建策火攻破曹军，后领武陵太守平蛮夷
  - id: taishi-ci
    order: 3
    groupId: sujiang
    role: 勇里归孙策，任建昌都尉治海昏，督诸将拒刘磐
  - id: gan-ning
    order: 4
    groupId: sujiang
    role: 归吴献策先取黄祖，赤壁后径取夷陵坚守待援，破皖城拜折冲将军
  - id: zhou-yu
    order: 5
    groupId: sidu
    featured: true
    role: 与程普分任左右督，在赤壁与刘备合力迎击曹操
  - id: lu-su
    order: 6
    groupId: sidu
    role: 在当阳劝刘备联吴，后接领周瑜部众镇陆口
  - id: lv-meng
    order: 7
    groupId: sidu
    featured: true
    role: 接替鲁肃驻陆口，趁关羽北征袭取南郡
  - id: lu-xun
    order: 8
    groupId: sidu
    featured: true
    role: 受吕蒙举荐接守陆口，后在夷陵督军大破刘备
  - id: zhu-ran
    order: 9
    groupId: zhonghouqi
    role: 接替吕蒙镇江陵，夷陵助陆逊拒蜀，守江陵抗曹真围攻六月
  - id: lv-dai
    order: 10
    groupId: zhonghouqi
    role: 历任交州刺史、上大将军、大司马，平士徽、讨武陵蛮，年九十六卒于任
  - id: ding-feng
    order: 11
    groupId: zhonghouqi
    role: 东兴之战雪中奋短兵破魏前屯，后助孙休诛孙綝，官至右大司马
  - id: lu-kang
    order: 12
    groupId: zhonghouqi
    role: 陆逊之子，都督西陵与荆州诸军，围西陵诛步阐、击退晋军
relatedPeople:
  - id: sun-quan
    role: 先遣周瑜与刘备并力，后任陆逊为大都督抵御刘备
relations:
  - source: sun-quan
    target: zhou-yu
    type: ruler-subject
  - source: sun-quan
    target: lu-su
    type: ruler-subject
  - source: sun-quan
    target: lv-meng
    type: ruler-subject
  - source: sun-quan
    target: lu-xun
    type: ruler-subject
  - source: zhou-yu
    target: lu-su
    type: peer
  - source: lu-su
    target: lv-meng
    type: peer
  - source: lv-meng
    target: lu-xun
    type: peer
  - source: lu-kang
    target: lu-xun
    type: kin
  - source: sun-quan
    target: taishi-ci
    type: ruler-subject
  - source: sun-quan
    target: zhu-ran
    type: ruler-subject
  - source: sun-quan
    target: lv-dai
    type: ruler-subject
  - source: sun-quan
    target: ding-feng
    type: ruler-subject
  - source: sun-quan
    target: lu-kang
    type: ruler-subject
  - source: lv-meng
    target: zhou-yu
    type: peer
  - source: lv-meng
    target: zhu-ran
    type: peer
  - source: lu-xun
    target: zhu-ran
    type: peer
  - source: lu-xun
    target: lv-dai
    type: peer
  - source: sun-quan
    target: cheng-pu
    type: ruler-subject
  - source: sun-quan
    target: huang-gai
    type: ruler-subject
  - source: sun-quan
    target: gan-ning
    type: ruler-subject
  - source: cheng-pu
    target: zhou-yu
    type: peer
  - source: huang-gai
    target: zhou-yu
    type: peer
  - source: gan-ning
    target: zhou-yu
    type: peer
  - source: gan-ning
    target: lu-su
    type: peer
  - source: gan-ning
    target: lv-meng
    type: peer
events:
  - chibi-zhizhan
  - yiling-zhizhan
dynasties:
  - eastern-han
  - three-kingdoms
views:
  - overview
  - members
  - timeline
  - relations
  - events
defaultView: overview
path:
  - label: 赤壁：周瑜、程普与黄盖
    event: chibi-zhizhan
    view: events
  - label: 四任都督：兵权怎样交接
    person: lu-su
    view: relations
  - label: 夷陵：陆逊怎样破刘备
    event: yiling-zhizhan
    view: events
sources:
  - work: 三国志
    part: 卷四十九《刘繇太史慈士燮传》、卷五十四《周瑜鲁肃吕蒙传》、卷五十五《程黄韩蒋周陈董甘凌徐潘丁传》、卷五十六《朱治朱然吕范朱桓传》、卷五十八《陆逊传》、卷六十《贺全吕周钟离传》
    kind: classic
---

孙坚、孙策创业江东之际，程普、黄盖已随军征伐，历平山越与郡县；孙策又在勇里收降太史慈，委以海昏、建昌防务抵御刘磐。孙权统事后，程普与张昭等共辅新主，甘宁归吴献策先取黄祖、后于赤壁之战后径取夷陵坚守待援并破皖城。荆州与长江防线成为生死所系：鲁肃在当阳劝刘备联吴，周瑜、程普分任左右督在赤壁合击曹操，黄盖建策火攻破曹军；周瑜临终举荐鲁肃，鲁肃之后由吕蒙接守陆口，趁关羽北攻樊城袭取南郡，并荐陆逊代守；待刘备东征，孙权任陆逊为大都督大破蜀军。赤壁并肩、夷陵对阵，四任主帅接手的是同一段长江防务，面对的盟友与敌手却已改变。

四将之外，东吴中后期的战线同样仰赖一批能战善守之臣。朱然接替吕蒙镇守江陵，在城中疫病流行、可战仅五千人之际抵挡曹真、张郃围攻六月而不拔；吕岱长期经略交广、讨平士徽与武陵蛮夷，晚岁犹督武昌右部，年九十六卒于大司马任上；丁奉在东兴大雪中率三千人解铠持短兵破魏前屯，又定孙綝之乱；陆逊之子陆抗坐镇西陵与乐乡，筑严围诛步阐、退羊祜，成为孙吴最后的砥柱。
