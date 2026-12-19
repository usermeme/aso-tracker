import { Argument, Option } from 'commander';

import { runCommand } from '../../command/runCommand.js';
import { ITUNES_MAX_RESULTS } from '../../itunes/createItunesClient.js';
import type { RegisterCommand } from '../../program/createProgram.js';
import { collectAppIds, integerInRange } from '../../program/parseOptions.js';
import { appColumns } from './appResult.js';
import { getApps } from './getApps.js';
import { searchApps } from './searchApps.js';

const DEFAULT_SEARCH_LIMIT = 10;

export const registerAppsCommand: RegisterCommand = ({
  deps,
  getGlobalOptions,
  program,
  setExitCode,
}) => {
  const apps = program
    .command('apps')
    .description('find App Store apps (iTunes, no credentials)');

  apps
    .command('search')
    .description('find apps by name')
    .argument('<query>', 'search text')
    .addOption(
      new Option('--limit <n>', 'apps per country')
        .argParser(integerInRange({ max: ITUNES_MAX_RESULTS, min: 1 }))
        .default(DEFAULT_SEARCH_LIMIT),
    )
    .action(async (query: string, options: { limit: number }) => {
      const globalOptions = getGlobalOptions();
      setExitCode(
        await runCommand({
          columns: appColumns,
          command: 'apps search',
          deps,
          globalOptions,
          source: 'itunes-search',
          work: () =>
            searchApps({
              countries: globalOptions.country,
              itunes: deps.itunes,
              limit: options.limit,
              query,
            }),
        }),
      );
    });

  apps
    .command('get')
    .description('app details: name, genres, rating')
    .addArgument(
      new Argument('<ids...>', 'App Store ids').argParser(collectAppIds),
    )
    .action(async (appIds: number[]) => {
      const globalOptions = getGlobalOptions();
      setExitCode(
        await runCommand({
          columns: appColumns,
          command: 'apps get',
          deps,
          globalOptions,
          source: 'itunes-lookup',
          work: () =>
            getApps({
              appIds: [...new Set(appIds)],
              countries: globalOptions.country,
              itunes: deps.itunes,
            }),
        }),
      );
    });
};
