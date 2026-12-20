import { describe, expect, it } from 'vitest';

import type { Envelope } from './envelope.js';
import type { TableColumn } from './formatTable.js';
import { type OutputMode, renderOutput } from './renderOutput.js';

interface RankRow {
  position: number | null;
  term: string;
}

const columns: TableColumn<RankRow>[] = [
  { header: 'Term', value: (row) => row.term },
  { header: 'Position', value: (row) => row.position },
];

const envelope: Envelope<RankRow> = {
  schemaVersion: 1,
  command: 'rank',
  store: 'apple',
  source: 'itunes-search',
  generatedAt: '2026-12-19T10:00:00.000Z',
  app: { appId: 123, genreIds: [6014], name: 'Squiz' },
  results: [
    { term: 'quiz game', position: 14 },
    { term: 'trivia', position: null },
  ],
  errors: [
    {
      scope: 'item',
      code: 'rate_limited',
      message: 'rate limited',
      term: 'quiz',
      country: 'gb',
    },
  ],
};

const render = (mode: OutputMode, input: Envelope<RankRow> = envelope) => {
  const output = { stderr: '', stdout: '' };
  renderOutput({
    columns,
    envelope: input,
    io: {
      stderr: (text) => (output.stderr += text),
      stdout: (text) => (output.stdout += text),
    },
    mode,
  });
  return output;
};

describe('renderOutput', () => {
  it('prints the envelope as one JSON document', () => {
    expect(JSON.parse(render('json').stdout)).toEqual(envelope);
  });

  it('prints one line per result and error with the envelope fields copied', () => {
    const lines = render('jsonl')
      .stdout.trimEnd()
      .split('\n')
      .map((line) => JSON.parse(line) as object);
    expect(lines).toEqual([
      expect.objectContaining({
        type: 'result',
        appId: 123,
        command: 'rank',
        term: 'quiz game',
      }),
      expect.objectContaining({
        type: 'result',
        generatedAt: envelope.generatedAt,
        term: 'trivia',
      }),
      expect.objectContaining({
        type: 'error',
        appId: 123,
        scope: 'item',
        code: 'rate_limited',
      }),
    ]);
  });

  it('prints a table with a dash for empty cells', () => {
    expect(render('table').stdout).toBe(
      ['Term       Position', 'quiz game  14', 'trivia     -', ''].join('\n'),
    );
  });

  it('writes every error to stderr with its item context', () => {
    expect(render('json').stderr).toBe(
      'error: rate limited (term "quiz", country gb) [rate_limited]\n',
    );
  });

  it('names the period of a failed item', () => {
    const output = render('table', {
      ...envelope,
      results: [],
      errors: [
        {
          scope: 'item',
          code: 'rate_limited',
          message: 'rate limited',
          country: 'us',
          period: {
            granularity: 'weekly',
            start: '2026-12-06',
            end: '2026-12-12',
          },
        },
      ],
    });
    expect(output).toEqual({
      stderr:
        'error: rate limited (country us, period 2026-12-06..2026-12-12) [rate_limited]\nNo results.\n',
      stdout: '',
    });
  });

  it('names the check of a failed setup check', () => {
    const output = render('table', {
      ...envelope,
      results: [],
      errors: [
        {
          scope: 'item',
          code: 'auth_failed',
          message: 'invalid_client',
          check: 'token',
        },
      ],
    });
    expect(output.stderr).toBe(
      'error: invalid_client (check token) [auth_failed]\nNo results.\n',
    );
  });

  it('prints free text instead of a table when given formatText', () => {
    const output = { stderr: '', stdout: '' };
    renderOutput({
      envelope: { ...envelope, errors: [] },
      formatText: (results) => `${results.length} rows\n`,
      io: {
        stderr: (text) => (output.stderr += text),
        stdout: (text) => (output.stdout += text),
      },
      mode: 'table',
    });
    expect(output).toEqual({ stderr: '', stdout: '2 rows\n' });
  });

  it('says so on stderr when there is nothing to show', () => {
    const output = render('table', { ...envelope, errors: [], results: [] });
    expect(output).toEqual({ stderr: 'No results.\n', stdout: '' });
  });
});
