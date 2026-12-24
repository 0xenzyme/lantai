---
id: gudai-tianwen-shuxue
status: published
name: 古代天文历算家
category: thought
listType: curated
listBasis: 选取东汉至晚清十一位天文历算家，沿制器观象、推步改历与算学演进（含译介西算）三条线，追看后人怎样检验和补充前人的算法。
summary: 从张衡浑天仪、刘徽割圆术与祖冲之密率，到李冶天元术、郭守敬制器修历，再到明清朱载堉、徐光启、梅文鼎与李善兰对传统历算与西算的会通，读中国古代天文数学的演进。
tags:
  - 科学家
  - 天文历算
featuredOrder: 62
memberGroups:
  - id: guanxiang
    name: 制器观象与修历
    basis: 东汉张衡任太史令，作浑天仪与《灵宪》；唐代一行奉诏考察前代历法，撰《开元大衍历经》；北宋沈括在司天监置浑仪、景表和浮漏，招卫朴造新历；元代郭守敬与王恂分掌修历，另制简仪、高表校验观测结果。
    sources:
      - work: 后汉书
        part: 卷五十九《张衡列传》
        kind: classic
      - work: 旧唐书
        part: 卷一百九十一《方伎传·一行》
        kind: classic
      - work: 宋史
        part: 卷三百三十一《沈括传》
        kind: classic
      - work: 元史
        part: 卷五十二《历志》、卷一百六十四《郭守敬传》
        kind: classic
  - id: suanxue
    name: 算学
    basis: 曹魏刘徽注《九章算术》，创割圆术并阐发率与度量之理；南朝祖冲之改订置闰之法，并以圆周三百五十五、直径一百一十三为密率；金元之际李冶精研天元术，撰《测圆海镜》《益古演段》；明代朱载堉以开方密算求得十二平均律。
    sources:
      - work: 隋书
        part: 卷十六《律历志》、卷三十四《经籍志三》
        kind: classic
      - work: 元史
        part: 卷一百六十《李冶传》
        kind: classic
      - work: 明史
        part: 卷一百一十九《诸王四·郑王》
        kind: classic
  - id: yijie-huitong
    name: 译介西算与会通
    basis: 明代徐光启因日食预报失准请修历法，又与利玛窦合译《几何原本》前六卷；清初梅文鼎研读《授时历》算法，撰《元史历经补注》；晚清李善兰与伟烈亚力续译《几何原本》后九卷，笔受时校补讹脱。
    sources:
      - work: 明史
        part: 卷二百五十一《徐光启传》
        kind: classic
      - work: 清史稿
        part: 卷五百零六《畴人一》、卷五百零七《畴人二》
        kind: classic
members:
  - id: zhang-heng
    order: 1
    groupId: guanxiang
    featured: true
    role: 任太史令，作浑天仪与《灵宪》，以水转仪象演示天球运行
  - id: yi-xing
    order: 2
    groupId: guanxiang
    role: 奉诏考察前代历法，撰《开元大衍历经》
  - id: shen-kuo
    order: 3
    groupId: guanxiang
    role: 在司天监置浑仪、景表和浮漏，招卫朴造新历
  - id: guo-shoujing
    order: 4
    groupId: guanxiang
    featured: true
    role: 与王恂分掌修历，另制简仪、高表校验观测结果
  - id: liu-hui
    order: 5
    groupId: suanxue
    role: 曹魏时注《九章算术》，创割圆术并阐发率与度量之理
  - id: zu-chongzhi
    order: 6
    groupId: suanxue
    featured: true
    role: 改订置闰之法，又以圆周三百五十五、直径一百一十三为密率
  - id: li-ye-yuan
    order: 7
    groupId: suanxue
    role: 精研天元术，撰《测圆海镜》《益古演段》系统建立方程解法
  - id: zhu-zaiyu
    order: 8
    groupId: suanxue
    role: 精通律历算学，以开方密算求得十二平均律并撰历算诸书
  - id: xu-guangqi
    order: 9
    groupId: yijie-huitong
    role: 因日食预报失准请修历法，又与利玛窦合译《几何原本》前六卷
  - id: mei-wending
    order: 10
    groupId: yijie-huitong
    role: 研读《授时历》算法，撰《元史历经补注》
  - id: li-shanlan
    order: 11
    groupId: yijie-huitong
    role: 与伟烈亚力续译《几何原本》后九卷，笔受时校补讹脱
relations:
  - source: guo-shoujing
    target: li-ye-yuan
    type: peer
  - source: xu-guangqi
    target: zhu-zaiyu
    type: peer
  - source: li-shanlan
    target: mei-wending
    type: peer
events:
  - daming-li
  - dayan-li
  - shoushi-li
dynasties:
  - eastern-han
  - three-kingdoms
  - northern-southern
  - tang
  - song
  - yuan
  - ming
  - qing
views:
  - overview
  - members
  - timeline
  - events
  - works
defaultView: overview
path:
  - label: 张衡：太史令怎样观象
    person: zhang-heng
    view: members
  - label: 祖冲之：改闰与密率
    person: zu-chongzhi
    view: members
  - label: 《授时历》：郭守敬与王恂修历
    event: shoushi-li
    view: events
  - label: 《几何原本》：前六卷与后九卷
    person: li-shanlan
    view: members
sources:
  - work: 后汉书
    part: 卷五十九《张衡列传》
    kind: classic
  - work: 宋书
    part: 卷十三《律历志下》祖冲之改历表
    kind: classic
  - work: 隋书
    part: 卷十六《律历志》刘徽、祖冲之密率，卷三十四《经籍志三》
    kind: classic
  - work: 旧唐书
    part: 卷一百九十一《方伎传》一行
    kind: classic
  - work: 宋史
    part: 卷三百三十一《沈括传》
    kind: classic
  - work: 元史
    part: 卷五十二《历志》、卷一百六十《李冶传》、卷一百六十四《郭守敬传》
    kind: classic
  - work: 明史
    part: 卷一百一十九《诸王四·郑王（朱载堉）》、卷二百五十一《徐光启传》
    kind: classic
  - work: 清史稿
    part: 卷五百零六《畴人一》梅文鼎、杜知耕；卷五百零七《畴人二》李善兰
    kind: classic
---

天文历算离不开两件事：一是把圆、方程与比率算准，二是让算出的位置和天上的日月星辰对得上。东汉张衡任太史令，作浑天仪观象；曹魏刘徽注《九章算术》创割圆术；南朝祖冲之则在《大明历》中改订置闰比例为三百九十一年一百四十四闰，并在算圆时留下约率径七、周二十二与密率径一百一十三、周三百五十五。

唐宋元三代，观象仪器与算学工具并进。唐代一行奉命重修旧历，制黄道游仪核对天象；北宋沈括掌司天监，添置浑仪、景表与浮漏并请卫朴造历；金元之际李冶撰《测圆海镜》，将天元术推进到系统立方程的高度；元代郭守敬查出旧浑仪移地偏差，另造简仪与高表，与王恂等人合修《授时历》。

明清时期，传统律历与西来算学交会。明代朱载堉以精密算术推求十二平均律与历法；崇祯间一次日食预报失准，徐光启请修历法，又与利玛窦合译《几何原本》前六卷。清初梅文鼎重读《元史》里的《授时历》历经，为其作两卷补注；至晚清，李善兰在上海与伟烈亚力接译《几何原本》后九卷，边笔录边校补原本讹脱，接续了跨越两百余年的译算工作。
