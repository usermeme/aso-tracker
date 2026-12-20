import { CliError } from '../../errors/cliError.js';
import {
  type PopularityGenre,
  popularityGenreOfIds,
  resolvePopularityGenre,
} from '../../genres/popularityGenres.js';
import type { ItunesClient } from '../../itunes/createItunesClient.js';
import type { AppSummary } from '../../output/envelope.js';
import type { Io } from '../../output/renderOutput.js';
import { resolveApp } from '../shared/resolveApp.js';

export interface PopularityTarget {
  app?: AppSummary;
  genre: PopularityGenre;
}

interface ResolvePopularityTargetProps {
  appId?: number;
  countries: readonly string[];
  genre?: string;
  io: Io;
  itunes: ItunesClient;
}

const genreOfApp = (app: AppSummary): PopularityGenre => {
  const genre = popularityGenreOfIds(app.genreIds);
  if (genre === null) {
    throw new CliError(
      'invalid_argument',
      `Apple Ads reports no popularity for the genres of ${app.name}; pass --genre`,
    );
  }
  return genre;
};

/**
 * The genre to query and the app block: `--genre` wins over the app's genre, and the app is still looked up
 * for the envelope. A `--genre` that none of the app's genres maps to gets a note on stderr, not an error.
 */
export const resolvePopularityTarget = async ({
  appId,
  countries,
  genre,
  io,
  itunes,
}: ResolvePopularityTargetProps): Promise<PopularityTarget> => {
  const chosenGenre =
    genre === undefined ? undefined : resolvePopularityGenre(genre);
  if (appId === undefined) {
    if (chosenGenre === undefined) {
      throw new CliError('invalid_argument', 'pass --app or --genre');
    }
    return { genre: chosenGenre };
  }
  const app = await resolveApp({ appId, countries, itunes });
  if (chosenGenre === undefined) {
    return { app, genre: genreOfApp(app) };
  }
  const appGenres = app.genreIds.map((genreId) =>
    popularityGenreOfIds([genreId]),
  );
  if (!appGenres.includes(chosenGenre)) {
    io.stderr(
      `note: none of the genres of ${app.name} is reported as ${chosenGenre}\n`,
    );
  }
  return { app, genre: chosenGenre };
};
