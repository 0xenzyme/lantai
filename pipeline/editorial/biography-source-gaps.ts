/**
 * 已回查原典、无足够材料扩写的详表人物。按 canonical ID 登记。
 * 五代这九人已回查《南诏野史》《滇载记》《滇考》卷上；
 * 郑仁旻和段思聪还核对了《十国春秋》相关卷篇。
 */
export const biographySourceGaps: ReadonlyMap<string, string> = new Map([
  ['yang-zhao-yining', '只见追捕段思平、据桥抵抗两件事，缺其他可定位的生平记录。'],
  ['zheng-longdan', '可核继位、被杀及废立背景，缺在位政事。'],
  ['zhao-shanzheng', '记载集中在受拥立、与杨干贞争权及被废，缺其他政务。'],
  ['duan-siying', '可核继位与被废；离位后的行踪和卒年不明。'],
  ['duan-siliang', '可核投高方、继位与卒年异说，缺具体施政。'],
  ['zheng-maisi', '可核夺位、诸部不服及卒年，缺 902–910 年间的具体施政。'],
  ['duan-sicong', '除继位异说和高侯劝止伐蜀外，缺其他在位事迹。'],
  ['duan-sushun', '有 971 年石城碑文和史书对施政风格的评语，缺可核的具体措施。'],
  ['zheng-renmin', '可核蜀地战事、南汉联姻与遣返记载，缺具体内政。'],
]);
