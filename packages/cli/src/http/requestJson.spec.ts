import { describe, expect, it, vi } from 'vitest';

import { requestJson, type Sleep } from './requestJson.js';

const url = new URL('https://itunes.apple.com/search?term=quiz');

const respond = (
  body: string,
  status = 200,
  headers: Record<string, string> = {},
) => new Response(body, { headers, status });

const setup = (...responses: (Error | Response)[]) => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  responses.forEach((response) => {
    if (response instanceof Error) {
      fetch.mockRejectedValueOnce(response);
    } else {
      fetch.mockResolvedValueOnce(response);
    }
  });
  const sleep = vi.fn<Sleep>(() => Promise.resolve());
  return { fetch, request: () => requestJson({ fetch, sleep, url }), sleep };
};

describe('requestJson', () => {
  it('returns the parsed body', async () => {
    const { request } = setup(respond('{"results":[]}'));
    expect(await request()).toEqual({
      status: 'success',
      value: { results: [] },
    });
  });

  it('sends the method, body and headers given in init', async () => {
    const { fetch, sleep } = setup(respond('{"ok":true}'));
    await requestJson({
      fetch,
      init: {
        body: '{"q":1}',
        headers: { authorization: 'Bearer token' },
        method: 'POST',
      },
      sleep,
      url,
    });
    expect(fetch).toHaveBeenCalledWith(
      url,
      expect.objectContaining({
        body: '{"q":1}',
        headers: {
          accept: 'application/json',
          authorization: 'Bearer token',
        },
        method: 'POST',
      }),
    );
  });

  it('retries a 429 after the Retry-After delay', async () => {
    const { fetch, request, sleep } = setup(
      respond('', 429, { 'retry-after': '7' }),
      respond('{}'),
    );
    expect(await request()).toEqual({ status: 'success', value: {} });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(7000);
  });

  it('backs off exponentially and gives up after three attempts', async () => {
    const { fetch, request, sleep } = setup(
      respond('', 503),
      respond('', 502),
      respond('{"error":"down"}', 500),
    );
    expect(await request()).toEqual({
      status: 'error',
      error: {
        code: 'upstream_error',
        message: 'https://itunes.apple.com returned HTTP 500',
        response: { body: '{"error":"down"}', status: 500 },
      },
    });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls).toEqual([[2000], [4000]]);
  });

  it('reports rate limiting that outlasts the retries', async () => {
    const { request } = setup(
      respond('', 429),
      respond('', 429),
      respond('', 429),
    );
    expect(await request()).toMatchObject({
      status: 'error',
      error: { code: 'rate_limited' },
    });
  });

  it('backs off normally when Retry-After is empty', async () => {
    const { request, sleep } = setup(
      respond('', 503, { 'retry-after': ' ' }),
      respond('{}'),
    );
    await request();
    expect(sleep).toHaveBeenCalledWith(2000);
  });

  it('gives up at once when Retry-After asks for too long a wait', async () => {
    const { fetch, request, sleep } = setup(
      respond('', 429, { 'retry-after': '3600' }),
    );
    expect(await request()).toMatchObject({ error: { code: 'rate_limited' } });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('aborts an attempt that gets no response in time', async () => {
    const timeout = new DOMException('timed out', 'TimeoutError');
    const { fetch, request } = setup(timeout, timeout, timeout);
    expect(await request()).toMatchObject({
      error: {
        code: 'network_error',
        message:
          'https://itunes.apple.com unreachable: no response within 15 s',
      },
    });
    expect(fetch.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it('does not retry a client error', async () => {
    const { fetch, request } = setup(respond('', 404));
    expect(await request()).toMatchObject({
      error: { code: 'upstream_error' },
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('reports invalid JSON as an upstream error', async () => {
    const { request } = setup(respond('<html>'));
    expect(await request()).toMatchObject({
      error: { code: 'upstream_error' },
    });
  });

  it('reports a network failure after retrying', async () => {
    const failure = new Error('ECONNRESET');
    const { fetch, request } = setup(failure, failure, failure);
    expect(await request()).toEqual({
      status: 'error',
      error: {
        code: 'network_error',
        message: 'https://itunes.apple.com unreachable: ECONNRESET',
      },
    });
    expect(fetch).toHaveBeenCalledTimes(3);
  });
});
