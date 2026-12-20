import {
  type SourceError,
  sourceError,
  type SourceResult,
} from './sourceResult.js';

export type Sleep = (milliseconds: number) => Promise<void>;

/** What to send instead of a plain GET. */
export interface RequestInit {
  body?: string;
  headers?: Record<string, string>;
  method?: 'GET' | 'POST';
}

interface RequestJsonProps {
  fetch: typeof globalThis.fetch;
  init?: RequestInit;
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
const MAX_ERROR_BODY_LENGTH = 500;
export const MAX_RETRY_AFTER_MS = 30_000;
export const REQUEST_TIMEOUT_MS = 15_000;

const parseRetryAfter = (header: string | null): number | undefined => {
  const value = header?.trim() ?? '';
  const seconds = value === '' ? Number.NaN : Number(value);
  return Number.isFinite(seconds) && seconds >= 0
    ? seconds * MILLISECONDS_PER_SECOND
    : undefined;
};

const readErrorBody = async (response: Response): Promise<string> => {
  try {
    return (await response.text()).slice(0, MAX_ERROR_BODY_LENGTH);
  } catch {
    return '';
  }
};

const describeStatus = (url: URL, status: number): SourceError =>
  status === HTTP_TOO_MANY_REQUESTS
    ? { code: 'rate_limited', message: `${url.origin} is rate limited` }
    : {
        code: 'upstream_error',
        message: `${url.origin} returned HTTP ${status}`,
      };

const failedResponse = async (
  url: URL,
  response: Response,
): Promise<Attempt> => {
  const rateLimited = response.status === HTTP_TOO_MANY_REQUESTS;
  const retryAfterMs = parseRetryAfter(response.headers.get('retry-after'));
  const waitTooLong = (retryAfterMs ?? 0) > MAX_RETRY_AFTER_MS;
  return {
    result: {
      status: 'error',
      error: {
        ...describeStatus(url, response.status),
        response: {
          body: await readErrorBody(response),
          status: response.status,
        },
      },
    },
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

const toFetchInit = (
  { body, headers, method = 'GET' }: RequestInit,
  timeoutMs: number,
): globalThis.RequestInit => ({
  body: body ?? null,
  headers: { accept: 'application/json', ...headers },
  method,
  signal: AbortSignal.timeout(timeoutMs),
});

interface AttemptProps {
  fetch: typeof globalThis.fetch;
  init: RequestInit | undefined;
  timeoutMs: number;
  url: URL;
}

const attemptRequest = async ({
  fetch,
  init,
  timeoutMs,
  url,
}: AttemptProps): Promise<Attempt> => {
  try {
    const response = await fetch(url, toFetchInit(init ?? {}, timeoutMs));
    return response.ok
      ? parseBody(url, await response.text())
      : await failedResponse(url, response);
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
 * Requests a JSON document (a GET unless `init` says otherwise) with a per-attempt timeout that also covers
 * reading the body. An error status keeps the status and the start of the body for the caller.
 * Retries network errors, timeouts, 429 and 5xx with exponential backoff or Retry-After,
 * but gives up at once when Retry-After asks for more than MAX_RETRY_AFTER_MS.
 */
export const requestJson = async ({
  fetch,
  init,
  maxAttempts = 3,
  retryDelayMs = 2000,
  sleep,
  timeoutMs = REQUEST_TIMEOUT_MS,
  url,
}: RequestJsonProps): Promise<SourceResult<unknown>> => {
  const request = { fetch, init, timeoutMs, url };
  let attempt = await attemptRequest(request);
  for (
    let attemptNumber = 2;
    attemptNumber <= maxAttempts && attempt.retryable;
    attemptNumber++
  ) {
    await sleep(
      delayBeforeRetry(attempt, retryDelayMs * 2 ** (attemptNumber - 2)),
    );
    attempt = await attemptRequest(request);
  }
  return attempt.result;
};
