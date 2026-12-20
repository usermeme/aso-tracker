import { Option } from 'commander';

import { runCommand } from '../../command/runCommand.js';
import {
  type Device,
  ITUNES_MAX_RESULTS,
} from '../../itunes/createItunesClient.js';
import type { TableColumn } from '../../output/formatTable.js';
import type { RegisterCommand } from '../../program/createProgram.js';
import { collectAppIds, integerInRange } from '../../program/parseOptions.js';
import { readTerms } from '../shared/readTerms.js';
import { resolveApp } from '../shared/resolveApp.js';
import { type RankResult, rankTerms } from './rankTerms.js';

interface RankOptions {
  app: number[];
  device: Device;
  top?: number;
}

const rankColumns: readonly TableColumn<RankResult>[] = [
  { header: 'Term', value: (result) => result.term },
  { header: 'Country', value: (result) => result.country },
  {
    header: 'Position',
    value: (result) => result.position ?? `>${ITUNES_MAX_RESULTS}`,
  },
  { header: 'Leader', value: (result) => result.top?.[0]?.name ?? null },
];

const parseAppId = (value: string): number[] => collectAppIds(value, []);

export const registerRankCommand: RegisterCommand = ({
  deps,
  getGlobalOptions,
  program,
  setExitCode,
}) => {
  program
    .command('rank')
    .description('search position of an app for terms (iTunes, no credentials)')
    .argument(
      '[terms...]',
      'search terms, or "-" to read one per line from stdin',
    )
    .addOption(
      new Option('--app <id>', 'App Store id')
        .argParser(parseAppId)
        .makeOptionMandatory(),
    )
    .addOption(
      new Option(
        '--top <n>',
        'also return the first n apps of each search',
      ).argParser(integerInRange({ max: ITUNES_MAX_RESULTS, min: 1 })),
    )
    .addOption(
      new Option('--device <type>', 'device')
        .choices(['iphone', 'ipad'])
        .default('iphone'),
    )
    .action(async (terms: string[], options: RankOptions) => {
      const globalOptions = getGlobalOptions();
      const [appId = 0] = options.app;
      setExitCode(
        await runCommand({
          appId,
          columns: rankColumns,
          command: 'rank',
          deps,
          globalOptions,
          source: 'itunes-search',
          work: async () => {
            const rankedTerms = await readTerms({
              readStdin: deps.readStdin,
              terms,
            });
            const app = await resolveApp({
              appId,
              countries: globalOptions.country,
              itunes: deps.itunes,
            });
            const outcome = await rankTerms({
              appId,
              countries: globalOptions.country,
              device: options.device,
              io: deps.io,
              itunes: deps.itunes,
              now: deps.now,
              terms: rankedTerms,
              ...(options.top !== undefined && { top: options.top }),
            });
            return { ...outcome, app };
          },
        }),
      );
    });
};
