import { describe, expect, it } from 'vitest';

import type { CliErrorItem } from './cliError.js';
import { getExitCode } from './getExitCode.js';

const itemError: CliErrorItem = {
  scope: 'item',
  code: 'rate_limited',
  message: 'rate limited',
  term: 'quiz',
  country: 'us',
};

const commandError = (code: CliErrorItem['code']): CliErrorItem => ({
  scope: 'command',
  code,
  message: code,
});

describe('getExitCode', () => {
  it.each([
    { name: 'results without errors', errors: [], resultCount: 2, expected: 0 },
    {
      name: 'no results and no errors',
      errors: [],
      resultCount: 0,
      expected: 0,
    },
    {
      name: 'usage error',
      errors: [commandError('invalid_argument')],
      resultCount: 0,
      expected: 1,
    },
    {
      name: 'auth error',
      errors: [commandError('auth_failed')],
      resultCount: 0,
      expected: 2,
    },
    {
      name: 'source error',
      errors: [commandError('network_error')],
      resultCount: 0,
      expected: 3,
    },
    {
      name: 'every item failed',
      errors: [itemError],
      resultCount: 0,
      expected: 3,
    },
    {
      name: 'partial results',
      errors: [itemError],
      resultCount: 1,
      expected: 4,
    },
    {
      name: 'command error wins over item errors',
      errors: [itemError, commandError('missing_credentials')],
      resultCount: 1,
      expected: 2,
    },
  ])('returns $expected for $name', ({ errors, expected, resultCount }) => {
    expect(getExitCode({ errors, resultCount })).toBe(expected);
  });
});
