import type { MeasureTable } from '../../../src/lib/measure-tables.ts';
import type { LeaderboardRow } from '../../leaderboards/types.ts';
import { check, checkBriefs, checkExamples, column, language, payload, score, unique, type Example } from './omneky.ts';
import { nextFlight, tables, text } from '../html.ts';

type Track = 'image' | 'video';
type Metric = number | null;
type Model = { key: string; name: string; provider: string };
type Result = {
  model: string; scored: number; unsupported: number; refused?: number;
  adScore: Metric; readyToRun: Metric; passedChecks: Metric;
  medianRenderSeconds: Metric; costPerAd?: Metric; exactScript?: Metric;
  subScores: Record<string, Metric>; checkFailRates: Record<string, Metric>;
};
type View = { id: string; kind: 'all' | 'start' | 'language'; value: string | null; caseCount: number; rows: Result[] };
type Render = {
  model: string; status: 'scored' | 'unsupported' | 'not_scored' | 'refused';
  adScore: Metric; readyToRun: boolean; passedChecks: boolean;
};
type Brief = { id: string; start: string; brandName: string; aspectRatio: string; language: string; renders: Render[] };

const starts: Record<Track, Record<string, string>> = {
  image: { 'no-prompt': 'No prompt', 'quick-idea': 'Quick idea', pasted: 'Pasted prompt', detailed: 'Detailed brief',
    'exact-copy': 'Exact copy', 'image-only': 'Image only', formats: 'Story & feed', 'brand-kit': 'Full brand kit' },
  video: { 'no-prompt': 'No prompt', 'quick-idea': 'Quick idea', pasted: 'Pasted prompt', detailed: 'Detailed scene',
    'exact-script': 'Exact script', 'no-speech': 'No speech', widescreen: 'Widescreen',
    'many-images': 'Many product images', 'product-link': 'Product link' },
};

const quality = {
  image: ['brief_adherence', 'brand_fit', 'typography', 'composition', 'visual_quality', 'ad_effectiveness',
    'copy_quality', 'prompt_adherence'],
  video: ['brief_adherence', 'prompt_adherence', 'brand_fit', 'ad_effectiveness', 'hook',
    'cinematography_and_pacing', 'realism', 'voice_realism', 'audio_quality', 'script_quality'],
};
const checks = {
  image: ['logo', 'product_fidelity', 'product_presence', 'required_copy', 'language_script', 'no_gibberish',
    'no_fabricated_claims', 'anatomy_artifacts', 'text_mode', 'safe_zone', 'brand_safety'],
  video: ['product_fidelity', 'product_presence', 'logo', 'spoken_script', 'spoken_language', 'pronunciation',
    'closing_line', 'hallucinated_text', 'no_generated_on_screen_text', 'no_fabricated_claims', 'shot_match',
    'temporal_coherence', 'anatomy', 'av_sync', 'clean_ending', 'brand_safety'],
};

function pct(value: number) {
  check(Number.isFinite(value) && value >= 0 && value <= 1, 'fraction');
  return Number((value * 100).toFixed(2));
}

function field(key: string) {
  return key === 'av_sync' ? 'Audio and video sync' : key[0].toUpperCase() + key.slice(1).replaceAll('_', ' ');
}

export function modelTables(html: string, track: Track, source: string, retrieved: string,
    rows: LeaderboardRow[], roster: Map<string, [string, string]>) {
  const video = track === 'video';
  const { views, models, track: type } = payload<{ views: View[]; models: Model[]; track: Track }>(html, 'views');
  const data = payload<{ cases: Brief[]; models: string[]; track: string; edition: string; kind: Track }>(html, 'cases');
  const flight = nextFlight(html);
  check(type === track && data.track === track + '-ads' && data.kind === track &&
    data.edition === (video ? '2026-12' : '2026-11') &&
    flight.includes('How often each check failed. Lower is better.') &&
    flight.includes(video ? 'Share of required script lines the judges heard exactly' : 'Average model cost to render one ad, at published prices.'),
  'edition or units');
  // The details control expands the measurements below. A new outbound link needs review.
  const buttons = tables(html).find(t => t[0]?.at(-1)?.text === 'Show details')?.slice(1);
  check(buttons?.length === rows.length && buttons.every(r => {
    const cell = r.at(-1)!;
    return !cell.text && !/<a\b|href=/i.test(cell.html) && /<button\b[^>]*aria-label="Show details"/.test(cell.html);
  }), 'details control');
  const byName = unique(models, [...roster.keys()], m => m.name, 'model');
  const keys = [...roster.values()].map(([key]) => key);
  const byKey = unique(models, keys, m => m.key, 'model key');
  for (const { name, key, provider } of models) {
    check(roster.get(name)?.[0] === key && key.split('-')[0] === provider, 'model binding');
  }
  const cases = data.cases;
  checkBriefs(cases, video ? { en: 24, ja: 7, ar: 1, hi: 1, es: 1 } : { en: 27, ja: 8, ar: 8, hi: 8, es: 8 });
  const languages = Object.keys(language);
  const groups = ['all', ...Object.keys(starts[track]).map(k => 'start:' + k), ...languages.map(k => 'language:' + k)];
  const viewsById = unique(views, groups, v => v.id, 'views');
  const order = rows.map(r => byName.get(r.model)!.key);
  check(rows.length === keys.length && data.models.length === keys.length && data.models.every((ref, i) =>
    /^\$[0-9a-f]+:[\w:]+:models:\d+$/.test(ref) && models[Number(ref.split(':').at(-1))]?.key === order[i]),
  'example model order');
  const label = (name: string) => name + ' ' + roster.get(name)![1];
  const scope = video ? 'One take per model with Omneky’s script and direction.' :
    'Each model used Omneky’s prepared brief with the review step off.';
  function table(key: string, title: string, locator: string, columns: MeasureTable['columns'], note: string): MeasureTable {
    return { key, title, source, retrieved, locator, condition: scope, note, columns, rows: [] };
  }

  const ad = column('Ad score', 'Blind quality rating out of 10.', 'score', 'higher', 'score');
  const details = table('briefs', 'Individual briefs', 'Every brief, by brief ID and model.', [
    ad,
    column('Ready to run', 'One means the ad passed every check and won majority approval.', 'binary', 'higher'),
    column('Passed checks', 'One means the judges reported no failed check.', 'binary', 'higher'),
  ], 'These are the scored ads. The next table lists unavailable results.');
  const reason = video ? 'refused' : 'not_scored';
  const missing = table('missing', 'Briefs without an ad score', 'Every brief, status of unavailable results.', [
    column('Unsupported', 'The model could not process the input.', 'binary'),
    video ? column('Refused', 'The content filter refused this request.', 'binary') :
      column('Unscored', 'The publisher marked this output as not scored.', 'binary'),
  ], 'One identifies the reported reason. An absent ad score has no numeric value.');
  const caption = 'Leaderboard, More metrics. Each filter applies separately.';
  const coverage = table('coverage', 'Coverage and render time', caption, [
    column('Briefs', 'Number of briefs in this group.', 'count'),
    column('Scored', 'Count labeled scored in the publisher’s summary.', 'count'),
    column('Unsupported', 'Number of requests outside the input limits.', 'count'),
    ...(video ? [column('Refused', 'Content filter refusals included in the readiness denominator.', 'count')] : []),
    column('Median render time', 'Median time for the model to return one ad.', 'seconds', 'lower'),
    ...(!video ? [column('Cost per ad', 'Mean render cost at published model prices.', 'usd', 'lower')] : []),
  ], video ? 'The publisher excludes unsupported requests and counts refusals as not ready.' :
    'For Muse Image the summary counts 59 requests. The individual results mark two English outputs as unscored, leaving 57 ad scores.');
  const comparison = table('groups', 'Ad quality and readiness by group', caption, [
    ad, column('Ready to run', 'Share ready for immediate use.', '%', 'higher', 'score'),
    column('Passed checks', 'Share with no failed check.', '%', 'higher', 'score'),
    ...(video ? [column('Exact script', 'Share of required script lines heard exactly, where applicable.', '%', 'higher', 'score')] : []),
    column('Position', 'Order in Omneky’s results for this group.', 'rank', 'lower'),
  ], 'The leaderboard rounds before displaying results. Omneky’s order within a displayed tie can differ from the order by full precision.');
  const dimensions = table('dimensions', 'Quality by dimension', 'Leaderboard, Show details, Quality scores.',
    quality[track].map(k => column(field(k), 'Quality out of 10 for ' + field(k).toLowerCase() + '.', 'score', 'higher', 'score')),
    'The judges scored the dimensions independently. The overall comparison uses the publisher’s ad score.');
  const failures = table('checks', 'Failure rates by check', 'Leaderboard, Show details, Reliability checks.',
    checks[track].map(k => column(field(k), 'Failure rate for the “' + field(k) + '” check.', '%', 'lower', 'score')),
    'Each column gives a failure rate. An ad can fail more than one check.');

  const examples: Example[] = [];
  const renders = new Map<string, Map<string, Render>>();
  for (const brief of cases) {
    const start = starts[track][brief.start];
    check(Object.hasOwn(starts[track], brief.start), 'brief group');
    const byModel = unique(brief.renders, keys, r => r.model, 'renders');
    renders.set(brief.id, byModel);
    const setting = [brief.id, language[brief.language], start].join(' · ');
    const example: string[] = [];
    for (const key of order) {
      const r = byModel.get(key)!;
      const entry = { label: byKey.get(key)!.name, setting };
      check(typeof r.readyToRun === 'boolean' && typeof r.passedChecks === 'boolean' &&
        (!r.readyToRun || r.passedChecks), 'check outcome');
      if (r.status === 'scored') {
        check(r.adScore !== null, 'missing score');
        details.rows.push({ ...entry, values: [score(r.adScore), Number(r.readyToRun), Number(r.passedChecks)] });
        example.push((r.readyToRun ? 'Ready to run ' : '') + r.adScore.toFixed(1));
      } else {
        check((r.status === 'unsupported' || r.status === reason) && r.adScore === null &&
          !r.readyToRun && !r.passedChecks, 'unavailable result');
        missing.rows.push({ ...entry, values: [Number(r.status === 'unsupported'), Number(r.status === reason)] });
        example.push(video && r.status === 'unsupported'
          ? 'Not supported: this story is longer than the prompt the model accepts. —' : '');
      }
    }
    examples.push({ prefix: [start, brief.brandName, language[brief.language], '· Format', brief.aspectRatio].join(' '), values: example });
  }
  checkExamples(html, 'Brief', rows.map(r => label(r.model)), examples);
  check(details.rows.length === (video ? 293 : 937) &&
    missing.rows.filter(r => r.values[0]).length === (video ? 10 : 5), 'generated ad counts');

  const page = text(html);
  for (const group of groups) {
    const view = viewsById.get(group)!;
    const [kind, value] = group.split(':');
    const selected = cases.filter(b => kind === 'all' || (kind === 'language' ? b.language : b.start) === value);
    check(view.kind === kind && view.value === (value ?? null) && view.caseCount === selected.length &&
      selected.length, 'group filter or size');
    const setting = kind === 'all' ? 'All briefs' : kind === 'language' ? language[value] : starts[track][value];
    unique(view.rows, keys, x => x.model, 'view rows');
    for (const [i, x] of view.rows.entries()) {
      const name = byKey.get(x.model)!.name;
      const entry = { label: name, setting };
      const results = selected.map(b => renders.get(b.id)!.get(x.model)!);
      const actual = results.filter(r => r.status === 'scored');
      const unsupported = results.filter(r => r.status === 'unsupported').length;
      check(x.unsupported === unsupported && x.scored === results.length - unsupported &&
        (video ? x.refused === results.filter(r => r.status === 'refused').length : x.refused === undefined),
      'reported counts');
      const { medianRenderSeconds: time, costPerAd: cost, adScore: ad, readyToRun: ready, passedChecks: passed } = x;
      check(Object.keys(x.subScores).length === quality[track].length &&
        Object.keys(x.checkFailRates).length === checks[track].length, 'dimension count');
      const sub = quality[track].map(k => x.subScores[k]);
      const rates = checks[track].map(k => x.checkFailRates[k]);
      coverage.rows.push({ ...entry, values: [selected.length, x.scored, x.unsupported,
        ...(video ? [x.refused!] : []), time, ...(video ? [] : [cost!])] });
      if (!x.scored) {
        check([ad, ready, passed, time, video ? x.exactScript : cost, ...sub, ...rates].every(v => v === null),
          'unsupported group scores');
        continue;
      }
      check(ad !== null && ready !== null && passed !== null && time !== null && Number.isFinite(time) && time > 0 &&
        (video || (Number.isFinite(cost) && cost! >= 0)), 'missing or invalid group scores');
      // Use the source denominators, including refusals and two unscored Muse images.
      // Individual ratings have three decimals and summary scores have four.
      check(actual.length && Math.abs(actual.reduce((n, r) => n + r.adScore!, 0) / actual.length - score(ad)) <= 0.000551 &&
        Math.abs(results.filter(r => r.readyToRun).length / x.scored - ready) <= 0.000051 &&
        Math.abs(results.filter(r => r.passedChecks).length / x.scored - passed) <= 0.000051,
      'aggregate and individual ratings disagree');
      if (kind === 'all') {
        const row = rows[i];
        check(row.model === name && Number(ad.toFixed(1)) === (video ? row.metrics?.adScore : row.score) &&
          Math.round(100 * ready) === (video ? row.score : row.metrics?.ready), 'visible ranking');
      } else if (!i && value !== 'en' && selected.length >= 3) {
        const a = ad.toFixed(1) + ' ad score', b = Math.round(100 * ready) + '% ready to run';
        check(page.includes([setting, label(name), video ? b : a, video ? a : b, selected.length, 'briefs'].join(' ')),
          'group leader ' + setting);
      }
      comparison.rows.push({ ...entry, values: [ad, pct(ready), pct(passed),
        ...(video ? [x.exactScript === null ? null : pct(x.exactScript!)] : []), i + 1] });
      dimensions.rows.push({ ...entry, values: sub.map(x => score(x!)) });
      failures.rows.push({ ...entry, values: rates.map(x => pct(x!)) });
    }
  }
  return [comparison, coverage, dimensions, failures, details, missing];
}
