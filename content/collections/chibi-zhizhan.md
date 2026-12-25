---
id: chibi-zhizhan
status: published
name: 赤壁之战
category: military
listType: curated
listBasis: 取曹操南下、孙刘接洽、长坂突围与江上合击诸环节中有明确参战或建言记载的十四人，分见曹营主战与劝缓、江东迎曹与拒曹及前线破敌，以及刘备一方脱险联吴的全过程。
summary: 曹操得荆州后未纳贾诩先抚民之议而顺江东下；刘备在当阳长坂赖张飞断桥、赵云护幼主、关羽舟师接应脱险；江东朝堂上张昭主迎而周瑜、鲁肃主战，诸葛亮出使柴桑促成孙刘合兵，周瑜与程普分任左右督、黄盖建策火攻、甘宁破敌并取夷陵，终成赤壁一战。
tags:
  - 名将
  - 统一战争
featuredOrder: 15
memberGroups:
  - id: caoying
    name: 曹营
    basis: 曹操受刘琮之降，自江陵顺江东下，赤壁失利后北还；贾诩劝他得荆州后先犒军抚民、勿急东下，未被采纳。
    sources:
      - work: 三国志
        part: 卷一《武帝纪》、卷十《荀彧荀攸贾诩传》
        kind: classic
  - id: jiangdong-chaitang
    name: 江东朝堂：迎曹与拒曹
    basis: 曹军南下时，长史张昭力主迎降，鲁肃在当阳长坂迎见刘备后力主拒曹；孙权权衡两议，听取拒曹之策。
    sources:
      - work: 三国志
        part: 卷四十七《吴主传》、卷五十二《张顾诸葛步传》、卷五十四《周瑜鲁肃吕蒙传》
        kind: classic
  - id: wulin
    name: 乌林破敌
    basis: 孙权遣周瑜、程普分任左右督领江东军赴赤壁会击曹军。黄盖见曹军船舰首尾相接，建策火攻并致书诈降；甘宁随周瑜破曹军于乌林，旋建计径取夷陵。
    sources:
      - work: 三国志
        part: 卷五十四《周瑜鲁肃吕蒙传》、卷五十五《程黄韩蒋周陈董甘凌徐潘丁传》
        kind: classic
  - id: liubei-yifang
    name: 刘备一方
    basis: 刘备长坂败后退保夏口，联络孙权。张飞领二十骑据水断桥，赵云身抱后主、保护甘夫人，关羽率水军在汉津接应；诸葛亮从夏口出使柴桑，向孙权分析合兵破曹的胜算。
    sources:
      - work: 三国志
        part: 卷三十二《先主传》、卷三十五《诸葛亮传》、卷三十六《关张马黄赵传》
        kind: classic
members:
  - id: cao-cao
    order: 1
    groupId: caoying
    featured: true
    role: 受刘琮降，自江陵顺江东下，赤壁失利后北还
  - id: jia-xu
    order: 2
    groupId: caoying
    role: 劝曹操得荆州后先犒军抚民、勿急东下，未获采纳
  - id: sun-quan
    order: 3
    groupId: jiangdong-chaitang
    role: 权衡迎战之议，听取拒曹之策，遣周瑜、程普出兵
  - id: zhang-zhao
    order: 4
    groupId: jiangdong-chaitang
    role: 任孙权长史，曹军南下时力主迎降，与主战派形成分歧
  - id: lu-su
    order: 5
    groupId: jiangdong-chaitang
    role: 在当阳长坂迎见刘备，转达孙权之意并力主拒曹
  - id: zhou-yu
    order: 6
    groupId: wulin
    featured: true
    role: 力主迎战，与程普分任左右督领江东军赴赤壁会击曹军
  - id: cheng-pu
    order: 7
    groupId: wulin
    role: 任右都督，与周瑜共领江东军破曹操于乌林、进攻南郡走曹仁
  - id: huang-gai
    order: 8
    groupId: wulin
    role: 见曹军船舰首尾相接，建策火攻并致书诈降，乘风纵火大破曹军
  - id: gan-ning
    order: 9
    groupId: wulin
    role: 随周瑜破曹军于乌林，寻建计径取夷陵、以少守城待援
  - id: liu-bei
    order: 10
    groupId: liubei-yifang
    role: 长坂败后退保夏口，联络孙权，率部与吴军并进
  - id: zhuge-liang
    order: 11
    groupId: liubei-yifang
    featured: true
    role: 从夏口出使柴桑，向孙权分析合兵破曹胜算
  - id: guan-yu
    order: 12
    groupId: liubei-yifang
    role: 长坂败后率水军在汉津接应刘备，共赴夏口整军
  - id: zhang-fei
    order: 13
    groupId: liubei-yifang
    role: 当阳长坂领二十骑据水断桥拒后，掩护刘备脱险
  - id: zhao-yun
    order: 14
    groupId: liubei-yifang
    role: 当阳长坂身抱后主、护甘夫人免难，随刘备会关羽舟师赴夏口
relations:
  - source: liu-bei
    target: zhuge-liang
    type: ruler-subject
  - source: sun-quan
    target: zhou-yu
    type: ruler-subject
  - source: liu-bei
    target: zhou-yu
    type: peer
  - source: sun-quan
    target: lu-su
    type: ruler-subject
  - source: cao-cao
    target: liu-bei
    type: rival
  - source: liu-bei
    target: zhang-fei
    type: kin
  - source: guan-yu
    target: liu-bei
    type: kin
  - source: guan-yu
    target: zhang-fei
    type: kin
  - source: cao-cao
    target: jia-xu
    type: ruler-subject
  - source: sun-quan
    target: zhang-zhao
    type: ruler-subject
  - source: liu-bei
    target: guan-yu
    type: ruler-subject
  - source: liu-bei
    target: zhang-fei
    type: ruler-subject
  - source: liu-bei
    target: zhao-yun
    type: ruler-subject
  - source: cao-cao
    target: guan-yu
    type: peer
  - source: zhang-zhao
    target: zhou-yu
    type: peer
  - source: lu-su
    target: zhang-zhao
    type: peer
  - source: lu-su
    target: zhou-yu
    type: peer
  - source: lu-su
    target: zhuge-liang
    type: peer
  - source: liu-bei
    target: lu-su
    type: peer
  - source: guan-yu
    target: zhuge-liang
    type: peer
  - source: guan-yu
    target: zhao-yun
    type: peer
  - source: zhang-fei
    target: zhuge-liang
    type: peer
  - source: zhang-fei
    target: zhao-yun
    type: peer
  - source: zhao-yun
    target: zhuge-liang
    type: peer
  - source: cao-cao
    target: sun-quan
    type: rival
  - source: cao-cao
    target: zhou-yu
    type: rival
  - source: cao-cao
    target: zhuge-liang
    type: rival
  - source: liu-bei
    target: sun-quan
    type: rival
  - source: liu-bei
    target: zhou-yu
    type: rival
  - source: guan-yu
    target: sun-quan
    type: rival
  - source: guan-yu
    target: lu-su
    type: rival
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
    target: zhang-zhao
    type: peer
  - source: cheng-pu
    target: zhou-yu
    type: peer
  - source: huang-gai
    target: zhou-yu
    type: peer
  - source: gan-ning
    target: zhang-zhao
    type: peer
  - source: gan-ning
    target: lu-su
    type: peer
  - source: gan-ning
    target: zhou-yu
    type: peer
  - source: gan-ning
    target: guan-yu
    type: rival
events:
  - changban-zhizhan
  - chibi-zhizhan
dynasties:
  - eastern-han
views:
  - overview
  - members
  - timeline
  - relations
  - events
defaultView: overview
path:
  - label: 长坂：刘备怎样脱身
    event: changban-zhizhan
    view: events
  - label: 曹营：贾诩的劝谏为何没被采纳
    person: jia-xu
    view: members
  - label: 江东朝堂：张昭主迎，鲁肃主战
    person: lu-su
    view: relations
  - label: 江上火攻：周瑜与黄盖
    event: chibi-zhizhan
    view: events
comparisons:
  - topic: 火攻献计与借东风
    kind: history-vs-folklore
    history: 《三国志·周瑜传》《黄盖传》记黄盖审时度势建策诈降火攻，周瑜采纳并趁东南风急纵火焚曹船。
    alternateLabel: 《三国演义》
    alternate: 《三国演义》演为诸葛亮筑七星坛借东风。
    sources:
      - work: 三国志
        part: 卷五十四《周瑜鲁肃吕蒙传》（周瑜传及注引《江表传》）、卷五十五《程黄韩蒋周陈董甘凌徐潘丁传》（黄盖传）
        kind: classic
  - topic: 草船借箭与江上观营
    kind: history-vs-folklore
    history: 《三国志·吴主传》注引《魏略》载建安十八年濡须之役孙权乘大船入曹军前，船偏重受箭乃回船受另一面平衡而还。
    alternateLabel: 《三国演义》
    alternate: 《三国演义》将其移置赤壁战前并改归诸葛亮草船借箭。
    sources:
      - work: 三国志
        part: 卷四十七《吴主传》注引《魏略》
        kind: classic
sources:
  - work: 三国志
    part: 卷一《武帝纪》、卷十《荀彧荀攸贾诩传》、卷三十二《先主传》、卷三十五《诸葛亮传》、卷三十六《关张马黄赵传》、卷四十七《吴主传》、卷五十二《张顾诸葛步传》、卷五十四《周瑜鲁肃吕蒙传》、卷五十五《程黄韩蒋周陈董甘凌徐潘丁传》
    kind: classic
---

建安十三年，曹操得到荆州降军。贾诩劝他先犒劳将士、安抚百姓，曹操没有采纳，率军急追刘备。当阳长坂一役，张飞率二十骑据水断桥拒后，赵云身抱后主、保护甘夫人突围，刘备斜趣汉津与关羽舟师相会，方得退保夏口。

此时江东朝堂上迎曹与拒曹争论激烈：长史张昭等以为大计不如迎降，周瑜、鲁肃则力主抗曹。《鲁肃传》从长坂相会写起，《诸葛亮传》从夏口请命、柴桑说权写起：前者写江东怎样找到盟友，后者写刘备怎样争取援兵。

孙权终遣周瑜、程普分任左右督领兵与刘备会合。《周瑜传》与《黄盖传》记曹军已有疾病且船舰首尾相接，黄盖建策火攻并致书诈降，乘风放火船冲入曹军船阵大破之；《武帝纪》只简记交战不利、军中大疫。曹操北还，刘备与吴军水陆并进，追至南郡，程普进攻走曹仁，甘宁建计径取夷陵、以仅满千人坚守待援。战前建言、长坂脱险、柴桑结盟与江上火攻追击，共同拼出了赤壁之战的全貌。
