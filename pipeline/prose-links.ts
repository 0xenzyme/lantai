import { catalogueMentionIndex } from './person-mentions';
import { pageMentionIndex, type MentionSource } from './page-mentions';
import type { LinkedProse } from '../src/types';
import type { PipelineData } from './types';

/** 逐字段编目，避免一段里的可靠指代让另一段的同形词也变成链接。 */
export function proseAnnotator(data: PipelineData) {
  const people = catalogueMentionIndex(data);
  const pages = pageMentionIndex(data);
  return (source: MentionSource, ids: Iterable<string>, fields: Record<string, string | undefined>): LinkedProse => {
    const context = new Set(ids);
    const proseLinks: NonNullable<LinkedProse['proseLinks']> = {};
    for (const [field, text] of Object.entries(fields)) {
      if (!text) continue;
      const links = [...people.links(text, context), ...pages(text, source)];
      if (links.length) proseLinks[field] = links;
    }
    return Object.keys(proseLinks).length ? { proseLinks } : {};
  };
}
