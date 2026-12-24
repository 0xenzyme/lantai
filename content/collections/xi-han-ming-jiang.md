---
id: xi-han-ming-jiang
status: published
name: 西汉名将
category: military
listType: curated
listBasis: 以西汉自开国定鼎至经略边疆的军事脉络为线索，选取楚汉、文景、武帝及宣元各朝十位代表将领，既见漠北合击之分工，也见屯田平羌与远击西域之变局；汉武帝刘彻作为对匈奴反击战略的决策者列为关联人物。
summary: 从韩信登坛拜将、周勃与周亚夫父子定乱，到卫青、霍去病、李广出击漠北，再到李广利伐大宛、赵充国屯田平羌、冯奉世与陈汤远征西域，十位将领串起西汉百余年的用兵轨迹。
tags:
  - 名将
  - 民族关系
featuredOrder: 5
memberGroups:
  - id: chuhan-wenjing
    name: 楚汉与文景
    basis: 韩信登坛拜将，井陉破赵、潍水击齐，垓下会师围灭项羽；周勃从刘邦起沛，后入北军诛诸吕、迎立文帝；其子周亚夫屯军细柳，景帝时任太尉，断粮道平吴楚七国之乱。
    sources:
      - work: 史记
        part: 卷九十二《淮阴侯列传》、卷五十七《绛侯周勃世家》
        kind: classic
  - id: wudi-chao
    name: 武帝朝
    basis: 李广历文、景、武三朝守边，漠北之战以前将军随卫青出征，走东道失道；卫青出定襄绝幕击单于，霍去病两出河西、出代郡封狼居胥；李广利以贰师将军再伐大宛取善马，后出五原击匈奴兵败降敌。
    sources:
      - work: 史记
        part: 卷一百九《李将军列传》、卷一百一十一《卫将军骠骑列传》
        kind: classic
      - work: 汉书
        part: 卷六十一《张骞李广利传》
        kind: classic
  - id: xuan-yuan
    name: 宣元两朝
    basis: 赵充国宣帝时年逾七十自请领兵平先零羌，上屯田奏以计破敌；冯奉世矫制发西域诸国兵攻拔莎车，元帝时领兵击破陇西羌；陈汤与甘延寿矫制发兵逾葱岭，攻破郅支城斩单于。
    sources:
      - work: 汉书
        part: 卷六十九《赵充国传》、卷七十九《冯奉世传》、卷七十《傅常郑甘陈段传》
        kind: classic
members:
  - id: han-xin
    order: 1
    groupId: chuhan-wenjing
    role: 登坛拜将，井陉背水破赵、潍水击齐，垓下围灭项羽
  - id: zhou-bo
    order: 2
    groupId: chuhan-wenjing
    role: 从刘邦起沛定天下，后入北军诛诸吕、迎立文帝
  - id: zhou-yafu
    order: 3
    groupId: chuhan-wenjing
    role: 屯军细柳获称真将军，景帝时绝粮道三月平吴楚七国之乱
  - id: li-guang
    order: 4
    groupId: wudi-chao
    featured: true
    role: 汉景、武两朝守边名将，漠北之战以前将军随卫青出征、走东道失道
  - id: wei-qing
    order: 5
    groupId: wudi-chao
    featured: true
    role: 率军出定襄绝幕击单于，西汉对匈奴反击主力统帅
  - id: huo-qubing
    order: 6
    groupId: wudi-chao
    featured: true
    role: 两出河西断匈奴右臂，漠北出代郡封狼居胥
  - id: li-guang-li
    order: 7
    groupId: wudi-chao
    role: 任贰师将军再伐大宛取善马，后出五原击匈奴兵败降敌
  - id: zhao-chongguo
    order: 8
    groupId: xuan-yuan
    role: 宣帝时年逾七十自请领兵平先零羌，上屯田奏以计破敌
  - id: feng-fengshi
    order: 9
    groupId: xuan-yuan
    role: 矫制发西域诸国兵攻拔莎车，元帝时领兵击破陇西羌
  - id: chen-tang
    order: 10
    groupId: xuan-yuan
    role: 与甘延寿矫制发兵逾葱岭，攻破都赖水畔郅支城斩单于
relatedPeople:
  - id: liu-che
    featured: true
    role: 西汉武帝，主持对匈奴反击战略与漠北之战部署
relations:
  - source: liu-che
    target: wei-qing
    type: ruler-subject
  - source: liu-che
    target: huo-qubing
    type: ruler-subject
  - source: liu-che
    target: li-guang
    type: ruler-subject
  - source: wei-qing
    target: huo-qubing
    type: kin
  - source: wei-qing
    target: li-guang
    type: rival
  - source: huo-qubing
    target: li-guang
    type: rival
  - source: zhou-bo
    target: zhou-yafu
    type: kin
  - source: liu-che
    target: li-guang-li
    type: ruler-subject
  - source: han-xin
    target: zhou-bo
    type: peer
  - source: feng-fengshi
    target: zhao-chongguo
    type: peer
events:
  - mayi-zhimou
  - henan-zhizhan
  - hexi-zhizhan
  - mobei-zhizhan
dynasties:
  - western-han
views:
  - overview
  - members
  - timeline
  - relations
  - events
  - route
defaultView: overview
path:
  - label: 武帝点将：谁分别统领两路汉军
    person: liu-che
    view: relations
  - label: 漠北出征：卫青出定襄，霍去病出代郡
    event: mobei-zhizhan
    view: events
  - label: 李广改道：前将军为何未能参战
    person: li-guang
    view: members
route:
  - order: 1
    placeId: changan
    placeName: 长安
    modernName: 今陕西西安
    year: -119
    yearAccuracy: exact
    label: 长安受命点将
    note: 元狩四年春汉武帝决策大举绝幕击匈奴，命卫青、霍去病各率五万骑兵出征，李广为前将军随卫青出征。
    personIds:
      - liu-che
      - wei-qing
      - huo-qubing
      - li-guang
  - order: 2
    placeId: wuwei
    placeName: 河西（武威）
    modernName: 今甘肃武威
    year: -121
    yearAccuracy: exact
    label: 河西断匈奴右臂
    note: 元狩二年霍去病两出河西破休屠、浑邪诸部，受降数万，汉以其地置武威、酒泉郡，筑成西路战略前哨。
    personIds:
      - huo-qubing
    eventId: hexi-zhizhan
  - order: 3
    placeId: dingxiang
    placeName: 定襄
    modernName: 今内蒙古和林格尔一带
    year: -119
    yearAccuracy: exact
    label: 卫青出定襄迎单于
    note: 元狩四年武帝闻单于在东，遂令卫青出定襄迎击单于主力；卫青出塞后改令前将军李广与右将军赵食其合军走东道。
    personIds:
      - wei-qing
      - li-guang
  - order: 4
    placeId: daijun
    placeName: 代郡
    modernName: 今河北蔚县、山西广灵一带
    year: -119
    yearAccuracy: exact
    label: 霍去病改出代郡
    note: 霍去病初拟出定襄，捕虏知单于在东后改令出代郡、右北平千余里，约赍绝大幕直取匈奴左方兵。
    personIds:
      - huo-qubing
  - order: 5
    placeId: mobei
    placeName: 漠北
    modernName: 今蒙古高原
    year: -119
    yearAccuracy: exact
    label: 绝幕会战与封狼居胥
    note: 卫青绝幕与单于交战，追至窴颜山赵信城烧粟而还；李广东道失道后期自刭；霍去病破左贤王，封狼居胥山、禅于姑衍而还。
    personIds:
      - wei-qing
      - huo-qubing
      - li-guang
    eventId: mobei-zhizhan
sources:
  - work: 史记
    part: 卷五十七《绛侯周勃世家》、卷九十二《淮阴侯列传》、卷一百零九《李将军列传》、卷一百一十《匈奴列传》、卷一百一十一《卫将军骠骑列传》
    kind: classic
  - work: 汉书
    part: 卷六十一《张骞李广利传》、卷六十九《赵充国辛庆忌传》、卷七十《傅常郑甘陈段传》、卷七十九《冯奉世传》
    kind: classic
---

西汉一朝的将领群像，横跨开国平叛与边疆经略两重主题。汉初有韩信登坛拜将、井陉与垓下决胜，周勃从沛定天下、危局安刘，其子周亚夫则在细柳整军、三月平定吴楚七国之乱，奠定了西汉中枢的军威。

至武帝一朝，战事重心转向漠北与西域。元狩四年，武帝原拟让霍去病出定襄迎击单于，听说单于在东，才改派他出代郡；实际与单于相遇的是卫青一路，李广则奉命与右将军合军走东道，途中失道而错失战机。此后李广利两伐大宛，将汉军威势推向葱岭之外；宣、元两朝边患再起，赵充国以七十高龄屯田湟中瓦解先零羌，冯奉世平莎车、击陇西羌，陈汤则矫制发兵万里诛灭郅支单于。将十位将领置于同一时间轴，可见西汉用兵从关内定鼎、绝幕反击到屯田戍边与西域奇袭的演变。
