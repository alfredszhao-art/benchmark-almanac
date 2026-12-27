import { modelTables } from '../lib/boards/omneky-models.ts';
import { adScore, checkCards, comparison, percentage } from '../lib/boards/omneky.ts';
import { fetchText } from '../lib/util.ts';
import type { Leaderboard, LeaderboardRow } from './types.ts';

const feed = 'https://www.omneky.com/tastebench/model-evals';
// Some product variants have no exact match in the model catalog. Keep their published names.
const models: [string, string, string, string?][] = [
  ['GPT Image 2.5 Sunburst', 'OpenAI', 'openai-sunburst', 'gpt-image-2-5-sunburst'],
  ['GPT Image 2.6 Sunburst', 'OpenAI', 'openai-sunburst-2-6', 'gpt-image-2-6-sunburst'],
  ['Nano Banana 2.1', 'Google', 'google-nano-banana-2-1', 'gemini-nano-banana-2-1'],
  ['GPT Image 2.6 Flare', 'OpenAI', 'openai-flare-2-6', 'gpt-image-2-6-flare'],
  ['GPT Image 2.5 Flare', 'OpenAI', 'openai-flare', 'gpt-image-2-5-flare'],
  ['GPT Image 2', 'OpenAI', 'openai-image-2', 'gpt-image-2'],
  ['MiniMax H3 Image', 'MiniMax', 'minimax-h3-image', 'minimax-h3-image'],
  ['Nano Banana Pro', 'Google', 'google-nano-banana-pro', 'gemini-3-pro-image-preview-nano-banana-pro'],
  ['Grok Imagine 2.0', 'xAI', 'xai-grok-imagine', 'grok-imagine-image-2-0'],
  ['Muse Image', 'Meta', 'meta-muse', 'muse-image'],
  ['MiniMax H3 Image Highspeed', 'MiniMax', 'minimax-h3-image-highspeed'],
  ['Ideogram 4.5', 'Ideogram', 'ideogram-4-5', 'ideogram-4-5'],
  ['Nano Banana 2', 'Google', 'google-nano-banana-2', 'gemini-3-1-flash-image'],
  ['FLUX 3 Image', 'Black Forest Labs', 'bfl-flux-3'],
  ['Seedream 5.5', 'ByteDance', 'bytedance-seedream-5-5', 'seedream-5-5'],
  ['Seedream 5 Pro', 'ByteDance', 'bytedance-seedream'],
];

export function readOmnekyImage(html: string): LeaderboardRow[] {
  const { page, rows } = comparison(html, [
    'Published November 13, 2026', '16 Image models tested 937 Ads generated 2,761 Blind judge reviews 5 Languages',
    '59 real ad briefs across 4 brands and 5 languages', '59 briefs in this view',
    'First try, with Omneky\'s review step switched off', 'Three frontier AI models from three different labs',
    'quality scores from 1 (broken) to 10 (agency-grade)', 'passes every check and most judges would run it as-is',
    "Grok Imagine 2.0 couldn't run 3 briefs", "Ideogram 4.5 couldn't run 2 briefs",
  ], ['#', 'Model', 'Ad score', 'Ready to run', 'Show details'], models.length);
  checkCards(page, rows.map(([rank, label, ad, rate]) => [rank, label, 'Ad score', ad, 'Ready to run', rate].join(' ')));
  let previous = 10;
  return rows.map(([, label, ad, rate]) => {
    const entry = models.find(([name, lab]) => label === name + ' ' + lab);
    const score = adScore(ad);
    if (!entry || score > previous) throw new Error('Omneky image roster or ordering changed');
    previous = score;
    return { model: entry[0], score, harness: 'Omneky', setting: 'First attempt, review off',
      metrics: { ready: percentage(rate) }, preserveSourceNumbers: true };
  });
}

const benchmark = 'omneky-taste-bench-image';
const roster = new Map<string, [string, string]>(models.map(([name, lab, key]) => [name, [key, lab]]));
export function readOmnekyImageReport(html: string, retrieved: string) {
  const rows = readOmnekyImage(html);
  return { rows, tables: { [benchmark]: modelTables(html, 'image', feed, retrieved, rows, roster) } };
}

async function load(_: unknown, retrieved: string) {
  return readOmnekyImageReport(await fetchText(feed, { redirect: 'error' }), retrieved);
}

const board: Leaderboard = {
  benchmark,
  feed, url: feed + '#leaderboard',
  terms: 'Omneky publishes this comparison on its public site. The reader uses only the public results, without accessing the platform or ad assets. https://www.omneky.com/terms',
  headline: 'Omneky reported 937 ads and 2,761 blind reviews on November 13, 2026. Omneky prepared the briefs for every model. Some models could not run every brief.',
  aliases: Object.fromEntries(models.flatMap(([name, , , id]) => id ? [[name, id]] : [])),
  aliasesOnly: true, retainParticipants: true, harnesses: 'system', showUnlistedHarness: true,
  stats: { ready: { name: 'Ready to run', unit: '%', better: 'higher', note: 'The ad passed every required check and most judges would run it as submitted.' } },
  fetchWithTables: load,
  fetch: async () => (await load(undefined, new Date().toISOString().slice(0, 10))).rows,
};
export default board;
