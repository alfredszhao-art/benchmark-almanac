import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkRtebRanks, checkRtebScores, rtebScoresAgree } from '../../leaderboards/rteb.ts';

const fields = {
  meanTask: 0.6, meanPrivate: null, meanPublic: null, meanTaskType: null,
  btScore: 1010, btScoreLow: 905, btScoreHigh: 1025,
  scoresByTaskType: {}, scoresByCustomGroup: {},
  scoresByTask: { a: 0.4, b: 0.8, closed: 0 },
};
const tasks = ['a', 'b'];

test('RTEB checks the published public mean even when all listed tasks have scores', () => {
  checkRtebScores(fields, tasks);
  assert.throws(() => checkRtebScores({ ...fields, scoresByCustomGroup: { unreviewed: 0 } }, tasks), /summary fields/);
  assert.throws(() => checkRtebScores({ ...fields, meanTask: 0.4 }, tasks), /public mean/);
  assert.throws(() => checkRtebScores({ ...fields, meanTask: null }, tasks), /public mean/);
  const partial = { ...fields, meanTask: null, scoresByTask: { a: 0, closed: 0.9 } };
  checkRtebScores(partial, tasks);
  assert.throws(() => checkRtebScores({ ...partial, meanTask: 0 }, tasks), /public mean/);
  assert.throws(() => checkRtebScores({ ...partial, scoresByTask: { closed: 1 } }, tasks), /public mean/);
});

test('RTEB keeps missing bounds on single-task views and rejects bad intervals', () => {
  const single = { ...fields, btScoreLow: null, btScoreHigh: null, meanTask: 0.4 };
  checkRtebScores(single, ['a']);
  assert.throws(() => checkRtebScores({ ...single, meanTask: 0.6 }, tasks), /interval/);
  assert.throws(() => checkRtebScores({ ...fields, btScoreLow: 1011 }, tasks), /interval/);
  assert.throws(() => checkRtebScores({ ...fields, btScoreHigh: Infinity }, tasks), /interval/);
});

test('RTEB validates public Borda ranks with ties and missing scores', () => {
  const rows = [
    { rank: 1, scoresByTask: { a: 0.8, b: 0.9, closed: 0 } },
    { rank: 2, scoresByTask: { a: 0.8, b: null, closed: 1 } },
    { rank: 2, scoresByTask: { a: 0.6, b: 0.6, closed: 0.2 } },
    { rank: 4, scoresByTask: { a: 0.6, b: 0.4, closed: 0 } },
  ];
  checkRtebRanks(rows, tasks);
  checkRtebRanks([...rows].reverse(), tasks);
  assert.throws(() => checkRtebRanks(rows, [...tasks, 'closed']), /Borda/);
  rows[1].rank = 3;
  assert.throws(() => checkRtebRanks(rows, tasks), /Borda/);
});

test('RTEB accepts the English CUREv1 result without a multilingual result', () => {
  // Qdrant/polaris-embed-base-en-v1, embeddings-benchmark/results#957
  const english = 0.5195990909090908;
  assert(rtebScoresAgree('eng', 'CUREv1', english, undefined));
  assert(rtebScoresAgree('eng', 'CUREv1', english, null));
});

test('RTEB still checks missing slices and scores shared across views', () => {
  assert(rtebScoresAgree('eng', 'CUREv1', 0.52, 0.48));
  assert(!rtebScoresAgree('eng', 'CUREv1', undefined, 0.48));
  assert(!rtebScoresAgree('fra', 'CUREv1', 0.52, undefined));
  assert(!rtebScoresAgree('health', 'CUREv1', 0.52, undefined));
  assert(!rtebScoresAgree('eng', 'DS1000Retrieval', 0.52, undefined));
  assert(!rtebScoresAgree('eng', 'DS1000Retrieval', 0.4, 0.5));
});
