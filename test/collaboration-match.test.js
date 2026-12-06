import assert from 'node:assert/strict';
import test from 'node:test';
import { factories, geography, initialProfile, people } from '../demo-data.js';
import { buildMatches } from '../public/collaboration-match.js';

const directory = { factories, people, geography };

test('uses a vague defect request to suggest samples, a collaborator and on-site questions', () => {
  const lanes = buildMatches('想在佛山找人看看家具瑕疵', directory);
  assert.deepEqual(lanes.map(lane => lane.id), ['inspection-samples', 'inspection-prototype', 'line-integration']);
  assert.ok(lanes[0].candidates.length > 0);
  assert.ok(lanes[0].candidates.every(({ kind, record }) =>
    kind === 'factory' && record.cityId === 'foshan' && record.industry === 'furniture'
  ));
  assert.equal(lanes[1].candidates[0].record.id, 'rui-fang');
  const prototype = lanes[1].candidates.find(item => item.record.id === 'qing-lin');
  assert.match(prototype.reason.zh, /验收工具|交互原型|用户访谈/);
  assert.match(prototype.reason.zh, /视觉检测经验需确认/);
  assert.deepEqual(lanes[2].candidates, []);
  assert.match(lanes[2].question.zh, /谁负责设备接口/);
});

test('prioritizes actual vision experience when it is in the public directory and localizes English prompts', () => {
  const directoryWithVision = {
    factories, people: [{ ...initialProfile, id: 'published-vision', cityId: 'foshan' }, ...people]
  };
  const lanes = buildMatches('Need a computer vision prototype for furniture defects in Foshan', directoryWithVision);
  const collaborator = lanes[1].candidates[0];
  assert.equal(collaborator.record.id, 'published-vision');
  assert.match(collaborator.reason.en, /visual inspection|Computer vision/);
  assert.match(lanes[1].title.en, /collaborator/);
  assert.match(lanes[1].question.en, /false positives/);
});

test('keeps candidate discovery independent of exact batch size and lead time', () => {
  const smallBatch = buildMatches('在佛山采购 5 把皮质餐椅，想 1 天交货', directory);
  const largeBatch = buildMatches('在佛山采购 500 把皮质餐椅，想 40 天交货', directory);
  assert.deepEqual(smallBatch, largeBatch);
  assert.equal(smallBatch[0].id, 'suppliers');
  assert.equal(smallBatch[0].candidates[0].record.id, 'zhiwu');
  assert.equal(smallBatch[0].candidates[0].record.moq, 50);
  assert.match(smallBatch[0].question.zh, /确认这次的数量/);
  assert.match(smallBatch[0].candidates[0].reason.en, /Confirm availability/);
});

test('uses catalog evidence while leaving export readiness and language skills to confirm', () => {
  const lanes = buildMatches('想拍佛山家具短视频发海外', directory);
  assert.deepEqual(lanes.map(lane => lane.id), ['catalog-content', 'overseas-sourcing']);
  assert.equal(lanes[0].candidates[0].record.id, 'chen-zhou');
  assert.match(lanes[0].candidates[0].reason.en, /photograph/i);
  assert.match(lanes[0].candidates[0].reason.en, /Confirm language skills/);
  assert.ok(lanes[1].candidates.some(({ record }) => record.id === 'hefang'));
});

test('returns literal evidence or an empty result for unknown requests', () => {
  const literal = buildMatches('Can I find an aluminum electronics enclosure in Dongguan?', directory);
  assert.equal(literal[0].id, 'record-matches');
  assert.equal(literal[0].candidates[0].record.id, 'jinqiao');
  assert.match(literal[0].candidates[0].reason.en, /Aluminum electronics enclosure/);
  assert.deepEqual(buildMatches('想找一位声学顾问', directory), []);
  assert.deepEqual(buildMatches('Help me find someone for deep-sea archaeology', directory), []);
  assert.deepEqual(buildMatches(''), []);
});

test('matches export capabilities within the named market in both languages', () => {
  const german = buildMatches('想找德国硬件出海合规顾问', directory)[0];
  assert.equal(german.id, 'market-talent');
  assert.deepEqual(german.candidates.map(candidate => candidate.record.id), ['lea-hoffmann']);
  assert.match(german.candidates[0].reason.en, /compliance/i);
  const japanese = buildMatches('Find product localization help in Tokyo', directory)[0];
  assert.deepEqual(japanese.candidates.map(candidate => candidate.record.id), ['haruka-sato']);
  const scoped = buildMatches('找人做东南亚电商', { ...directory, scope: 'overseas' })[0];
  assert.equal(scoped.id, 'market-talent');
  assert.ok(scoped.candidates.some(candidate => candidate.record.id === 'linh-nguyen'));
});
