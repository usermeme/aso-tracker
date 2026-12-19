import type { CommandOutcome } from '../../command/runCommand.js';
import type { ItunesClient } from '../../itunes/createItunesClient.js';
import { type AppResult, toAppResult } from './appResult.js';

interface SearchAppsProps {
  countries: readonly string[];
  itunes: ItunesClient;
  limit: number;
  query: string;
}

/** Searches apps by name in each country; a failed country becomes an item error. */
export const searchApps = async ({
  countries,
  itunes,
  limit,
  query,
}: SearchAppsProps): Promise<CommandOutcome<AppResult>> => {
  const outcome: CommandOutcome<AppResult> = { errors: [], results: [] };
  for (const country of countries) {
    const search = await itunes.search({
      country,
      device: 'iphone',
      limit,
      term: query,
    });
    if (search.status === 'error') {
      outcome.errors.push({ scope: 'item', ...search.error, country });
    } else {
      outcome.results.push(
        ...search.value.map((app) => toAppResult(app, country)),
      );
    }
  }
  return outcome;
};
