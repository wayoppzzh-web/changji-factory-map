import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApp } from '../server.js';

async function fixture(context, storedState) {
  const folder = await mkdtemp(join(tmpdir(), 'factory-geography-test-'));
  const stateFile = join(folder, 'state.json');
  context.after(() => rm(folder, { recursive: true }));
  if (storedState) await writeFile(stateFile, JSON.stringify(storedState));
  const server = createApp({ stateFile });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  context.after(() => new Promise(resolve => server.close(resolve)));
  const address = 'http://127.0.0.1:' + server.address().port;
  return async (path, method = 'GET', payload) => {
    const response = await fetch(address + path, {
      method,
      ...(payload ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) } : {})
    });
    return { status: response.status, body: await response.json() };
  };
}

test('provides localized geography with coherent industry, province and city filters', async context => {
  const request = await fixture(context);
  const { body: bootstrap } = await request('/api/bootstrap');
  assert.deepEqual(bootstrap.industries.map(industry => industry.id), ['furniture', 'electronics']);
  const provinces = new Set(bootstrap.geography.provinces.map(province => province.id));
  const cities = new Map(bootstrap.geography.cities.map(city => [city.id, city.provinceId]));
  const overseas = new Map(bootstrap.geography.overseasCities.map(city => [city.id, city]));
  const talent = bootstrap.people.filter(person => person.countryId);
  assert.equal(overseas.size, 12);
  assert.equal(talent.length, 20);
  assert.equal(new Set(talent.map(person => person.countryId)).size, 11);
  assert.equal(new Set(talent.map(person => person.lat + ',' + person.lon)).size, talent.length);
  for (const person of talent) {
    const city = overseas.get(person.cityId);
    assert.equal(person.countryId, city.countryId);
    assert.ok(Number.isFinite(person.lat) && Number.isFinite(person.lon));
    assert.ok(person.simulated && person.en.bio && person.en.address);
    assert.equal(cities.has(person.cityId), false);
  }
  for (const factory of bootstrap.factories.filter(item => !item.countryId)) {
    assert.equal(cities.get(factory.cityId), factory.provinceId);
    assert.equal(provinces.has(factory.provinceId), true);
    assert.ok(Number.isFinite(factory.lat) && Number.isFinite(factory.lon));
    assert.ok(factory.en.name && factory.en.product);
  }
  const { body: foshan } = await request('/api/factories?industry=furniture&provinceId=guangdong&cityId=foshan');
  assert.equal(foshan.length, 10);
  const { body: shenzhen } = await request('/api/factories?industry=electronics&provinceId=guangdong&cityId=shenzhen');
  assert.equal(shenzhen.length, 4);
  const { body: query } = await request('/api/factories?industry=electronics&q=Shenzhen+PCB');
  assert.deepEqual(query.map(factory => factory.id), ['yuntu']);
});

test('filters overseas factories by country, city, industry and bilingual keywords', async context => {
  const request = await fixture(context);
  const { body: bootstrap } = await request('/api/bootstrap');
  const overseas = bootstrap.factories.filter(factory => factory.countryId);
  assert.equal(overseas.length, 10);
  assert.equal(new Set(overseas.map(factory => factory.countryId)).size, 8);
  for (const factory of overseas) {
    const city = bootstrap.geography.overseasCities.find(place => place.id === factory.cityId);
    assert.equal(factory.countryId, city.countryId);
    assert.ok(Number.isFinite(factory.lat) && Number.isFinite(factory.lon));
    assert.ok(factory.label.includes(city.country) && factory.en.label.includes(city.en.country));
    assert.ok(factory.simulated && factory.en.summary && factory.contact.endsWith('@factory.example'));
  }
  const { body: german } = await request('/api/factories?countryId=DE&cityId=berlin');
  assert.deepEqual(german.map(factory => factory.industry).sort(), ['electronics', 'furniture']);
  const { body: dubai } = await request('/api/factories?industry=furniture&q=' + encodeURIComponent('阿联酋 沙发'));
  assert.deepEqual(dubai.map(factory => factory.id), ['creek-hospitality']);
  const { body: berlin } = await request('/api/factories?industry=electronics&q=Berlin+gateway');
  assert.deepEqual(berlin.map(factory => factory.id), ['spree-control']);
  const { status, body: brief } = await request('/api/opportunities', 'POST', {
    ownerType: '厂家', factoryId: berlin[0].id, type: '项目合作', focus: 'export',
    title: '核对网关日语包装', overview: '希望找能审校日语标签的伙伴。'
  });
  assert.equal(status, 201);
  assert.equal(brief.countryId, 'DE');
  assert.equal(brief.cityId, 'berlin');
  assert.equal(brief.en.address, berlin[0].en.address);
});

test('places new hardware and legacy custom factories on the correct city', async context => {
  const legacyFactory = {
    id: 'legacy', name: '旧厂家', district: '乐从', category: '商用家具',
    product: '餐椅', summary: '旧数据', label: '顺德 · 乐从', x: 36, y: 49
  };
  const request = await fixture(context, {
    factories: [legacyFactory], favorites: [], conversations: {}, posts: [], profile: {}
  });
  const { body: bootstrap } = await request('/api/bootstrap');
  const restored = bootstrap.factories.find(factory => factory.id === legacyFactory.id);
  assert.equal(restored.cityId, 'foshan');
  assert.equal(restored.industry, 'furniture');
  assert.equal(restored.en.label, 'Shunde · Lecong');

  const draft = {
    name: '测试硬件', cityId: 'shenzhen', category: '零部件', industry: 'electronics',
    product: '订制连接器', summary: '用于演示', contact: 'test@example.test'
  };
  const { status, body: created } = await request('/api/factories', 'POST', draft);
  assert.equal(status, 201);
  assert.equal(created.district, '深圳');
  assert.equal(created.cityId, 'shenzhen');
  assert.equal(created.industry, 'electronics');
  const mismatch = await request('/api/factories', 'POST', { ...draft, industry: 'furniture' });
  assert.equal(mismatch.status, 400);
});

test('validates the member country and preserves simulated verification during profile edits', async context => {
  const request = await fixture(context);
  const { body: bootstrap } = await request('/api/bootstrap');
  assert.equal(bootstrap.members.some(member => member.id === 'local-member'), false);
  assert.equal((await request('/api/profile/verify', 'POST', { country: 'incorrect' })).status, 400);
  const { status, body: verification } = await request('/api/profile/verify', 'POST', { country: 'US' });
  assert.equal(status, 200);
  assert.deepEqual(verification.profile.verification, { country: 'US', verified: true, simulated: true });
  const member = verification.members.find(member => member.id === 'local-member');
  const country = bootstrap.geography.countries.find(country => country.id === 'US');
  assert.equal(member.lat, country.lat);
  assert.equal(member.lon, country.lon);

  const renamed = '新姓名（模拟）';
  const { body: edited } = await request('/api/profile', 'PUT', { ...verification.profile, name: renamed });
  assert.equal(edited.en.name, undefined);
  assert.ok(edited.en.role);
  assert.equal(edited.verification.country, 'US');
  const { body: continued } = await request('/api/bootstrap');
  assert.equal(continued.members.find(member => member.id === 'local-member').name, renamed);

  await request('/api/reset', 'POST', { confirm: true });
  const { body: reset } = await request('/api/bootstrap');
  assert.equal(reset.profile.verification, undefined);
  assert.equal(reset.members.some(member => member.id === 'local-member'), false);
});
