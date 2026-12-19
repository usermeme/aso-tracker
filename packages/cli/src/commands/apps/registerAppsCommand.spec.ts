import { describe, expect, it, vi } from 'vitest';

import type { ItunesClient } from '../../itunes/createItunesClient.js';
import type { ItunesApp } from '../../itunes/itunesApp.js';
import { runCli } from '../../program/runCli.js';
import { registerAppsCommand } from './registerAppsCommand.js';

const squiz: ItunesApp = {
  appId: 123,
  name: 'Squiz',
  developer: 'Example Developer',
  primaryGenreId: 6014,
  genreIds: [6014, 7018],
  rating: 4.7,
  ratingCount: 1234,
  url: 'https://apps.apple.com/us/app/id123',
};

const run = async (argv: string[], itunes: Partial<ItunesClient>) => {
  const output = { stderr: '', stdout: '' };
  const exitCode = await runCli({
    argv: ['apple', ...argv],
    commands: [registerAppsCommand],
    deps: {
      io: {
        stderr: (text) => (output.stderr += text),
        stdout: (text) => (output.stdout += text),
      },
      itunes: {
        lookup: vi.fn(),
        search: vi.fn(),
        ...itunes,
      },
      now: () => new Date('2026-12-19T10:00:00Z'),
      readStdin: () => Promise.resolve(''),
    },
    version: '0.0.0',
  });
  return { exitCode, ...output };
};

describe('apps search', () => {
  it('searches each country and tags the results', async () => {
    const search = vi.fn<ItunesClient['search']>(() =>
      Promise.resolve({ status: 'success', value: [squiz] }),
    );

    const { exitCode, stdout } = await run(
      [
        'apps',
        'search',
        'squiz',
        '--country',
        'us,gb',
        '--limit',
        '5',
        '--json',
      ],
      { search },
    );

    expect(exitCode).toBe(0);
    expect(search).toHaveBeenCalledWith({
      country: 'gb',
      device: 'iphone',
      limit: 5,
      term: 'squiz',
    });
    expect(JSON.parse(stdout)).toMatchObject({
      command: 'apps search',
      source: 'itunes-search',
      results: [
        { appId: 123, country: 'us', name: 'Squiz' },
        { appId: 123, country: 'gb', name: 'Squiz' },
      ],
    });
  });

  it('keeps other countries when one fails', async () => {
    const search = vi
      .fn<ItunesClient['search']>()
      .mockResolvedValueOnce({ status: 'success', value: [squiz] })
      .mockResolvedValueOnce({
        status: 'error',
        error: { code: 'rate_limited', message: 'slow down' },
      });

    const { exitCode, stdout } = await run(
      ['apps', 'search', 'squiz', '--country', 'us,gb', '--json'],
      { search },
    );

    expect(exitCode).toBe(4);
    expect(JSON.parse(stdout)).toMatchObject({
      errors: [{ scope: 'item', code: 'rate_limited', country: 'gb' }],
    });
  });

  it('rejects a limit above 200 before searching', async () => {
    const search = vi.fn<ItunesClient['search']>();
    expect(
      await run(['apps', 'search', 'squiz', '--limit', '201'], { search }),
    ).toMatchObject({
      exitCode: 1,
      stdout: '',
    });
    expect(search).not.toHaveBeenCalled();
  });
});

describe('apps get', () => {
  it('returns found apps and a not_found item error for unknown ids', async () => {
    const lookup = vi.fn<ItunesClient['lookup']>(() =>
      Promise.resolve({ status: 'success', value: [squiz] }),
    );

    const { exitCode, stdout } = await run(
      ['apps', 'get', '123', '999', '123', '--jsonl'],
      { lookup },
    );

    expect(exitCode).toBe(4);
    expect(lookup).toHaveBeenCalledWith({ appIds: [123, 999], country: 'us' });
    expect(
      stdout
        .trimEnd()
        .split('\n')
        .map((line) => JSON.parse(line) as object),
    ).toEqual([
      expect.objectContaining({ type: 'result', appId: 123, country: 'us' }),
      expect.objectContaining({
        type: 'error',
        scope: 'item',
        code: 'not_found',
        appId: 999,
        country: 'us',
      }),
    ]);
  });

  it('drops apps that were not requested, as for a developer id', async () => {
    const lookup = vi.fn<ItunesClient['lookup']>(() =>
      Promise.resolve({
        status: 'success',
        value: [squiz, { ...squiz, appId: 456, name: 'Other' }],
      }),
    );

    const { exitCode, stdout } = await run(['apps', 'get', '777', '--json'], {
      lookup,
    });

    expect(exitCode).toBe(3);
    expect(JSON.parse(stdout)).toMatchObject({
      results: [],
      errors: [{ scope: 'item', code: 'not_found', appId: 777 }],
    });
  });

  it('returns an app once when its developer id is also given', async () => {
    const lookup = vi.fn<ItunesClient['lookup']>(() =>
      Promise.resolve({ status: 'success', value: [squiz, squiz] }),
    );

    const { stdout } = await run(['apps', 'get', '123', '555', '--json'], {
      lookup,
    });

    const output = JSON.parse(stdout) as { results: unknown[] };
    expect(output.results).toHaveLength(1);
    expect(output).toMatchObject({
      results: [{ appId: 123 }],
      errors: [{ code: 'not_found', appId: 555 }],
    });
  });

  it('gives every id an item error when the lookup fails', async () => {
    const lookup = vi.fn<ItunesClient['lookup']>(() =>
      Promise.resolve({
        status: 'error',
        error: { code: 'network_error', message: 'offline' },
      }),
    );

    const { exitCode, stdout } = await run(
      ['apps', 'get', '1', '2', '--json'],
      { lookup },
    );

    expect(exitCode).toBe(3);
    expect(JSON.parse(stdout)).toMatchObject({
      results: [],
      errors: [
        { scope: 'item', code: 'network_error', appId: 1 },
        { scope: 'item', code: 'network_error', appId: 2 },
      ],
    });
  });

  it('prints a table by default', async () => {
    const lookup = vi.fn<ItunesClient['lookup']>(() =>
      Promise.resolve({ status: 'success', value: [squiz] }),
    );
    const { stdout } = await run(['apps', 'get', '123'], { lookup });
    expect(stdout).toContain(
      'App ID  Country  Name   Developer          Genre  Rating  Ratings',
    );
    expect(stdout).toContain(
      '123     us       Squiz  Example Developer  6014   4.7     1234',
    );
  });

  it('rejects an id that is not a number', async () => {
    expect(await run(['apps', 'get', 'squiz'], {})).toMatchObject({
      exitCode: 1,
      stdout: '',
    });
  });
});
