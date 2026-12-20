import type { CommandOutcome } from '../../command/runCommand.js';
import type { CliErrorItem } from '../../errors/cliError.js';
import type { ItunesClient } from '../../itunes/createItunesClient.js';
import { type AppResult, toAppResult } from './appResult.js';

interface GetAppsProps {
  appIds: readonly number[];
  countries: readonly string[];
  itunes: ItunesClient;
}

const getAppsInCountry = async ({
  appIds,
  country,
  itunes,
}: Omit<GetAppsProps, 'countries'> & {
  country: string;
}): Promise<CommandOutcome<AppResult>> => {
  const lookup = await itunes.lookup({ appIds, country });
  if (lookup.status === 'error') {
    return {
      errors: appIds.map((appId) => ({
        scope: 'item',
        ...lookup.error,
        appId,
        country,
      })),
      results: [],
    };
  }
  const requestedIds = new Set(appIds);
  const foundById = new Map(
    lookup.value
      .filter((app) => requestedIds.has(app.appId))
      .map((app) => [app.appId, app]),
  );
  const found = [...foundById.values()];
  const foundIds = new Set(foundById.keys());
  const missing: CliErrorItem[] = appIds
    .filter((appId) => !foundIds.has(appId))
    .map((appId) => ({
      scope: 'item',
      code: 'not_found',
      message: `app ${appId} is not in the ${country} store`,
      appId,
      country,
    }));
  return {
    errors: missing,
    results: found.map((app) => toAppResult(app, country)),
  };
};

/**
 * Looks up the apps in each country; ids the store doesn't know become `not_found` item errors.
 * Only requested ids are kept, once each: a developer id makes iTunes return all of that developer's apps.
 */
export const getApps = async ({
  appIds,
  countries,
  itunes,
}: GetAppsProps): Promise<CommandOutcome<AppResult>> => {
  const outcome: CommandOutcome<AppResult> = { errors: [], results: [] };
  for (const country of countries) {
    const countryOutcome = await getAppsInCountry({ appIds, country, itunes });
    outcome.errors.push(...countryOutcome.errors);
    outcome.results.push(...countryOutcome.results);
  }
  return outcome;
};
