import type { CliErrorItem } from '../errors/cliError.js';

export const SCHEMA_VERSION = 1;

export type Source =
  'apple-ads' | 'bundled' | 'itunes-lookup' | 'itunes-search' | 'local';

export type Store = 'apple' | 'google';

export interface AppSummary {
  appId: number;
  genreIds: number[];
  name: string;
}

export interface Envelope<Result extends object> {
  schemaVersion: typeof SCHEMA_VERSION;
  command: string;
  store: Store;
  source: Source;
  generatedAt: string;
  app?: AppSummary;
  results: Result[];
  errors: CliErrorItem[];
}

/**
 * Turns an envelope into `--jsonl` lines: each result or error plus the envelope fields that identify it.
 * `requestedAppId` is the id given to `--app`; it keeps lines identifiable when the app couldn't be resolved.
 */
export const toLines = <Result extends object>(
  envelope: Envelope<Result>,
  requestedAppId?: number,
): object[] => {
  const appId = envelope.app?.appId ?? requestedAppId;
  const header = {
    schemaVersion: envelope.schemaVersion,
    command: envelope.command,
    store: envelope.store,
    source: envelope.source,
    generatedAt: envelope.generatedAt,
    ...(appId !== undefined && { appId }),
  };
  return [
    ...envelope.results.map((result) => ({
      type: 'result',
      ...header,
      ...result,
    })),
    ...envelope.errors.map((error) => ({ type: 'error', ...header, ...error })),
  ];
};
