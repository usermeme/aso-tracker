import { z } from 'zod';

export interface ItunesApp {
  appId: number;
  developer: string;
  genreIds: number[];
  name: string;
  primaryGenreId: number;
  rating: number | null;
  ratingCount: number | null;
  url: string;
}

const itunesAppSchema = z
  .object({
    artistName: z.string(),
    averageUserRating: z.number().optional(),
    genreIds: z.array(z.coerce.number()).default([]),
    primaryGenreId: z.number(),
    trackId: z.number(),
    trackName: z.string(),
    trackViewUrl: z.string(),
    userRatingCount: z.number().optional(),
  })
  .transform((raw): ItunesApp => ({
    appId: raw.trackId,
    name: raw.trackName,
    developer: raw.artistName,
    primaryGenreId: raw.primaryGenreId,
    genreIds: raw.genreIds,
    rating: raw.averageUserRating ?? null,
    ratingCount: raw.userRatingCount ?? null,
    url: raw.trackViewUrl,
  }));

/** The iTunes Search and Lookup response, keeping only the results that are apps. */
export const itunesResponseSchema = z
  .object({ results: z.array(z.unknown()) })
  .transform(({ results }) =>
    results.flatMap((result) => {
      const parsed = itunesAppSchema.safeParse(result);
      return parsed.success ? [parsed.data] : [];
    }),
  );
