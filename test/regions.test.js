import assert from 'node:assert/strict';
import { test } from 'node:test';
import { regionView } from '../public/regions.js';

const geography = {
  provinces: [{ id: 'guangdong' }, { id: 'zhejiang' }],
  cities: [
    { id: 'foshan', provinceId: 'guangdong' },
    { id: 'shenzhen', provinceId: 'guangdong' },
    { id: 'hangzhou', provinceId: 'zhejiang' }
  ]
};
const items = [
  { id: 'one', provinceId: 'guangdong', cityId: 'foshan' },
  { id: 'two', provinceId: 'guangdong', cityId: 'shenzhen' },
  { id: 'three', provinceId: 'zhejiang', cityId: 'hangzhou' }
];
const members = [{ id: 'us', country: 'US' }];

test('counts province and city points using only the supplied industry results', () => {
  const view = regionView({ geography, items, members });
  assert.equal(view.level, 'world');
  assert.deepEqual(view.groups.map(group => [group.id, group.count]), [['guangdong', 2], ['zhejiang', 1]]);
  assert.deepEqual(view.members, members);
  const province = regionView({ geography, items: [items[1]], provinceId: 'guangdong', members });
  assert.equal(province.level, 'province');
  assert.deepEqual(province.groups.map(group => [group.id, group.count]), [['shenzhen', 1]]);
  assert.deepEqual(province.members, []);
});

test('city view displays individual entries within the selected province', () => {
  const view = regionView({ geography, items, provinceId: 'guangdong', cityId: 'foshan', members });
  assert.equal(view.level, 'city');
  assert.deepEqual(view.items.map(item => item.id), ['one']);
  assert.deepEqual(view.groups, []);
  const wrongProvince = regionView({ geography, items, provinceId: 'zhejiang', cityId: 'foshan', members });
  assert.equal(wrongProvince.level, 'province');
  assert.deepEqual(wrongProvince.items.map(item => item.id), ['three']);
});
