import { InvalidArgumentError } from 'commander';
import { describe, expect, it } from 'vitest';

import { nonEmptyText, parseAdAccountId } from './parseOptions.js';

describe('nonEmptyText', () => {
  it('trims the value', () => {
    expect(nonEmptyText('  SEARCHADS.c ')).toBe('SEARCHADS.c');
  });

  it('rejects a blank value', () => {
    expect(() => nonEmptyText('  ')).toThrow(InvalidArgumentError);
  });
});

describe('parseAdAccountId', () => {
  it.each([
    ['42', 42],
    ['auto', 'auto'],
  ])('accepts %s', (value, expected) => {
    expect(parseAdAccountId(value)).toBe(expected);
  });

  it.each(['0', '-1', '4.2', 'org', '9007199254740993'])(
    'rejects %s',
    (value) => {
      expect(() => parseAdAccountId(value)).toThrow(InvalidArgumentError);
    },
  );
});
