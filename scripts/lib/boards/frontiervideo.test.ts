import assert from 'node:assert/strict';
import { test } from 'node:test';
import { editionPanel, readEdition, type Edition } from './frontiervideo.ts';

function sample(version: Edition['version'] = 'v1') {
  const official = version === 'v1';
  const tasks = Array.from({ length: official ? 4 : 20 }, (_, i) => 'Brief ' + i);
  const edition: Edition = {
    version, tasks, systems: new Map([['Kimi K3', ['kimi-k3', 'kimi-k3', 'Claude Code', 'kimi-k3']]]),
  };
  const id = official ? 'kimi-k3' : 'kimi';
  const heading = ['Model', 'Overall', 'Visual', 'Footage', 'Motion', 'Camera', 'Script'];
  const html = '<div data-leaderboard-version-panel="' + version + '"><div><table aria-describedby="all-score-note' +
    (official ? '' : '-v01') + '"><tr>' + heading.map(s => '<th>' + s + '</th>').join('') + '</tr>' +
    '<tr data-model="' + id + '"><th><span class="plot-model-name"' + (official ? ' title="kimi-k3"' : '') +
    '>Kimi K3</span><span class="plot-harness"><span>Claude Code</span></span></th>' +
    '<td>50.0</td>'.repeat(6) + '</tr></table></div></div>';
  const data = {
    version: official ? 'v1.0' : undefined, source: { study: 'Reconstruction cohort 2026-11-26' },
    tasks_per_form: 20, public_per_form: 4,
    models: [{ id, name: 'Kimi K3', harness: 'claude-code', model_id: official ? id : undefined,
      scriptStudy: 'kimi-k3', scored_tasks: 96 }],
    forms: ['visual', 'footage', 'motion', 'camera3d', 'script'].map((key, j) => ({
      key, column: heading[j + 2], summary: { [id]: 50.01 }, scored_counts: { [id]: 19 },
      properties: { [id]: { appearance: 48, spatial: 49, timing: 51, dynamics: 52 } },
    })),
  };
  const scores = { imaging: 100, spatial: 25, temporal: 25, dynamic: 50, overall: 50.02 };
  const script = {
    version: data.version, schema_version: official ? 2 : 1, scale: 100, category: 'script',
    total_task_count: 20, public_task_count: 4, source: { task_count: 20 },
    models: [{ id: 'kimi-k3', model_id: 'kimi-k3', harness: 'claude-code', scores }],
    tasks: tasks.map((name, i) => ({
      id: String(i), name, scores: { 'kimi-k3': i ? 1.2356 : 0 }, aspects: { 'kimi-k3': scores },
    })),
  };
  return { edition, html, data, script };
}

test('FrontierVideo selects one complete panel, ignoring templates and unrelated editions', () => {
  const a = sample(), b = sample('v0.1');
  const both = '<template>' + a.html + '</template>' + a.html + b.html;
  const [v1] = readEdition(a.edition, both, a.data, a.script);
  assert.equal(v1.score, 50); // The published total, regardless of the four public briefs.
  assert.equal(v1.metrics?.scored, 96);
  assert.equal(v1.metrics?.script_brief_0, 0);
  assert.equal(v1.metrics?.script_brief_1, 1.2356);
  assert.equal(v1.metrics?.script_brief_0_timing, 25);
  const [preview] = readEdition(b.edition, both, b.data, b.script);
  assert.equal(preview.metrics?.script_brief_1, 1.24);
  assert.equal(preview.metrics?.script_detail, 50.02);
  assert.throws(() => editionPanel(a.html, 'v0.1'), /one panel/);
  assert.throws(() => editionPanel(both + a.html, 'v1'), /one panel/);
  assert.throws(() => editionPanel(a.html.slice(0, -6) + b.html, 'v1'), /incomplete/);
  assert.throws(() => readEdition(a.edition, both, b.data, a.script), /edition/);
  assert.throws(() => readEdition(b.edition, both, b.data, a.script), /edition/);
});

test('FrontierVideo stops on a changed table, identity, measurement or denominator', () => {
  const { edition, html, data, script } = sample();
  for (const [from, to] of [
    ['>Overall<', '>Selected<'], ['>50.0<', '>—<'], ['>50.0<', '>101<'],
    ['>Claude Code<', '>Codex<'], ['title="kimi-k3"', 'title="kimi-k3.1"'],
    ['all-score-note', 'all-score-note-v01'],
  ]) assert.throws(() => readEdition(edition, html.replace(from, to), data, script));
  for (const alter of [
    (s: typeof script) => { s.tasks[0].name = s.tasks[1].name; },
    (s: typeof script) => { s.tasks[0].scores['kimi-k3'] = NaN; },
    (s: typeof script) => { s.models[0].id = 'kimi'; },
    (s: typeof script) => { s.models.push(s.models[0]); },
  ]) {
    const copy = structuredClone(script);
    alter(copy);
    assert.throws(() => readEdition(edition, html, data, copy));
  }
  data.models[0].scored_tasks = 97;
  assert.throws(() => readEdition(edition, html, data, script), /population/);
  data.forms[0].scored_counts['kimi-k3'] = 21;
  assert.throws(() => readEdition(edition, html, data, script), /value/);
});
