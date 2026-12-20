#!/usr/bin/env node
import { readFileSync } from 'node:fs';

const NOT_RANKED = '>200';

const parseLine = (line) => {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
};

const readRankResults = (path) =>
  readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map(parseLine)
    .filter(
      (line) =>
        line !== null && line.type === 'result' && line.command === 'rank',
    );

const groupByRun = (results) => {
  const runs = new Map();
  for (const result of results) {
    const run = runs.get(result.generatedAt) ?? [];
    run.push(result);
    runs.set(result.generatedAt, run);
  }
  return [...runs.entries()].sort(([first], [second]) =>
    first.localeCompare(second),
  );
};

const keyOf = ({ country, term }) => `${country}\u0000${term}`;

const TOP_RESULTS = 200;

const describeChange = (before, after) => {
  if (typeof before === 'number' && typeof after === 'number') {
    const change = before - after;
    return {
      label: change > 0 ? `+${change}` : change < 0 ? String(change) : '',
      size: Math.abs(change),
    };
  }
  if (before === null && typeof after === 'number') {
    return { label: 'entered top 200', size: TOP_RESULTS };
  }
  if (typeof before === 'number' && after === null) {
    return { label: 'left top 200', size: TOP_RESULTS };
  }
  return { label: '', size: 0 };
};

const toRow = (current, previousByKey, hasPreviousRun) => {
  const previous = previousByKey.get(keyOf(current));
  const before = previous?.position;
  const { label, size } = describeChange(before, current.position);
  const firstSeen = hasPreviousRun ? 'new' : '-';
  return {
    term: current.term,
    country: current.country,
    before: previous === undefined ? firstSeen : String(before ?? NOT_RANKED),
    after: String(current.position ?? NOT_RANKED),
    change: label,
    size,
  };
};

const printTable = (rows) => {
  const cells = [
    ['Term', 'Country', 'Before', 'After', 'Change'],
    ...rows.map((row) => [
      row.term,
      row.country,
      row.before,
      row.after,
      row.change,
    ]),
  ];
  const widths = cells[0].map((_, column) =>
    Math.max(...cells.map((line) => line[column].length)),
  );
  for (const line of cells) {
    console.log(
      line
        .map((cell, column) => cell.padEnd(widths[column]))
        .join('  ')
        .trimEnd(),
    );
  }
};

const [path] = process.argv.slice(2);
if (path === undefined) {
  console.error('usage: compare-ranks.mjs <history.jsonl>');
  process.exit(1);
}

const runs = groupByRun(readRankResults(path));
if (runs.length === 0) {
  console.error('No rank results in the history yet.');
  process.exit(0);
}

const [latestAt, latest] = runs[runs.length - 1];
const previousRun = runs.length > 1 ? runs[runs.length - 2] : null;
const previousByKey = new Map(
  (previousRun?.[1] ?? []).map((result) => [keyOf(result), result]),
);

console.log(
  previousRun === null
    ? `First run: ${latestAt}`
    : `Comparing ${previousRun[0]} with ${latestAt}`,
);
printTable(
  latest
    .map((result) => toRow(result, previousByKey, previousRun !== null))
    .sort((first, second) => second.size - first.size),
);
