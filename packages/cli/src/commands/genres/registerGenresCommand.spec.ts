import { describe, expect, it, vi } from 'vitest';

import { runCli } from '../../program/runCli.js';
import { registerGenresCommand } from './registerGenresCommand.js';

const run = async (argv: string[]) => {
  const output = { stderr: '', stdout: '' };
  const exitCode = await runCli({
    argv: ['apple', ...argv],
    commands: [registerGenresCommand],
    deps: {
      io: {
        stderr: (text) => (output.stderr += text),
        stdout: (text) => (output.stdout += text),
      },
      itunes: { lookup: vi.fn(), search: vi.fn() },
      now: () => new Date('2026-12-19T10:00:00Z'),
      readStdin: () => Promise.resolve(''),
    },
    version: '0.0.0',
  });
  return { exitCode, ...output };
};

describe('genres', () => {
  it('lists matching genres from the bundled list', async () => {
    const { exitCode, stdout } = await run([
      'genres',
      '--search',
      'trivia',
      '--json',
    ]);
    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout)).toMatchObject({
      command: 'genres',
      source: 'bundled',
      results: [
        {
          genreId: 7018,
          name: 'Trivia',
          slug: 'games-trivia',
          parentId: 6014,
          popularityGenre: 'games',
        },
      ],
    });
  });

  it('prints a table of every genre by default', async () => {
    const { stdout } = await run(['genres']);
    expect(stdout.split('\n')[0]).toBe(
      'ID    Slug                  Name                    Parent  Popularity genre',
    );
    expect(stdout).toContain(
      '7018  games-trivia          Trivia                  6014    games',
    );
  });

  it('says so when nothing matches', async () => {
    expect(await run(['genres', '--search', 'zzz'])).toMatchObject({
      exitCode: 0,
      stderr: 'No results.\n',
      stdout: '',
    });
  });
});
