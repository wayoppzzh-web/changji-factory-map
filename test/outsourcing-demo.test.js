import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createApp } from '../server.js';

test('runs the Spain and Italy brief in a separate workspace and confirms one project order', async context => {
  const server = createApp({ stateFile: null, localDemoWorkspace: true, visitMailer: null,
    now: () => new Date('2026-12-03T00:00:00Z') });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  context.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  const scope = '/rehearsal/' + randomUUID() + '/outsourcing';
  const visit = '/rehearsal/' + randomUUID();
  const get = path => fetch(base + path);
  const request = (action, fields = {}) => fetch(base + scope + '/api/outsourcing-demo', action ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...fields })
  } : {});
  /* 顶栏原来并排两个演示按钮（探访 / 外包），现在合成一个「看演示」入口，
     具体走哪一段在弹窗里选，所以这里只检查演示入口本身渲染出来了。 */
  assert.match(await (await get(scope + '/')).text(), /id="buyer-demo-open"/);
  const bootstrap = await (await get(scope + '/api/bootstrap')).json();
  const brief = bootstrap.opportunities.find(post => post.id === 'cooking-localization');
  assert.equal(brief.focus, 'export');
  assert.match(brief.detail, /马德里.*土豆蛋饼.*米兰.*蘑菇烩饭/);
  assert.ok(bootstrap.factories.some(factory => factory.id === brief.factoryId));
  assert.equal(bootstrap.profile.name, 'Lucía Martín');
  assert.equal((await (await request()).json()).phase, 'open');
  assert.equal((await request('accept')).status, 409);
  const message = { text: '两周内可以交付。', nonce: randomUUID() };
  assert.equal((await request('message', message)).status, 409);
  const application = await (await request('apply')).json();
  assert.equal(application.phase, 'offered');
  assert.equal(application.order, null);
  assert.deepEqual(application.application.materials, ['resume', 'portfolio']);
  assert.equal((await request('message', { ...message, text: '   ' })).status, 400);
  assert.equal((await request('message', { text: message.text })).status, 400);
  const conversation = await (await request('message', message)).json();
  assert.deepEqual(conversation.messages.map(entry => entry.author), ['consultant', 'manufacturer']);
  assert.equal(conversation.messages[0].text, message.text);
  assert.deepEqual((await (await request('message', message)).json()).messages, conversation.messages);
  const confirmations = await Promise.all([request('accept'), request('accept')]);
  const [confirmed, repeated] = await Promise.all(confirmations.map(response => response.json()));
  assert.equal(confirmed.phase, 'accepted');
  assert.deepEqual(confirmed.order, repeated.order);
  assert.equal(confirmed.order.durationDays, 14);
  assert.match(confirmed.order.acceptance, /平底锅/);
  assert.deepEqual(confirmed.messages, conversation.messages);
  assert.deepEqual(await (await request()).json(), confirmed);
  assert.equal((await get('/api/outsourcing-demo')).status, 404);
  await get(visit + '/');
  assert.equal((await get(visit + '/api/outsourcing-demo')).status, 404);
  assert.equal((await (await get(visit + '/api/bootstrap')).json()).profile.name, 'Samira Khan');
});
