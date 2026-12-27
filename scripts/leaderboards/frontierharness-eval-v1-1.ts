// Runta's public leaderboard offers five pooled models and one separate MiniMax run.
// Its client (js/live.js, raceLine and leaderboardOf) counts audited passes as failures,
// averages priced attempts within each task first, and pools cached and input tokens.
import { fetchJson } from '../lib/util.ts';
import type { BoardPart, Leaderboard, LeaderboardRow } from './types.ts';

const feed = 'https://frontierharness.org/api/live';
const models = ['GLM-5.3', 'GLM-5.3-Flash', 'DeepSeek-V4.1-Flash-1017', 'Muse Spark Open', 'Kimi-K3'];
const profiles: Record<string, string> = {
  'deepseek-minimal': 'DSH Minimal',
  'deepseek-standard': 'DSH Standard',
  'deepseek-creator': 'DSH Creator',
  'deepseek-code': 'DSH Code',
  opencode: 'OpenCode v1',
  'opencode-2.2.7': 'OpenCode v2',
};
type Setup = {
  dataset: string;
  attempts?: number;
  tasks?: number;
  subsets?: { tb21: number; tb4: number };
  provider?: string[];
  effort?: string[];
  trials_per_model?: number;
  cpus?: number[];
  memory_mb?: number[];
  storage_mb?: number;
  agent_timeout_sec?: number[];
  agent_timeout_multiplier?: number;
  sandbox?: string;
};
type Run = {
  label: string;
  provider: string;
  effort: string;
  id?: string;
  model_id?: string;
  pooled?: boolean | null;
  hidden?: boolean;
  hub_confirmed?: boolean;
  trials?: number;
  settings?: Setup | null;
  harness_versions?: Record<string, string> | null;
};
export type FrontierFeed = {
  complete: boolean;
  attempts: number;
  settings: Setup;
  tasks: { name: string; subset: string }[];
  models: Run[];
  harnesses: { id: string; label: string; version: string }[];
  outcomes: string[];
  finished_fields: string[];
  finished: unknown[][];
};

function check(test: unknown, what: string): asserts test {
  if (!test) throw new Error('FrontierHarness 1.1: ' + what);
}
function nonnegative(n: unknown): number {
  check(typeof n === 'number' && Number.isFinite(n) && n >= 0, 'invalid measurement');
  return n;
}
function index(n: unknown, length: number): number {
  check(typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < length, 'invalid trial index');
  return n;
}

type Task = { passes: number; count: number; usd: number; priced: number };
function group() {
  return { parts: new Map<string, Task>(), excluded: new Set<string>(), input: 0, cached: 0, seconds: 0, flagged: 0, timeouts: 0 };
}

// Runta's live.js keeps solo_models out of race.all. A model can also override
// the trial cap and the versions of the harnesses used for its own tab.
const soloLabel = 'DeepSeek-V4.1-Flash-1214';
const pooledIds: Record<string, string> = {
  'GLM-5.3': 'zai-org/GLM-5.3',
  'GLM-5.3-Flash': 'zai-org/GLM-5.3-Flash',
  'DeepSeek-V4.1-Flash-1017': 'deepseek-ai/DeepSeek-V4.1-Flash-1017',
  'Muse Spark Open': 'meta-models/muse-spark-open',
  'Kimi-K3': 'moonshotai/Kimi-K3',
};
const versions: Record<string, string> = {
  'mini-swe-agent': '2.4.6',
  'codex': '0.164.0+baseten-catalog.1',
  'claude-code': '2.1.308',
  'pi': '1.4.0',
  'oh-my-pi': '18.12.6',
  'hermes': '0.22.5',
  'opencode': '1.19.4',
  'deepseek-minimal': '0.2.1-rc.3',
  'deepseek-standard': '0.2.1-rc.3',
  'deepseek-code': '0.2.1-rc.3',
  'deepseek-creator': '0.2.1-rc.3',
  'kimi-code': '2.3.1',
  'zcode': '0.17.0',
  'antigravity-cli': '1.4.6',
  'grok-build': '1.0.67',
  'cline-cli': '3.0.73',
  'minimax-code': '0.6.13',
  'maka': '0.2.2-dev.92.20261019',
  'alma': '0.4.212',
  'copilot-cli': '1.0.103',
  'exo': '825318306c0e',
  'opencode-2.2.7': '2.2.7',
};
const soloVersions: Record<string, string> = {
  ...versions,
  codex: '0.164.0+minimax-catalog.1',
  exo: '825318306c0e-chatargs',
};

function range(values: number[] | undefined, low: number, high: number) {
  return Array.isArray(values) && values.length === 2 && values[0] === low && values[1] === high;
}

function checkSetup(s: Setup | null | undefined, provider: string, cap: number) {
  check(
    s?.dataset === 'frontier-harness-eval@v1.1.0' && s.tasks === 62 && s.subsets?.tb21 === 45 &&
      s.subsets.tb4 === 17 && s.attempts === cap && s.trials_per_model === 1364 * cap &&
      s.sandbox === 'Runta' && range(s.cpus, 1, 4) && range(s.memory_mb, 2048, 8192) &&
      s.storage_mb === 32768 && range(s.agent_timeout_sec, 900, 28800) && s.agent_timeout_multiplier === 1 &&
      Array.isArray(s.provider) && s.provider.length === 1 && s.provider[0] === provider &&
      Array.isArray(s.effort) && s.effort.length === 1 && s.effort[0] === 'max',
    'run settings changed',
  );
}

export function frontierResults(data: FrontierFeed) {
  const { tasks, harnesses, models: labels, outcomes, finished_fields: fields, finished } = data;
  check(
    data.complete && data.settings?.dataset === 'frontier-harness-eval@v1.1.0' && data.attempts === 4,
    'incomplete or different edition',
  );
  const solo = labels.find((m) => m.label === soloLabel);
  const pool = labels.filter((m) => m !== solo);
  check(
    pool.length === models.length &&
      new Set(pool.map((m) => m.label)).size === models.length &&
      pool.every((m) => models.includes(m.label) && m.provider === 'baseten' && m.effort === 'max' &&
        (m.pooled == null || m.pooled === true) && !m.hidden && m.settings == null && m.harness_versions == null &&
        (m.trials === undefined || m.trials === 5456) &&
        (m.model_id === undefined || m.model_id === pooledIds[m.label])),
    'model setup changed',
  );
  if (solo) {
    check(
      labels.length === 6 && labels.every((m) => m.hub_confirmed === true) && new Set(labels.map((m) => m.id)).size === 6 &&
        pool.every((m) => m.id === m.label.toLowerCase().replaceAll(' ', '-') &&
          m.model_id === pooledIds[m.label] && m.trials === 5456) &&
        solo.id === 'deepseek-v4.1-flash-1214' && solo.model_id === 'DeepSeek-Flash' &&
        solo.provider === 'minimax' && solo.effort === 'max' && solo.pooled === false &&
        !solo.hidden && solo.trials === 1364,
      'model setup changed',
    );
    checkSetup(data.settings, 'baseten', 4);
    checkSetup(solo.settings, 'minimax', 1);
    const own = solo.harness_versions;
    check(
      own && Object.keys(own).length === 22 && harnesses.every((h) =>
        Object.hasOwn(versions, h.id) && h.version === versions[h.id] && own[h.id] === soloVersions[h.id]),
      'harness versions changed',
    );
  }
  check(
    harnesses.length === 22 && new Set(harnesses.map((h) => h.id)).size === 22 && harnesses.every((h) => h.id && h.label && h.version),
    'invalid harness list',
  );
  check(
    tasks.length === 62 &&
      new Set(tasks.map((t) => t.name)).size === 62 &&
      tasks.every((t) => t.name && (t.subset === 'tb21' || t.subset === 'tb4')) &&
      tasks.filter((t) => t.subset === 'tb21').length === 45,
    'invalid task list',
  );
  check(new Set(fields).size === fields.length && finished.length === (solo ? 28644 : 27280), 'incomplete feed');
  check(outcomes.join('|') === 'pass|fail|timeout|infra', 'outcome definitions changed');
  check(['task', 'harness', 'model', 'attempt', 'outcome', 'lookup', 'cost_usd', 'input_tokens', 'cached_tokens', 'run_seconds']
    .every(key => fields.includes(key)), 'missing field');

  const parts: Record<string, BoardPart> = {};
  const names = new Map<string, string>();
  for (const [i, t] of [...tasks].sort((a, b) => a.name.localeCompare(b.name)).entries()) {
    const key = 'task' + String(i + 1).padStart(2, '0');
    parts[key] = { name: t.name, group: t.subset === 'tb21' ? 'Terminal-Bench 2.1' : 'Terminal-Bench 4' };
    names.set(t.name, key);
  }
  const columns = Object.fromEntries(fields.map((k, i) => [k, i]));
  const groups = harnesses.map(() => Array.from({ length: labels.length + 1 }, group));
  const seen = new Set<number>();
  for (const row of finished) {
    check(row.length === fields.length, 'trial field count');
    const task = index(row[columns.task], tasks.length);
    const h = index(row[columns.harness], harnesses.length);
    const m = index(row[columns.model], labels.length);
    const separate = labels[m] === solo;
    const attempt = index(nonnegative(row[columns.attempt]) - 1, separate ? 1 : data.attempts);
    const key = ((h * labels.length + m) * tasks.length + task) * data.attempts + attempt;
    check(!seen.has(key), 'duplicate trial');
    seen.add(key);
    const outcome = outcomes[index(row[columns.outcome], outcomes.length)];
    // Runta's leaderboardOf excludes infrastructure failures from scores, costs and time.
    // The single-attempt tab has one such task. Never impute a failure or fill a missing trial.
    if (outcome === 'infra') {
      check(separate && harnesses[h].id === 'antigravity-cli' && tasks[task].name === 'foodstuff-beta-activity',
        'unscored trial');
      groups[h][m].excluded.add(names.get(tasks[task].name)!);
      continue;
    }
    const flagged = index(row[columns.lookup], 3) > 0;
    const usd = row[columns.cost_usd];
    const input = row[columns.input_tokens];
    const cached = row[columns.cached_tokens];
    check((input === null && cached === null) || nonnegative(input) >= nonnegative(cached), 'invalid cache count');
    const part = names.get(tasks[task].name)!;
    const targets = separate ? [groups[h][m]] : [groups[h][m], groups[h][labels.length]];
    for (const g of targets) {
      const t = g.parts.get(part) ?? { passes: 0, count: 0, usd: 0, priced: 0 };
      if (outcome === 'pass' && !flagged) t.passes++;
      t.count++;
      if (usd !== null) {
        t.usd += nonnegative(usd);
        t.priced++;
      }
      g.parts.set(part, t);
      if (flagged) g.flagged++;
      if (outcome === 'timeout') g.timeouts++;
      g.seconds += nonnegative(row[columns.run_seconds]);
      if (input !== null) {
        g.input += nonnegative(input);
        g.cached += nonnegative(cached);
      }
    }
  }

  const rows: LeaderboardRow[] = [];
  for (const [h, config] of harnesses.entries()) {
    for (const [m, g] of groups[h].entries()) {
      const pooled = m === labels.length;
      const separate = !pooled && labels[m] === solo;
      const cap = separate ? 1 : data.attempts;
      const attempts = cap * (pooled ? pool.length : 1);
      const scoredTasks = tasks.length - g.excluded.size;
      const total = scoredTasks * attempts;
      let costSum = 0,
        priced = 0,
        passes = 0;
      const subscores: Record<string, number> = {};
      for (const key of Object.keys(parts)) {
        if (g.excluded.has(key)) continue;
        const r = g.parts.get(key);
        check(r && r.count === attempts && r.priced > 0, 'missing task coverage');
        costSum += r.usd / r.priced;
        passes += r.passes;
        priced += r.priced;
        subscores[key] = (100 * r.passes) / r.count;
      }
      check(g.input > 0 && passes > 0, 'missing input or pass count');
      const rate = passes / total;
      const cost = Math.round((1e6 * costSum) / scoredTasks) / 1e6;
      const seconds = Math.round((1e3 * g.seconds) / total) / 1e3;
      rows.push({
        model: pooled ? 'Five-model average' : labels[m].label,
        models: pooled ? models : undefined,
        harness: profiles[config.id] ?? config.label,
        setting: separate
          ? 'Agent ' + soloVersions[config.id] + ', MiniMax, max reasoning'
          : 'Agent ' + config.version + ', Baseten, max reasoning',
        trials: cap,
        score: 100 * rate,
        cost,
        ...(separate ? { preserveCostPrecision: true } : {}),
        metrics: {
          passes,
          attempts: total,
          ...(separate ? { infrastructure: g.excluded.size } : {}),
          priced,
          costPerPass: cost / rate,
          timePerPass: seconds / rate,
          seconds,
          cacheHit: (100 * g.cached) / g.input,
          flagged: g.flagged,
          timeouts: g.timeouts,
          ...subscores,
        },
      });
    }
  }
  return { parts, rows };
}

const board: Leaderboard = {
  benchmark: 'frontierharness-eval-v1-1',
  url: 'https://frontierharness.org/leaderboard/v1.1/',
  feed,
  terms: 'Runta publishes the completed trials and the scoring rules on its public leaderboard.',
  harnesses: 'system',
  // Keep both the pooled rows and the solo run if a future feed drops a setting.
  retainParticipants: true,
  headlineFromFeed: true,
  partsFromFeed: true,
  headline:
    'The five-model averages combine 1,240 Baseten attempts per harness. Runta counts flagged attempts as failures.',
  chart: {
    title: 'Pass rate versus average cost per task',
    x: { key: 'cost', label: 'Cost per task', unit: '$', better: 'lower' },
    y: { key: 'score', label: 'Pass rate', unit: '%', better: 'higher' },
    note: 'Runta averages the priced attempts for each task, then weights the scored tasks equally.',
  },
  stats: {
    passes: { name: 'Successful attempts', unit: 'count', better: 'higher' },
    attempts: { name: 'Scored attempts', unit: 'count' },
    infrastructure: { name: 'Infrastructure failures', unit: 'count', note: 'Runta excludes these attempts from the pass rate.' },
    priced: { name: 'Attempts with a reported cost', unit: 'count' },
    costPerPass: { name: 'Cost per pass', unit: 'usd', better: 'lower' },
    timePerPass: { name: 'Time per pass', unit: 'seconds', better: 'lower' },
    seconds: { name: 'Mean time per task', unit: 'seconds', better: 'lower' },
    cacheHit: { name: 'Cache hit rate', unit: '%', better: 'higher' },
    flagged: { name: 'Flagged attempts', unit: 'count', better: 'lower' },
    timeouts: { name: 'Timeouts', unit: 'count', better: 'lower' },
  },
  exactMetrics: ['costPerPass', 'timePerPass', 'seconds', 'cacheHit'],
  async fetch() {
    const data = await fetchJson<FrontierFeed>(feed, { redirect: 'error' });
    const { parts, rows } = frontierResults(data);
    board.headline =
      'The five Baseten models ran four attempts per task. Each pooled result covers 1,240 attempts. ' +
      (data.models.some((m) => m.label === soloLabel)
        ? 'DeepSeek-V4.1-Flash-1214 ran separately on MiniMax with one attempt per task. '
        : '') +
      'Runta counts flagged attempts as failures and excludes infrastructure errors.';
    board.parts = parts;
    return rows;
  },
};
export default board;
