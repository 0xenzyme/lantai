---
id: huiji-yushi
status: published
name: 会稽虞氏
aliases:
  - 余姚虞氏
  - 越州虞氏
category: era
listType: curated
listBasis: 依《三国志》《晋书》《陈书》《隋书》及两《唐书》收录会稽余姚虞氏六人：孙吴经学家虞翻，东晋虞翻之孙虞潭与同族经学天算家虞喜、史学家虞预兄弟，以及陈、隋、唐之际的余姚虞世基、虞世南兄弟。京兆栎阳虞庆则非会稽余姚宗系，不收入。
summary: 会稽虞氏以余姚为望，东吴虞翻五世传《孟氏易》，罪放交州仍讲学注经不辍；东晋虞潭以忠勇平王敦、苏峻之乱，同族虞喜著《安天论》《志林》、虞预撰《晋书》《会稽典录》；隋唐之际虞世基、虞世南兄弟自余姚出仕，由学承顾野王至贞观朝献替书艺，绵延四百余年。
tags:
  - 世家大族
  - 江东
memberGroups:
  - id: sunwu-kaizong
    name: 孙吴：五世传《易》的虞翻
    basis: 《三国志·虞翻传》称会稽余姚人，自高祖虞光五世传《孟氏易》，注《周易》《老子》《论语》《国语》，徙交州仍讲学不倦。
    sources:
      - work: 三国志
        part: 卷五十七·吴书·虞翻传
        kind: classic
  - id: dongjin-xueshi
    name: 东晋：虞潭与虞喜、虞预兄弟
    basis: 《晋书·虞潭传》称会稽余姚人，吴骑都尉虞翻之孙，父忠死吴亡之难；《虞喜传》称会稽余姚人、光禄虞潭之族；《虞预传》称征士虞喜之弟。
    sources:
      - work: 晋书
        part: 卷七十六·虞潭传；卷八十二·虞预传；卷九十一·虞喜传
        kind: classic
  - id: suitang-wenzhang
    name: 隋唐：虞世基、虞世南兄弟
    basis: 《旧唐书·虞世南传》称越州余姚人（即会稽余姚），父虞荔、叔父虞寄仕陈；虞世基与弟世南同受学于吴郡顾野王十余年，俱以辞章重于隋唐。
    sources:
      - work: 隋书
        part: 卷六十七·虞世基传
        kind: classic
      - work: 旧唐书
        part: 卷七十二·虞世南传
        kind: classic
members:
  - id: yu-fan
    order: 1
    featured: true
    groupId: sunwu-kaizong
    role: 孙吴经学家，精《孟氏易》，随吕蒙取南郡，直谏徙交州注经授徒
  - id: yu-tan
    order: 2
    featured: true
    groupId: dongjin-xueshi
    role: 虞翻之孙，东晋卫将军、开府仪同三司，起兵讨陈敏、沈充、苏峻
  - id: yu-xi
    order: 3
    groupId: dongjin-xueshi
    role: 虞潭同族，屡辞征召，著《安天论》《志林》并论岁差与祧庙礼
  - id: yu-yu
    order: 4
    groupId: dongjin-xueshi
    role: 虞喜之弟，东晋著作郎、散骑常侍，撰《晋书》《会稽典录》《诸虞传》
  - id: yu-shi-ji
    order: 5
    groupId: suitang-wenzhang
    role: 余姚人、虞荔长子，隋内史侍郎专典机密，遇害于江都之变
  - id: yu-shi-nan
    order: 6
    featured: true
    groupId: suitang-wenzhang
    role: 虞世基亲弟，出继叔父虞寄，唐贞观名臣与楷书大家
relatedPeople:
  - id: lv-meng
    role: 同僚：托以医术请虞翻自随取南郡，采纳翻策急入城持管籥
  - id: sima-rui
    role: 君臣：东晋元帝重用虞潭并辟虞预为丞相行参军、佐著作郎
  - id: sima-yu
    role: 君臣：简文帝为抚军执政时，朝廷遣使至会稽就虞喜谘访祧庙礼
relations:
  - source: lv-meng
    target: yu-fan
    type: peer
  - source: sima-rui
    target: sima-yu
    type: kin
  - source: yu-tan
    target: yu-xi
    type: kin
  - source: yu-xi
    target: yu-yu
    type: kin
  - source: yu-tan
    target: yu-yu
    type: kin
  - source: sima-rui
    target: yu-tan
    type: ruler-subject
  - source: sima-yu
    target: yu-xi
    type: ruler-subject
  - source: sima-rui
    target: yu-yu
    type: ruler-subject
  - source: yu-shi-ji
    target: yu-shi-nan
    type: kin
  - source: yu-fan
    target: yu-tan
    type: kin
events:
  - lvmeng-xi-jingzhou
  - wangdun-zhiluan
  - sujun-zhiluan
  - jiangdu-zhibian
  - zhenguan-zhizhi
dynasties:
  - three-kingdoms
  - eastern-jin
  - sui
  - tang
views:
  - overview
  - members
  - timeline
  - relations
  - events
  - works
defaultView: overview
path:
  - label: 吕蒙袭荆州与虞翻定策入城
    event: lvmeng-xi-jingzhou
    view: events
  - label: 虞翻五世易学与经史训注
    person: yu-fan
    view: works
  - label: 东晋宗族并兴：虞潭、虞喜与虞预
    person: yu-tan
    view: relations
  - label: 江都之变与贞观之治：虞世基、虞世南兄弟分途
    event: zhenguan-zhizhi
    view: events
sources:
  - work: 三国志
    part: 卷五十七·吴书·虞翻传
    kind: classic
  - work: 晋书
    part: 卷七十六·虞潭传；卷八十二·虞预传；卷九十一·虞喜传
    kind: classic
  - work: 隋书
    part: 卷六十七·虞世基传
    kind: classic
  - work: 旧唐书
    part: 卷七十二·虞世南传
    kind: classic
---

会稽虞氏世居余姚，东汉末至孙吴间以经学名世。虞翻自高祖虞光以来五世传《孟氏易》，先佐王朗，后归孙策为功曹，建安二十四年（219）随吕蒙取南郡时急劝入城持管籥以遏伏计；终因疏直犯颜被孙权徙居交州，仍在蛮荒讲学授徒数百人，并撰《周易》《老子》《论语》《国语》诸注，奠定家族学术根基。

西晋灭吴之际，虞翻五子虞忠坚守宜都死节；忠子虞潭在东晋一朝忠勇干事，王敦、苏峻之乱皆自余姚或吴兴起兵讨逆，累官卫将军、开府仪同三司。同族虞喜、虞预兄弟则并崇文史：虞喜屡辞博士与散骑常侍征召，潜心著《安天论》《志林》三十篇，永和初朝廷遇宗庙祧迁大礼犹遣使至会稽就喜谘访；弟虞预官至散骑常侍领著作，撰《晋书》四十余卷、《会稽典录》二十篇及《诸虞传》十二篇，专门考述乡邦先贤与本宗人物。

入于南北朝末至隋唐，余姚虞荔、虞寄之子虞世基、虞世南兄弟同受学于吴郡顾野王十余年，时人方之晋代二陆。兄弟陈亡入隋后走上截然不同的仕途：兄世基典机密而遇害于江都之变，弟世南素秉勤俭抗直，入唐辅佐太宗成就贞观之治，书艺与欧阳询并称，为会稽虞氏近四百年的衣冠文脉收束辉煌一章。
