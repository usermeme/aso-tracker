import { CliError } from '../errors/cliError.js';
import { type Genre, genres, resolveGenre } from './genres.js';

/** The genres Apple Ads reports search popularity for: the CLI name and the name the API uses. */
const apiNames = {
  business: 'BUSINESS',
  education: 'EDUCATION',
  entertainment: 'ENTERTAINMENT',
  finance: 'FINANCE',
  'food-drink': 'FOOD_DRINK',
  games: 'GAMES',
  'health-fitness': 'HEALTH_FITNESS',
  lifestyle: 'LIFESTYLE',
  'new-publication': 'NEW_PUBLICATION',
  'photo-video': 'PHOTO_VIDEO',
  'productivity-utilities': 'PRODUCTIVITY_UTILITIES',
  shopping: 'SHOPPING',
  'social-networking': 'SOCIAL_NETWORKING',
  sports: 'SPORTS',
  travel: 'TRAVEL',
} as const;

export type PopularityGenre = keyof typeof apiNames;

export const popularityGenres = Object.keys(apiNames).filter(
  (name): name is PopularityGenre => name in apiNames,
);

/** The API name for a popularity genre, such as `FOOD_DRINK` for `food-drink`. */
export const toApiPopularityGenre = (genre: PopularityGenre): string =>
  apiNames[genre];

const GAMES_GENRE_ID = 6014;

const popularityGenreByAppStoreId: ReadonlyMap<number, PopularityGenre> =
  new Map([
    [6000, 'business'],
    [6001, 'new-publication'],
    [6002, 'productivity-utilities'],
    [6003, 'travel'],
    [6004, 'sports'],
    [6005, 'social-networking'],
    [6006, 'new-publication'],
    [6007, 'productivity-utilities'],
    [6008, 'photo-video'],
    [6009, 'new-publication'],
    [6012, 'lifestyle'],
    [6013, 'health-fitness'],
    [GAMES_GENRE_ID, 'games'],
    [6015, 'finance'],
    [6016, 'entertainment'],
    [6017, 'education'],
    [6018, 'new-publication'],
    [6021, 'new-publication'],
    [6023, 'food-drink'],
    [6024, 'shopping'],
  ]);

/** The popularity genre an App Store genre is reported under: game subgenres count as games. Null when there is none. */
export const popularityGenreOf = (genre: Genre): PopularityGenre | null =>
  popularityGenreByAppStoreId.get(
    genre.parentId === GAMES_GENRE_ID ? GAMES_GENRE_ID : genre.genreId,
  ) ?? null;

/** The popularity genre for App Store genre ids, trying them in order. Null when none has one. */
export const popularityGenreOfIds = (
  genreIds: readonly number[],
): PopularityGenre | null => {
  for (const genreId of genreIds) {
    const genre = genres.find((candidate) => candidate.genreId === genreId);
    const popularityGenre = genre && popularityGenreOf(genre);
    if (popularityGenre) {
      return popularityGenre;
    }
  }
  return null;
};

/**
 * Resolves `--genre` for `popularity` and `top-terms`: a popularity genre name wins, then any App Store
 * genre `resolveGenre` accepts. An App Store genre with no popularity genre is an `invalid_argument` error.
 */
export const resolvePopularityGenre = (input: string): PopularityGenre => {
  const normalized = input.trim().toLowerCase().replaceAll('_', '-');
  const named = popularityGenres.find((genre) => genre === normalized);
  if (named) {
    return named;
  }
  const appStoreGenre = resolveGenre(input);
  const mapped = popularityGenreOf(appStoreGenre);
  if (mapped === null) {
    throw new CliError(
      'invalid_argument',
      `Apple Ads reports no popularity for ${appStoreGenre.slug}; use one of ${popularityGenres.join(', ')}`,
    );
  }
  return mapped;
};
