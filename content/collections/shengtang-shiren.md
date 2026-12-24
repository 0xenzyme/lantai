---
id: shengtang-shiren
status: published
name: 盛唐诗人
category: literature
listType: curated
listBasis: 选开元、天宝前后十一位诗人，兼顾朝堂、京师、山居、军幕中的写作和乱后的遭际。十一人是并读的选目；交游另据传记所记的同游、品评与画像。
summary: 贺知章叹李白为“谪仙人”，张九龄以开元名相领一代诗风；杜甫曾与李白、高适在汴州登台怀古，王维把孟浩然的像画在郢州刺史亭，开元天宝间又有王翰、崔颢、王昌龄与岑参各自成篇。循着盛世交游，再读安史乱中诗人的去向。
tags:
  - 唐诗
  - 开元
  - 天宝
  - 诗人交游
featuredOrder: 26
memberGroups:
  - id: chaotang
    name: 朝堂与京师
    basis: 贺知章任秘书监，张九龄为开元名相；王翰开元间任驾部员外郎，崔颢历司勋员外郎。四人都有明确的朝官履历。
    sources:
      - work: 新唐书
        part: 卷一百二十六《张九龄传》、卷一百九十六《贺知章传》、卷二百零二《王翰传》、卷二百零三《崔颢传》
        kind: classic
      - work: 旧唐书
        part: 卷九十九《张九龄传》、卷一百九十中《文苑中·贺知章传》
        kind: classic
  - id: yinju-wangchuan
    name: 隐居与辋川
    basis: 孟浩然隐居鹿门山，以诗自适，亦曾游京师；王维在辋川与友人泛舟赋诗，过郢州时把孟浩然的像画在刺史亭里。
    sources:
      - work: 新唐书
        part: 卷二百零三《孟浩然传》、卷二百零二《王维传》
        kind: classic
  - id: bianzhou-tongyou
    name: 汴州同游与乱后去向
    basis: 杜甫与李白、高适同游汴州，诗中多记时事；李白天宝初待诏翰林，乱中入永王幕；高适曾为哥舒翰掌书记，安史乱中随守潼关。汴州同游的人，后来走上了不同的路。
    sources:
      - work: 新唐书
        part: 卷二百零一《杜甫传》、卷二百零二《李白传》
        kind: classic
      - work: 旧唐书
        part: 卷一百一十一《高适传》
        kind: classic
  - id: bianze-chusai
    name: 贬谪与出塞
    basis: 王昌龄开元、天宝间以诗知名，曾贬为龙标尉；岑参两度出塞，善写边地与秋景。《旧唐书·文苑传》把崔颢、王昌龄、高适、孟浩然并举，王昌龄即在其中。
    sources:
      - work: 旧唐书
        part: 卷一百九十下《文苑下》王昌龄
        kind: classic
      - work: 新唐书
        part: 卷六十《艺文志》岑参集
        kind: classic
members:
  - id: he-zhizhang
    order: 1
    groupId: chaotang
    role: 任秘书监，晚号“四明狂客”，称李白为“谪仙人”并度为道士还乡
  - id: zhang-jiuling
    order: 2
    groupId: chaotang
    role: 开元名相与诗人，张说称其为“后来词人称首”，有集二十卷
  - id: wang-han
    order: 3
    groupId: chaotang
    role: 开元间驾部员外郎，豪健恃才，曾撰出塞送行歌诗
  - id: cui-hao-754
    order: 4
    groupId: chaotang
    role: 汴州诗人，历司勋员外郎，与王昌龄、高适、孟浩然并见文苑传
  - id: meng-hao-ran
    order: 5
    groupId: yinju-wangchuan
    role: 隐居鹿门山，以诗自适，亦曾游京师
  - id: wang-wei
    order: 6
    groupId: yinju-wangchuan
    featured: true
    role: 在辋川与友人泛舟赋诗，曾在郢州画孟浩然像
  - id: li-bai
    order: 7
    groupId: bianzhou-tongyou
    featured: true
    role: 天宝初待诏翰林，乱中入永王幕
  - id: du-fu
    order: 8
    groupId: bianzhou-tongyou
    featured: true
    role: 与李白、高适同游汴州，诗中多记时事
  - id: gao-shi
    order: 9
    groupId: bianzhou-tongyou
    role: 曾为哥舒翰掌书记，安史乱中随守潼关
  - id: wang-changling
    order: 10
    groupId: bianze-chusai
    role: 开元、天宝间以诗知名，曾贬为龙标尉
  - id: cen-shen
    order: 11
    groupId: bianze-chusai
    role: 《新唐书》著录其诗文集十卷，两度出塞并善写边地与秋景
relations:
  - source: li-bai
    target: du-fu
    type: peer
  - source: li-bai
    target: gao-shi
    type: peer
  - source: gao-shi
    target: du-fu
    type: peer
  - source: wang-wei
    target: meng-hao-ran
    type: peer
  - source: meng-hao-ran
    target: wang-changling
    type: peer
  - source: li-bai
    target: meng-hao-ran
    type: peer
  - source: li-bai
    target: wang-wei
    type: peer
  - source: gao-shi
    target: wang-changling
    type: peer
  - source: du-fu
    target: meng-hao-ran
    type: peer
  - source: du-fu
    target: wang-wei
    type: peer
  - source: cui-hao-754
    target: gao-shi
    type: peer
  - source: cui-hao-754
    target: wang-changling
    type: peer
  - source: cen-shen
    target: du-fu
    type: peer
  - source: zhang-jiuling
    target: meng-hao-ran
    type: ruler-subject
  - source: he-zhizhang
    target: li-bai
    type: contact
events:
  - kaiyuan-shengshi
  - anshi-zhiluan
dynasties:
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
  - label: 孟浩然：从鹿门山到京师
    person: meng-hao-ran
    view: members
  - label: 杜甫：汴州吹台上的三位诗人
    person: du-fu
    view: relations
  - label: 安史之乱：李白与高适的去向
    event: anshi-zhiluan
    view: events
sources:
  - work: 新唐书
    part: 卷一百二十六《张九龄传》、卷一百九十六《贺知章传》、卷二百零一《杜甫传》、卷二百零二《王翰传》、卷二百零三《孟浩然传》及《崔颢传》附《王昌龄传》、卷六十《艺文志》
    kind: classic
  - work: 旧唐书
    part: 卷九十九《张九龄传》、卷一百一十一《高适传》、卷一百九十中《文苑中·贺知章传》、卷一百九十下《文苑下》
    kind: classic
  - work: 唐诗纪事
    part: 卷七十六《僧景云》
    kind: classic
---

《新唐书·杜甫传》记了汴州的一次相聚：杜甫随李白、高适登上吹台，酒酣怀古。王维记朋友的方式又不同。他过郢州时，把孟浩然的像画在刺史亭里，亭也因这幅画像得名。开元、天宝间的文坛并不止这一隅：秘书监贺知章晚年自号“四明狂客”，赏识李白为“谪仙人”；开元贤相张九龄获张说推为“后来词人称首”；《旧唐书·文苑传》把崔颢、王昌龄、高适、孟浩然并举，王翰以豪健恃才著称并参撰出塞送行歌诗，岑参则以两度出塞与偃师访僧诗留下盛唐边地与秋景的双重风貌。

汴州同游的人，后来走上了不同的路。安史乱起，李白应永王之辟入幕；高适早先就劝阻诸王分镇，等永王起兵，肃宗召他问计，又命他领兵平乱。高适的军队还没渡江，永王已败。李白则因入永王幕被判流放夜郎，后来遇赦。
