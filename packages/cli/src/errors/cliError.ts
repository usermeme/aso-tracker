import type { Period } from '../period.js';

export const commandErrorExitCodes = {
  account_not_found: 2,
  auth_failed: 2,
  config_error: 2,
  invalid_argument: 1,
  invalid_private_key: 2,
  missing_credentials: 2,
  network_error: 3,
  not_found: 1,
  rate_limited: 3,
  upstream_error: 3,
} as const;

export type ErrorCode = keyof typeof commandErrorExitCodes;

export type ErrorScope = 'command' | 'item';

export interface ItemKeys {
  appId?: number;
  check?: string;
  country?: string;
  period?: Period;
  term?: string;
}

export interface CliErrorItem extends ItemKeys {
  code: ErrorCode;
  message: string;
  scope: ErrorScope;
}

/** Thrown for a failure that stops the whole command; becomes a `command` error in the output. */
export class CliError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = 'CliError';
    this.code = code;
  }
}

export const toCommandError = (error: CliError): CliErrorItem => ({
  scope: 'command',
  code: error.code,
  message: error.message,
});
