import type { PopularityRow } from '../../appleAds/appleAdsApi.js';
import type { CliErrorItem } from '../../errors/cliError.js';
import type { PopularityGenre } from '../../genres/popularityGenres.js';
import type { SourceError } from '../../http/sourceResult.js';
import type { Period } from '../../period.js';
import type { PeriodRow } from './fetchPopularity.js';

export interface PopularityResult {
  term: string;
  country: string;
  genre: PopularityGenre;
  period: Period;
  status: 'found' | 'not_in_top_terms';
  popularity: number | null;
  popularityLevel: number | null;
  genrePopularity: number | null;
  genreRank: number | null;
}

interface CountryProps {
  country: string;
  genre: PopularityGenre;
}

const metrics = (row: PopularityRow) => ({
  popularity: row.searchPopularity1to100 ?? null,
  popularityLevel: row.searchPopularity1to5 ?? null,
  genrePopularity: row.searchPopularityInGenre ?? null,
  genreRank: row.rankInGenre ?? null,
});

const NO_METRICS = {
  popularity: null,
  popularityLevel: null,
  genrePopularity: null,
  genreRank: null,
};

const keyOf = (term: string, period: Period): string =>
  `${term}\u0000${period.start}`;

interface PopularityResultsProps extends CountryProps {
  periodRows: readonly PeriodRow[];
  periods: readonly Period[];
  terms: readonly string[];
}

/** One result per term and period, in the order given: `found` with Apple's metrics, or `not_in_top_terms`. */
export const toPopularityResults = ({
  country,
  genre,
  periodRows,
  periods,
  terms,
}: PopularityResultsProps): PopularityResult[] => {
  const rowsByKey = new Map(
    periodRows.map(({ period, row }) => [
      keyOf(row.searchTerm.toLowerCase(), period),
      row,
    ]),
  );
  return terms.flatMap((term) =>
    periods.map((period): PopularityResult => {
      const row = rowsByKey.get(keyOf(term, period));
      return {
        term,
        country,
        genre,
        period,
        ...(row
          ? { status: 'found', ...metrics(row) }
          : { status: 'not_in_top_terms', ...NO_METRICS }),
      };
    }),
  );
};

interface TopTermResultsProps extends CountryProps {
  limit: number;
  periodRows: readonly PeriodRow[];
  periods: readonly Period[];
}

const byGenreRank = (first: PeriodRow, second: PeriodRow): number =>
  (first.row.rankInGenre ?? Number.MAX_SAFE_INTEGER) -
  (second.row.rankInGenre ?? Number.MAX_SAFE_INTEGER);

/** The `limit` most-searched terms of each period, by period and then `genreRank`. */
export const toTopTermResults = ({
  country,
  genre,
  limit,
  periodRows,
  periods,
}: TopTermResultsProps): PopularityResult[] =>
  periods.flatMap((period) =>
    periodRows
      .filter((periodRow) => periodRow.period === period)
      .sort(byGenreRank)
      .slice(0, limit)
      .map(({ row }) => ({
        term: row.searchTerm.toLowerCase(),
        country,
        genre,
        period,
        status: 'found',
        ...metrics(row),
      })),
  );

interface CountryErrorsProps {
  country: string;
  error: SourceError;
  periods: readonly Period[];
  terms?: readonly string[];
}

/** The `item` errors for a country whose request failed: one per term and period, or per period for top terms. */
export const toCountryErrors = ({
  country,
  error,
  periods,
  terms,
}: CountryErrorsProps): CliErrorItem[] => {
  const base = {
    scope: 'item' as const,
    code: error.code,
    message: error.message,
    country,
  };
  return terms === undefined
    ? periods.map((period) => ({ ...base, period }))
    : terms.flatMap((term) =>
        periods.map((period) => ({ ...base, term, period })),
      );
};
