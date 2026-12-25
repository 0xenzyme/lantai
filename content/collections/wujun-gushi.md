---
id: wujun-gushi
status: published
name: 吴郡顾氏
aliases:
  - 吴县顾氏
  - 江东顾氏
category: era
listType: curated
listBasis: 依《三国志》《晋书》《陈书》收录吴郡吴人顾氏七人：孙吴丞相顾雍与其子顾邵、孙顾谭祖孙三代，西晋末入洛并佐东晋开国的顾荣与其族弟顾众、族子顾和，以及南朝陈博通经史字学、撰《玉篇》的顾野王。晋陵无锡顾恺之本传不与吴郡顾氏连宗，不收入。
summary: 吴郡顾氏为「吴中四姓」之首，自孙吴顾雍相权十九年、子邵孙谭相承，至顾荣联结南士辅佐司马睿建东晋，顾众、顾和历位台辅，再到南朝陈顾野王撰《玉篇》三十卷，贯穿孙吴至南朝。
tags:
  - 世家大族
  - 江东
memberGroups:
  - id: sanguo-wu
    name: 孙吴：顾雍祖孙三代
    basis: 《三国志·顾雍传》称吴郡吴人；长子顾邵起家豫章太守早卒；邵子顾谭代祖父雍为太常平尚书事，母系为吴郡陆氏（陆逊外甥）。
    sources:
      - work: 三国志
        part: 卷五十二·吴书·顾雍传附顾邵、顾谭
        kind: classic
  - id: dongjin-zu
    name: 两晋：顾荣与族弟顾众、族子顾和
    basis: 《晋书·顾荣传》称吴国吴人，祖顾雍，父顾穆；《顾众传》称顾荣族弟、吴郡吴人，祖顾悌、父顾秘；《顾和传》称顾和为侍中顾众族子，荣亦推为族子。
    sources:
      - work: 晋书
        part: 卷六十八·顾荣传；卷七十六·顾众传；卷八十三·顾和传
        kind: classic
  - id: nanbei-xueshu
    name: 南朝：撰《玉篇》的顾野王
    basis: 《陈书·顾野王传》称吴郡吴人，祖子乔、父烜皆仕梁；野王历梁、陈撰《玉篇》三十卷及《舆地志》。
    sources:
      - work: 陈书
        part: 卷三十·顾野王传
        kind: classic
members:
  - id: gu-yong
    order: 1
    featured: true
    groupId: sanguo-wu
    role: 孙吴丞相，代孙邵为相十九年，辅政简默持重
  - id: gu-shao
    order: 2
    groupId: sanguo-wu
    role: 顾雍长子，豫章太守，以拔擢寒微、知人善任闻名
  - id: gu-tan
    order: 3
    groupId: sanguo-wu
    role: 顾邵长子，拜太常代祖父平尚书事，因疏争嫡庶之分徙交州
  - id: gu-rong
    order: 4
    featured: true
    groupId: dongjin-zu
    role: 顾雍之孙，入洛号「三俊」，联周玘平陈敏、佐司马睿定江东
  - id: gu-zhong
    order: 5
    groupId: dongjin-zu
    role: 顾荣族弟，苏峻之乱于吴中起义兵督护五郡军事，官至尚书仆射
  - id: gu-he
    order: 6
    groupId: dongjin-zu
    role: 顾众族子，东晋尚书令，以严明持法、熟谙礼制见重于朝
  - id: gu-yewang
    order: 7
    featured: true
    groupId: nanbei-xueshu
    role: 吴郡吴人，梁陈间经史小学大家，撰《玉篇》三十卷
relatedPeople:
  - id: lu-xun
    role: 姻亲：吴郡陆氏成员，顾谭之舅，二宫之争中与顾谭先后疏争嫡庶
  - id: sima-rui
    role: 君臣：东晋元帝初镇江东，倚顾荣为军司马招揽南土名士
  - id: wang-dao
    role: 同朝：辟顾和为扬州从事，与顾和共辅东晋前期朝政
  - id: zhang-han-jiying
    role: 交游：吴郡张氏成员，齐王冏执权时劝顾荣早自防虑
relations:
  - source: gu-shao
    target: gu-yong
    type: kin
  - source: gu-shao
    target: gu-tan
    type: kin
  - source: gu-tan
    target: gu-yong
    type: kin
  - source: gu-tan
    target: lu-xun
    type: kin
  - source: sima-rui
    target: wang-dao
    type: ruler-subject
  - source: gu-he
    target: wang-dao
    type: peer
  - source: gu-rong
    target: gu-zhong
    type: kin
  - source: gu-he
    target: gu-rong
    type: kin
  - source: gu-he
    target: gu-zhong
    type: kin
  - source: sima-rui
    target: gu-rong
    type: ruler-subject
  - source: gu-rong
    target: zhang-han-jiying
    type: peer
  - source: gu-rong
    target: gu-yong
    type: kin
  - source: gu-yong
    target: gu-zhong
    type: kin
  - source: gu-he
    target: gu-yong
    type: kin
events:
  - sunquan-chengdi
  - simarui-dengji
  - sujun-zhiluan
  - houjing-zhi-luan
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
  - label: 孙权称帝与顾雍执相十九年
    event: sunquan-chengdi
    view: events
  - label: 顾雍、顾邵、顾谭：孙吴三代公卿与陆氏姻亲
    person: gu-tan
    view: relations
  - label: 司马睿即位与顾荣安辑南士
    event: simarui-dengji
    view: events
  - label: 顾荣、顾众、顾和：东晋中兴鼎足
    person: gu-rong
    view: members
  - label: 顾野王：侯景之乱与《玉篇》之业
    event: houjing-zhi-luan
    view: events
sources:
  - work: 三国志
    part: 卷五十二·吴书·顾雍传附顾邵、顾谭
    kind: classic
  - work: 晋书
    part: 卷六十八·顾荣传；卷七十六·顾众传；卷八十三·顾和传
    kind: classic
  - work: 陈书
    part: 卷三十·顾野王传
    kind: classic
---

吴郡顾氏与陆、朱、张并称「吴中四姓」。顾雍少从蔡邕学琴书，黄武四年（225）代孙邵为吴丞相，在相十九年寡言持重，遇吕壹案仍平心断狱；长子顾邵娶孙策女、二十七岁守豫章，以识拔丁谞、张秉、吴粲、殷礼着称而早卒；邵子顾谭出母家吴郡陆氏之门，弱冠与诸葛恪等称太子四友，继祖父之后拜太常平尚书事，终以二宫之争直陈嫡庶之分、坐芍陂案徙交州卒。

入晋以后，顾雍次子顾裕（一名穆）之子顾荣与陆机、陆云并称「三俊」。八王之乱之际沉机避祸，南归后佯应陈敏而密联周玘、甘卓反正灭敏；永嘉元年（307）司马睿初镇建业，顾荣为安东军司马，荐引贺循等南土旧望，使江东士民归心。其族弟顾众在苏峻之乱中督护五郡军事平贼，永和初为尚书仆射；族子顾和受王导知遇，累迁尚书令，在朝正色纠弹贪污、考正冕旒礼制，令顾氏清望延续至东晋中叶。

至南朝梁、陈之际，同郡顾野王精研经史、天文地理与虫篆奇字，侯景之乱中与刘归义合军拒贼于东阳，入陈后奉命撰《玉篇》三十卷及《舆地志》、国史纪传，门下复出越州余姚虞世基、虞世南兄弟，把江东世家的政治声望延展为六朝小学与文史之宗。
