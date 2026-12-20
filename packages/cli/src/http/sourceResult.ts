export type SourceErrorCode =
  'network_error' | 'rate_limited' | 'upstream_error';

export interface SourceError {
  code: SourceErrorCode;
  message: string;
  /** The HTTP status and the start of the body, when the source answered with an error status. */
  response?: { body: string; status: number };
}

/** The outcome of a call to a data source: expected failures are data, not exceptions. */
export type SourceResult<Value> =
  { status: 'error'; error: SourceError } | { status: 'success'; value: Value };

export const sourceError = <Value>(
  code: SourceErrorCode,
  message: string,
): SourceResult<Value> => ({ status: 'error', error: { code, message } });
