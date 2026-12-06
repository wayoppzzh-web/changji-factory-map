import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApp } from '../server.js';

async function fixture(context) {
  const folder = await mkdtemp(join(tmpdir(), 'factory-map-test-'));
  const stateFile = join(folder, 'state.json');
  const server = createApp({ stateFile });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  context.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(folder, { recursive: true });
  });
  return {
    stateFile,
    request: (path, method = 'GET', data) => fetch(base + path, {
      method,
      ...(data ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {})
    }),
    base
  };
}

test('serves the demo, its mock data and filtered factories', async context => {
  const { request } = await fixture(context);
  const homepage = await request('/');
  assert.equal(homepage.status, 200);
  assert.match(await homepage.text(), /全球产业合作平台/);
  const bootstrap = await (await request('/api/bootstrap')).json();
  assert.equal(bootstrap.factories.filter(factory => factory.cityId === 'foshan' && factory.industry === 'furniture').length, 10);
  assert.equal(bootstrap.opportunities.length, 15);
  const query = new URLSearchParams({ q: '餐椅', category: '商用家具' });
  const matches = await (await request('/api/factories?' + query)).json();
  assert.ok(matches.some(item => item.id === 'zhiwu'));
  assert.ok(matches.every(item => item.category === '商用家具'));
});

test('places location search over the map and folds secondary controls into disclosures', async context => {
  const { request } = await fixture(context);
  const homepage = await (await request('/')).text();
  assert.match(homepage, /class="map-top">\s*<div class="geo-search">\s*<form id="place-search"/);
  assert.match(homepage, /<details id="category-menu"[^>]*>\s*<summary id="category-toggle"/);
  assert.match(homepage, /<details id="account-menu"[^>]*>[\s\S]*?<button id="profile-open"/);
  assert.doesNotMatch(homepage, /<details[^>]+\bopen\b/);
  assert.match(homepage, /<link rel="stylesheet" href="\/progressive-disclosure\.css">/);
  const script = await (await request('/app.js')).text();
  assert.match(script, /<details class="factory-section" id="factory-chat">/);
  assert.doesNotMatch(script, /<details class="factory-section"[^>]*\bopen\b/);
});

test('publishes a mapped personal profile and exposes only the published PDF download', async context => {
  const { request } = await fixture(context);
  const pdf = Buffer.from('%PDF-1.4\n% Synthetic test fixture\n%%EOF\n');
  const initial = {
    name: '小宁（模拟）', role: '设计师', cityId: 'shenzhen', bio: '可以参与原型设计。',
    address: '南山 · 示例街区', lat: 22.53, lon: 113.94,
    resume: { name: '小宁-简历.pdf', data: pdf.toString('base64') }
  };
  const saved = await request('/api/profile', 'PUT', initial);
  assert.equal(saved.status, 200);
  const privateProfile = await saved.json();
  assert.equal(privateProfile.resumeName, initial.resume.name);
  assert.equal(privateProfile.resume, undefined);
  assert.equal(privateProfile.resumeUrl, '');
  const privateBootstrap = await (await request('/api/bootstrap')).json();
  assert.ok(privateBootstrap.people.some(person => person.id === 'rui-fang'));
  assert.equal(privateBootstrap.people.some(person => person.id === 'local-member'), false);
  assert.equal(privateBootstrap.profile.resume, undefined);
  assert.equal((await request('/api/profile/resume')).status, 404);

  const rejected = await request('/api/profile', 'PUT', {
    ...initial, resume: { name: 'invalid.pdf', data: Buffer.from('<html>').toString('base64') }
  });
  assert.equal(rejected.status, 400);
  const oversized = await request('/api/profile', 'PUT', {
    ...initial, resume: { name: 'oversized.pdf', data: Buffer.alloc(2 * 1024 * 1024 + 1).toString('base64') }
  });
  assert.equal(oversized.status, 413);

  const published = await request('/api/profile', 'PUT', { ...privateProfile, published: true });
  assert.equal(published.status, 200);
  const bootstrap = await (await request('/api/bootstrap')).json();
  const publicProfile = bootstrap.people.find(person => person.id === 'local-member');
  assert.equal(publicProfile.address, initial.address);
  assert.equal(publicProfile.cityId, 'shenzhen');
  assert.equal(publicProfile.provinceId, 'guangdong');
  assert.equal(publicProfile.lat, initial.lat);
  assert.equal(publicProfile.lon, initial.lon);
  assert.equal(publicProfile.resume, undefined);

  const download = await request(publicProfile.resumeUrl);
  assert.equal(download.status, 200);
  assert.equal(download.headers.get('content-type'), 'application/pdf');
  assert.match(download.headers.get('content-disposition'), /^attachment/);
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), pdf);
  const requestDraft = {
    ownerType: '个人', type: '项目合作', district: '乐从', title: '找硬件同伴', detail: '一起做外壳原型'
  };
  const post = await (await request('/api/opportunities', 'POST', requestDraft)).json();
  assert.equal(post.profile.bio, initial.bio);
  assert.equal(post.profile.resume, undefined);
  assert.equal(post.profile.address, undefined);

  await request('/api/profile', 'PUT', { ...privateProfile, published: false });
  assert.equal((await request(publicProfile.resumeUrl)).status, 404);
  const unpublished = await (await request('/api/bootstrap')).json();
  assert.equal(unpublished.people.some(person => person.id === 'local-member'), false);
});

test('keeps company address and project overview tied to its mapped industry', async context => {
  const { request } = await fixture(context);
  const bootstrap = await (await request('/api/bootstrap')).json();
  const cities = new Set(bootstrap.opportunities
    .filter(post => post.type === '项目合作' && post.factoryId && post.overview === post.detail)
    .map(post => post.cityId));
  assert.deepEqual(cities, new Set(['foshan', 'shenzhen', 'dongguan']));

  const company = {
    name: '连接部件公司', cityId: 'dongguan', industry: 'electronics', category: '零部件',
    product: '小型连接器', summary: '面向工业客户', contact: 'test@fixture.example',
    address: '松山湖 · 示例园区', lat: 22.97, lon: 113.8
  };
  const invalidPin = await request('/api/factories', 'POST', { ...company, lat: 95 });
  assert.equal(invalidPin.status, 400);
  const registered = await request('/api/factories', 'POST', company);
  assert.equal(registered.status, 201);
  const newCompany = await registered.json();
  assert.equal(newCompany.address, company.address);
  assert.equal(newCompany.lat, company.lat);
  const project = {
    ownerType: '厂家', factoryId: newCompany.id, type: '项目合作',
    title: '连接器原型验证', overview: '寻找硬件测试搭档，一起验证三个原型。'
  };
  const published = await request('/api/opportunities', 'POST', project);
  assert.equal(published.status, 201);
  const overview = await published.json();
  assert.equal(overview.overview, project.overview);
  assert.equal(overview.factoryId, newCompany.id);
  assert.equal(overview.cityId, company.cityId);
  assert.equal(overview.lon, company.lon);
  assert.equal(overview.focus, 'upgrade');
  assert.equal(overview.deliverable, '');
});

test('lists and persists outsourcing direction and optional delivery text for companies', async context => {
  const { request, stateFile } = await fixture(context);
  const bootstrap = await (await request('/api/bootstrap')).json();
  assert.deepEqual(bootstrap.outsourcingFocuses.map(focus => focus.id), ['upgrade', 'export']);
  const exports = bootstrap.opportunities.filter(post => post.focus === 'export');
  assert.ok(exports.length >= 3);
  assert.ok(exports.every(post => post.deliverable && post.en.deliverable));
  assert.ok(bootstrap.opportunities.every(post =>
    post.ownerType === '厂家' ? ['export', 'upgrade'].includes(post.focus)
      : post.publisherId ? post.focus === 'export' : post.focus === undefined
  ));

  const draft = {
    ownerType: '厂家', factoryId: 'zhiwu', type: '项目合作', focus: 'export',
    title: '面料英文说明', detail: '整理产品图片并翻译面料名。'
  };
  assert.equal((await request('/api/opportunities', 'POST', { ...draft, focus: 'invalid' })).status, 400);
  assert.equal((await request('/api/opportunities', 'POST', { ...draft, deliverable: '示'.repeat(241) })).status, 400);
  const created = await request('/api/opportunities', 'POST', { ...draft, deliverable: ' 英文样品清单 ' });
  assert.equal(created.status, 201);
  const post = await created.json();
  assert.equal(post.focus, 'export');
  assert.equal(post.deliverable, '英文样品清单');
  const stored = JSON.parse(await readFile(stateFile, 'utf8'));
  assert.equal(stored.posts.find(item => item.id === post.id).deliverable, '英文样品清单');

  const personal = await request('/api/opportunities', 'POST', {
    ownerType: '个人', district: '乐从', type: '采购', title: '个人采购',
    detail: '先看样', focus: 'export', deliverable: '不用于个人采购'
  });
  assert.equal(personal.status, 201);
  const purchase = await personal.json();
  assert.equal(purchase.focus, undefined);
  assert.equal(purchase.deliverable, undefined);
});

test('lists bilingual offshore briefs at the publishers’ locations and supports simulated inquiries', async context => {
  const { request } = await fixture(context);
  const { people, opportunities } = await (await request('/api/bootstrap')).json();
  const overseas = opportunities.filter(post => post.countryId);
  assert.equal(overseas.length, 6);
  assert.equal(new Set(overseas.map(post => post.countryId)).size, 6);
  assert.deepEqual(opportunities.slice(0, overseas.length), overseas);
  for (const post of overseas) {
    const publisher = people.find(person => person.id === post.publisherId);
    assert.equal(post.focus, 'export');
    assert.equal(post.simulated, true);
    assert.equal(post.cityId, publisher.cityId);
    assert.equal(post.countryId, publisher.countryId);
    assert.equal(post.lat, publisher.lat);
    assert.equal(post.lon, publisher.lon);
    assert.equal(post.address, publisher.address);
    assert.equal(post.en.address, publisher.en.address);
    assert.equal(post.en.overview, post.en.detail);
    assert.ok(post.en.title && post.en.deliverable);
  }
  const reply = await request('/api/conversations/' + overseas[0].id, 'POST', {
    text: 'Can we discuss your project requirements?', quoteId: 'summary'
  });
  assert.equal(reply.status, 201);
  const messages = await reply.json();
  assert.equal(messages[0].quote.label, overseas[0].profile.bio);
  assert.ok(messages[1].en.text.includes(overseas[0].en.detail));
});

test('validates and persists publication, shop links, profile and favorites', async context => {
  const { request, stateFile } = await fixture(context);
  const profile = { name: '小周（模拟）', district: '龙江', role: '设计师', bio: '可设计皮质椅', portfolio: 'https://sample.example/portfolio' };
  assert.equal((await request('/api/profile', 'PUT', profile)).status, 200);
  const draft = {
    name: '小周家具（模拟）', district: '龙江', category: '软体家具', product: '皮质椅',
    summary: '支持定制', contact: 'team@example.test', shopName: '淘宝', shopUrl: 'https://sample.example/shop',
    custom: true
  };
  assert.equal((await request('/api/factories', 'POST', { ...draft, shopUrl: 'javascript:alert(1)' })).status, 400);
  const registration = await request('/api/factories', 'POST', draft);
  assert.equal(registration.status, 201);
  const factory = await registration.json();
  assert.equal(factory.shops[0].url, draft.shopUrl);
  const factoryPost = await request('/api/opportunities', 'POST', {
    ownerType: '厂家', type: '招聘', factoryId: factory.id, title: '找设计师', detail: '按周合作'
  });
  assert.equal(factoryPost.status, 201);
  assert.equal((await factoryPost.json()).owner, draft.name);
  const personalPost = await request('/api/opportunities', 'POST', {
    ownerType: '个人', type: '采购', district: '龙江', title: '酒店餐椅', detail: '先打样'
  });
  assert.equal(personalPost.status, 201);
  assert.equal((await personalPost.json()).profile.bio, profile.bio);
  await request('/api/favorites/' + factory.id, 'PUT', { saved: true });
  const saved = await (await request('/api/favorites/' + factory.id, 'PUT', { saved: true })).json();
  assert.deepEqual(saved.favorites, [factory.id]);
  assert.deepEqual(JSON.parse(await readFile(stateFile, 'utf8')).favorites, [factory.id]);
});

test('supports image and biography quotes without applying a sample translation to other input', async context => {
  const { request } = await fixture(context);
  const product = await request('/api/conversations/zhiwu', 'POST', {
    text: 'Can I choose a different leather and order 50 chairs for the first batch?', quoteId: 'product'
  });
  assert.equal(product.status, 201);
  const messages = await product.json();
  assert.equal(messages[0].quote.image, '/images/studio.jpg');
  assert.match(messages[0].translation, /50 把/);
  assert.match(messages[1].text, /50 件/);
  const freeText = await request('/api/conversations/zhiwu', 'POST', { text: 'Can I order 17 chairs?' });
  assert.equal((await freeText.json())[2].translation, '');
  const personal = await request('/api/conversations/hotel-chairs', 'POST', {
    text: 'Can we discuss your project requirements?', quoteId: 'summary'
  });
  assert.equal(personal.status, 201);
  assert.match((await personal.json())[0].quote.label, /酒店/);
  const invalid = await request('/api/conversations/hotel-chairs', 'POST', { text: 'Hi', quoteId: 'product' });
  assert.equal(invalid.status, 400);
});

test('serves the video sample and supports local reset with confirmation', async context => {
  const { base, request } = await fixture(context);
  const media = await (await request('/api/media/preview', 'POST', { factoryId: 'zhiwu' })).json();
  assert.equal(media.simulated, true);
  const video = await fetch(base + media.url, { headers: { Range: 'bytes=0-31' } });
  assert.equal(video.status, 206);
  assert.equal(video.headers.get('content-type'), 'video/mp4');
  assert.equal((await video.arrayBuffer()).byteLength, 32);
  await request('/api/favorites/zhiwu', 'PUT', { saved: true });
  assert.equal((await request('/api/reset', 'POST', { confirm: false })).status, 400);
  assert.equal((await request('/api/reset', 'POST', { confirm: true })).status, 200);
  const state = await (await request('/api/bootstrap')).json();
  assert.deepEqual(state.favorites, []);
  assert.equal(state.factories.filter(factory => factory.cityId === 'foshan' && factory.industry === 'furniture').length, 10);
});
