import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApp } from '../server.js';
import { createVisitMailer } from '../visit-delivery.js';

const clock = () => new Date('2026-12-01T03:00:00Z');
const example = {
  cityId: 'foshan', startDate: '2026-12-10', endDate: '2026-12-20',
  count: 7, topic: '皮质家具', requirement: '请准备色卡和打样报价。'
};

async function fixture(context, visitMailer, localDemoWorkspace = false) {
  const folder = await mkdtemp(join(tmpdir(), 'factory-visit-test-'));
  const stateFile = join(folder, 'state.json');
  await writeFile(stateFile, '{}');
  let server;
  const request = async (path, payload, cookie) => {
    const response = await fetch('http://127.0.0.1:' + server.address().port + path, {
      headers: { ...(cookie && { Cookie: cookie }), ...(payload && { 'Content-Type': 'application/json' }) },
      ...(payload && { method: 'POST', body: JSON.stringify(payload) })
    });
    return { status: response.status, body: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
  };
  const close = () => new Promise(resolve => server?.close(resolve));
  async function start() {
    if (server) await close();
    server = createApp({ stateFile, now: clock, visitMailer, localDemoWorkspace });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  }
  context.after(async () => {
    await close();
    await rm(folder, { recursive: true });
  });
  await start();
  return { request, restart: start };
}

test('plans seven distinct Foshan leather visits within the window and reports shortages', async context => {
  const { request } = await fixture(context, null);
  const planned = await request('/api/visit-plans', example);
  assert.equal(planned.status, 201);
  const { stops, eligibleCount, availableSlots, timeZone } = planned.body;
  assert.equal(timeZone, 'Asia/Shanghai');
  assert.equal(eligibleCount, 7);
  assert.equal(availableSlots, 22);
  assert.equal(new Set(stops.map(stop => stop.factoryId)).size, 7);
  assert.equal(new Set(stops.map(stop => stop.date)).size, 7);
  assert.ok(stops.every(stop => stop.date >= example.startDate && stop.date <= example.endDate));
  assert.ok(stops.every(stop => stop.channel === 'demo' && Number.isFinite(stop.lat) && Number.isFinite(stop.lon)));
  assert.ok(!stops.some(stop => ['hefang', 'fangjian'].includes(stop.factoryId)));
  const short = await request('/api/visit-plans', { ...example, startDate: '2026-12-01', endDate: '2026-12-01' });
  assert.equal(short.body.availableSlots, 1);
  assert.deepEqual(short.body.stops.map(stop => stop.time), ['14:30']);
  const empty = await request('/api/visit-plans', { ...example, cityId: 'shenzhen' });
  assert.deepEqual(empty.body.stops, []);
  for (const invalid of [{ startDate: '2026-02-30' }, { startDate: '2026-11-30' }, {
    endDate: '2027-03-01'
  }, { count: 13 }, { topic: '' }]) {
    assert.equal((await request('/api/visit-plans', { ...example, ...invalid })).status, 400);
  }
});

test('validates the edited slots, writes only selected demo messages, and persists exactly one batch', async context => {
  const { request, restart } = await fixture(context, null);
  const { body: plan } = await request('/api/visit-plans', example);
  const endpoint = '/api/visit-plans/' + plan.id + '/send';
  const [firstStop, secondStop, excludedStop] = plan.stops;
  const first = { factoryId: firstStop.factoryId, date: '2026-12-19', time: '11:15' };
  const second = { factoryId: secondStop.factoryId, date: '2026-12-13', time: '14:10' };
  assert.deepEqual((await request('/api/visit-plans')).body, []);
  assert.deepEqual((await request('/api/conversations/' + first.factoryId)).body, []);
  for (const invalid of [
    [{ ...first, factoryId: 'hefang' }], [{ ...first, date: '2026-12-21' }],
    [first, { ...second, date: first.date, time: first.time }], [first, first], [{ ...first, time: '25:15' }]
  ]) {
    assert.equal((await request(endpoint, { stops: invalid })).status, 400);
  }
  const payload = { stops: [first, second] };
  const submissions = await Promise.all([request(endpoint, payload), request(endpoint, payload)]);
  assert.deepEqual(submissions[0], submissions[1]);
  assert.deepEqual(submissions[0].body.stops.map(stop => stop.factoryId), [second.factoryId, first.factoryId]);
  assert.ok(submissions[0].body.stops.every(stop => stop.status === 'simulated'));
  await restart();
  assert.deepEqual((await request(endpoint, payload)).body, submissions[0].body);
  assert.equal((await request('/api/visit-plans')).body.length, 1);
  const messages = (await request('/api/conversations/' + first.factoryId)).body;
  assert.equal(messages.length, 1);
  assert.match(messages[0].text, /2026-12-19 11:15/);
  assert.match(messages[0].text, /请准备色卡和打样报价/);
  assert.doesNotMatch(messages[0].text, /2026-12-13|14:10/);
  assert.deepEqual((await request('/api/conversations/' + excludedStop.factoryId)).body, []);
});

async function addFactory(request, name, contact) {
  const { body } = await request('/api/factories', {
    name, contact, district: '乐从', category: '软体家具', product: '葡萄紫皮质沙发',
    summary: '可看样', visits: true
  });
  return body.id;
}

test('isolates each real email, reports unavailable recipients, and reuses the send key on retry', async context => {
  const calls = [];
  const visitMailer = createVisitMailer({
    apiKey: 'test-key', from: 'visit@verified.example', replyTo: 'organizer@verified.example',
    fetcher: async (url, options) => {
      const messages = JSON.parse(options.body);
      calls.push({ url, messages, key: options.headers['Idempotency-Key'] });
      if (calls.length === 1) return new Response('', { status: 503 });
      return Response.json({ data: messages.map((mail, index) => ({ id: 'mail-' + index })) });
    }
  });
  const { request } = await fixture(context, visitMailer);
  const first = await addFactory(request, '紫色样品厂一', 'one@mock-supplier.com');
  const second = await addFactory(request, '紫色样品厂二', 'two@mock-supplier.com');
  const unavailable = await addFactory(request, '紫色样品厂三', '企业微信：示例');
  const { body: plan } = await request('/api/visit-plans', { ...example, topic: '葡萄紫皮质沙发', count: 3, language: 'en' });
  const endpoint = '/api/visit-plans/' + plan.id + '/send';
  const { body: uncertain } = await request(endpoint, { stops: plan.stops });
  assert.equal(uncertain.canRetry, true);
  assert.equal(uncertain.stops.find(stop => stop.factoryId === unavailable).status, 'unavailable');
  assert.deepEqual(uncertain.stops.filter(stop => stop.channel === 'email').map(stop => stop.status), ['unknown', 'unknown']);
  const repeated = await Promise.all([request(endpoint, { retry: true }), request(endpoint, { retry: true })]);
  assert.ok(repeated.every(res => res.status === 200 && res.body.emailStatus === 'submitted'));
  assert.deepEqual(calls[0], calls[1]);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, 'https://api.resend.com/emails/batch');
  const [firstMail, secondMail] = calls[1].messages;
  assert.deepEqual(firstMail.to, ['one@mock-supplier.com']);
  assert.deepEqual(secondMail.to, ['two@mock-supplier.com']);
  assert.equal(firstMail.reply_to, 'organizer@verified.example');
  const dateOf = id => plan.stops.find(stop => stop.factoryId === id).date;
  assert.ok(firstMail.text.includes(dateOf(first)) && !firstMail.text.includes(dateOf(second)));
  assert.ok(secondMail.text.includes(dateOf(second)) && !secondMail.text.includes(dateOf(first)));
  assert.match(firstMail.text, /Visit requirements/);
  assert.equal((await request('/api/conversations/' + first)).body.length, 0);
  assert.equal((await request('/api/visit-plans')).body[0].canRetry, false);
});

test('shows a real address without mailer configuration as unavailable', async context => {
  const { request } = await fixture(context, null);
  const factoryId = await addFactory(request, '不可发送的紫色样品厂', 'name@supplier.com');
  const { body: plan } = await request('/api/visit-plans', { ...example, topic: '葡萄紫皮质沙发', count: 1 });
  assert.equal(plan.stops[0].factoryId, factoryId);
  assert.equal(plan.stops[0].channel, 'unavailable');
  assert.equal((await request('/api/visit-plans/' + plan.id + '/send', { stops: plan.stops })).status, 400);
  assert.deepEqual((await request('/api/visit-plans')).body, []);
});

test('opens demo visit planning without the organizer but blocks real email', async context => {
  const attempted = [];
  const { request } = await fixture(context, plan => { attempted.push(plan); return 'unknown'; }, true);
  const emailFactory = await addFactory(request, '葡萄紫沙发工坊', 'visits@upholstery-workshop.com');
  const demoFactory = await addFactory(request, '葡萄紫沙发示例厂', 'visits@factory.example');
  const { body: draft } = await request('/api/visit-plans', { ...example, topic: '葡萄紫皮质沙发', count: 2 });
  const send = '/api/visit-plans/' + draft.id + '/send';
  assert.equal((await request(send, { stops: draft.stops })).status, 403);
  const owner = await request('/api/chat/owner', { name: 'Organizer' });
  assert.equal(owner.status, 201);
  assert.equal((await request(send, { stops: draft.stops })).status, 403);
  const stop = draft.stops.find(item => item.factoryId === demoFactory);
  const simulation = await request(send, { stops: [stop] });
  assert.equal(simulation.status, 200);
  assert.ok(simulation.body.stops.every(item => item.status === 'simulated' && item.factoryId !== emailFactory));
  assert.deepEqual(attempted, []);
  const { body: emailDraft } = await request('/api/visit-plans', { ...example, topic: '葡萄紫皮质沙发', count: 2 });
  const emailSend = '/api/visit-plans/' + emailDraft.id + '/send';
  const emailed = await request(emailSend, { stops: emailDraft.stops }, owner.cookie);
  assert.equal(emailed.body.emailStatus, 'unknown');
  assert.equal((await request(emailSend, { retry: true, stops: [] })).status, 403);
  assert.equal(attempted.length, 1);
});
