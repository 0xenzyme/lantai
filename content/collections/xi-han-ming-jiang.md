---
id: xi-han-ming-jiang
status: published
name: 西汉名将
category: military
listType: curated
listBasis: 以元狩四年（前119年）漠北之战为共读切口，选取西汉对匈奴战事中的三位代表将领；汉武帝刘彻作为战略决策者与统帅任命者列为关联人物。
summary: 漠北之战中，卫青、霍去病各领一路，李广则以卫青部下前将军的身份出征。从同一次调兵，看三位将领各自领受了什么任务。
featuredOrder: 5
members:
  - id: wei-qing
    order: 1
    featured: true
    role: 率军出定襄，在漠北与单于交战
  - id: huo-qubing
    order: 2
    featured: true
    role: 率另一路骑兵出代郡，深入漠北
  - id: li-guang
    order: 3
    featured: true
    role: 以前将军随卫青出征，奉命改走东道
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
    part: 卷一百零九《李将军列传》、卷一百一十《匈奴列传》、卷一百一十一《卫将军骠骑列传》
    kind: classic
---

武帝原拟让霍去病出定襄迎击单于，听说单于在东，才改派他出代郡。实际与单于相遇的是卫青一路。再从李广的传记回看这一仗：他请求随卫青迎敌，却奉命与右将军合军走东道，途中失道，错过了交战。
