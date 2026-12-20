import { sourceError, type SourceResult } from './sourceResult.js';

export type Sleep = (milliseconds: number) => Promise<void>;

interface RequestJsonProps {
  fetch: typeof globalThis.fetch;
  maxAttempts?: number;
  retryDelayMs?: number;
  sleep: Sleep;
  timeoutMs?: number;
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
export const MAX_RETRY_AFTER_MS = 30_000;
export const REQUEST_TIMEOUT_MS = 15_000;

const parseRetryAfter = (header: string | null): number | undefined => {
  const value = header?.trim() ?? '';
  const seconds = value === '' ? Number.NaN : Number(value);
  return Number.isFinite(seconds) && seconds >= 0
    ? seconds * MILLISECONDS_PER_SECOND
    : undefined;
};

const failedResponse = (url: URL, response: Response): Attempt => {
  const rateLimited = response.status === HTTP_TOO_MANY_REQUESTS;
  const retryAfterMs = parseRetryAfter(response.headers.get('retry-after'));
  const waitTooLong = (retryAfterMs ?? 0) > MAX_RETRY_AFTER_MS;
  return {
    result: rateLimited
      ? sourceError('rate_limited', `${url.origin} is rate limited`)
      : sourceError(
          'upstream_error',
          `${url.origin} returned HTTP ${response.status}`,
        ),
    retryable:
      !waitTooLong && (rateLimited || response.status >= HTTP_SERVER_ERROR),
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

const describeFailure = (error: unknown, timeoutMs: number): string => {
  if (error instanceof Error && error.name === 'TimeoutError') {
    return `no response within ${timeoutMs / MILLISECONDS_PER_SECOND} s`;
  }
  return error instanceof Error ? error.message : String(error);
};

const attemptRequest = async (
  fetch: typeof globalThis.fetch,
  url: URL,
  timeoutMs: number,
): Promise<Attempt> => {
  try {
    const response = await fetch(url, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    return response.ok
      ? parseBody(url, await response.text())
      : failedResponse(url, response);
  } catch (error) {
    return {
      result: sourceError(
        'network_error',
        `${url.origin} unreachable: ${describeFailure(error, timeoutMs)}`,
      ),
      retryable: true,
    };
  }
};

const delayBeforeRetry = (attempt: Attempt, backoffMs: number): number =>
  attempt.retryAfterMs ?? backoffMs;

/**
 * GETs a JSON document with a per-attempt timeout that also covers reading the body.
 * Retries network errors, timeouts, 429 and 5xx with exponential backoff or Retry-After,
 * but gives up at once when Retry-After asks for more than MAX_RETRY_AFTER_MS.
 */
export const requestJson = async ({
  fetch,
  maxAttempts = 3,
  retryDelayMs = 2000,
  sleep,
  timeoutMs = REQUEST_TIMEOUT_MS,
  url,
}: RequestJsonProps): Promise<SourceResult<unknown>> => {
  let attempt = await attemptRequest(fetch, url, timeoutMs);
  for (
    let attemptNumber = 2;
    attemptNumber <= maxAttempts && attempt.retryable;
    attemptNumber++
  ) {
    await sleep(
      delayBeforeRetry(attempt, retryDelayMs * 2 ** (attemptNumber - 2)),
    );
    attempt = await attemptRequest(fetch, url, timeoutMs);
  }
  return attempt.result;
};
