import type { PipelineData, RegistryPerson } from './types';
import type { PersonActivityPoint } from '../src/types';

export function personActivityPoints(person: RegistryPerson, data: PipelineData): PersonActivityPoint[] {
  return (person.experiences ?? []).flatMap((experience) => {
    if (!experience.personalActivity) return [];
    const date = experience.event ? data.events.get(experience.event) : experience;
    return date?.year !== undefined && date.yearAccuracy !== 'unknown'
      ? [{ id: experience.id, label: experience.label, year: date.year, yearAccuracy: date.yearAccuracy }]
      : [];
  });
}
