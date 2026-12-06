import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { io } from 'socket.io-client';
import { createApp } from '../server.js';
import { dubaiExample } from '../public/procurements.js';
import { demoPlaybackRate, playDemoSteps } from '../public/buyer-demo.js';

test('waits for evaluator navigation and reviews completed steps without replaying their actions', async () => {
  assert.equal(demoPlaybackRate, 0.8);
  const previous = new EventTarget();
  const next = new EventTarget();
  const actions = [];
  const progress = [];
  const reviews = [];
  let completeStep;
  const afterStep = () => new Promise(resolve => { completeStep = resolve; });
  const step = label => ({ label, run: () => actions.push(label) });
  let completed = afterStep();
  playDemoSteps([step('inquiry'), step('route'), step('confirmation')], { previous, next }, {
    onStep: entry => progress.push(entry), onWait: () => {},
    onReview: ({ number }, reviewing) => { reviews.push([number, reviewing]); completeStep(); },
    onError: assert.fail
  });
  assert.equal(next.disabled, true);
  next.dispatchEvent(new Event('click'));
  await completed;
  assert.deepEqual(actions, ['inquiry']);
  assert.equal(previous.disabled, true);
  assert.equal(next.disabled, false);
  completed = afterStep();
  next.dispatchEvent(new Event('click'));
  assert.equal(next.disabled, true);
  next.dispatchEvent(new Event('click'));
  await completed;
  assert.deepEqual(actions, ['inquiry', 'route']);
  previous.dispatchEvent(new Event('click'));
  assert.equal(previous.disabled, true);
  next.dispatchEvent(new Event('click'));
  assert.deepEqual(actions, ['inquiry', 'route']);
  completed = afterStep();
  next.dispatchEvent(new Event('click'));
  await completed;
  assert.equal(next.disabled, true);
  previous.dispatchEvent(new Event('click'));
  next.dispatchEvent(new Event('click'));
  assert.deepEqual(progress.map(({ number, total }) => [number, total]), [[1, 3], [2, 3], [3, 3]]);
  assert.deepEqual(actions, ['inquiry', 'route', 'confirmation']);
  assert.deepEqual(reviews, [[1, false], [2, false], [1, true], [2, false], [3, false], [2, true], [3, false]]);
  assert.equal(next.disabled, true);
});

test('rehearses the real inquiry, visit and chat APIs in isolated workspaces', { timeout: 10_000 }, async context => {
  const folder = await mkdtemp(join(tmpdir(), 'factory-rehearsal-'));
  const stateFile = join(folder, 'state.json');
  const state = JSON.stringify({ favorites: ['zhiwu'] });
  await writeFile(stateFile, state);
  let emails = 0;
  const server = createApp({
    stateFile, localDemoWorkspace: true, now: () => new Date('2026-12-03T00:00:00Z'),
    visitMailer: () => { emails++; return 'submitted'; }
  });
  const sockets = [];
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  context.after(async () => {
    sockets.forEach(socket => socket.disconnect());
    await new Promise(resolve => server.close(resolve));
    await rm(folder, { recursive: true });
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  const scope = '/rehearsal/' + randomUUID();
  const separateScope = '/rehearsal/' + randomUUID();
  const get = (path, headers) => fetch(base + path, { headers });
  async function api(path, { method = 'GET', input, cookie, workspace = scope } = {}) {
    const response = await fetch(base + workspace + '/api/' + path, { method,
      headers: { ...(cookie && { Cookie: cookie }), ...(input && { 'Content-Type': 'application/json' }) },
      ...(input && { body: JSON.stringify(input) })
    });
    assert.ok(response.ok, path + ': ' + response.status + ' ' + await response.clone().text());
    return { response, data: await response.json() };
  }
  const post = (path, input, cookie) => api(path, { method: 'POST', input, cookie });

  assert.equal((await get(scope + '/api/bootstrap')).status, 404);
  assert.equal((await get(scope + '/', { Origin: 'https://other.example' })).status, 403);
  const home = await (await get(scope + '/')).text();
  assert.match(home, /id="buyer-demo-open"/);
  assert.doesNotMatch(home, /<dialog id="buyer-demo"/);
  assert.equal((await get('/buyer-demo.js')).status, 200);
  const bootstrap = (await api('bootstrap')).data;
  assert.equal(bootstrap.profile.name, 'Samira Khan');
  assert.deepEqual(bootstrap.favorites, []);
  assert.deepEqual((await api('bootstrap', { workspace: '' })).data.favorites, ['zhiwu']);
  assert.equal((await api('chat')).data.user.name, 'Samira Khan');
  assert.equal((await api('chat?entry=invite')).data.user, null);
  const { data: parsed } = await post('procurements/parse', { source: dubaiExample });
  assert.equal(parsed.criteria.quantity, 100);
  const supplierIds = ['zhiwu', 'liangmu', 'beijiao-chair', 'lunjiao-chair', 'longjiang-chair', 'daliang-chair'];
  const criteria = { ...parsed.criteria, supplierCity: 'foshan' };
  const { data: preview } = await post('procurements/preview', { source: dubaiExample, criteria });
  assert.equal(preview.candidates.length, 7);
  assert.equal(preview.candidates.find(item => item.factory.id === 'puyan').moqStatus, 'above');
  assert.ok(preview.notes.length > 1);
  const { data: list } = await post('procurements/save', {
    source: dubaiExample, criteria: { ...criteria, quantity: 95 }, notes: preview.notes,
    selectedIds: [...supplierIds, 'puyan']
  });
  assert.deepEqual(list.selectedIds, supplierIds);
  const requirement = 'Please prepare a 460 mm sample chair and two leather swatches.';
  const { data: plan } = await post('visit-plans', {
    cityId: 'foshan', count: 6, startDate: '2026-12-10', endDate: '2026-12-20',
    topic: 'Chairs and seating', requirement, language: 'en', procurementId: list.id
  });
  assert.equal(plan.name, '方案1');
  assert.equal(plan.stops.length, 6);
  assert.equal(new Set(plan.stops.map(stop => stop.date)).size, 6);
  assert.equal(plan.purchase.quantity, 95);
  assert.ok(plan.stops.every(stop => stop.channel === 'demo'));
  const stops = plan.stops.map((stop, index) => index === 1 ? { ...stop, time: '14:30' } : stop);
  const { data: visit } = await post('visit-plans/' + plan.id + '/send', { stops });
  assert.ok(visit.stops.every(stop => stop.status === 'simulated'));
  assert.equal(visit.stops[1].time, '14:30');
  const { data: { threadId } } = await post('chat/threads', { planId: visit.id, factoryId: 'zhiwu' });
  const threadPath = 'chat/threads/' + threadId;
  const ownerSocket = io(base, { path: scope + '/socket.io', reconnection: false });
  sockets.push(ownerSocket);
  await once(ownerSocket, 'connect');
  const { data: opened } = await api(threadPath);
  assert.equal(opened.role, 'owner');
  assert.equal(opened.members.find(member => member.role === 'factory').name, '织物家具制造');
  assert.match(opened.messages[0].text, /Quantity: 95/);
  assert.ok(opened.messages[0].text.includes(requirement));
  const delivery = once(ownerSocket, 'chat:changed');
  const inquiry = { text: 'Can we visit at 10:00?', nonce: randomUUID() };
  const { data: posted } = await post(threadPath + '/messages', inquiry);
  assert.deepEqual(await delivery, [threadId]);
  await post(threadPath + '/messages', inquiry);
  const { data: group } = await api(threadPath);
  assert.equal(group.messages.length, 3);
  assert.equal(group.messages[1].id, posted.id);
  assert.match(group.messages[2].text, /still suitable/);
  assert.equal(group.visit.status, 'pending');
  await post(threadPath + '/messages', { text: 'That time works for us.', nonce: randomUUID() });
  const { data: confirmed } = await api(threadPath);
  assert.equal(confirmed.role, 'owner');
  assert.equal(confirmed.visit.status, 'confirmed');
  assert.equal(confirmed.messages.length, 5);
  assert.equal(confirmed.messages[4].from, confirmed.members.find(member => member.role === 'factory').id);

  assert.equal((await get(separateScope + '/')).status, 200);
  assert.deepEqual((await api('chat', { workspace: separateScope })).data.threads, []);
  assert.deepEqual((await api('procurements', { workspace: '' })).data, []);
  assert.deepEqual((await api('visit-plans', { workspace: '' })).data, []);
  assert.equal(await readFile(stateFile, 'utf8'), state);
  assert.equal(emails, 0);
});
