import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collaboratorLocation, collaboratorsInCity } from '../public/collaboration-directory.js';
import { buildMatches } from '../public/collaboration-match.js';
import { factories, people, geography } from '../demo-data.js';

const directory = { factories, people };

test('browses companies and people together in the selected city', () => {
  const result = collaboratorsInCity(directory, 'foshan');
  assert.ok(result.factories.some(record => record.id === 'zhiwu'));
  assert.ok(result.people.some(record => record.id === 'chen-zhou'));
  assert.ok([...result.factories, ...result.people].every(record => record.cityId === 'foshan'));
  assert.deepEqual(collaboratorsInCity(directory, ''), directory);
  assert.deepEqual(collaboratorsInCity(directory, 'missing'), { factories: [], people: [] });
});

test('limits optional matching to the city without discarding follow-up questions', () => {
  const request = '想找人做家具瑕疵检测';
  const local = buildMatches(request, collaboratorsInCity(directory, 'foshan'));
  assert.ok(local.some(lane => lane.candidates.length));
  assert.ok(local.every(lane => lane.question.zh && lane.candidates.every(candidate => candidate.record.cityId === 'foshan')));
  const nearby = buildMatches(request, collaboratorsInCity(directory, 'guangzhou'));
  assert.ok(nearby.some(lane => lane.candidates.some(candidate => candidate.record.id === 'rui-fang')));
});

test('browses overseas talent by market or city without changing domestic factory results', () => {
  const overseas = collaboratorsInCity(directory, 'overseas');
  assert.equal(overseas.people.length, 20);
  assert.equal(overseas.factories.length, 10);
  assert.ok(overseas.factories.every(factory => factory.countryId && factory.simulated));
  assert.ok(overseas.people.every(person => person.simulated && person.languages && person.en.languages));
  const usa = collaboratorsInCity(directory, 'US');
  assert.deepEqual(new Set(usa.people.map(person => person.cityId)), new Set(['new-york', 'los-angeles']));
  assert.deepEqual(new Set(usa.factories.map(factory => factory.cityId)), new Set(['new-york', 'los-angeles']));
  const berlin = collaboratorsInCity(directory, 'berlin');
  assert.equal(berlin.people.length, 2);
  assert.ok(berlin.people.every(person => person.countryId === 'DE'));
  const city = geography.overseasCities.find(place => place.id === 'berlin');
  assert.equal(collaboratorLocation(berlin.people[0], city, 'zh'), '德国 · 柏林');
  assert.equal(collaboratorLocation(berlin.people[0], city, 'en'), 'Berlin, Germany');
});

test('shows public locations with localized city fallback and no repeated city name', () => {
  const person = people.find(record => record.id === 'chen-zhou');
  const city = geography.cities.find(record => record.id === person.cityId);
  assert.equal(collaboratorLocation(person, city, 'zh'), '佛山 · 北滘（模拟）');
  assert.equal(collaboratorLocation(person, city, 'en'), 'Beijiao, Foshan (demo)');
  assert.equal(collaboratorLocation({ district: '北滘' }, city, 'zh'), '佛山 · 北滘');
  assert.equal(collaboratorLocation({}, city, 'en'), 'Foshan');
});
