// The abstract gives both percentages but leaves the question set ambiguous.
// Read the definition and results together. Figure 3 separates original and augmented questions.
import type { Leaderboard } from './types.ts';
import { paperHtml } from '../lib/boards/arxiv-throttled.ts';
import { text } from '../lib/html.ts';
import { checked } from '../lib/boards/arxiv-span-tables.ts';

const feed = 'https://arxiv.org/html/2308.02618v2';
export function gtfsSemanticsRows(html: string) {
  const titles = html.match(/<title>[\s\S]*?<\/title>/gi) ?? [];
  if (titles.length !== 1 || text(titles[0]) !== 'ChatGPT for GTFS: Benchmarking LLMs on GTFS Understanding and Retrieval' ||
      !html.includes('href="/abs/2308.02618v2"')) throw new Error('GTFS Semantics paper or revision changed');

  const paragraphs = html.match(/<p\b[^>]*>[\s\S]*?<\/p>/gi) ?? [];
  function paragraph(id: string) {
    const parts = paragraphs.filter(p => p.slice(0, p.indexOf('>')).includes(' id="' + id + '"'));
    if (parts.length !== 1) throw new Error('GTFS Semantics section changed: ' + id);
    return text(parts[0]);
  }
  const setup = paragraph('S3.SS1.p3.1');
  const results = paragraph('S3.SS2.p1.1');
  if (!/additional 780 .*variant questions and a total of 975 questions in the augmented dataset\./.test(setup) ||
      !results.includes('Using the ZS technique') || !results.includes('GTFS Understanding'))
    throw new Error('GTFS Semantics protocol changed');

  const scores = [...results.matchAll(/augmented dataset alone\. The overall accuracy across all six categories is (\d+\.\d+)% for GPT-3\.5-Turbo and (\d+\.\d+)% for GPT-4\./g)];
  if (scores.length !== 1 || results.split('overall accuracy').length !== 2 ||
      scores[0].slice(1).some(pct => Number(pct) > 100))
    throw new Error('GTFS Semantics results changed');
  return checked(['GPT-3.5 Turbo', 'GPT-4'].map((model, i) => ({
    model, setting: 'Zero-shot, 975 questions including variants', score: Number(scores[0][i + 1]),
  })), 2);
}

const board: Leaderboard = {
  benchmark: 'gtfs-semantics', static: 'paper', url: feed + '#S3.SS2', feed,
  terms: 'The authors report accuracy for GTFS Understanding in sections 3.1 and 3.2 of arXiv:2308.02618v2.',
  headline: 'Zero-shot accuracy on 195 original questions and 780 variants. Each variant replaces one option with “None of these”.',
  async fetch() {
    return gtfsSemanticsRows(await paperHtml(feed));
  },
};
export default board;
