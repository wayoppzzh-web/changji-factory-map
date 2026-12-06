import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSummary } from '../public/collaboration-summary.js';

const lanes = [
  {
    title: { zh: '需求范围', en: 'Scope' },
    question: { zh: '需要兼容哪些现有设备？', en: 'Which existing devices need to be supported?' }
  },
  { title: { zh: '交付' }, question: { zh: '何时验收？' } },
  { title: { zh: '附件' } }
];

test('preserves request and user messages while leaving suggested questions open', () => {
  const summary = buildSummary({
    text: '我想一起开发一个配件。\r\n规格还要讨论。',
    counterpart: { name: '星海工厂', en: { name: 'Xinghai Factory' } },
    lanes,
    history: [
      { role: 'assistant', text: '保证三天交付。', translation: 'Guaranteed in three days.' },
      { role: 'user', text: '预算还要确认。', translation: 'Budget to be confirmed.' },
      null,
      { role: 'user', text: '能发一份规格表吗？\n我们可以一起看。' },
      { role: 'user', text: '  ' },
      { role: 'system', text: '自动处理结果' }
    ]
  }, 'zh');
  assert.match(summary, /原始需求\n• 我想一起开发一个配件。\n  规格还要讨论。/);
  assert.match(summary, /所选对话\n• 星海工厂/);
  assert.match(summary, /我方对话笔记\n• 预算还要确认。\n• 能发一份规格表吗？\n  我们可以一起看。/);
  assert.match(summary, /待确认问题\n• 需求范围 — 需要兼容哪些现有设备？\n• 交付 — 何时验收？$/);
  assert.doesNotMatch(summary, /保证三天|Budget to be confirmed|自动处理结果|附件/);
});

test('localizes available labels and is explicit about missing input', () => {
  const summary = buildSummary({
    counterpart: { name: '星海工厂', en: { name: 'Xinghai Factory' } },
    lanes,
    history: [{ role: 'assistant', text: 'A simulated answer.' }]
  }, 'en-US');
  assert.match(summary, /^Collaboration brief\n\nOriginal request\nNo request entered yet\./);
  assert.match(summary, /Selected conversation\n• Xinghai Factory/);
  assert.match(summary, /Notes from my messages\nNo messages from me yet\./);
  assert.match(summary, /Open questions\n• Scope — Which existing devices need to be supported\?\n• 交付 — 何时验收？$/);
  assert.doesNotMatch(summary, /A simulated answer/);

  const empty = buildSummary({ text: 5, history: {}, lanes: [null] }, 'en');
  assert.match(empty, /No counterpart selected yet\./);
  assert.match(empty, /No follow-up questions listed yet\.$/);
  assert.doesNotMatch(empty, /undefined|\[object Object\]/);
});
