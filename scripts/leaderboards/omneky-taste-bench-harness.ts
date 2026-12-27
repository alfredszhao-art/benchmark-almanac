import type { MeasureTable } from '../../src/lib/measure-tables.ts';
import { adScore, check, checkBriefs, checkCards, checkExamples, column, comparison, language, payload,
  percentage, score, unique, type Example } from '../lib/boards/omneky.ts';
import { fetchText } from '../lib/util.ts';
import type { Leaderboard, LeaderboardRow } from './types.ts';

const feed = 'https://www.omneky.com/tastebench';
const setups = new Map<string, [string, string | null, string | null]>([
  ['Omneky', ['omneky', null, null]],
  ['ChatGPT (GPT-6 Astra, Medium Reasoning)', ['chatgpt-astra', 'gpt-6-astra', null]],
  ['ChatGPT (GPT-6 Sol, Medium Reasoning)', ['chatgpt-sol', 'gpt-6-sol', null]],
  ['ChatGPT (GPT-6 Luna, Medium Reasoning)', ['chatgpt-luna', 'gpt-6-luna', null]],
  ['Gemini (Gemini 3.6 Flash, High Thinking)', ['gemini-thinking', 'gemini-3.6-flash', 'high']],
  ['Gemini (Gemini 3.6 Flash, Low Thinking)', ['gemini-fast', 'gemini-3.6-flash', 'low']],
  ['Gemini (Gemini 3.1 Pro, High Thinking)', ['gemini-pro', 'gemini-3.1-pro-preview', 'high']],
]);
const checks = ['Product', 'Logo', 'Font', 'Safe zone', 'Claims', 'Language', 'Gibberish'];
const failureKey = (check: string) => 'failed' + check.replace(' ', '');

export function readOmnekyHarness(html: string): LeaderboardRow[] {
  const { page, rows, grids } = comparison(html, [
    'Published October 8, 2026', '7 Apps compared 52 Ad requests 364 Ads judged 4 Brands',
    '52 ad requests in this view', 'Three anonymous judges', 'A check passes only when more judges pass it than fail it',
    'The ChatGPT and Gemini runs used their APIs', 'web search and image generation', 'only when it passes every check',
  ], ['#', 'App', 'Ready', 'Ad score', 'Most common failures', 'Show what failed'], setups.size);
  checkCards(page, rows.map(([rank, name, ready, ad, top]) => [rank, name, 'Ready', ready, 'Ad score', ad, 'Most common failures', top].join(' ')));
  const failures = grids.filter(grid => grid[0]?.[0]?.text === 'App');
  const header = failures[0]?.[0];
  if (failures.length !== 1 || failures[0].length !== rows.length + 1 || header.length !== checks.length + 1 ||
      !checks.every((name, i) => header[i + 1].text.startsWith(name + ' '))) throw new Error('Omneky failure table changed');

  let previous = 100, previousAd = 10;
  return rows.map(([, label, ready, ad, top], i) => {
    const model = label.replace('( ', '(').replace(' )', ')');
    const score = percentage(ready), quality = adScore(ad);
    if (!setups.has(model) || score > previous || (score === previous && quality > previousAd))
      throw new Error('Omneky setup or ranking changed');
    previous = score;
    previousAd = quality;
    const row = failures[0][i + 1];
    if (row[0]?.text !== label || row.length !== checks.length + 1) throw new Error('Omneky failure row mismatch');
    // Failure types can overlap. Text and anatomy have checks, but no published rates.
    const rates = checks.map((name, j) => ({ name, value: percentage(row[j + 1].text) }));
    const common = rates.filter(r => r.value > 0).sort((a, b) => b.value - a.value).slice(0, 3);
    if (top !== common.map(r => r.name + ' ' + r.value + ' %').join(' · ')) throw new Error('Omneky failure summary mismatch');
    const metrics = Object.fromEntries(rates.map(r => [failureKey(r.name), r.value]));
    // Retain the full API setup as a distinct entry. Only Omneky names an app tested directly.
    return { model, score, setting: model === 'Omneky' ? 'App, routed generator' : 'API, web search and image generation',
      metrics: { adScore: quality, ...metrics }, preserveSourceNumbers: true };
  });
}

type Arm = { key: string; name: string; modelId: string | null; thinking: string | null };
type Ad = { arm: string; ready: boolean; adScore: number; fails: string[] };
type Request = {
  id: string; brandName: string; productName: string; language: string; aspectRatio: string; effort: string; renders: Ad[];
};
const requests: Record<string, string> = {
  empty: 'Brand and product only', suggest: 'Quick idea', paste: 'Pasted prompt', scene: 'Detailed scene',
  copy: 'Exact copy', notext: 'No text', format: 'Story and feed',
};

const benchmark = 'omneky-taste-bench-harness';

export function readOmnekyHarnessReport(html: string, retrieved: string) {
  const rows = readOmnekyHarness(html);
  const { cases, arms } = payload<{ cases: Request[]; arms: Arm[] }>(html, 'cases');
  checkBriefs(cases, { en: 24, ar: 7, es: 7, hi: 7, ja: 7 });
  const keys = [...setups.values()].map(([key]) => key);
  const byName = unique(arms, [...setups.keys()], a => a.name, 'setup');
  // The examples list Gemini low before high. The main table ranks high before low.
  for (const { name, key, modelId, thinking } of arms) {
    const expected = setups.get(name)!;
    check(expected[0] === key && expected[1] === modelId && expected[2] === thinking, 'API configuration');
  }
  const types = ['product', 'logo', 'font', 'safeZone', 'claims', 'language', 'gibberish', 'text', 'anatomy'];
  const table: MeasureTable = {
    key: 'requests', title: 'Ads by request and configuration', source: feed, retrieved,
    locator: 'Every request, by request ID and configuration. Failure types follow the nine checks in the methodology.',
    condition: 'Omneky ran its app and six API configurations on 52 requests. Three judges reviewed each ad.',
    note: 'One marks a reported failure. Zero means the failure list omits that check. A check may be inapplicable. An ad can fail several checks.',
    columns: [
      column('Ad score', 'Quality out of 10 for this ad.', 'score', 'higher', 'score'),
      column('Ready', 'One means the ad cleared every applicable check.', 'binary', 'higher'),
      ...[...checks, 'Text', 'Anatomy'].map(name =>
        column(name + ' failure', 'One means Omneky recorded a ' + name.toLowerCase() + ' failure.', 'binary', 'lower')),
    ], rows: [],
  };
  const examples: Example[] = [];
  const byArm = new Map(keys.map(k => [k, [] as Ad[]]));
  for (const q of cases) {
    check(Object.hasOwn(requests, q.effort), 'request type');
    const ads = unique(q.renders, keys, r => r.arm, 'request results');
    const example: string[] = [];
    for (const { model } of rows) {
      const a = ads.get(byName.get(model)!.key)!;
      check(Array.isArray(a.fails) && new Set(a.fails).size === a.fails.length && a.fails.every(k => types.includes(k)) &&
        a.ready === !a.fails.length, 'individual checks');
      byArm.get(a.arm)!.push(a);
      table.rows.push({ label: model, ...(a.arm === 'omneky' ? { productId: 'omneky' } : {}),
        setting: [q.id, language[q.language], requests[q.effort]].join(' · '),
        values: [score(a.adScore), Number(a.ready), ...types.map(k => Number(a.fails.includes(k)))] });
      example.push((a.ready ? 'Ready ' : '') + a.adScore.toFixed(1));
    }
    examples.push({ prefix: [requests[q.effort], q.brandName, q.productName, language[q.language], '·', q.aspectRatio].join(' '),
      values: example });
  }
  checkExamples(html, 'Request', rows.map(r => r.model.replace('(', '( ').replace(')', ' )')), examples);
  for (const row of rows) {
    const ads = byArm.get(byName.get(row.model)!.key)!;
    const rate = (n: number) => Math.round(100 * n / ads.length);
    check(rate(ads.filter(a => a.ready).length) === row.score &&
      Number((ads.reduce((s, a) => s + a.adScore, 0) / ads.length).toFixed(1)) === row.metrics?.adScore &&
      checks.every((k, j) => rate(ads.filter(a => a.fails.includes(types[j])).length) === row.metrics?.[failureKey(k)]),
    'aggregate and individual checks disagree');
  }
  return { rows, tables: { [benchmark]: [table] } };
}

async function load(_: unknown, retrieved: string) {
  return readOmnekyHarnessReport(await fetchText(feed, { redirect: 'error' }), retrieved);
}

const board: Leaderboard = {
  benchmark,
  feed, url: feed + '#leaderboard',
  terms: 'Omneky publishes this comparison on its public site. The reader uses only the public results, without accessing the platform or ad assets. https://www.omneky.com/terms',
  headline: 'Three judges checked 364 ads from seven setups on October 8, 2026. Each setup received 52 requests. Readiness requires passing every applicable check.',
  aliasesOnly: true, retainParticipants: true, harnesses: 'system',
  stats: {
    adScore: { name: 'Ad score', unit: 'score', better: 'higher', note: 'Omneky reports quality on a scale from 1 to 10.' },
    ...Object.fromEntries(checks.map(name => [failureKey(name), {
      name: name + ' failures', unit: '%', better: 'lower', note: 'Share of ads that failed this check. An ad can fail more than one check.',
    }])),
  },
  fetchWithTables: load,
  fetch: async () => (await load(undefined, new Date().toISOString().slice(0, 10))).rows,
};
export default board;
