---
id: yixing-zhoushi
status: published
name: 义兴周氏
aliases:
  - 阳羡周氏
  - 义兴阳羡周氏
category: era
listType: curated
listBasis: 依《三国志》《晋书》《陈书》收录义兴阳羡周氏六人：吴鄱阳太守周鲂、其子西晋名臣周处、处子周玘与周札、玘子周勰祖孙四代，以及南朝陈出自阳羡周荟养子支的开国名将周文育。庐江周瑜、汝南周访非义兴周氏，均不收入。
summary: 义兴周氏自孙吴周鲂断发诱曹休大捷石亭起家，经周处除三害而殉节六陌、周玘三定江南而别置义兴郡，到周札、周勰在王敦之乱中兴亡起伏；至南朝陈，义兴周荟养子周文育复以武功佐陈霸先平定江南，展现江南军功望族三百年的忠烈与沉浮。
tags:
  - 世家大族
  - 江东
memberGroups:
  - id: sandai-zhonglie
    name: 吴晋之际：周鲂至周勰四代
    basis: 《三国志·周鲂传》称吴郡阳羡人；《晋书·周处传》称义兴阳羡人、父鲂吴鄱阳太守，处三子玘、靖、札，玘子勰。东晋因周玘三定江南之功，分阳羡等地置义兴郡。
    sources:
      - work: 三国志
        part: 卷六十·吴书·周鲂传
        kind: classic
      - work: 晋书
        part: 卷五十八·周处传附周玘、周勰、周札
        kind: classic
  - id: nanchao-yangzi
    name: 南朝陈：阳羡周氏养子支周文育
    basis: 《陈书·周文育传》称义兴阳羡人，本居新安寿昌姓项氏，年十一为义兴人周荟收养为子，还都由太子詹事周舍立名文育、命兄子弘让教之。
    sources:
      - work: 陈书
        part: 卷八·周文育传
        kind: classic
members:
  - id: zhou-fang-ziyu
    order: 1
    groupId: sandai-zhonglie
    role: 孙吴鄱阳太守，周处之父，石亭之战賫七笺断发诱败曹休
  - id: zhou-chu
    order: 2
    featured: true
    groupId: sandai-zhonglie
    role: 周鲂之子，少除三害、入吴访二陆改过，西征齐万年在六陌力战殉国
  - id: zhou-qi
    order: 3
    featured: true
    groupId: sandai-zhonglie
    role: 周处长子，三定江南平石冰、陈敏、钱璯，因功别置义兴郡，后疑愤卒
  - id: zhou-zha
    order: 4
    groupId: sandai-zhonglie
    role: 周处幼子，东晋一门五侯，石头开门纳王敦后终见忌被害
  - id: zhou-xie
    order: 5
    groupId: sandai-zhonglie
    role: 周玘之子，因父遗恨结徐馥谋讨王导、刁协未果，终临淮太守
  - id: zhou-wenyu
    order: 6
    featured: true
    groupId: nanchao-yangzi
    role: 本姓项，为义兴周荟养子，陈初名将，以功佐陈霸先平江南
relatedPeople:
  - id: lu-xun
    role: 同僚：石亭之战督诸军响应周鲂断发诱敌之策大破曹休
  - id: lu-yun
    role: 师友：勉励周处「朝闻夕改」的吴郡名士
  - id: sima-rui
    role: 君臣：既以周玘三定江南别置义兴郡，又忌周氏宗强而终扶抚周勰
  - id: wang-dao
    role: 政争与平反：周勰曾欲举兵讨导，王敦平后导力主追赠周札卫尉
relations:
  - source: lu-xun
    target: zhou-fang-ziyu
    type: peer
  - source: sima-rui
    target: wang-dao
    type: ruler-subject
  - source: lu-yun
    target: zhou-chu
    type: mentor
  - source: zhou-chu
    target: zhou-qi
    type: kin
  - source: sima-rui
    target: zhou-qi
    type: ruler-subject
  - source: zhou-chu
    target: zhou-zha
    type: kin
  - source: zhou-qi
    target: zhou-zha
    type: kin
  - source: zhou-qi
    target: zhou-xie
    type: kin
  - source: zhou-chu
    target: zhou-xie
    type: kin
  - source: zhou-xie
    target: zhou-zha
    type: kin
  - source: sima-rui
    target: zhou-zha
    type: ruler-subject
  - source: wang-dao
    target: zhou-zha
    type: peer
  - source: wang-dao
    target: zhou-xie
    type: rival
  - source: sima-rui
    target: zhou-xie
    type: ruler-subject
  - source: zhou-chu
    target: zhou-fang-ziyu
    type: kin
  - source: zhou-fang-ziyu
    target: zhou-qi
    type: kin
  - source: zhou-fang-ziyu
    target: zhou-zha
    type: kin
  - source: zhou-fang-ziyu
    target: zhou-xie
    type: kin
events:
  - shiting-zhizhan
  - qi-wannian-chengdi
  - wangdun-zhiluan
dynasties:
  - three-kingdoms
  - western-jin
  - eastern-jin
  - northern-southern
views:
  - overview
  - members
  - timeline
  - relations
  - events
defaultView: overview
path:
  - label: 石亭之战：周鲂断发诱敌与陆逊破魏
    event: shiting-zhizhan
    view: events
  - label: 齐万年称帝：周处六陌力战殉节
    event: qi-wannian-chengdi
    view: events
  - label: 周玘、周札、周勰：义兴周氏与东晋政局的爱恨纠葛
    person: zhou-qi
    view: relations
  - label: 周文育：养子支续起的南朝陈军功
    person: zhou-wenyu
    view: members
sources:
  - work: 三国志
    part: 卷六十·吴书·周鲂传
    kind: classic
  - work: 晋书
    part: 卷五十八·周处传附周玘、周勰、周札
    kind: classic
  - work: 陈书
    part: 卷八·周文育传
    kind: classic
---

义兴周氏本居吴郡阳羡，至西晋永嘉、建兴间因周玘勋诚并茂，朝廷乃别立义兴郡以彰其功。孙吴黄武七年（228），周鲂在鄱阳太守任密承孙权指授，作七笺并下发谢罪以诱魏大司马曹休深入，配合陆逊等于石亭大破魏军；其子周处少任侠为乡里所患，改过入吴寻陆云受教后励志成才，元康间以御史中丞西征氐帅齐万年，受梁王肜陷害而独战六陌殉节，谥曰「孝」。

周处诸子在晋室南渡前夕屡挽狂澜：长子周玘连平石冰、陈敏、钱璯三乱，「三定江南」，使司马睿得以立足江左，然因宗族强盛而受侨姓与皇室疑忌，临终怨愤留遗命于子周勰；建兴三年（315）周勰遂阴结徐馥谋讨王导、刁协而未发。幼子周札虽在徐馥之乱中告官保宗，永昌元年（322）王敦攻石头时却开门迎敦，及至一门五侯并显后终为王敦、沈充所忌而阖门遭戮。

至南朝梁末陈初，项氏孤儿周文育因义兴人周荟收养、周舍立名而入阳羡周籍，从陈霸先讨侯景、破王僧辩、平岭南，在永定三年（559）遭熊昙朗害死于盟席，获赠司空配享庙庭，为义兴周氏在江东军功史留下一脉异姓承宗的余响。
