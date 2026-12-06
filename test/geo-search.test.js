import assert from 'node:assert/strict';
import { test } from 'node:test';
import { geography } from '../demo-data.js';
import { directionUrl, distanceMeters, findLocalPlaces, formatDistance, isWithinBounds } from '../public/geo-search.js';

test('finds local places in Chinese or English and prioritizes exact matches', () => {
  assert.equal(findLocalPlaces('  深圳市 ', geography)[0].id, 'shenzhen');
  assert.equal(findLocalPlaces('Shenzhen', geography)[0].kind, 'city');
  assert.equal(findLocalPlaces('广东', geography)[0].id, 'guangdong');
  assert.equal(findLocalPlaces('佛山 罗浮宫', geography)[0].id, 'louvre-furniture');
  assert.equal(findLocalPlaces('Louvre Furniture Mall', geography)[0].cityId, 'foshan');
  assert.equal(findLocalPlaces('Shenzhen North Station', geography)[0].id, 'shenzhen-north');
  assert.equal(findLocalPlaces('东莞松山湖', geography)[0].id, 'songshan-lake');
  assert.deepEqual(findLocalPlaces('无对应离线地址', geography), []);
});

test('recognizes coordinates and attaches nearby demo city information when available', () => {
  const [local] = findLocalPlaces('22.54482，114.08154', geography);
  assert.equal(local.kind, 'coordinate');
  assert.equal(local.cityId, 'shenzhen');
  assert.equal(local.lat, 22.54482);
  assert.equal(local.lon, 114.08154);
  const [distant] = findLocalPlaces('40.74 -73.99', geography);
  assert.equal(distant.cityId, null);
  assert.deepEqual(findLocalPlaces('122.54, 114.08', geography), []);
});

test('calculates and localizes straight-line distances', () => {
  assert.equal(distanceMeters({ lat: 0, lon: 0 }, { lat: 0, lon: 0 }), 0);
  const eastward = distanceMeters({ lat: 0, lon: 179.99 }, { lat: 0, lon: -179.99 });
  assert.ok(eastward > 2223 && eastward < 2225);
  const toFurnitureMall = distanceMeters(
    findLocalPlaces('乐从', geography)[0], findLocalPlaces('罗浮宫', geography)[0]
  );
  assert.ok(toFurnitureMall > 1800 && toFurnitureMall < 2000);
  assert.equal(distanceMeters({ lat: 200, lon: 0 }, { lat: 1, lon: 2 }), null);
  assert.equal(formatDistance(789, 'zh'), '789 米');
  assert.equal(formatDistance(1850, 'en'), '1.9 km');
  assert.equal(formatDistance(999.9, 'zh'), '1 公里');
  assert.equal(formatDistance(null, 'en'), '');
});

test('creates a coordinate directions link without estimating a route', () => {
  const target = { lat: 22.94, lon: 113.08 };
  const fromCurrentLocation = new URL(directionUrl(null, target));
  assert.equal(fromCurrentLocation.origin, 'https://www.google.com');
  assert.equal(fromCurrentLocation.pathname, '/maps/dir/');
  assert.equal(fromCurrentLocation.searchParams.get('api'), '1');
  assert.equal(fromCurrentLocation.searchParams.has('origin'), false);
  assert.equal(fromCurrentLocation.searchParams.get('destination'), '22.94,113.08');
  assert.equal(fromCurrentLocation.searchParams.get('travelmode'), 'driving');
  const walking = new URL(directionUrl({ lat: 22.95, lon: 113.09 }, target, 'walking'));
  assert.equal(walking.searchParams.get('origin'), '22.95,113.09');
  assert.equal(walking.searchParams.get('travelmode'), 'walking');
  assert.equal(directionUrl(null, { lat: 0, lon: 200 }), '');
});

test('tests map bounds across longitude wraps and ignores invalid coordinates', () => {
  const local = { north: 24, south: 22, west: 112, east: 115 };
  assert.equal(isWithinBounds({ lat: 23, lon: 113 }, local), true);
  assert.equal(isWithinBounds({ lat: 23, lon: 114 }, { ...local, west: -248, east: -245 }), true);
  assert.equal(isWithinBounds({ lat: 21, lon: 113 }, local), false);
  assert.equal(isWithinBounds({ lat: 23, lon: 110 }, local), false);
  assert.equal(isWithinBounds({ lat: 23, lon: 114 }, null), false);
  const wraps = { north: 26, south: 22, west: 175, east: -175 };
  assert.equal(isWithinBounds({ lat: 23, lon: -179 }, wraps), true);
  assert.equal(isWithinBounds({ lat: 23, lon: 0 }, wraps), false);
});
