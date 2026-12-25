import type { ConceptCategory, PlaceKind, WorkKind } from '../types';

export const WORK_KIND_NAMES: Record<WorkKind, string> = {
  poetry: '诗歌',
  prose: '文章',
  calligraphy: '书法',
  painting: '绘画',
  music: '音乐',
  drama: '戏曲',
  book: '著述',
  other: '其他',
};

export const CONCEPT_CATEGORY_NAMES: Record<ConceptCategory, string> = {
  politics: '政治制度',
  economy: '经济赋役',
  selection: '选官科举',
  military: '军事制度',
  thought: '思想学术',
};

export const PLACE_KIND_NAMES: Record<PlaceKind, string> = {
  capital: '历代都城',
  city: '文化重镇',
  battlefield: '古战场',
  pass: '关隘要津',
  region: '地理区域',
};
