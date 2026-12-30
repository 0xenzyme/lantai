import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

import {
  validateCollectionDetail,
  validateCollectionIndex,
  validateEventDetail,
  validatePersonDetail,
  validateTimelineEventIndex,
  validateTimelinePeopleIndex,
} from '../src/contract';
import type {
  CollectionDetail,
  CollectionSummary,
  EventDetail,
  PersonDetail,
  TimelineEventIndex,
  TimelinePeopleIndex,
} from '../src/types';

function read<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

test('所有生成详情与 Collection 产物通过运行时 contract', () => {
  const personIds = readdirSync('public/data/people').filter((name) => name.endsWith('.json'));
  assert.equal(personIds.length, 3874);
  for (const name of personIds) {
    const id = name.slice(0, -'.json'.length);
    assert.deepEqual(validatePersonDetail(read<PersonDetail>(`public/data/people/${name}`), id), [], id);
  }
  const eventIds = readdirSync('public/data/events').filter((name) => name.endsWith('.json'));
  const publishedEventSources = readdirSync('content/events').filter(
    (name) =>
      name.endsWith('.md') &&
      !name.startsWith('_') &&
      /^status: published$/m.test(readFileSync(`content/events/${name}`, 'utf8')),
  );
  assert.equal(eventIds.length, publishedEventSources.length);
  for (const name of eventIds) {
    const id = name.slice(0, -'.json'.length);
    assert.deepEqual(validateEventDetail(read<EventDetail>(`public/data/events/${name}`), id), [], id);
  }
  assert.deepEqual(validateCollectionIndex(read<CollectionSummary[]>('public/data/collections.json')), []);
  for (const collection of read<CollectionSummary[]>('public/data/collections.json')) {
    assert.deepEqual(
      validateCollectionDetail(read<CollectionDetail>(`public/data/collections/${collection.id}.json`), collection.id),
      [],
    );
  }
});

test('年表首包瘦索引通过运行时 contract 且不含 bio', () => {
  const people = read<TimelinePeopleIndex>('public/data/timeline-people.json');
  assert.deepEqual(validateTimelinePeopleIndex(people), []);
  assert.ok(people.people.length > 0);
  assert.equal(
    people.people.some((record) => 'bio' in record),
    false,
  );
  const events = read<TimelineEventIndex>('public/data/timeline-events.json');
  assert.deepEqual(validateTimelineEventIndex(events), []);
  assert.ok(events.events.length > 0);
});

test('人物事件反查去重且只来自显式 people 或 commanders', () => {
  const person = read<PersonDetail>('public/data/people/li-bai.json');
  assert.equal(
    person.events.some((event) => event.id === 'anshi-zhiluan'),
    false,
  );
  assert.equal(new Set(person.events.map((event) => event.id)).size, person.events.length);
  for (const ref of person.events) {
    const event = read<EventDetail>(`public/data/events/${ref.id}.json`);
    assert.ok(
      (event.people ?? []).includes(person.id) ||
        (event.commanders ?? []).some((commander) => commander.id === person.id),
    );
  }
});
