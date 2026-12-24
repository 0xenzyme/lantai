---
id: jin-chu-kaiguo-nanzheng
status: published
name: 金初开国与南征
category: military
listType: curated
listBasis: 依金初起兵、建国、定礼制、灭辽与南下攻宋的实际分工选录十人：完颜阿骨打与完颜晟为两代君主，斜也、宗干、希尹兼管军政与制度草创，娄室、宗翰、宗望、完颜昌与宗弼则分担灭辽、攻宋与和战各阶段。
summary: 阿骨打以猛安谋克起兵建金，金太宗继之灭辽伐宋；斜也、宗干、希尹总领军政、定官制创女直大字，娄室擒辽主战富平，宗翰与宗望直逼汴京，完颜昌经略山东主和还地，宗弼则主南征与绍兴议和。
tags:
  - 名将
  - 民族关系
  - 王朝兴亡
featuredOrder: 64
memberGroups:
  - id: liangdai-junzhu
    name: 两代君主
    basis: 完颜阿骨打起兵反辽，定国号大金，推行猛安谋克编制；其同母弟完颜晟继位为金太宗，继续灭辽并发动对宋战争。
    sources:
      - work: 金史
        part: 卷二《太祖本纪》、卷三《太宗本纪》
        kind: classic
  - id: junzheng-zhidu
    name: 军政与制度草创
    basis: 完颜斜也为太祖同母弟，率军取辽中京、西京，伐宋时居京师兼领都元帅；完颜宗干为太祖庶长子，辅佐太宗、熙宗首建礼制官制；完颜希尹奉诏创制女直大字，熙宗朝任左丞相。
    sources:
      - work: 金史
        part: 卷七十三《完颜希尹传》、卷七十六《完颜杲传》《完颜宗干传》、卷四《熙宗本纪》
        kind: classic
  - id: mie-liao-gong-song
    name: 灭辽攻宋的统帅
    basis: 完颜娄室请守黄龙府，余睹谷擒辽天祚帝，后经略陕西、带病战富平；完颜宗翰与完颜宗望横跨灭辽与攻宋两大战线，分道南下达汴京。
    sources:
      - work: 金史
        part: 卷七十二《完颜娄室传》、卷七十四《宗翰传》《宗望传》
        kind: classic
  - id: nanzheng-hezhan
    name: 南征与和战
    basis: 完颜昌攻宋克拱州、亳州，镇抚山东力举刘豫，后倡议还河南、陕西地于宋；完颜宗弼在南宋初期统军南征，复取河南、陕西，后参与对宋和议。
    sources:
      - work: 金史
        part: 卷七十七《完颜昌传》《完颜宗弼传》
        kind: classic
members:
  - id: wanyan-aguda
    order: 1
    groupId: liangdai-junzhu
    featured: true
    role: 起兵反辽，定国号大金，推行猛安谋克编制
  - id: wanyan-sheng
    order: 2
    groupId: liangdai-junzhu
    role: 金太宗，继承灭辽并发动对宋战争
  - id: wanyan-xieye
    order: 3
    groupId: junzheng-zhidu
    role: 太祖同母弟，率军取辽中京、西京，伐宋时居京师兼领都元帅
  - id: wanyan-zonggan
    order: 4
    groupId: junzheng-zhidu
    role: 太祖庶长子，从取辽中京，辅佐太宗、熙宗首建礼制官制
  - id: wanyan-xiyin
    order: 5
    groupId: junzheng-zhidu
    role: 奉诏创制女直大字，随军灭辽伐宋，熙宗朝任左丞相
  - id: wanyan-loushi
    order: 6
    groupId: mie-liao-gong-song
    role: 请守黄龙府，余睹谷擒辽天祚帝，经略陕西、带病战富平
  - id: wanyan-zonghan
    order: 7
    groupId: mie-liao-gong-song
    featured: true
    role: 从阿骨打起兵到灭辽、攻宋的西线统帅
  - id: wanyan-zongwang
    order: 8
    groupId: mie-liao-gong-song
    role: 追获辽传国玺，后与宗翰分道南下达汴京
  - id: wanyan-chang
    order: 9
    groupId: nanzheng-hezhan
    role: 攻宋克拱州、亳州，镇抚山东力举刘豫，后倡议还河南、陕西地于宋
  - id: wanyan-zongbi
    order: 10
    groupId: nanzheng-hezhan
    featured: true
    role: 南宋初期统军南征，复取河南陕西，参与对宋和议
relations:
  - source: wanyan-aguda
    target: wanyan-sheng
    type: kin
  - source: wanyan-aguda
    target: wanyan-xieye
    type: kin
  - source: wanyan-aguda
    target: wanyan-zonggan
    type: kin
  - source: wanyan-aguda
    target: wanyan-zongwang
    type: kin
  - source: wanyan-aguda
    target: wanyan-chang
    type: kin
  - source: wanyan-aguda
    target: wanyan-zongbi
    type: kin
  - source: wanyan-zongbi
    target: wanyan-zongwang
    type: kin
  - source: wanyan-aguda
    target: wanyan-sheng
    type: ruler-subject
  - source: wanyan-aguda
    target: wanyan-xiyin
    type: ruler-subject
  - source: wanyan-aguda
    target: wanyan-loushi
    type: ruler-subject
  - source: wanyan-aguda
    target: wanyan-zonghan
    type: ruler-subject
  - source: wanyan-aguda
    target: wanyan-zongwang
    type: ruler-subject
  - source: wanyan-sheng
    target: wanyan-zongbi
    type: ruler-subject
  - source: wanyan-zonggan
    target: wanyan-zonghan
    type: peer
  - source: wanyan-xiyin
    target: wanyan-zonggan
    type: peer
  - source: wanyan-loushi
    target: wanyan-zonghan
    type: peer
  - source: wanyan-zonghan
    target: wanyan-zongwang
    type: peer
  - source: wanyan-zongbi
    target: wanyan-zonghan
    type: peer
  - source: wanyan-chang
    target: wanyan-zongbi
    type: rival
events:
  - mengan-mouke-zhi
  - da-jin-jianguo
  - hushibugang-zhizhan
  - jin-liao-zhanzheng
  - jingkang-zhibian
  - shaoxing-heyi
dynasties:
  - jin-chao
  - song
views:
  - overview
  - members
  - timeline
  - relations
  - events
defaultView: overview
path:
  - label: 猛安谋克怎样把户与兵编在一起
    event: mengan-mouke-zhi
    view: events
  - label: 1115年：建国与护步达冈
    event: da-jin-jianguo
    view: events
  - label: 从灭辽到靖康
    event: jingkang-zhibian
    view: events
  - label: 宗弼南征之后的绍兴和议
    event: shaoxing-heyi
    view: events
  - label: 阿骨打与宗翰、宗望：谁主张建号伐辽
    person: wanyan-aguda
    view: relations
  - label: 完颜昌与宗弼：还地与南征之争
    person: wanyan-chang
    view: relations
sources:
  - work: 金史
    part: 太祖本纪、太宗本纪、熙宗本纪、娄室传、希尹传、宗翰传、宗望传、杲传、宗干传、宗弼传、昌传
    kind: classic
  - work: 宋史
    part: 徽宗本纪、钦宗本纪、高宗本纪
    kind: classic
---

金初“开国”至少有两层：阿骨打建立大金并击败辽军，金太宗继续完成灭辽并把战争推向宋朝。其间宗室与功臣各司其职——完颜斜也取辽中京、西京并在伐宋时居京总领都元帅府，完颜宗干与完颜希尹既参赞灭辽伐宋，又分别开启汉式礼制官制与创制女直大字，奠定了金朝立国之基。

前线征伐同样分阶段推进：完颜娄室屯守黄龙府、余睹谷生擒辽天祚帝，继而转战河东陕西、带病于富平破张浚；宗翰与宗望横跨灭辽与靖康两大战线，分道直逼汴京。至南宋初期，完颜昌镇抚山东、力举刘豫并一度倡议以河南陕西还宋，而宗弼复取失地、统军南渡并促成绍兴和议。将十位君臣并置年表，才能看清猛安谋克编制、女真制度草创、辽金胜负与宋金和战之间的脉络。
