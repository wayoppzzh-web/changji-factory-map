import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { factories, people } from '../demo-data.js';
import { matchProcurement, parseInquiry, procurementNotes } from '../procurement.js';
import { dubaiExample } from '../public/procurements.js';
import { createApp } from '../server.js';

const source = 'We need 100 genuine leather dining chairs for a hotel in Dubai. We prefer factories in Foshan. Could you deliver to Dubai by January 20, 2027?';

test('extracts editable procurement tags and leaves missing details open', () => {
  const criteria = parseInquiry(source);
  assert.deepEqual(criteria, {
    product: 'chairs', quantity: 100, material: 'genuine leather', deliveryCountry: 'AE',
    deliveryDate: 'January 20, 2027', supplierCity: '', strictMOQ: true
  });
  assert.match(procurementNotes(criteria)[0], /100 units/);
  assert.ok(procurementNotes(criteria).some(note => /January 20, 2027.*dispatch.*port arrival/.test(note)));
  const incomplete = parseInquiry('Looking for suppliers in Foshan for leather furniture.');
  assert.equal(incomplete.quantity, null);
  assert.equal(incomplete.deliveryCountry, '');
  assert.equal(incomplete.deliveryDate, '');
});

test('extracts three main tags and eight concrete follow-ups from the Dubai demo', () => {
  const criteria = parseInquiry(dubaiExample);
  assert.deepEqual([criteria.product, criteria.material, criteria.quantity], ['chairs', 'genuine leather', 100]);
  assert.equal(criteria.supplierCity, '');
  assert.equal(criteria.deliveryCountry, 'AE');
  const notes = procurementNotes(criteria, dubaiExample);
  assert.equal(notes.length, 8);
  assert.ok(notes.every(note => note.length <= 300));
  for (const detail of [/100 units.*MOQ/, /warm tan and dark brown/, /pre-production sample/, /January 20, 2027/,
    /FOB SHENZHEN and DAP DUBAI/, /460 mm seat height/, /units per carton/, /warranty.*replacement parts/]) {
    assert.ok(notes.some(note => detail.test(note)), String(detail));
  }
  assert.ok(procurementNotes(parseInquiry('Please quote PCB assembly.'), 'Please quote PCB assembly.')
    .every(note => !/460 mm|warm tan|warranty|Dubai/.test(note)));
});

test('flags above-budget minimums and recommends intermediaries only in selected supplier countries', () => {
  const criteria = { ...parseInquiry(source), supplierCity: 'foshan' };
  const matches = matchProcurement(criteria, factories, people, ['zhiwu', 'puyan'], true);
  assert.equal(matches.candidates.find(item => item.factory.id === 'puyan').moqStatus, 'above');
  assert.equal(matches.candidates.find(item => item.factory.id === 'zhiwu').moqStatus, 'within');
  assert.equal(matches.candidates.some(item => item.factory.id === 'manyu'), false);
  assert.deepEqual(matches.intermediaries.map(person => person.id), ['yan-luo', 'ke-zheng']);
  assert.deepEqual(matchProcurement(criteria, factories, people, ['zhiwu']).intermediaries, []);
  assert.deepEqual(matchProcurement(criteria, factories, people, ['puyan'], true).intermediaries, []);
  const unitedStates = matchProcurement({ ...criteria, supplierCity: 'new-york' }, factories, people, ['hudson-contract'], true);
  assert.equal(unitedStates.candidates[0].factory.countryId, 'US');
  assert.ok(unitedStates.intermediaries.length && unitedStates.intermediaries.every(person => person.countryId === 'US'));
});

test('keeps saved notes and selected factories across restart and opens the local demo without an organizer cookie', async context => {
  const folder = await mkdtemp(join(tmpdir(), 'factory-procurement-'));
  let server;
  let base;
  const start = async () => {
    server = createApp({ stateFile: join(folder, 'state.json'), localDemoWorkspace: true,
      visitMailer: null, now: () => new Date('2026-12-02T03:00:00Z') });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = 'http://127.0.0.1:' + server.address().port;
  };
  const request = async (path, payload) => {
    const response = await fetch(base + '/api/' + path, payload && {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    });
    return { status: response.status, body: await response.json() };
  };
  await start();
  context.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(folder, { recursive: true, force: true });
  });
  assert.equal((await request('chat/owner', { name: '原发起人' })).status, 201);
  assert.equal((await request('procurements')).status, 200);
  const foreign = await fetch(base + '/api/procurements', { headers: { Origin: 'https://other.example' } });
  assert.equal(foreign.status, 403);
  const { body: parsed } = await request('procurements/parse', { source });
  const notes = [parsed.notes[0], 'Can you prepare two leather swatches?'];
  const input = { source, criteria: parsed.criteria, selectedIds: ['puyan', 'zhiwu', 'zhiwu', 'unlisted'], notes, includeIntermediaries: true };
  const preview = await request('procurements/preview', { ...input, criteria: { ...input.criteria, quantity: 120 } });
  assert.match(preview.body.notes[0], /120 units/);
  assert.equal((await request('procurements/save', { ...input, notes: ['x'.repeat(301)] })).status, 400);
  assert.equal((await request('procurements/save', { ...input, criteria: { ...input.criteria, quantity: -5 } })).status, 400);
  const { status, body: list } = await request('procurements/save', input);
  assert.equal(status, 200);
  assert.deepEqual(list.selectedIds, ['zhiwu']);
  assert.deepEqual(list.notes, notes);
  const update = await request('procurements/save', { ...input, id: list.id, includeIntermediaries: false });
  assert.equal(update.body.id, list.id);
  await new Promise(resolve => server.close(resolve));
  await start();
  assert.deepEqual((await request('procurements')).body, [update.body]);
  const visit = await request('visit-plans', {
    cityId: 'foshan', startDate: '2026-12-10', endDate: '2026-12-20', topic: 'Chairs and seating',
    requirement: notes[1], language: 'en', count: 7, procurementId: list.id
  });
  assert.equal(visit.status, 201);
  assert.deepEqual(visit.body.stops.map(stop => stop.factoryId), ['zhiwu']);
  assert.equal(visit.body.requirement, notes[1]);
  assert.equal(visit.body.source, undefined);
});
