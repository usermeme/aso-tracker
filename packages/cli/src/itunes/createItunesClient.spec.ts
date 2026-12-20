import { describe, expect, it, vi } from 'vitest';

import type { Sleep } from '../http/requestJson.js';
import { createItunesClient } from './createItunesClient.js';

const squiz = {
  wrapperType: 'software',
  trackId: 123,
  trackName: 'Squiz',
  artistName: 'Example Developer',
  primaryGenreId: 6014,
  genreIds: ['6014', '7018'],
  averageUserRating: 4.7,
  userRatingCount: 1234,
  trackViewUrl: 'https://apps.apple.com/us/app/id123',
};

const setup = (body: unknown) => {
  const fetch = vi.fn<typeof globalThis.fetch>(() =>
    Promise.resolve(new Response(JSON.stringify(body))),
  );
  const sleep = vi.fn<Sleep>(() => Promise.resolve());
  const client = createItunesClient({ fetch, now: () => 0, sleep });
  const requestedUrl = (call = 0) => String(fetch.mock.calls[call]?.[0]);
  return { client, requestedUrl, sleep };
};

describe('createItunesClient', () => {
  it('searches apps for a device and maps them', async () => {
    const { client, requestedUrl } = setup({
      results: [squiz, { wrapperType: 'artist' }],
    });

    const result = await client.search({
      country: 'gb',
      device: 'ipad',
      limit: 200,
      term: 'quiz game',
    });

    expect(requestedUrl()).toBe(
      'https://itunes.apple.com/search?country=gb&entity=iPadSoftware&limit=200&term=quiz+game',
    );
    expect(result).toEqual({
      status: 'success',
      value: [
        {
          appId: 123,
          name: 'Squiz',
          developer: 'Example Developer',
          primaryGenreId: 6014,
          genreIds: [6014, 7018],
          rating: 4.7,
          ratingCount: 1234,
          url: 'https://apps.apple.com/us/app/id123',
        },
      ],
    });
  });

  it('looks up several apps in one request', async () => {
    const { client, requestedUrl } = setup({
      results: [{ ...squiz, averageUserRating: undefined }],
    });

    const result = await client.lookup({ appIds: [123, 456], country: 'us' });

    expect(requestedUrl()).toBe(
      'https://itunes.apple.com/lookup?country=us&entity=software&id=123%2C456',
    );
    expect(result).toMatchObject({
      status: 'success',
      value: [{ appId: 123, rating: null }],
    });
  });

  it('reports an unexpected response shape as an upstream error', async () => {
    const { client } = setup({ error: 'nope' });
    expect(await client.lookup({ appIds: [1], country: 'us' })).toMatchObject({
      status: 'error',
      error: { code: 'upstream_error' },
    });
  });

  it('waits between requests to stay under the rate limit', async () => {
    const { client, sleep } = setup({ results: [] });
    await client.lookup({ appIds: [1], country: 'us' });
    await client.lookup({ appIds: [2], country: 'us' });
    expect(sleep.mock.calls).toEqual([[3000]]);
  });
});
