import test from 'node:test';
import assert from 'node:assert/strict';
import { readOmnekyHarnessReport } from '../../leaderboards/omneky-taste-bench-harness.ts';
import { checkExamples, payload, unique } from './omneky.ts';

const push = (s: string) => '<script>self.__next_f.push([1,' + JSON.stringify(s) + '])</script>';
const table = (rows: string[][]) =>
  '<table>' + rows.map(row => '<tr>' + row.map(v => '<td>' + v + '</td>').join('') + '</tr>').join('') + '</table>';

test('the public comparison can span script strings, but must appear exactly once', () => {
  const parts = push('2a:{"views":[{"label":"[') + push(']"}]}');
  assert.deepEqual(payload(parts, 'views'), { views: [{ label: '[]' }] });
  assert.throws(() => payload(parts, 'cases'), /payload/);
  assert.throws(() => payload(parts + parts, 'views'), /payload/);
  assert.throws(() => payload(push('{"views":[run()]}'), 'views'));
});

test('a fixed roster cannot lose a participant or repeat another participant', () => {
  const roster = (a: string[]) => unique(a, ['a', 'b'], k => k, 'models');
  assert.equal(roster(['b', 'a']).get('a'), 'a');
  for (const a of [['a'], ['b','b'], ['a','c']]) assert.throws(() => roster(a), /models/);
});

test('rendered examples can sort independently but must match each brief and column', () => {
  const records = Array.from({ length: 5 }, (_, i) => ({ prefix: 'Ad ' + i, values: ['Ready', String(i)] }));
  const rows = records.map(r => [r.prefix, r.values[1], 'Ready']);
  const check = () => checkExamples(table([['Brief', 'B', 'A'], ...rows]), 'Brief', ['A', 'B'], records);
  check();
  rows.reverse();
  check();
  rows[0][0] = rows[1][0];
  assert.throws(check, /examples/);
});

const arms = [
  ['omneky', 'Omneky', null, null],
  ['chatgpt-astra', 'ChatGPT (GPT-6 Astra, Medium Reasoning)', 'gpt-6-astra', null],
  ['chatgpt-sol', 'ChatGPT (GPT-6 Sol, Medium Reasoning)', 'gpt-6-sol', null],
  ['chatgpt-luna', 'ChatGPT (GPT-6 Luna, Medium Reasoning)', 'gpt-6-luna', null],
  ['gemini-fast', 'Gemini (Gemini 3.6 Flash, Low Thinking)', 'gemini-3.6-flash', 'low'],
  ['gemini-thinking', 'Gemini (Gemini 3.6 Flash, High Thinking)', 'gemini-3.6-flash', 'high'],
  ['gemini-pro', 'Gemini (Gemini 3.1 Pro, High Thinking)', 'gemini-3.1-pro-preview', 'high'],
].map(([key, name, modelId, thinking]) => ({ key: key!, name: name!, modelId, thinking }));

function fixture() {
  const cases = Array.from({ length: 52 }, (_, i) => ({
    id: 'ad-' + i, effort: 'copy', brandName: 'Sample', productName: String(i), aspectRatio: '1:1',
    language: i < 24 ? 'en' : ['ar', 'es', 'hi', 'ja'][Math.floor((i - 24) / 7)],
    renders: arms.map(({ key }) => ({ arm: key, ready: i < 26, adScore: 8,
      fails: i < 26 ? [] : i === 26 ? ['product', 'text', 'anatomy'] : ['product'] })).reverse(),
  }));
  return { cases, arms: structuredClone(arms) };
}

function read(data: ReturnType<typeof fixture>) {
  const labels = arms.map(a => a.name.replace('(', '( ').replace(')', ' )')).reverse();
  const checks = ['Product', 'Logo', 'Font', 'Safe zone', 'Claims', 'Language', 'Gibberish'];
  const page = [
    'Published October 8, 2026', '7 Apps compared 52 Ad requests 364 Ads judged 4 Brands',
    '52 ad requests in this view', 'Three anonymous judges', 'A check passes only when more judges pass it than fail it',
    'The ChatGPT and Gemini runs used their APIs', 'web search and image generation', 'only when it passes every check',
    table([['#', 'App', 'Ready', 'Ad score', 'Most common failures', 'Show what failed'],
      ...labels.map((name, i) => [String(i + 1), name, '50%', '8.0', 'Product 50 %', ''])]),
    ...labels.map((name, i) => [i + 1, name, 'Ready 50% Ad score 8.0 Most common failures Product 50 %'].join(' ')),
    table([['App', ...checks.map(k => k + ' check')], ...labels.map(name => [name, '50 %', ...Array(6).fill('0 %')])]),
    table([['Request', ...labels], ...Array.from({ length: 5 }, (_, i) =>
      ['Exact copy Sample ' + i + ' English · 1:1', ...Array(7).fill('Ready 8.0')])]),
    push(JSON.stringify(data)),
  ].join(' ');
  return readOmnekyHarnessReport(page, '2026-12-27');
}

test('the harness report preserves the API setups, overlapping failures and the sole native product', () => {
  const { rows, tables } = read(fixture());
  assert.equal(rows.length, 7);
  assert.ok(rows.every(r => r.metrics?.failedProduct === 50 && !('failedAnatomy' in r.metrics)));
  const requests = tables['omneky-taste-bench-harness'][0];
  assert.equal(requests.rows.length, 364);
  const linked = requests.rows.filter(r => r.productId);
  assert.equal(linked.length, 52);
  assert.ok(linked.every(r => r.label === 'Omneky' && r.productId === 'omneky'));
  assert.deepEqual(linked[26].values, [8, 0, 1, 0, 0, 0, 0, 0, 0, 1, 1]);
});

test('a changed setup, repeated request, conflicting readiness or lost result blocks the capture', () => {
  const wrong = fixture();
  wrong.arms[4].thinking = 'high';
  assert.throws(() => read(wrong), /configuration/);
  const duplicate = fixture();
  duplicate.cases[1].id = duplicate.cases[0].id;
  assert.throws(() => read(duplicate), /identities/);
  const conflict = fixture();
  conflict.cases[0].renders[0].fails = ['logo'];
  assert.throws(() => read(conflict), /checks/);
  const missing = fixture();
  missing.cases[3].renders.pop();
  assert.throws(() => read(missing), /results/);
  const mismatch = fixture();
  mismatch.cases[40].renders[1].fails = ['anatomy'];
  assert.throws(() => read(mismatch), /aggregate/);
});
