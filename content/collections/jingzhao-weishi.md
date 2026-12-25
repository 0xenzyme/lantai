---
id: jingzhao-weishi
status: published
name: 京兆韦氏
aliases:
  - 京兆杜陵韦氏
  - 城南韦氏
category: era
listType: curated
listBasis: 按现有列传能写明的郡望与世系分组。韦叡写自汉丞相贤以后世为三辅著姓；韦孝宽也写三辅著姓，两传没有互指亲属。韦安石本传称自己是孝宽曾孙，韦巨源写与安石为近属、与韦后为三等亲。韦执谊单写龙门公房。韦见素、韦处厚只写京兆籍。
summary: 韦叡写自己出自汉丞相韦贤，世为三辅著姓。韦安石的本传称他是韦孝宽的曾孙，韦巨源又说自己与安石为近属。龙门公房的韦执谊，以及只写京兆籍的韦见素、韦处厚，档案都没有再往这几支上连。
tags:
  - 世家大族
  - 关中
memberGroups:
  - id: wei-rui-line
    name: 汉丞相贤之后
    basis: 《梁书·韦叡传》称京兆杜陵人，自汉丞相贤以后世为三辅著姓。没有写与韦孝宽的亲属。
    sources:
      - work: 梁书
        part: 韦叡传
        kind: classic
  - id: xiaokuan-line
    name: 韦孝宽与近属
    basis: 《周书》称韦孝宽京兆杜陵人，世为三辅著姓。韦安石本传称自己是孝宽曾孙。韦巨源本传称与韦安石为近属，又与韦后结为三等亲。三句各自为限。
    sources:
      - work: 周书
        part: 卷三十一·韦孝宽传
        kind: classic
      - work: 旧唐书
        part: 卷九十二·韦安石传、韦巨源传
        kind: classic
  - id: longmen
    name: 龙门公房
    basis: 韦执谊本传称京兆杜陵人，出身京兆韦氏龙门公房。没有写与上列诸人的亲属。
    sources:
      - work: 旧唐书
        part: 卷一百三十五·韦执谊传
        kind: classic
  - id: jingzhao-ji
    name: 只写京兆籍的两位宰相
    basis: 韦见素本传称京兆万年人，父韦凑；韦处厚本传称京兆人。两传都没有写房支，也没有写与韦孝宽、韦安石的亲属。
    sources:
      - work: 旧唐书
        part: 卷一百零八·韦见素传；卷一百五十九·韦处厚传
        kind: classic
members:
  - id: wei-rui
    order: 1
    groupId: wei-rui-line
    featured: true
    role: 京兆杜陵人，自汉丞相贤以后世为三辅著姓；钟离之战乘舆督战
  - id: wei-xiaokuan
    order: 2
    groupId: xiaokuan-line
    featured: true
    role: 京兆杜陵人，世为三辅著姓；守玉壁，齐神武围城六十日不克
  - id: wei-an-shi
    order: 3
    groupId: xiaokuan-line
    featured: true
    role: 京兆万年人，本传称周大司空、郧国公孝宽的曾孙
  - id: wei-juyuan
    order: 4
    groupId: xiaokuan-line
    role: 出身京兆韦氏；本传称与韦安石为近属，又与韦后结为三等亲
  - id: wei-huang-hou
    order: 5
    groupId: xiaokuan-line
    role: 本传称京兆万年人，祖弘表；韦巨源传写与她结为三等亲
  - id: wei-zhi-yi
    order: 6
    groupId: longmen
    role: 京兆杜陵人，出身京兆韦氏龙门公房
  - id: wei-jian-su
    order: 7
    groupId: jingzhao-ji
    role: 京兆万年人，父韦凑；本传没有写房支
  - id: wei-chu-hou
    order: 8
    groupId: jingzhao-ji
    role: 旧书作京兆人，新书作京兆万年人；预修《德宗实录》
relatedPeople:
  - id: li-xian
    role: 姻亲：唐中宗，韦后之夫
  - id: du-huang-shang
    role: 姻亲：韦执谊的岳父
relations:
  - source: wei-xiaokuan
    target: wei-an-shi
    type: kin
  - source: wei-an-shi
    target: wei-juyuan
    type: kin
  - source: wei-juyuan
    target: wei-huang-hou
    type: kin
  - source: li-xian
    target: wei-huang-hou
    type: kin
  - source: du-huang-shang
    target: wei-zhi-yi
    type: kin
  - source: li-xian
    target: wei-an-shi
    type: ruler-subject
  - source: li-xian
    target: wei-juyuan
    type: ruler-subject
  - source: du-huang-shang
    target: wei-zhi-yi
    type: rival
  - source: wei-an-shi
    target: wei-huang-hou
    type: rival
events:
  - zhongli-zhizhan
dynasties:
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
  - label: 钟离之战：韦叡如何乘舆督战
    event: zhongli-zhizhan
    view: events
  - label: 守玉壁：韦孝宽为何能挡住高欢
    person: wei-xiaokuan
    view: members
  - label: 近属与三等亲：韦安石、韦巨源、韦后
    person: wei-juyuan
    view: relations
sources:
  - work: 梁书
    part: 韦叡传
    kind: classic
  - work: 周书
    part: 卷三十一·韦孝宽传
    kind: classic
  - work: 旧唐书
    part: 卷九十二·韦安石传、韦巨源传；卷五十一·韦庶人传；卷一百零八·韦见素传；卷一百三十五·韦执谊传；卷一百五十九·韦处厚传
    kind: classic
  - work: 新唐书
    part: 卷一百二十二·韦安石传
    kind: classic
---

韦叡是京兆杜陵人。本传说，自汉丞相韦贤以后，他家世为三辅著姓。天监五年，北魏元英围钟离，他从合肥赶去，乘木舆、执白角如意。冯道根等人积草灌膏，烧掉魏军的桥，十余万人赴水而死。

韦孝宽也是京兆杜陵人。本传只说世为三辅著姓，没有写他和韦叡是不是一家。他守玉壁，齐神武把攻城的办法用尽，六十日不克。曾孙这一层写在唐代韦安石的本传里：安石是京兆万年人，周大司空、郧国公孝宽的曾孙。

韦巨源的本传直接写「出身京兆韦氏」。他又写自己和韦安石是近属：安石任中书令时，因为这层近属，巨源一度被罢知政事。同传还写他与韦后结为三等亲，录入韦氏属籍。韦皇后自己的本传则说，她是京兆万年人，祖父弘表做过曹王府典军。

另外三人只在本传里留下京兆籍，没有写和上面这些人的亲属。韦执谊是京兆杜陵人，出身京兆韦氏龙门公房。韦见素是京兆万年人，父亲韦凑。韦处厚，旧唐书写京兆人，新唐书写京兆万年人。
