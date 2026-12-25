---
id: longxi-lishi
status: published
name: 陇西李氏
aliases:
  - 陇西成纪李氏
category: era
listType: curated
listBasis: 依《史记》《汉书》《晋书》《魏书》及两《唐书》，收录西汉至唐代陇西李氏十人：前溯西汉成纪名将李广、李陵祖孙（《晋书》记西凉李暠自承李广十六世孙），中承西凉李暠父子与北魏敦煌公李宝一门，后接自称李暠七世孙的唐高祖李渊及唐代姑臧大房宰相李揆、李逢吉。
summary: 陇西成纪李氏自西汉飞将军李广、李陵起扬名西北，十六国时李暠在河西建立西凉，孙李宝、曾孙李冲归北魏并主持三长制编户；至隋唐之际，自承西凉后裔的李渊开唐建国，姑臧大房的李揆、李逢吉亦入主政事堂。
tags:
  - 世家大族
  - 陇右
memberGroups:
  - id: chengji
    name: 西汉成纪的李广、李陵
    basis: 李广本传称陇西成纪人，传末附「广孙陵」。《晋书》凉武昭王李暠传称李暠是李广的十六世孙。
    sources:
      - work: 史记
        part: 卷一百零九·李将军列传
        kind: classic
      - work: 晋书
        part: 卷八十七·凉武昭王传
        kind: classic
  - id: xiliang
    name: 西凉的父子
    basis: 李暠迁居酒泉，派世子李歆迎击北凉；李歆是次子，兄长早卒，由他继位。
    sources:
      - work: 晋书
        part: 卷八十七·凉武昭王传、凉后主传
        kind: classic
  - id: beiwei
    name: 敦煌公李宝与子孙
    basis: 李宝是李暠之孙、李歆之侄。李冲是李宝的幼子，李延寔是李冲的长子。
    sources:
      - work: 魏书
        part: 卷三十九·李宝传；卷五十三·李冲传；卷八十三下·李延寔传
        kind: classic
  - id: tangshi
    name: 自承李暠七代孙的唐高祖
    basis: 唐高祖本纪称其先陇西狄道人，凉武昭王李暠七代孙，祖父李虎封陇西郡公、唐国公。
    sources:
      - work: 旧唐书
        part: 卷一·高祖本纪
        kind: classic
      - work: 新唐书
        part: 卷一·高祖本纪
        kind: classic
  - id: guzang
    name: 唐代姑臧房
    basis: 《新唐书·宰相世系表》把李揆、李逢吉同列于陇西李氏姑臧大房。
    sources:
      - work: 新唐书
        part: 卷七十二上·宰相世系表·陇西李氏
        kind: classic
members:
  - id: li-guang
    order: 1
    groupId: chengji
    featured: true
    role: 陇西成纪人，西汉名将，历任边郡太守与前将军，匈奴畏称「飞将军」
  - id: li-ling
    order: 2
    groupId: chengji
    role: 李广之孙，率步卒五千深入浚稽山力战匈奴，矢尽降敌而终老塞外
  - id: li-gao
    order: 3
    groupId: xiliang
    role: 迁治酒泉，劝民耕种，遣世子李歆迎击背盟来攻的北凉军
  - id: li-xin-xiliang
    order: 4
    groupId: xiliang
    role: 继父为凉公；不听母亲劝阻，出兵张掖，败死蓼泉
  - id: li-bao-dunhuang
    order: 5
    groupId: beiwei
    role: 西凉李暠之孙、李歆之侄，归北魏后受封敦煌公
  - id: li-chong
    order: 6
    groupId: beiwei
    featured: true
    role: 李宝幼子，提出设三长编查民户，得到文明太后支持
  - id: li-yanshi
    order: 7
    groupId: beiwei
    role: 李冲长子，以孝庄帝之舅受封郡王，上表辞让，改封郡公
  - id: li-yuan
    order: 8
    groupId: tangshi
    featured: true
    role: 陇西成纪人，唐国公李虎之孙，唐室自承李暠七世孙，太原起兵建唐
  - id: li-kui
    order: 9
    groupId: guzang
    role: 主持选士时把书陈列在考场上，让应试者尽其所言
  - id: li-feng-ji
    order: 10
    groupId: guzang
    role: 进士出身，先后以副使身份出使吐蕃、南诏
relatedPeople:
  - id: chai-shao
    role: 姻亲：唐高祖之婿，平阳公主之夫
relations:
  - source: li-gao
    target: li-xin-xiliang
    type: kin
  - source: li-chong
    target: li-yanshi
    type: kin
  - source: li-xin-xiliang
    target: li-bao-dunhuang
    type: kin
  - source: li-gao
    target: li-bao-dunhuang
    type: kin
  - source: li-bao-dunhuang
    target: li-chong
    type: kin
  - source: li-guang
    target: li-ling
    type: kin
  - source: chai-shao
    target: li-yuan
    type: kin
  - source: li-bao-dunhuang
    target: li-yanshi
    type: kin
  - source: li-yuan
    target: chai-shao
    type: ruler-subject
  - source: li-feng-ji
    target: li-kui
    type: kin
events:
  - sanchang-juntian
dynasties:
  - western-han
  - shiliuguo
  - northern-southern
  - tang
views:
  - overview
  - members
  - timeline
  - relations
  - events
defaultView: overview
path:
  - label: 北魏均田令与三长制：李冲如何议置三长
    event: sanchang-juntian
    view: events
  - label: 飞将军与降将：李广祖孙
    person: li-ling
    view: relations
  - label: 自承西凉之后：唐高祖李渊
    person: li-yuan
    view: members
sources:
  - work: 史记
    part: 卷一百零九·李将军列传
    kind: classic
  - work: 汉书
    part: 卷五十四·李广苏建传
    kind: classic
  - work: 晋书
    part: 卷八十七·凉武昭王传、凉后主传
    kind: classic
  - work: 魏书
    part: 卷三十九·李宝传；卷五十三·李冲传；卷八十三下·李延寔传
    kind: classic
  - work: 旧唐书
    part: 卷一·高祖本纪；卷一百六十七·李逢吉传
    kind: classic
  - work: 旧唐书
    part: 卷五十八·柴绍传
    kind: classic
  - work: 新唐书
    part: 卷一·高祖本纪；卷七十二上·宰相世系表·陇西李氏；卷一百五十·李揆传
    kind: classic
---

西汉时期，陇西成纪人李广世世受射、历守边郡，与孙子李陵皆以抗击匈奴留名史册。十六国末，自承李广十六世孙的李暠在河西建立西凉、迁治酒泉；其子李歆继位后不听母亲尹氏劝阻，出兵张掖败死蓼泉。

西凉覆灭后，李歆之侄李宝自伊吾南返敦煌并归附北魏，受封敦煌公。李宝幼子李冲在北魏孝文帝与文明太后朝主持推行三长制，重新编查户口，其子李延寔亦以外戚尊显。隋唐之际，袭封唐国公、自承凉武昭王李暠七世孙的李渊自太原起兵建立唐朝；唐代陇西李氏姑臧大房亦盛极一时，既有在考场陈书选士的李揆，也有历使吐蕃与南诏的宰相李逢吉。
