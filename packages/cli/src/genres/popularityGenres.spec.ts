import { describe, expect, it } from 'vitest';

import { CliError } from '../errors/cliError.js';
import {
  popularityGenreOfIds,
  resolvePopularityGenre,
  toApiPopularityGenre,
} from './popularityGenres.js';

describe('resolvePopularityGenre', () => {
  it.each([
    ['games', 'games'],
    ['FOOD_DRINK', 'food-drink'],
    ['trivia', 'games'],
    ['7018', 'games'],
    ['utilities', 'productivity-utilities'],
    ['productivity', 'productivity-utilities'],
    ['news', 'new-publication'],
    ['books', 'new-publication'],
    ['weather', 'new-publication'],
  ])('resolves %s to %s', (input, expected) => {
    expect(resolvePopularityGenre(input)).toBe(expected);
  });

  it('rejects an App Store genre Apple reports no popularity for', () => {
    expect(() => resolvePopularityGenre('music')).toThrow(
      expect.objectContaining({
        code: 'invalid_argument',
      }) as unknown as CliError,
    );
  });

  it('rejects an unknown genre as not_found', () => {
    expect(() => resolvePopularityGenre('nonsense')).toThrow(
      expect.objectContaining({ code: 'not_found' }) as unknown as CliError,
    );
  });
});

describe('popularityGenreOfIds', () => {
  it('uses the first genre that has a popularity genre', () => {
    expect(popularityGenreOfIds([6011, 6017])).toBe('education');
  });

  it('returns null when none has one', () => {
    expect(popularityGenreOfIds([6011, 6020])).toBe(null);
  });
});

describe('toApiPopularityGenre', () => {
  it('gives the API name', () => {
    expect(toApiPopularityGenre('productivity-utilities')).toBe(
      'PRODUCTIVITY_UTILITIES',
    );
  });
});
