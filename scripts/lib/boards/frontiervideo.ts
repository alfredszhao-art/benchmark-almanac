import type { BoardPart, Leaderboard, LeaderboardRow } from '../../leaderboards/types.ts';
import { tables, text } from '../html.ts';
import { fetchJson, fetchText } from '../util.ts';

const feed = 'https://frontiervideo.github.io/';
const forms = ['visual', 'footage', 'motion', 'camera', 'script'];
const formNames = ['Visual recreation', 'Footage editing', 'Motion fusion', '3D camerawork', 'Script realization'];
const properties = ['Appearance', 'Spatial', 'Timing', 'Dynamics'];
const scriptKeys = ['imaging', 'spatial', 'temporal', 'dynamic'] as const;

export type Edition = {
  version: 'v0.1' | 'v1';
  // Display label -> [Script tooltip, Script column, harness, Almanac model].
  systems: Map<string, [string, string, string, string]>;
  tasks: string[];
};

type Numbers = Record<string, number>;
type ScriptScores = Record<'overall' | 'imaging' | 'spatial' | 'temporal' | 'dynamic', number>;
type Combined = {
  version?: string;
  tasks_per_form: number;
  public_per_form?: number;
  source: { study: string };
  models: {
    id: string; name: string; harness: string; model_id?: string; scriptStudy?: string;
    scored_tasks?: number; script?: ScriptScores & { tasks: Numbers };
  }[];
  forms: {
    key: string; column: string; summary?: Numbers; scored_counts?: Numbers;
    properties: Record<string, Numbers>;
  }[];
};
type ScriptStudy = {
  version?: string;
  schema_version: number;
  category: string;
  scale: number;
  total_task_count?: number;
  public_task_count?: number;
  source?: { task_count: number };
  models: { id: string; model_id: string; harness: string; scores: ScriptScores }[];
  tasks: { id: string; name: string; scores: Numbers; aspects: Record<string, Numbers> }[];
};

function check(ok: unknown, what: string): asserts ok {
  if (!ok) throw new Error('FrontierVideo: unexpected ' + what);
}

function number(n: unknown, limit = 100) {
  check(typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= limit, 'value ' + n);
  return n;
}

function count(n: unknown, limit: number) {
  const value = number(n, limit);
  check(Number.isInteger(value) && value > 0, 'scored task count');
  return value;
}

function taskKey(name: string) {
  return 'script_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
}

function partsFor({ version, tasks }: Edition) {
  const parts: Record<string, BoardPart> = {};
  forms.forEach((key, i) => { parts[key] = { name: formNames[i], group: 'Form' }; });
  const group = version === 'v1' ? 'Public Script Realization tasks' : 'Script Realization tasks';
  for (const name of tasks) parts[taskKey(name)] = { name, unit: 'score', group };
  if (version === 'v0.1') parts.script_detail = {
    name: 'Overall (detail table)', unit: 'score', group: 'Script realization',
    note: 'The archive rounds each form to one decimal. The Script study publishes the underlying score.',
  };
  [...forms, ...tasks.map(taskKey)].forEach((k, i) => {
    const group = [...formNames, ...tasks][i];
    for (const name of properties) parts[k + '_' + name.toLowerCase()] = { name, unit: 'score', group };
  });
  return parts;
}

// The two editions share page anchors, table headers and some model names.
// Select the overview before joining scores from its edition's two data files.
export function editionPanel(html: string, version: 'v0.1' | 'v1') {
  const body = html.replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>|<!--[\s\S]*?-->/gi, '');
  const panels = [...body.matchAll(/<div\b[^>]*\sdata-leaderboard-version-panel="([^"]*)"[^>]*>/gi)]
    .filter(m => m[1] === version);
  if (panels.length !== 1) throw new Error('FrontierVideo: expected one panel for ' + version);
  const rest = body.slice(panels[0].index! + panels[0][0].length);
  let depth = 1;
  for (const tag of rest.matchAll(/<\/?div\b[^>]*>/gi)) {
    if (/\sdata-leaderboard-version-panel=/i.test(tag[0])) break;
    depth += tag[0][1] === '/' ? -1 : 1;
    if (!depth) return rest.slice(0, tag.index);
  }
  throw new Error('FrontierVideo: incomplete panel for ' + version);
}

function score(value: string) {
  if (!/^\d+(?:\.\d+)?$/.test(value) || Number(value) > 100)
    throw new Error('FrontierVideo: invalid score ' + value);
  return Number(value);
}

// Read the printed overall score. The JSON files give more precision and
// denominators, but the four public v1 tasks cannot reproduce the whole study.
export function readEdition(edition: Edition, html: string, data: Combined, script: ScriptStudy) {
  const { systems, version, tasks } = edition;
  const official = version === 'v1';
  check(tasks.length === (official ? 4 : 20), 'configured task count');
  const panel = editionPanel(html, version);
  const note = official ? 'all-score-note' : 'all-score-note-v01';
  const blocks = (panel.match(/<table\b[\s\S]*?<\/table>/gi) ?? [])
    .filter(s => s.split('>')[0].includes('aria-describedby="' + note + '"'));
  check(blocks.length === 1, 'overview table count');
  const [header, ...rows] = tables(blocks[0])[0];
  const tags = [...blocks[0].matchAll(/<tr\b([^>]*)>/gi)].slice(1);
  check(header.map(c => c.text).join('|') === 'Model|Overall|Visual|Footage|Motion|Camera|Script', 'overview header');
  check(rows.length === systems.size && tags.length === rows.length && data.models.length === systems.size, 'system count');
  check(data.forms.map(f => f.key).join('|') === 'visual|footage|motion|camera3d|script' &&
    data.forms.every((f, i) => f.column === header[i + 2].text) && data.tasks_per_form === 20, 'forms');
  check(official
    ? data.version === 'v1.0' && data.public_per_form === 4 && script.version === 'v1.0' &&
      script.schema_version === 2 && script.total_task_count === 20 && script.public_task_count === 4
    : !data.version && data.source.study === 'Reconstruction cohort 2026-11-26' &&
      !script.version && script.schema_version === 1 && script.source?.task_count === 20, 'edition');
  check(script.category === 'script' && script.scale === 100 && script.tasks.length === tasks.length &&
    new Set(script.tasks.map(t => t.id)).size === tasks.length && new Set(tasks.map(taskKey)).size === tasks.length, 'task set');
  const briefs = tasks.map(name => {
    const matches = script.tasks.filter(t => t.name === name);
    check(matches.length === 1, 'task ' + name);
    return matches[0];
  });
  const seen = new Set<string>();
  const names = new Set<string>();
  return rows.map((row, i): LeaderboardRow => {
    check(row.length === header.length, 'row width');
    const label = row[0].html.match(/<span\b([^>]*class="plot-model-name"[^>]*)>([^<]*)</i);
    const name = text(label?.[2] ?? '');
    const harness = text(row[0].html.match(/<span[^>]*class="plot-harness"[^>]*>[\s\S]*?<span>([\s\S]*?)<\/span>/i)?.[1] ?? '');
    const system = systems.get(name);
    const id = tags[i][1].match(/\bdata-model="([^"]+)"/)?.[1];
    const model = data.models.find(m => m.id === id);
    const expectedId = !official && system?.[1] === 'kimi-k3' ? 'kimi' : system?.[1];
    check(system && model && id && id === expectedId && !seen.has(id) && !names.has(name) &&
      model.name === name && harness === system[2] &&
      model.harness === harness.toLowerCase().replace(' ', '-') &&
      label?.[1].match(/\btitle="([^"]+)"/)?.[1] === model.model_id, 'identity ' + name);
    seen.add(id);
    names.add(name);
    // The preview uses "kimi" in the overview but "kimi-k3" in the study.
    // "kimi" in the study is a different model, Kimi K3.1 Pro.
    const mini = !official && id === 'minimax';
    const study = script.models.filter(m => m.id === model.scriptStudy);
    if (mini) {
      check(model.model_id === system[0] && model.script && !model.scriptStudy, 'MiniMax summary');
    } else {
      check(study.length === 1 && model.scriptStudy === system[1] && study[0].model_id === system[0] &&
        study[0].harness === model.harness && (!official || model.model_id === system[0]), 'Script identity ' + name);
    }
    const summary = mini ? model.script! : study[0].scores;
    if (mini) check(Object.keys(model.script!.tasks).length === tasks.length, 'MiniMax task count');
    const metrics: Numbers = {};
    for (const task of briefs) {
      const key = taskKey(task.name);
      const total = number(mini ? model.script!.tasks[task.id] : task.scores[system[1]]);
      // Preserve the archive's original two-decimal task values.
      metrics[key] = official ? total : Number(total.toFixed(2));
      if (mini) continue; // Only task totals are published for MiniMax M4.
      const aspect = task.aspects[system[1]];
      properties.forEach((p, j) => { metrics[key + '_' + p.toLowerCase()] = number(aspect[scriptKeys[j]]); });
    }
    let scored = 20; // The Script study covers all 20 tasks in both editions.
    for (const [j, key] of forms.entries()) {
      const printed = score(row[j + 2].text);
      const form = data.forms[j];
      const isScript = key === 'script';
      const full = isScript ? number(summary.overall)
        : official || (mini && form.summary) ? number(form.summary?.[id]) : printed;
      check(Math.abs(full - printed) <= 0.050001, key + ' precision');
      metrics[key] = official ? full : printed;
      if (official && !isScript) {
        metrics[key + '_scored'] = count(form.scored_counts?.[id], 20);
        scored += metrics[key + '_scored'];
      }
      properties.forEach((p, k) => {
        const field = p.toLowerCase();
        metrics[key + '_' + field] = number(isScript ? summary[scriptKeys[k]] : form.properties[id][field]);
      });
    }
    if (official) {
      metrics.scored = count(model.scored_tasks, 100);
      check(scored === metrics.scored, 'scored population');
    } else metrics.script_detail = number(summary.overall);
    return { model: name, harness, score: score(row[1].text), metrics, preserveSourceNumbers: true,
      ...(official ? { trials: 1 } : {}), ...(system[0].includes('xhigh') ? { setting: 'xhigh' } : {}) };
  });
}

export function videoBoard(edition: Edition): Leaderboard {
  const official = edition.version === 'v1';
  const suffix = official ? '-v1.json' : '.json';
  return {
    benchmark: official ? 'frontiervideo-v1' : 'frontiervideo',
    url: feed + '#leaderboard',
    feed,
    harnesses: 'system',
    retainParticipants: true,
    aliasesOnly: true,
    aliases: Object.fromEntries([...edition.systems].map(([label, system]) => [label, system[3]])),
    terms: 'Public leaderboard published by the FrontierVideo authors on GitHub Pages. Retain attribution and follow upstream repository terms.',
    headline: official
      ? 'Each form counts for 20%. The authors exclude evaluator faults and score unsuccessful submissions as zero.'
      : 'The November preview contains seven systems from the technical report and a later MiniMax M4 result.',
    parts: partsFor(edition),
    stats: official ? {
      scored: { name: 'Tasks scored', unit: 'count', note: 'Excludes tasks withheld for evaluator faults.' },
      ...Object.fromEntries(forms.slice(0, 4).map((key, i) => [key + '_scored', {
        name: formNames[i] + ' tasks scored', unit: 'count',
      }])),
    } : undefined,
    async fetch() {
      const options = { redirect: 'error' } as const;
      const page = await fetchText(feed, options);
      const data = await fetchJson<Combined>(feed + 'assets/data/leaderboard/forms' + suffix, options);
      const study = await fetchJson<ScriptStudy>(feed + 'assets/data/plot-creation/scores' + suffix, options);
      return readEdition(edition, page, data, study);
    },
  };
}
