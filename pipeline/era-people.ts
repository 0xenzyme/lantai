import { personActivityPoints } from './person-activity';
import type { PipelineData, RegistryPerson } from './types';

export function dynastyTopics(data: PipelineData, dynastyId: string): string[] {
  const profileTopics = data.dynastyProfiles.get(dynastyId)?.topics ?? [];
  return data.topics
    .filter((topic) => profileTopics.includes(topic.meta.id) || topic.catalog.eras.includes(dynastyId))
    .map((topic) => topic.meta.id);
}

function personMatchesEraWindow(
  person: RegistryPerson,
  dynasty: { from: number; to: number },
  data: PipelineData,
): boolean {
  if (person.birth !== undefined && person.death !== undefined)
    return person.birth <= dynasty.to && person.death >= dynasty.from;
  if (personActivityPoints(person, data).some(({ year }) => year >= dynasty.from && year <= dynasty.to)) return true;
  // 仅用于复用政权标签的朝代名录消歧，不能作为生卒或个人活动的年代证据。
  if (person.death !== undefined) return person.death >= dynasty.from && person.death <= dynasty.to + 40;
  if (person.birth !== undefined) return person.birth <= dynasty.to && person.birth >= dynasty.from - 80;
  return false;
}

export function eraPersonIds(
  data: PipelineData,
  topics: ReadonlyArray<{ meta: { id: string }; people: ReadonlyArray<{ id: string; lane?: string }> }>,
  dynastyId: string,
): string[] {
  const profile = data.dynastyProfiles.get(dynastyId);
  const additions = new Set(profile?.additionalPeople);
  const topicIds = new Set(dynastyTopics(data, dynastyId));
  if (topicIds.size === 0) {
    const dynasty = data.dynasties.find((item) => item.id === dynastyId);
    const founderIds = new Set(profile?.founders?.map((founder) => founder.id));
    return [...data.people.values()]
      .filter(
        (person) =>
          additions.has(person.id) ||
          founderIds.has(person.id) ||
          (Boolean(person.polity?.includes(dynastyId)) && (!dynasty || personMatchesEraWindow(person, dynasty, data))),
      )
      .sort((left, right) => (left.birth ?? Infinity) - (right.birth ?? Infinity) || left.id.localeCompare(right.id))
      .map((person) => person.id);
  }
  const ids = new Set<string>();
  for (const topic of topics) {
    if (!topicIds.has(topic.meta.id)) continue;
    for (const person of topic.people) {
      if (!profile?.peopleLane || person.lane === profile.peopleLane) ids.add(person.id);
    }
  }
  for (const id of additions) ids.add(id);
  return [...ids];
}
