import { jsonAt, nextFlight, tables, text } from '../html.ts';
import type { MeasureColumn } from '../../../src/lib/measure-tables.ts';

export function check(ok: unknown, subject: string): asserts ok {
  if (!ok) throw new Error('Review Omneky ' + subject);
}

// The page sends the full set of filtered results as JSON, alongside the visible, rounded table.
// Never evaluate script content or follow the media links embedded in these records.
export function payload<T>(html: string, field: 'views' | 'cases'): T {
  const flight = nextFlight(html);
  const marker = '{"' + field + '":[';
  const at = flight.indexOf(marker);
  check(at >= 0 && at === flight.lastIndexOf(marker), field + ' payload');
  return jsonAt<T>(flight, at);
}

export function score(value: number) {
  check(Number.isFinite(value) && value >= 1 && value <= 10, 'quality score');
  return value;
}

export function column(name: string, definition: string, unit: string,
    better: MeasureColumn['better'] = null, kind: MeasureColumn['kind'] = 'stat'): MeasureColumn {
  return { name, definition, unit, better, kind };
}

export function unique<T>(items: T[], keys: string[], key: (item: T) => string, scope: string) {
  check(Array.isArray(items) && items.length === keys.length, scope + ' length');
  const index = new Map(items.map(v => [key(v), v]));
  check(index.size === keys.length && keys.every(k => index.has(k)), scope + ' keys');
  return index;
}

export function checkBriefs<T extends { id: string; language: string }>(
  cases: T[], languages: Record<string, number>,
) {
  check(Array.isArray(cases) && cases.length === Object.values(languages).reduce((a, b) => a + b, 0) &&
    cases.every(c => typeof c.id === 'string' && /^[a-z0-9-]+$/.test(c.id)) &&
    new Set(cases.map(c => c.id)).size === cases.length &&
    Object.entries(languages).every(([k, n]) => cases.filter(c => c.language === k).length === n),
  'brief identities or languages');
}

export const language: Record<string, string> = {
  en: 'English', ja: 'Japanese', ar: 'Arabic', hi: 'Hindi', es: 'Spanish',
};

// Only the first five examples are rendered with the page. Their order can differ from the JSON.
export type Example = { prefix: string; values: string[] };

export function checkExamples(html: string, title: string, labels: string[], examples: Example[]) {
  const sample = tables(html).filter(t => t[0]?.[0].text === title);
  check(sample.length === 1 && sample[0].length === 6, 'example coverage');
  const order = sample[0][0].slice(1).map(cell => labels.indexOf(cell.text));
  check(order.length === labels.length && !order.includes(-1) && new Set(order).size === labels.length,
    'example labels');
  const remaining = examples.slice();
  for (const row of sample[0].slice(1)) {
    const index = remaining.findIndex(({ prefix, values }) => row[0]?.text.startsWith(prefix) &&
      order.every((k, j) => values[k] === row[j + 1]?.text));
    check(row.length === labels.length + 1 && index >= 0, 'rendered examples');
    remaining.splice(index, 1);
  }
}

export function comparison(html: string, protocol: string[], header: string[], count: number) {
  const page = text(html);
  if (!protocol.every(marker => page.includes(marker))) throw new Error('Omneky edition or protocol changed');
  const grids = tables(html);
  const ranks = grids.filter(grid => grid[0]?.map(cell => cell.text).join('|') === header.join('|'));
  if (ranks.length !== 1 || ranks[0].length !== count + 1) throw new Error('Omneky leaderboard coverage changed');
  const rows = ranks[0].slice(1).map((row, i) => {
    if (row.length !== header.length || row[0].text !== String(i + 1)) throw new Error('Omneky rank or column changed');
    return row.map(cell => cell.text);
  });
  if (new Set(rows.map(row => row[1])).size !== count) throw new Error('Duplicate Omneky entry');
  return { page, rows, grids };
}

// The same results appear in separate mobile cards. A stale table must not replace a good read.
export function checkCards(page: string, cards: string[]) {
  const block = cards.join(' ');
  if (!page.includes(block) || page.indexOf(block) !== page.lastIndexOf(block)) throw new Error('Omneky cards disagree with the table');
}

export function percentage(value: string): number {
  if (!/^(?:100|[1-9]?\d) ?%$/.test(value)) throw new Error('Invalid Omneky rate');
  return Number.parseInt(value, 10);
}

export function adScore(value: string): number {
  if (!/^(?:10\.0|[1-9]\.\d)$/.test(value)) throw new Error('Invalid Omneky quality score');
  return Number(value);
}
