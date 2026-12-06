import assert from 'node:assert/strict';
import { test } from 'node:test';
import { globeProjection, globeUnproject, globeVector, globeViewport, zoomGlobe } from '../public/map.js';

test('converts visible points from the map back to geographic coordinates', () => {
  const samples = [
    [{ lat: 27, lon: 111 }, { lat: 23.03, lon: 113.12 }],
    [{ lat: 38, lon: -97 }, { lat: 39.74, lon: -104.99 }],
    [{ lat: -24, lon: 178 }, { lat: -25, lon: -177 }]
  ];
  for (const [center, location] of samples) {
    const projected = globeProjection(center)(globeVector(location.lon, location.lat));
    const coordinates = globeUnproject(center, projected.x, -projected.y);
    assert.ok(projected.depth > 0);
    assert.ok(Math.abs(coordinates.lat - location.lat) < 1e-8);
    assert.ok(Math.abs(coordinates.lon - location.lon) < 1e-8);
  }
});

test('rejects placement beyond the visible globe rim', () => {
  assert.equal(globeUnproject({ lat: 27, lon: 111 }, 1, 1), null);
});

test('zooms out to a complete globe from world, province, and city views', () => {
  for (const [level, maximum] of [['world', 4], ['province', 55], ['city', 145]]) {
    let zoom = zoomGlobe(level, 1, 1000);
    assert.equal(zoom, maximum);
    for (let step = 0; step < 26; step++) zoom = zoomGlobe(level, zoom, .8);
    assert.equal(zoom, .55);
    for (const [width, height] of [[985, 610], [360, 278], [360, 680]]) {
      const { x, y, radius } = globeViewport(width, height, zoom);
      assert.ok(x - radius > 0 && x + radius < width);
      assert.ok(y - radius > 0 && y + radius < height);
    }
    assert.ok(zoomGlobe(level, zoom, 1.25) > zoom);
  }
});
