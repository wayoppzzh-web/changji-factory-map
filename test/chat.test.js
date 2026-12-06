import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { io } from 'socket.io-client';
import { createApp } from '../server.js';

async function fixture(context, localDemoWorkspace = false) {
  const folder = await mkdtemp(join(tmpdir(), 'factory-chat-test-'));
  const sockets = new Set();
  let server;
  let url;
  let time = Date.parse('2026-12-01T03:00:00Z');
  async function stop() {
    for (const socket of sockets) socket.disconnect();
    sockets.clear();
    if (server) await new Promise(resolve => server.close(resolve));
  }
  async function start() {
    await stop();
    server = createApp({ stateFile: join(folder, 'state.json'), now: () => new Date(time), visitMailer: null, localDemoWorkspace });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    url = 'http://127.0.0.1:' + server.address().port;
  }
  function browser() {
    let cookie = '';
    return {
      async request(path, method = 'GET', payload, headers = {}) {
        const response = await fetch(url + '/api/' + path, {
          method,
          headers: { ...(cookie && { Cookie: cookie }), ...(payload && { 'Content-Type': 'application/json' }), ...headers },
          ...(payload && { body: JSON.stringify(payload) })
        });
        cookie = response.headers.get('set-cookie')?.split(';')[0] || cookie;
        return { status: response.status, body: await response.json() };
      },
      socket(demoOrganizer = false) {
        const socket = io(url, {
          transports: ['websocket'], extraHeaders: { Cookie: cookie }, auth: { demoOrganizer }, reconnection: false
        });
        sockets.add(socket);
        return socket;
      }
    };
  }
  await start();
  context.after(async () => {
    await stop();
    await rm(folder, { recursive: true });
  });
  return { browser, restart: start, advance: days => { time += 86_400_000 * days; } };
}

async function createVisit(owner) {
  const draft = (await owner.request('visit-plans', 'POST', {
    cityId: 'foshan', topic: '皮质家具', requirement: '查看皮料色卡',
    startDate: '2026-12-10', endDate: '2026-12-20', count: 2
  })).body;
  const result = await owner.request('visit-plans/' + draft.id + '/send', 'POST', { stops: draft.stops });
  assert.equal(result.status, 200);
  return result.body;
}

test('keeps booking groups private, pushes messages and status changes, and persists them across restart', { timeout: 10_000 }, async context => {
  const { browser, restart } = await fixture(context);
  const owner = browser();
  const vendor = browser();
  const teammate = browser();
  const stranger = browser();
  const plan = await createVisit(owner);
  const [first, second] = plan.stops;
  assert.equal((await owner.request('chat/owner', 'POST', { name: '采购负责人' })).status, 201);
  assert.equal((await stranger.request('chat/owner', 'POST', { name: '访客' })).status, 409);

  async function open(stop) {
    return owner.request('chat/threads', 'POST', { planId: plan.id, factoryId: stop.factoryId });
  }
  const { body: firstChat } = await open(first);
  const { body: secondChat } = await open(second);
  const path = 'chat/threads/' + firstChat.threadId;
  assert.equal((await open(first)).body.threadId, firstChat.threadId);
  assert.equal((await open({ factoryId: 'hefang' })).status, 404);
  const { body: initial } = await owner.request(path);
  assert.equal(initial.visit.date, first.date);
  assert.equal(initial.visit.time, first.time);
  assert.equal(initial.visit.requirement, plan.requirement);
  assert.ok(initial.visit.address);

  const sockets = {};
  for (const [role, participant] of [['factory', vendor], ['teammate', teammate]]) {
    const invite = (await owner.request(path + '/invite', 'POST', { role })).body;
    const joined = await participant.request('chat/join', 'POST', { name: role, token: invite.code });
    assert.deepEqual(joined.body, { threadId: firstChat.threadId });
    assert.equal((await stranger.request('chat/join', 'POST', { name: '访客', token: invite.code })).status, 404);
    assert.deepEqual((await participant.request('chat')).body.threads.map(thread => thread.id), [firstChat.threadId]);
    assert.equal((await participant.request('chat/threads/' + secondChat.threadId)).status, 404);
    sockets[role] = participant.socket();
    await once(sockets[role], 'connect');
  }
  assert.equal((await vendor.request('visit-plans')).status, 403);
  assert.equal((await vendor.request('conversations/' + second.factoryId)).status, 403);
  assert.equal((await vendor.request('reset', 'POST', { confirm: true })).status, 403);
  assert.equal((await vendor.request(path + '/invite', 'POST', { role: 'teammate' })).status, 403);
  assert.equal((await vendor.request('chat/threads/' + secondChat.threadId + '?entry=organizer')).status, 404);
  assert.equal((await stranger.request(path)).status, 401);
  assert.match((await once(stranger.socket(true), 'connect_error'))[0].message, /Sign in/);

  const received = [];
  sockets.factory.on('chat:changed', id => received.push(id));
  const outsider = 'chat/threads/' + secondChat.threadId;
  const nonce = randomUUID();
  await owner.request(outsider + '/messages', 'POST', { text: '其他厂商的保密内容', nonce });
  const firstDelivery = once(sockets.factory, 'chat:changed');
  assert.equal((await owner.request(path + '/messages', 'POST', { text: '到厂后请联系前台。', nonce })).status, 201);
  assert.deepEqual(await firstDelivery, [firstChat.threadId]);
  assert.deepEqual(received, [firstChat.threadId]);
  assert.equal((await owner.request(path + '/messages', 'POST', { text: '到厂后请联系前台。', nonce })).status, 200);
  assert.deepEqual((await vendor.request(path)).body.messages.map(message => message.text), ['到厂后请联系前台。']);
  const update = { ...initial.visit, time: '11:00', status: 'confirmed' };
  assert.equal((await teammate.request(path + '/visit', 'PUT', update)).status, 403);
  const confirmed = once(sockets.teammate, 'chat:changed');
  assert.equal((await vendor.request(path + '/visit', 'PUT', update)).status, 200);
  assert.deepEqual(await confirmed, [firstChat.threadId]);
  assert.equal((await owner.request(path + '/visit', 'PUT', update)).status, 409);
  await restart();
  const { body: stored } = await vendor.request(path);
  assert.equal(stored.visit.time, '11:00');
  assert.equal(stored.visit.status, 'confirmed');
  assert.equal(stored.messages.length, 1);
  assert.equal(stored.members.length, 3);
});

test('opens the local workspace and chat across browsers while retaining invited roles', { timeout: 10_000 }, async context => {
  const { browser, restart } = await fixture(context, true);
  const owner = browser();
  const fresh = browser();
  const guest = browser();
  const initial = (await fresh.request('chat')).body;
  assert.equal(initial.demoWorkspace, true);
  assert.equal(initial.canInitialize, true);
  const { body: organizer } = await owner.request('chat/owner', 'POST', { name: '采购负责人' });
  const repeated = await fresh.request('chat/owner', 'POST', { name: '其他窗口' });
  assert.equal(repeated.status, 200);
  assert.deepEqual(repeated.body, organizer);
  assert.deepEqual((await fresh.request('chat')).body.user, organizer);
  assert.equal((await fresh.request('chat?entry=invite')).body.user, null);
  assert.equal((await fresh.request('chat', 'GET', undefined, { Origin: 'https://other.example' })).status, 403);

  const target = { factoryId: 'zhiwu' };
  const direct = await fresh.request('chat/threads', 'POST', target);
  assert.equal(direct.status, 201);
  const plan = await createVisit(fresh);
  const { factoryId } = plan.stops[0];
  const group = await fresh.request('chat/threads', 'POST', { planId: plan.id, factoryId });
  assert.equal(group.status, 201);
  const path = 'chat/threads/' + group.body.threadId;
  assert.deepEqual((await owner.request('chat')).body.threads.map(thread => thread.id).sort(),
    [direct.body.threadId, group.body.threadId].sort());
  const { body: invitation } = await fresh.request(path + '/invite', 'POST', { role: 'factory' });
  const joined = await guest.request('chat/join', 'POST', { token: invitation.code, name: '厂商联系人' });
  assert.deepEqual(joined.body, { threadId: group.body.threadId });
  const invited = (await guest.request('chat')).body;
  assert.ok(invited.canSwitchRole);
  assert.notEqual(invited.user.id, organizer.id);
  assert.deepEqual(invited.threads.map(thread => thread.id), [group.body.threadId]);
  assert.equal((await guest.request(path)).body.role, 'factory');
  assert.equal((await guest.request(path + '?entry=organizer')).body.role, 'owner');

  await restart();
  const freshSocket = fresh.socket();
  const guestSocket = guest.socket();
  const organizerSocket = guest.socket(true);
  await Promise.all([freshSocket, guestSocket, organizerSocket].map(socket => once(socket, 'connect')));
  const delivery = [freshSocket, guestSocket, organizerSocket].map(socket => once(socket, 'chat:changed'));
  assert.equal((await fresh.request(path + '/messages', 'POST', { text: '请准备色卡', nonce: randomUUID() })).status, 201);
  assert.deepEqual(await Promise.all(delivery), [[group.body.threadId], [group.body.threadId], [group.body.threadId]]);
  assert.equal((await guest.request(path)).body.messages[0].from, organizer.id);
  const directDelivery = once(organizerSocket, 'chat:changed');
  const directPath = 'chat/threads/' + direct.body.threadId + '/messages';
  assert.equal((await guest.request(directPath + '?entry=organizer', 'POST', { text: '咨询打样', nonce: randomUUID() })).status, 201);
  assert.deepEqual(await directDelivery, [direct.body.threadId]);
  const { body: thread } = await guest.request(path);
  const visitUpdate = { ...thread.visit, status: 'reschedule', time: '14:00' };
  assert.equal((await fresh.request(path + '/visit', 'PUT', visitUpdate)).status, 200);
  assert.equal((await guest.request(path)).body.visit.time, '14:00');
  assert.equal((await guest.request(path + '/invite?entry=organizer', 'POST', { role: 'teammate' })).status, 201);

  assert.equal((await fresh.request('reset', 'POST', { confirm: false })).status, 400);
  assert.equal((await fresh.request('reset', 'POST', { confirm: true }, { Origin: 'https://other.example' })).status, 403);
  const disconnect = once(freshSocket, 'disconnect');
  assert.equal((await fresh.request('reset', 'POST', { confirm: true })).status, 200);
  await disconnect;
  const reset = (await fresh.request('chat')).body;
  assert.equal(reset.canInitialize, true);
  assert.deepEqual(reset.threads, []);
  assert.deepEqual((await fresh.request('visit-plans')).body, []);
});

test('opens a private chat with a person and invites the other side as a counterpart', { timeout: 10_000 }, async context => {
  const { browser } = await fixture(context);
  const owner = browser();
  const guest = browser();
  await owner.request('chat/owner', 'POST', { name: '采购' });
  const target = { personId: 'rui-fang' };
  const { body: chat } = await owner.request('chat/threads', 'POST', target);
  assert.equal((await owner.request('chat/threads', 'POST', target)).body.threadId, chat.threadId);
  assert.equal((await owner.request('chat/threads', 'POST', { personId: 'nobody' })).status, 404);
  assert.equal((await owner.request('chat/threads', 'POST', { personId: 'rui-fang', planId: 'x' })).status, 400);
  const path = 'chat/threads/' + chat.threadId;
  const { body: thread } = await owner.request(path);
  assert.equal(thread.type, 'direct');
  assert.equal(thread.subject.kind, 'person');
  assert.equal(thread.subject.name, '方睿');
  assert.equal((await owner.request(path + '/invite', 'POST', { role: 'factory' })).status, 400);
  const invite = (await owner.request(path + '/invite', 'POST', { role: 'contact' })).body;
  assert.deepEqual((await guest.request('chat/join', 'POST', { name: '方睿', token: invite.code })).body,
    { threadId: chat.threadId });
  assert.equal((await guest.request(path)).body.role, 'contact');
  assert.equal((await owner.request(path + '/invite', 'POST', { role: 'contact' })).status, 409);
  assert.equal((await guest.request(path + '/messages', 'POST', {
    text: '下周三方便看厂吗？', nonce: randomUUID()
  })).status, 201);
  assert.equal((await owner.request(path)).body.messages[0].text, '下周三方便看厂吗？');
  const summary = (await owner.request('chat')).body.threads[0];
  assert.equal(summary.subject.kind, 'person');
  assert.equal(summary.subject.id, 'rui-fang');
  assert.equal(summary.subject.name, '方睿');
});

test('starts one direct chat per factory and rejects expired or extra direct invites', { timeout: 10_000 }, async context => {
  const { browser, advance } = await fixture(context);
  const owner = browser();
  const factory = browser();
  await owner.request('chat/owner', 'POST', { name: '采购' });
  const target = { factoryId: 'zhiwu' };
  const { body: chat } = await owner.request('chat/threads', 'POST', target);
  assert.equal((await owner.request('chat/threads', 'POST', target)).body.threadId, chat.threadId);
  const path = 'chat/threads/' + chat.threadId;
  assert.equal((await owner.request(path)).body.type, 'direct');
  assert.equal((await owner.request(path + '/invite', 'POST', { role: 'teammate' })).status, 400);
  const issue = async () => (await owner.request(path + '/invite', 'POST', { role: 'factory' })).body.code;
  const expired = await issue();
  advance(7);
  assert.equal((await factory.request('chat/join', 'POST', { name: '厂商', token: expired })).status, 404);
  const valid = await issue();
  const other = await issue();
  assert.equal((await factory.request('chat/join', 'POST', { name: '厂商', token: valid })).status, 200);
  assert.equal((await browser().request('chat/join', 'POST', { name: '访客', token: other })).status, 409);
  assert.equal((await owner.request(path + '/invite', 'POST', { role: 'factory' })).status, 409);
  const response = await factory.request(path + '/messages', 'POST', { text: '欢迎来访。', nonce: randomUUID() });
  assert.equal(response.status, 201);
  assert.equal((await owner.request(path)).body.messages[0].text, '欢迎来访。');
});
