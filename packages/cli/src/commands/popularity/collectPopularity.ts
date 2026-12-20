import type { AppleAdsApi } from '../../appleAds/appleAdsApi.js';
import {
  type AppleAdsDeps,
  connectAppleAds,
  resolveAdAccountId,
} from '../../appleAds/connectAppleAds.js';
import { listPeriods } from '../../appleAds/periods.js';
import type { CommandDeps, GlobalOptions } from '../../command/runCommand.js';
import type { CliErrorItem } from '../../errors/cliError.js';
import type { PopularityGenre } from '../../genres/popularityGenres.js';
import type { AppSummary } from '../../output/envelope.js';
import type { Granularity, Period } from '../../period.js';
import {
  assignPeriods,
  fetchCountryRows,
  type PeriodRow,
} from './fetchPopularity.js';
import { toCountryErrors } from './popularityResults.js';
import { resolvePopularityTarget } from './resolvePopularityTarget.js';

/** The options `popularity` and `top-terms` share. */
export interface PeriodOptions {
  app?: number[];
  from?: string;
  genre?: string;
  granularity: Granularity;
  to?: string;
}

export interface CountryRows {
  country: string;
  rows: PeriodRow[];
}

export interface CollectedPopularity {
  app?: AppSummary;
  countries: CountryRows[];
  errors: CliErrorItem[];
  genre: PopularityGenre;
  periods: Period[];
}

interface CollectPopularityProps {
  apple: AppleAdsDeps;
  deps: CommandDeps;
  globalOptions: GlobalOptions;
  options: PeriodOptions;
  /** Only these terms; the whole genre when undefined. */
  terms?: readonly string[];
}

interface FetchCountriesProps {
  adAccountId: number;
  api: AppleAdsApi;
  countries: readonly string[];
  genre: PopularityGenre;
  periods: readonly Period[];
  terms: readonly string[] | undefined;
}

const fetchCountries = async ({
  countries,
  ...query
}: FetchCountriesProps): Promise<
  Pick<CollectedPopularity, 'countries' | 'errors'>
> => {
  const collected: Pick<CollectedPopularity, 'countries' | 'errors'> = {
    countries: [],
    errors: [],
  };
  for (const country of countries) {
    const fetched = await fetchCountryRows({ ...query, country });
    if (fetched.status === 'error') {
      collected.errors.push(
        ...toCountryErrors({ ...query, country, error: fetched.error }),
      );
    } else {
      collected.countries.push({
        country,
        rows: assignPeriods(fetched.value, query.periods),
      });
    }
  }
  return collected;
};

/**
 * Checks the range and genre first, which needs no network, then looks up the app, connects to Apple Ads and
 * fetches each country. A failed country becomes `item` errors; anything else stops the command.
 */
export const collectPopularity = async ({
  apple,
  deps,
  globalOptions,
  options,
  terms,
}: CollectPopularityProps): Promise<CollectedPopularity> => {
  const periods = listPeriods({
    from: options.from,
    granularity: options.granularity,
    now: deps.now(),
    to: options.to,
  });
  const target = await resolvePopularityTarget({
    appId: options.app?.[0],
    countries: globalOptions.country,
    genre: options.genre,
    io: deps.io,
    itunes: deps.itunes,
  });
  const connection = await connectAppleAds(apple);
  const fetched = await fetchCountries({
    adAccountId: await resolveAdAccountId(connection),
    api: connection.api,
    countries: globalOptions.country,
    genre: target.genre,
    periods,
    terms,
  });
  return { app: target.app, ...fetched, genre: target.genre, periods };
};
