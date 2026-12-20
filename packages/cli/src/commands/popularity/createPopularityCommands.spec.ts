import { describe, expect, it } from 'vitest';

import { fakeAppleAds, type FakeRequest } from '../../testing/fakeAppleAds.js';
import {
  credentialsEnv,
  itunesApp,
  runAppleAdsCli,
} from '../../testing/runAppleAdsCli.js';
import { createPopularityCommands } from './createPopularityCommands.js';

const LAST_WEEK = {
  granularity: 'weekly',
  start: '2026-12-06',
  end: '2026-12-12',
};

const row = (searchTerm: string, week: string, rank: number) => ({
  countryOrRegion: 'US',
  genre: 'GAMES',
  rankInGenre: rank,
  searchPopularity1to5: 4,
  searchPopularity1to100: 62,
  searchPopularityInGenre: 71,
  searchTerm,
  week,
});

const run = (
  argv: string[],
  options: Partial<Parameters<typeof runAppleAdsCli>[0]> = {},
) =>
  runAppleAdsCli({
    argv: ['apple', ...argv, '--json'],
    createCommands: (apple) => Object.values(createPopularityCommands(apple)),
    ...options,
  });

const popularityRequests = (requests: readonly FakeRequest[]) =>
  requests.filter((request) => request.path.startsWith('insights'));

describe('apple popularity', () => {
  it('returns found and not_in_top_terms results for the latest week', async () => {
    const fake = fakeAppleAds({
      popularity: () => [row('quiz game', '2026-12-13', 37)],
    });
    const { exitCode, json, requests } = await run(
      ['popularity', 'Quiz Game', 'trivia night', '--genre', 'trivia'],
      { fake },
    );
    expect(exitCode).toBe(0);
    expect(json).toMatchObject({
      command: 'popularity',
      source: 'apple-ads',
      results: [
        {
          term: 'quiz game',
          country: 'us',
          genre: 'games',
          period: LAST_WEEK,
          status: 'found',
          popularity: 62,
          popularityLevel: 4,
          genrePopularity: 71,
          genreRank: 37,
        },
        {
          term: 'trivia night',
          status: 'not_in_top_terms',
          popularity: null,
          genreRank: null,
        },
      ],
      errors: [],
    });
    const [query] = popularityRequests(requests);
    expect(query?.headers['x-ap-context']).toBe('adAccountId=111');
    expect(query?.body).toMatchObject({
      filters: [
        { field: 'countryOrRegion', operator: 'EQUALS', value: 'US' },
        { field: 'genre', operator: 'EQUALS', value: 'GAMES' },
        {
          field: 'searchTerm',
          operator: 'IN',
          value: ['quiz game', 'trivia night'],
        },
      ],
      timeRange: {
        start: '2026-12-06',
        end: '2026-12-12',
        granularity: 'WEEKLY_SUN_SAT',
      },
    });
  });

  it("uses the app's genre and adds the app block", async () => {
    const fake = fakeAppleAds();
    const { json, requests } = await run(
      ['popularity', 'learn spanish', '--app', '570060128'],
      { fake },
    );
    expect(json).toMatchObject({
      app: { appId: 570060128, name: 'Duolingo' },
      results: [{ genre: 'education' }],
    });
    expect(popularityRequests(requests)[0]?.body).toMatchObject({
      filters: [{}, { value: 'EDUCATION' }, {}],
    });
  });

  it('maps both week conventions over a range of weeks', async () => {
    const sundayAfter = fakeAppleAds({
      popularity: () => [
        row('quiz', '2026-12-06', 5),
        row('quiz', '2026-12-13', 3),
      ],
    });
    const sundayStart = fakeAppleAds({
      popularity: () => [
        row('quiz', '2026-11-29', 5),
        row('quiz', '2026-12-06', 3),
      ],
    });
    const range = [
      'popularity',
      'quiz',
      '--genre',
      'games',
      '--from',
      '2026-11-30',
      '--to',
      '2026-12-12',
    ];
    for (const fake of [sundayAfter, sundayStart]) {
      const { json } = await run(range, { fake });
      expect(json).toMatchObject({
        results: [
          { period: { start: '2026-11-29' }, genreRank: 5 },
          { period: { start: '2026-12-06' }, genreRank: 3 },
        ],
      });
    }
  });

  it('dates weeks by their Sunday when the first week has no row', async () => {
    const fake = fakeAppleAds({
      popularity: () => [
        row('quiz', '2026-11-29', 5),
        row('quiz', '2026-12-06', 3),
      ],
    });
    const { json } = await run(
      [
        'popularity',
        'quiz',
        '--genre',
        'games',
        '--from',
        '2026-11-22',
        '--to',
        '2026-12-12',
      ],
      { fake },
    );
    expect(json).toMatchObject({
      results: [
        { period: { start: '2026-11-22' }, status: 'not_in_top_terms' },
        { period: { start: '2026-11-29' }, genreRank: 5 },
        { period: { start: '2026-12-06' }, genreRank: 3 },
      ],
    });
  });

  it('reports a failed country as item errors and keeps the others', async () => {
    const fake = fakeAppleAds({
      popularity: ({ body }) =>
        JSON.stringify(body).includes('"GB"')
          ? {
              body: {
                error: {
                  errors: [{ messageCode: 'BAD_REQUEST', message: 'nope' }],
                },
              },
              status: 400,
            }
          : [row('quiz', '2026-12-13', 3)],
    });
    const { exitCode, json } = await run(
      ['popularity', 'quiz', '--genre', 'games', '--country', 'us,gb'],
      { fake },
    );
    expect(exitCode).toBe(4);
    expect(json).toMatchObject({
      results: [{ country: 'us', status: 'found' }],
      errors: [
        {
          scope: 'item',
          code: 'upstream_error',
          message: 'https://api.ads.apple.com returned HTTP 400: nope',
          term: 'quiz',
          country: 'gb',
          period: LAST_WEEK,
        },
      ],
    });
  });

  it('stops with auth_failed when Apple Ads rejects the token', async () => {
    const fake = fakeAppleAds({
      popularity: () => ({ body: {}, status: 401 }),
    });
    const { exitCode, json } = await run(
      ['popularity', 'quiz', '--genre', 'games'],
      { fake },
    );
    expect(exitCode).toBe(2);
    expect(json).toMatchObject({
      errors: [{ scope: 'command', code: 'auth_failed' }],
    });
  });

  it('sends terms in batches of 100', async () => {
    const fake = fakeAppleAds();
    const terms = Array.from({ length: 150 }, (_, index) => `term ${index}`);
    const { requests } = await run(
      ['popularity', ...terms, '--genre', 'games'],
      { fake },
    );
    expect(
      popularityRequests(requests).map(
        (request) => JSON.stringify(request.body).match(/"term \d+"/g)?.length,
      ),
    ).toEqual([100, 50]);
  });

  it('uses the chosen ad account without listing accounts', async () => {
    const fake = fakeAppleAds();
    const { requests } = await run(['popularity', 'quiz', '--genre', 'games'], {
      env: credentialsEnv({ ASO_TRACKER_APPLE_ADS_AD_ACCOUNT_ID: '42' }),
      fake,
    });
    expect(requests.map((request) => request.path)).toEqual([
      'insights/apps/search-term-popularity/query',
    ]);
    expect(requests[0]?.headers['x-ap-context']).toBe('adAccountId=42');
  });

  it.each([
    [['--genre', 'games', '--from', '2026-12-14'], 'not published yet'],
    [['--genre', 'music'], 'reports no popularity for music'],
    [[], 'pass --app or --genre'],
  ])('exits 1 before any request for %j', async (options, message) => {
    const fake = fakeAppleAds();
    const { exitCode, json } = await run(['popularity', 'quiz', ...options], {
      fake,
    });
    expect(exitCode).toBe(1);
    expect(json).toMatchObject({
      errors: [
        {
          scope: 'command',
          code: 'invalid_argument',
          message: expect.stringContaining(message) as unknown,
        },
      ],
    });
    expect(fake.fetch).not.toHaveBeenCalled();
  });

  it('notes when --genre is not one of the app genres', async () => {
    const { stderr } = await run(
      ['popularity', 'quiz', '--app', '570060128', '--genre', 'games'],
      { apps: [itunesApp()] },
    );
    expect(stderr).toContain(
      'none of the genres of Duolingo is reported as games',
    );
  });
});

describe('apple top-terms', () => {
  it('returns the most-searched terms of each period by genre rank', async () => {
    const fake = fakeAppleAds({
      popularity: () => [
        row('word c', '2026-12-13', 3),
        row('word a', '2026-12-13', 1),
        row('word b', '2026-12-13', 2),
      ],
    });
    const { exitCode, json, requests } = await run(
      ['top-terms', '--genre', 'games', '--limit', '2'],
      { fake },
    );
    expect(exitCode).toBe(0);
    expect(json).toMatchObject({
      command: 'top-terms',
      results: [
        { term: 'word a', genreRank: 1, status: 'found', period: LAST_WEEK },
        { term: 'word b', genreRank: 2 },
      ],
    });
    expect(json).not.toMatchObject({ results: [{}, {}, {}] });
    expect(JSON.stringify(popularityRequests(requests)[0]?.body)).not.toContain(
      'searchTerm',
    );
  });

  it('asks for monthly data with --granularity monthly', async () => {
    const fake = fakeAppleAds({
      popularity: () => [
        { ...row('word', '', 1), week: undefined, month: '2026-11' },
      ],
    });
    const { json, requests } = await run(
      ['top-terms', '--genre', 'games', '--granularity', 'monthly'],
      { fake },
    );
    expect(json).toMatchObject({
      results: [
        {
          term: 'word',
          period: {
            granularity: 'monthly',
            start: '2026-11-01',
            end: '2026-11-30',
          },
        },
      ],
    });
    expect(popularityRequests(requests)[0]?.body).toMatchObject({
      timeRange: {
        granularity: 'MONTHLY',
        start: '2026-11-01',
        end: '2026-11-30',
      },
    });
  });
});
