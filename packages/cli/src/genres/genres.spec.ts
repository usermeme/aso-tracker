import { describe, expect, it } from 'vitest';

import { genres, resolveGenre, searchGenres } from './genres.js';

describe('genres', () => {
  it('gives every genre a unique slug, prefixing subgenres with their parent', () => {
    const slugs = genres.map((genre) => genre.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs).toEqual(
      expect.arrayContaining(['photo-video', 'games-trivia', 'games-music']),
    );
  });
});

describe('resolveGenre', () => {
  it.each([
    ['7018', 7018],
    ['games-trivia', 7018],
    ['Trivia', 7018],
    ['music', 6011],
    ['games-music', 7011],
    ['Photo & Video', 6008],
  ])('resolves %s to %i', (input, genreId) => {
    expect(resolveGenre(input).genreId).toBe(genreId);
  });

  it('suggests close genres for an unknown name', () => {
    expect(() => resolveGenre('puzz')).toThrow(
      'unknown genre "puzz": did you mean games-puzzle (7012)?',
    );
  });

  it('rejects an unknown id', () => {
    expect(() => resolveGenre('1234')).toThrow(
      expect.objectContaining({ code: 'not_found' }) as Error,
    );
  });
});

describe('searchGenres', () => {
  it('matches only names containing text without letters or digits', () => {
    expect(searchGenres('&').map((genre) => genre.genreId)).toEqual([
      6008, 6013, 6021, 6023, 6027,
    ]);
  });

  it('matches nothing for blank text', () => {
    expect(searchGenres('  ')).toEqual([]);
  });

  it('matches names and slugs case-insensitively', () => {
    expect(searchGenres('SPORTS').map((genre) => genre.genreId)).toEqual([
      6004, 7016,
    ]);
  });
});
