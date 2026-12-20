import { CliError } from '../errors/cliError.js';
import { appStoreGenres, type GenreSource } from './appStoreGenres.js';

export interface Genre extends GenreSource {
  slug: string;
}

const MAX_SUGGESTIONS = 3;

const slugify = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const withSlugs = (sources: readonly GenreSource[]): Genre[] => {
  const slugsById = new Map(
    sources.map((genre) => [genre.genreId, slugify(genre.name)]),
  );
  return sources.map((genre) => {
    const ownSlug = slugify(genre.name);
    const parentSlug =
      genre.parentId === null ? undefined : slugsById.get(genre.parentId);
    return {
      ...genre,
      slug: parentSlug === undefined ? ownSlug : `${parentSlug}-${ownSlug}`,
    };
  });
};

export const genres: readonly Genre[] = withSlugs(appStoreGenres);

/** Genres whose name or slug contains the text, ignoring case. Blank text matches nothing. */
export const searchGenres = (text: string): Genre[] => {
  const needle = text.trim().toLowerCase();
  const slugNeedle = slugify(needle);
  if (needle === '') {
    return [];
  }
  return genres.filter(
    (genre) =>
      (slugNeedle !== '' && genre.slug.includes(slugNeedle)) ||
      genre.name.toLowerCase().includes(needle),
  );
};

const matchByName = (input: string): Genre | undefined => {
  const slug = slugify(input);
  const exact = genres.find((genre) => genre.slug === slug);
  if (exact) {
    return exact;
  }
  const bySubgenreName = genres.filter(
    (genre) => genre.parentId !== null && slugify(genre.name) === slug,
  );
  return bySubgenreName.length === 1 ? bySubgenreName[0] : undefined;
};

/**
 * Resolves `--genre` given as an id (`7018`), a slug (`games-trivia`) or an unambiguous name (`trivia`).
 * Throws a `not_found` command error with suggestions when nothing matches.
 */
export const resolveGenre = (input: string): Genre => {
  const genre = /^\d+$/.test(input)
    ? genres.find((candidate) => candidate.genreId === Number(input))
    : matchByName(input);
  if (genre) {
    return genre;
  }
  const suggestions = searchGenres(input)
    .slice(0, MAX_SUGGESTIONS)
    .map((candidate) => `${candidate.slug} (${candidate.genreId})`);
  const hint =
    suggestions.length > 0
      ? `did you mean ${suggestions.join(', ')}?`
      : 'run "aso-tracker apple genres" to list them';
  throw new CliError('not_found', `unknown genre "${input}": ${hint}`);
};
