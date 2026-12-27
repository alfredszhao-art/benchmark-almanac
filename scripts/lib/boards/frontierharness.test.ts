import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frontierResults, type FrontierFeed } from '../../leaderboards/frontierharness-eval-v1-1.ts';

function sample(): FrontierFeed {
  const data: FrontierFeed = {
    complete: true,
    attempts: 4,
    settings: { dataset: 'frontier-harness-eval@v1.1.0' },
    models: ['GLM-5.3', 'GLM-5.3-Flash', 'DeepSeek-V4.1-Flash-1017', 'Muse Spark Open', 'Kimi-K3'].map((label) => ({
      label,
      provider: 'baseten',
      effort: 'max',
    })),
    harnesses: Array.from({ length: 22 }, (_, i) => ({ id: 'h' + i, version: '1.2', label: 'Harness ' + i })),
    tasks: Array.from({ length: 62 }, (_, i) => ({ name: 'T' + i, subset: i < 45 ? 'tb21' : 'tb4' })),
    outcomes: ['pass', 'fail', 'timeout', 'infra'],
    finished_fields: [
      'task',
      'harness',
      'model',
      'attempt',
      'outcome',
      'cost_usd',
      'input_tokens',
      'cached_tokens',
      'run_seconds',
      'lookup',
    ],
    finished: [],
  };
  for (let h = 0; h < 22; h++)
    for (let m = 0; m < 5; m++)
      for (let t = 0; t < 62; t++)
        for (let a = 1; a <= 4; a++)
          data.finished.push([t, h, m, a, a === 4 ? 2 : 0, t === 0 ? (a === 1 ? 63 : null) : 1, 100, 25, 12, a === 3 ? 1 : 0]);
  return data;
}

test('Runta pools configurations separately, weights each task equally, and counts audited passes as failures', () => {
  const { rows, parts } = frontierResults(sample());
  assert.equal(rows.length, 132);
  assert.equal(Object.keys(parts).length, 62);
  const configs = rows.filter((r) => r.models);
  assert.equal(configs.length, 22);
  assert.equal(configs[0].models?.length, 5);
  assert.equal(configs[0].metrics?.attempts, 1240);
  assert.equal(configs[0].metrics?.priced, 1225);
  const single = rows[0];
  assert.equal(single.model, 'GLM-5.3');
  assert.equal(single.metrics?.attempts, 248);
  assert.equal(single.metrics?.flagged, 62);
  assert.equal(single.metrics?.timeouts, 62);
  assert.equal(single.metrics?.task01, 50);
  assert.equal(single.metrics?.cacheHit, 25);
  assert.equal(single.score, 50);
  assert.equal(single.cost, 2);
  assert.equal(single.metrics?.timePerPass, 24);
  assert.equal(single.metrics?.costPerPass, 4);
});

test('Runta rejects missing, doubled and altered trials before refreshing the leaderboard', () => {
  const f = sample();
  f.finished[0] = f.finished[1];
  assert.throws(() => frontierResults(f), /duplicate/);
  f.finished[0] = [...f.finished[1]];
  f.finished[0][3] = 1;
  for (const [col, value] of [
    [4, 3],
    [5, -1],
    [6, 0],
    [7, 101],
    [8, NaN],
    [9, 3],
  ]) {
    const prev = f.finished[0][col];
    f.finished[0][col] = value;
    assert.throws(() => frontierResults(f), /FrontierHarness/);
    f.finished[0][col] = prev;
  }
  assert.throws(() => frontierResults({ ...f, complete: false }), /incomplete/);
  f.finished.pop();
  assert.throws(() => frontierResults(f), /incomplete/);
  f.models[0].label = 'GLM-5.3-Flash';
  assert.throws(() => frontierResults(f), /model setup/);
});

function withSolo() {
  const f = sample();
  const modelIds = [
    'zai-org/GLM-5.3',
    'zai-org/GLM-5.3-Flash',
    'deepseek-ai/DeepSeek-V4.1-Flash-1017',
    'meta-models/muse-spark-open',
    'moonshotai/Kimi-K3',
  ];
  f.models.forEach((m, i) => Object.assign(m, {
    id: m.label.toLowerCase().replaceAll(' ', '-'), model_id: modelIds[i], trials: 5456, hub_confirmed: true,
  }));
  f.harnesses = [
    ['mini-swe-agent', '2.4.6', 'mini-SWE-agent'],
    ['codex', '0.164.0+baseten-catalog.1', 'Codex CLI'],
    ['claude-code', '2.1.308', 'Claude Code'],
    ['pi', '1.4.0', 'Pi'],
    ['oh-my-pi', '18.12.6', 'Oh My Pi'],
    ['hermes', '0.22.5', 'Hermes Agent'],
    ['opencode', '1.19.4', 'OpenCode 1.19.4'],
    ['deepseek-minimal', '0.2.1-rc.3', 'DeepSeek Harness: Minimal'],
    ['deepseek-standard', '0.2.1-rc.3', 'DeepSeek Harness: Standard'],
    ['deepseek-code', '0.2.1-rc.3', 'DeepSeek Harness: Code'],
    ['deepseek-creator', '0.2.1-rc.3', 'DeepSeek Harness: Creator'],
    ['kimi-code', '2.3.1', 'KimiCode'],
    ['zcode', '0.17.0', 'ZCode'],
    ['antigravity-cli', '1.4.6', 'Antigravity CLI'],
    ['grok-build', '1.0.67', 'Grok Build'],
    ['cline-cli', '3.0.73', 'Cline CLI'],
    ['minimax-code', '0.6.13', 'MiniMax Code'],
    ['maka', '0.2.2-dev.92.20261019', 'Maka'],
    ['alma', '0.4.212', 'Alma'],
    ['copilot-cli', '1.0.103', 'GitHub Copilot CLI'],
    ['exo', '825318306c0e', 'Exo'],
    ['opencode-2.2.7', '2.2.7', 'OpenCode 2.2.7'],
  ].map(([id, version, label]) => ({ id, version, label }));
  f.settings = {
    dataset: f.settings.dataset, tasks: 62, subsets: { tb21: 45, tb4: 17 }, attempts: 4, trials_per_model: 5456,
    provider: ['baseten'], effort: ['max'], sandbox: 'Runta', cpus: [1, 4], memory_mb: [2048, 8192],
    storage_mb: 32768, agent_timeout_sec: [900, 28800], agent_timeout_multiplier: 1,
  };
  f.tasks[18].name = 'foodstuff-beta-activity';
  const versions = Object.fromEntries(f.harnesses.map(h => [h.id, h.version]));
  f.models.push({
    id: 'deepseek-v4.1-flash-1214', label: 'DeepSeek-V4.1-Flash-1214', model_id: 'DeepSeek-Flash',
    provider: 'minimax', effort: 'max', trials: 1364, hub_confirmed: true, pooled: false,
    settings: { ...f.settings, attempts: 1, trials_per_model: 1364, provider: ['minimax'] },
    harness_versions: { ...versions, codex: '0.164.0+minimax-catalog.1', exo: '825318306c0e-chatargs' },
  });
  f.harnesses.forEach((harness, h) => {
    for (let t = 0; t < 62; t++) {
      const infra = harness.id === 'antigravity-cli' && t === 18;
      f.finished.push([t, h, 5, 1, infra ? 3 : 0, infra ? 777 : 3, 100, infra ? 0 : 75, infra ? 999 : 2, t === 0 ? 1 : 0]);
    }
  });
  return f;
}

test('Runta keeps MiniMax out of the five-model pool and excludes the unscored attempt', () => {
  const f = withSolo();
  const { rows, parts } = frontierResults(f);
  const before = frontierResults({ ...f, models: f.models.slice(0, 5), finished: f.finished.slice(0, 27280) });
  assert.deepEqual(rows.filter(r => r.model !== f.models[5].label), before.rows);
  const added = rows.filter(r => r.model === f.models[5].label);
  assert.equal(added.length, 22);
  assert(added.every(r => r.trials === 1 && !r.models && r.setting?.includes('MiniMax')));
  assert.equal(added.find(r => r.harness === 'Exo')?.setting, 'Agent 825318306c0e-chatargs, MiniMax, max reasoning');
  assert.equal(added.find(r => r.harness === 'Codex CLI')?.setting, 'Agent 0.164.0+minimax-catalog.1, MiniMax, max reasoning');
  const row = added.find(r => r.harness === 'Antigravity CLI')!;
  const missing = Object.keys(parts).find(k => parts[k].name === 'foodstuff-beta-activity')!;
  assert.equal(row.metrics?.[missing], undefined);
  assert.equal(row.metrics?.infrastructure, 1);
  assert.equal(row.metrics?.attempts, 61);
  assert.equal(row.metrics?.passes, 60);
  assert.equal(row.score, 100 * (60 / 61));
  assert.equal(row.cost, 3);
  assert.equal(row.metrics?.seconds, 2);
  assert.equal(row.metrics?.cacheHit, 75);
  assert.equal(added[0].metrics?.attempts, 62);
  assert.equal(added[0].metrics?.infrastructure, 0);

  // Model column order must not change membership in the pool.
  f.models.unshift(f.models.pop()!);
  for (const trial of f.finished) trial[2] = (Number(trial[2]) + 1) % 6;
  assert.deepEqual(frontierResults(f).rows.filter(r => r.models), before.rows.filter(r => r.models));
});

test('Runta rejects a different solo setup and any other gap in the completed feed', () => {
  const f = withSolo();
  const model = f.models[5];
  for (const change of [
    { pooled: true }, { hidden: true }, { provider: 'baseten' }, { trials: 5456 },
    { settings: { ...model.settings!, attempts: 4 } },
    { harness_versions: { ...model.harness_versions, exo: '825318306c0e' } },
  ]) {
    assert.throws(() => frontierResults({ ...f, models: [...f.models.slice(0, 5), { ...model, ...change }] }), /setup|settings|versions/);
  }
  assert.throws(() => frontierResults({ ...f, outcomes: ['pass', 'fail', 'timeout', 'skipped'] }), /outcome/);
  assert.throws(() => frontierResults({ ...f, finished: f.finished.slice(0, -1) }), /incomplete/);
  f.finished[27280][3] = 2;
  assert.throws(() => frontierResults(f), /index/);
  f.finished[27280][3] = 1;
  f.finished[27280][4] = 3;
  assert.throws(() => frontierResults(f), /unscored/);
});
