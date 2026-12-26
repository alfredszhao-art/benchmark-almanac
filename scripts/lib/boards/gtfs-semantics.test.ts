import assert from 'node:assert/strict';
import test from 'node:test';
import board, { gtfsSemanticsRows } from '../../leaderboards/gtfs-semantics.ts';

const setup = '<p id="S3.SS1.p3.1">We created an additional 780 (195 × 4) variant questions and a total of 975 questions in the augmented dataset.</p>';
const results = '<p id="S3.SS2.p1.1">GTFS Understanding. Using the ZS technique, we discuss the augmented dataset alone. ' +
  'The overall accuracy across all six categories is 59.7% for GPT-3.5-Turbo and 73.3% for GPT-4. Agreement is 66.3%.</p>';
const page = '<title>ChatGPT for GTFS: Benchmarking LLMs on GTFS Understanding and Retrieval</title>' +
  '<a href="/abs/2308.02618v2">Abstract</a>' + setup + results;

test('GTFS Semantics keeps both snapshots unspecified and reads only the augmented zero-shot pair', () => {
  assert.equal(board.url, 'https://arxiv.org/html/2308.02618v2#S3.SS2');
  const other = results.replace('S3.SS2.p1.1', 'S4.SS2.p1.1').replace('59.7', '23.1');
  const setting = 'Zero-shot, 975 questions including variants';
  assert.deepEqual(gtfsSemanticsRows(other + page), [
    { model: 'GPT-3.5 Turbo (snapshot unspecified)', setting, score: 59.7 },
    { model: 'GPT-4 (snapshot unspecified)', setting, score: 73.3 },
  ]);
});

test('GTFS Semantics rejects the abstract alone, a different task, a changed setup or ambiguous numbers', () => {
  for (const bad of [
    page.replace('v2', 'v1'), page.replace('ChatGPT', 'Other'), page + setup, page + results,
    page.replace(setup, ''), page.replace(results, ''), page.replace('GTFS Understanding.', 'GTFS Retrieval.'),
    page.replace('780', '390'), page.replace('975', '195'), page.replace('ZS', 'CoT'),
    page.replace('augmented dataset alone', 'original dataset alone'), page.replace('six categories', 'five categories'),
    page.replace('GPT-3.5-Turbo', 'GPT-4'), page.replace('73.3', '100.2'), page.replace('59.7%', '59.7 ± 1%'),
    page.replace('Agreement', 'A second overall accuracy'),
  ]) assert.throws(() => gtfsSemanticsRows(bad), /GTFS Semantics/);
});
