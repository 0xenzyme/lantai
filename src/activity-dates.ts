import type { PersonDetail, PersonExperience } from './types';

/** 阅读与按年索引使用相同的事件纪年；普通事件关联不代表本人在场。 */
export function datedPersonExperiences(
  person: Pick<PersonDetail, 'experiences'> & Partial<Pick<PersonDetail, 'events'>>,
): PersonExperience[] {
  return (person.experiences ?? []).map((item) => {
    if (!item.personalActivity || !item.event) return item;
    const date = person.events?.find((ref) => ref.id === item.event)?.activityDate;
    return date ? { ...item, ...date } : item;
  });
}
