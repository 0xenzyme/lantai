import { createPersonMentionIndex } from '../src/person-mentions';
import type { PipelineData } from './types';

/** 「乾隆三年」的年号、「阳城」的地名等不能仅凭人物在场就当人名处理。 */
export function catalogueMentionIndex(data: PipelineData) {
  return createPersonMentionIndex(data.people.values(), [
    ...(data.reignTitles ?? []).map((term) => term.name),
    ...(data.places ?? []).flatMap((place) => [place.name, ...place.aliases]),
    ...data.dynasties.map((dynasty) => dynasty.name),
    ...[...(data.concepts?.values() ?? [])].flatMap((concept) => [concept.name, ...(concept.aliases ?? [])]),
  ]);
}
