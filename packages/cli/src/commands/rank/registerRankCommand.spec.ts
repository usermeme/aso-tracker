import { describe, expect, it, vi } from 'vitest';

import type { ItunesClient } from '../../itunes/createItunesClient.js';
import type { ItunesApp } from '../../itunes/itunesApp.js';
import { runCli } from '../../program/runCli.js';
import { registerRankCommand } from './registerRankCommand.js';

const app = (appId: number, name: string): ItunesApp => ({
  appId,
  name,
  developer: 'Example Developer',
  primaryGenreId: 6014,
  genreIds: [6014, 7018],
  rating: null,
  ratingCount: null,
  url: `https://apps.apple.com/us/app/id${appId}`,
});

const leader = app(1, 'Leader');
const squiz = app(123, 'Squiz');

interface RunOptions {
  search?: ItunesClient['search'];
  stdin?: string;
  lookup?: ItunesClient['lookup'];
}

const run = async (argv: string[], options: RunOptions = {}) => {
  const output = { stderr: '', stdout: '' };
  const search = vi.fn<ItunesClient['search']>(
    options.search ??
      (() => Promise.resolve({ status: 'success', value: [leader, squiz] })),
  );
  const lookup = vi.fn<ItunesClient['lookup']>(
    options.lookup ??
      (() => Promise.resolve({ status: 'success', value: [squiz] })),
  );
  const exitCode = await runCli({
    argv: ['apple', ...argv],
    commands: [registerRankCommand],
    deps: {
      io: {
        stderr: (text) => (output.stderr += text),
        stdout: (text) => (output.stdout += text),
      },
      itunes: { lookup, search },
      now: () => new Date('2026-12-19T10:00:03Z'),
      readStdin: () => Promise.resolve(options.stdin ?? ''),
    },
    version: '0.0.0',
  });
  return { exitCode, search, ...output };
};

describe('rank', () => {
  it('returns the position and the app block for each term and country', async () => {
    const { exitCode, search, stdout } = await run([
      'rank',
      '--app',
      '123',
      'quiz game',
      '--country',
      'us,gb',
      '--device',
      'ipad',
      '--json',
    ]);

    expect(exitCode).toBe(0);
    expect(search).toHaveBeenCalledWith({
      country: 'gb',
      device: 'ipad',
      limit: 200,
      term: 'quiz game',
    });
    expect(JSON.parse(stdout)).toMatchObject({
      command: 'rank',
      source: 'itunes-search',
      app: { appId: 123, name: 'Squiz', genreIds: [6014, 7018] },
      results: [
        {
          appId: 123,
          term: 'quiz game',
          country: 'us',
          device: 'ipad',
          status: 'ranked',
          position: 2,
          checkedAt: '2026-12-19T10:00:03.000Z',
        },
        { country: 'gb', position: 2 },
      ],
    });
  });

  it('marks an app outside the results as not_in_top_200 and adds --top', async () => {
    const search = vi.fn<ItunesClient['search']>(() =>
      Promise.resolve({ status: 'success', value: [leader] }),
    );

    const { stdout } = await run(
      ['rank', '--app', '123', 'trivia', '--top', '1', '--jsonl'],
      { search },
    );

    expect(JSON.parse(stdout)).toMatchObject({
      type: 'result',
      appId: 123,
      status: 'not_in_top_200',
      position: null,
      top: [{ position: 1, appId: 1, name: 'Leader' }],
    });
  });

  it('reads terms from stdin and reports progress on stderr', async () => {
    const { search, stderr } = await run(
      ['rank', '--app', '123', '-', 'quiz'],
      { stdin: 'trivia\n\nquiz\n' },
    );

    expect(search.mock.calls.map(([props]) => props.term)).toEqual([
      'quiz',
      'trivia',
    ]);
    expect(stderr).toBe('[1/2] "quiz" in us\n[2/2] "trivia" in us\n');
  });

  it('keeps the other terms when one search fails', async () => {
    const search = vi
      .fn<ItunesClient['search']>()
      .mockResolvedValueOnce({
        status: 'error',
        error: { code: 'rate_limited', message: 'slow down' },
      })
      .mockResolvedValueOnce({ status: 'success', value: [squiz] });

    const { exitCode, stdout } = await run(
      ['rank', '--app', '123', 'quiz', 'trivia', '--json'],
      { search },
    );

    expect(exitCode).toBe(4);
    expect(JSON.parse(stdout)).toMatchObject({
      results: [{ term: 'trivia', position: 1 }],
      errors: [
        { scope: 'item', code: 'rate_limited', term: 'quiz', country: 'us' },
      ],
    });
  });

  it('exits 1 with not_found when no country knows the app', async () => {
    const lookup = vi.fn<ItunesClient['lookup']>(() =>
      Promise.resolve({ status: 'success', value: [] }),
    );

    const { exitCode, search, stdout } = await run(
      ['rank', '--app', '999', 'quiz', '--country', 'us,gb', '--json'],
      {
        lookup,
      },
    );

    expect(exitCode).toBe(1);
    expect(lookup).toHaveBeenCalledTimes(2);
    expect(search).not.toHaveBeenCalled();
    expect(JSON.parse(stdout)).toMatchObject({
      errors: [{ scope: 'command', code: 'not_found' }],
    });
  });

  it('keeps the requested appId on a --jsonl command error line', async () => {
    const lookup = vi.fn<ItunesClient['lookup']>(() =>
      Promise.resolve({ status: 'success', value: [] }),
    );

    const { stdout } = await run(['rank', '--app', '999', 'quiz', '--jsonl'], {
      lookup,
    });

    expect(JSON.parse(stdout)).toMatchObject({
      type: 'error',
      appId: 999,
      scope: 'command',
      code: 'not_found',
    });
  });

  it('exits 1 with an envelope when no terms are given', async () => {
    const { exitCode, stdout } = await run(['rank', '--app', '123', '--json']);
    expect(exitCode).toBe(1);
    expect(JSON.parse(stdout)).toMatchObject({
      errors: [{ scope: 'command', code: 'invalid_argument' }],
    });
  });

  it('exits 1 with empty stdout when --app is missing', async () => {
    expect(await run(['rank', 'quiz', '--json'])).toMatchObject({
      exitCode: 1,
      stdout: '',
    });
  });

  it('prints a table with >200 for unranked terms', async () => {
    const search = vi.fn<ItunesClient['search']>(() =>
      Promise.resolve({ status: 'success', value: [leader] }),
    );
    const { stdout } = await run(
      ['rank', '--app', '123', 'quiz', '--top', '1'],
      { search },
    );
    expect(stdout).toBe(
      'Term  Country  Position  Leader\nquiz  us       >200      Leader\n',
    );
  });
});
