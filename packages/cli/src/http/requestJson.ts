import { sourceError, type SourceResult } from './sourceResult.js';

export type Sleep = (milliseconds: number) => Promise<void>;

interface RequestJsonProps {
  fetch: typeof globalThis.fetch;
  maxAttempts?: number;
  retryDelayMs?: number;
  sleep: Sleep;
  url: URL;
}

interface Attempt {
  result: SourceResult<unknown>;
  retryAfterMs?: number;
  retryable: boolean;
}

const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_SERVER_ERROR = 500;
const MILLISECONDS_PER_SECOND = 1000;

const parseRetryAfter = (header: string | null): number | undefined => {
  const seconds = Number(header ?? Number.NaN);
  return Number.isFinite(seconds) && seconds >= 0
    ? seconds * MILLISECONDS_PER_SECOND
    : undefined;
};

const failedResponse = (url: URL, response: Response): Attempt => {
  const rateLimited = response.status === HTTP_TOO_MANY_REQUESTS;
  const retryAfterMs = parseRetryAfter(response.headers.get('retry-after'));
  return {
    result: rateLimited
      ? sourceError('rate_limited', `${url.origin} is rate limited`)
      : sourceError(
          'upstream_error',
          `${url.origin} returned HTTP ${response.status}`,
        ),
    retryable: rateLimited || response.status >= HTTP_SERVER_ERROR,
    ...(retryAfterMs !== undefined && { retryAfterMs }),
  };
};

const parseBody = (url: URL, body: string): Attempt => {
  try {
    const value: unknown = JSON.parse(body);
    return { result: { status: 'success', value }, retryable: false };
  } catch {
    return {
      result: sourceError(
        'upstream_error',
        `${url.origin} returned invalid JSON`,
      ),
      retryable: false,
    };
  }
};

const attemptRequest = async (
  fetch: typeof globalThis.fetch,
  url: URL,
): Promise<Attempt> => {
  try {
    const response = await fetch(url, {
      headers: { accept: 'application/json' },
    });
    return response.ok
      ? parseBody(url, await response.text())
      : failedResponse(url, response);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return {
      result: sourceError(
        'network_error',
        `${url.origin} unreachable: ${reason}`,
      ),
      retryable: true,
    };
  }
};

/** GETs a JSON document, retrying network errors, 429 and 5xx with exponential backoff or Retry-After. */
export const requestJson = async ({
  fetch,
  maxAttempts = 3,
  retryDelayMs = 2000,
  sleep,
  url,
}: RequestJsonProps): Promise<SourceResult<unknown>> => {
  let attempt = await attemptRequest(fetch, url);
  for (
    let attemptNumber = 2;
    attemptNumber <= maxAttempts && attempt.retryable;
    attemptNumber++
  ) {
    await sleep(
      attempt.retryAfterMs ?? retryDelayMs * 2 ** (attemptNumber - 2),
    );
    attempt = await attemptRequest(fetch, url);
  }
  return attempt.result;
};
