import { CliError } from '../../errors/cliError.js';
import type { ItunesClient } from '../../itunes/createItunesClient.js';
import type { AppSummary } from '../../output/envelope.js';

interface ResolveAppProps {
  appId: number;
  countries: readonly string[];
  itunes: ItunesClient;
}

/**
 * Looks up the app given to `--app` for the envelope's `app` block, trying each country in turn.
 * Throws a `command` error: `not_found` when no country has it, or the source error when a lookup fails.
 */
export const resolveApp = async ({
  appId,
  countries,
  itunes,
}: ResolveAppProps): Promise<AppSummary> => {
  for (const country of countries) {
    const lookup = await itunes.lookup({ appIds: [appId], country });
    if (lookup.status === 'error') {
      throw new CliError(lookup.error.code, lookup.error.message);
    }
    const app = lookup.value.find((found) => found.appId === appId);
    if (app) {
      return { appId: app.appId, genreIds: app.genreIds, name: app.name };
    }
  }
  throw new CliError(
    'not_found',
    `app ${appId} is not in the ${countries.join(', ')} store`,
  );
};
