---
id: zhongwantang-shiren
status: published
name: 中晚唐诗人
category: literature
listType: curated
listBasis: 承接《初唐四杰》与《盛唐诗人》，选取安史之乱后至晚唐的十一位代表诗人，分韩孟奇险苦吟、元白与刘柳、小李杜与温李三组，呈现盛唐之后唐诗由雄浑转向深峭、通俗与秾丽的多重路径。
summary: 安史之乱后，唐诗并未止步：韩愈、孟郊、贾岛、李贺向奇险苦吟掘进；白居易、元稹、刘禹锡、柳宗元以讽喻通俗与贬谪风骨撑起元和气象；晚唐杜牧、李商隐、温庭筠则在落日余晖里把诗境推向俊爽、幽深与词体前夜。
tags:
  - 诗人
  - 诗词
featuredOrder: 94
memberGroups:
  - id: hanmeng-kuyin
    name: 韩孟奇险与苦吟
    basis: 韩愈与孟郊结为忘形交，开奇险尚怪之风；贾岛由韩愈教为文而入韩门，与孟郊并称「郊寒岛瘦」；李贺七岁赋《高轩过》令韩愈惊叹，以瑰丽冷艳独步中唐。
    sources:
      - work: 新唐书
        part: 卷176·韩愈传（附孟郊、贾岛）、卷203·李贺传
        kind: classic
      - work: 旧唐书
        part: 卷137·李贺传、卷160·韩愈传
        kind: classic
  - id: yuanbai-liuliu
    name: 元白与刘柳风流
    basis: 白居易与元稹深交唱和，并称「元白」，风靡一时的「元和体」传诵朝野；刘禹锡与柳宗元同历永贞革新贬谪，晚年刘禹锡与白居易并称「刘白」，在洛阳唱和极盛。
    sources:
      - work: 旧唐书
        part: 卷160·刘禹锡传、柳宗元传、卷166·元稹传、白居易传
        kind: classic
  - id: xiaolidu-wenli
    name: 小李杜与温李余响
    basis: 晚唐杜牧豪俊清朗，李商隐深情绵邈，世称「小李杜」；温庭筠与李商隐齐名号「温李」，又善作侧辞艳曲，直接开启晚唐五代《花间集》词风。
    sources:
      - work: 新唐书
        part: 卷91·温彦博传（附廷筠）、卷166·杜牧传、卷203·李商隐传
        kind: classic
members:
  - id: han-yu
    order: 1
    groupId: hanmeng-kuyin
    featured: true
    role: 以文为诗、奖掖孟郊贾岛李贺，中唐奇险诗派核心
  - id: meng-jiao
    order: 2
    groupId: hanmeng-kuyin
    role: 贞曜先生，与韩愈忘形交，思苦奇涩开苦吟先声
  - id: jia-dao
    order: 3
    groupId: hanmeng-kuyin
    role: 韩门弟子，骑驴苦吟锤字炼句，与孟郊并称郊寒岛瘦
  - id: li-he
    order: 4
    groupId: hanmeng-kuyin
    role: 长吉鬼才，背古锦囊呕心觅句，乐府辞尚奇诡冷艳
  - id: bai-ju-yi
    order: 5
    groupId: yuanbai-liuliu
    featured: true
    role: 香山居士，与元稹共创元和体、晚年与刘禹锡并称刘白
  - id: yuan-zhen
    order: 6
    groupId: yuanbai-liuliu
    role: 元和体双峰之一，与白居易贬谪万里唱和、江南纸贵
  - id: liu-yu-xi
    order: 7
    groupId: yuanbai-liuliu
    role: 诗豪，历经永贞贬谪仍豪迈不屈，晚年与白居易唱和
  - id: liu-zong-yuan
    order: 8
    groupId: yuanbai-liuliu
    role: 永贞贬谪永州柳州，山水小诗孤峭清冷自成高格
  - id: du-mu
    order: 9
    groupId: xiaolidu-wenli
    role: 樊川居士，咏史怀古与江南绝句俊爽清丽，合称小李杜
  - id: li-shang-yin
    order: 10
    groupId: xiaolidu-wenli
    featured: true
    role: 玉溪生，无题诗深情绵邈、意象幽微，晚唐诗艺高峰
  - id: wen-tingyun
    order: 11
    groupId: xiaolidu-wenli
    role: 与李商隐并称温李，又以秾丽艳曲开启花间词派
relations:
  - source: han-yu
    target: meng-jiao
    type: peer
  - source: han-yu
    target: jia-dao
    type: mentor
  - source: han-yu
    target: li-he
    type: mentor
  - source: han-yu
    target: liu-zong-yuan
    type: peer
  - source: han-yu
    target: liu-yu-xi
    type: peer
  - source: liu-zong-yuan
    target: liu-yu-xi
    type: peer
  - source: yuan-zhen
    target: bai-ju-yi
    type: peer
  - source: bai-ju-yi
    target: liu-yu-xi
    type: peer
  - source: bai-ju-yi
    target: li-shang-yin
    type: peer
  - source: li-shang-yin
    target: du-mu
    type: peer
  - source: wen-tingyun
    target: li-shang-yin
    type: peer
events:
  - yongzhen-gexin
  - ganlu-zhibian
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
  - label: 韩门诗坛：从韩愈到孟郊、贾岛与李贺
    person: han-yu
    view: relations
  - label: 元和体与永贞贬谪：元白、刘柳的并读
    person: bai-ju-yi
    view: relations
  - label: 晚唐余晖：杜牧、李商隐与温庭筠
    person: li-shang-yin
    view: works
sources:
  - work: 旧唐书
    part: 卷137·李贺传、卷160·韩愈、刘禹锡、柳宗元传、卷166·元稹、白居易传
    kind: classic
  - work: 新唐书
    part: 卷91·温彦博传（附廷筠）、卷166·杜牧传、卷176·韩愈传（附孟郊、贾岛）、卷203·李贺、李商隐传
    kind: classic
---

盛唐李白、杜甫、王维把近体与古风推到极高境界之后，中晚唐诗人面临一个几乎不可能的命题：如何在群峰林立之后走出自己的路？贞元、元和年间给出的答案是全面分化。韩愈一方面提倡古文，一方面聚拢孟郊、贾岛、李贺，以奇崛险怪、苦吟锤字和冷艳想象凿出一条陡峭山路；另一边，白居易与元稹以浅切讽喻和长篇叙事掀起风靡朝野的「元和体」，刘禹锡与柳宗元则在永贞革新挫败后的万里贬谪里，一个写出倔强雄放的豪气，一个写出孤峭冷寂的山水。

到了晚唐，国势日蹙、党争频仍，诗风转入精致与深婉。杜牧以史论与俊爽绝句寄托经世抱负，李商隐把难以明言的身世与情思织进幽微典故之中，成为晚唐最后一座诗学高峰；而与李商隐齐名的温庭筠，已在精雕细琢的声律与侧辞艳曲里推开了另一扇门——顺着温庭筠再往前走一步，便是五代花间与南唐词人的世界。
