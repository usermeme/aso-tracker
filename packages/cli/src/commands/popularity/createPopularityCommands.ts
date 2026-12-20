import { type Command, Option } from 'commander';

import type { AppleAdsDeps } from '../../appleAds/connectAppleAds.js';
import { runCommand } from '../../command/runCommand.js';
import type { TableColumn } from '../../output/formatTable.js';
import type { Period } from '../../period.js';
import type { RegisterCommand } from '../../program/createProgram.js';
import { collectAppIds, integerInRange } from '../../program/parseOptions.js';
import { readTerms } from '../shared/readTerms.js';
import { collectPopularity, type PeriodOptions } from './collectPopularity.js';
import {
  type PopularityResult,
  toPopularityResults,
  toTopTermResults,
} from './popularityResults.js';

interface TopTermsOptions extends PeriodOptions {
  limit: number;
}

const MAX_TOP_TERMS = 500;
const DEFAULT_TOP_TERMS = 100;

const formatPeriod = ({ granularity, start }: Period): string =>
  granularity === 'weekly' ? `week of ${start}` : start.slice(0, 7);

const popularityColumns: readonly TableColumn<PopularityResult>[] = [
  { header: 'Term', value: (result) => result.term },
  { header: 'Country', value: (result) => result.country },
  { header: 'Period', value: (result) => formatPeriod(result.period) },
  { header: 'Popularity', value: (result) => result.popularity },
  { header: 'Level', value: (result) => result.popularityLevel },
  { header: 'In genre', value: (result) => result.genrePopularity },
  { header: 'Genre rank', value: (result) => result.genreRank },
];

const parseAppId = (value: string): number[] => collectAppIds(value, []);

const addPeriodOptions = (command: Command): Command =>
  command
    .addOption(
      new Option('--app <id>', "use the app's genre").argParser(parseAppId),
    )
    .option(
      '--genre <genre>',
      'popularity genre, or an App Store genre that maps to one',
    )
    .option('--from <date>', 'first period (default: the latest available)')
    .option('--to <date>', 'last period (default: same as --from)')
    .addOption(
      new Option('--granularity <period>', 'period length')
        .choices(['weekly', 'monthly'])
        .default('weekly'),
    );

interface PopularityCommands {
  popularity: RegisterCommand;
  topTerms: RegisterCommand;
}

/** `apple popularity` and `apple top-terms`: search popularity from the Apple Ads Platform API. */
export const createPopularityCommands = (
  apple: AppleAdsDeps,
): PopularityCommands => ({
  popularity: ({ deps, getGlobalOptions, program, setExitCode }) => {
    addPeriodOptions(
      program
        .command('popularity')
        .description(
          'search popularity of terms (Apple Ads, credentials required)',
        )
        .argument(
          '[terms...]',
          'search terms, or "-" to read one per line from stdin',
        ),
    ).action(async (terms: string[], options: PeriodOptions) => {
      const globalOptions = getGlobalOptions();
      setExitCode(
        await runCommand({
          columns: popularityColumns,
          command: 'popularity',
          deps,
          globalOptions,
          source: 'apple-ads',
          appId: options.app?.[0],
          work: async () => {
            const wanted = (
              await readTerms({ readStdin: deps.readStdin, terms })
            ).map((term) => term.toLowerCase());
            const uniqueTerms = [...new Set(wanted)];
            const collected = await collectPopularity({
              apple,
              deps,
              globalOptions,
              options,
              terms: uniqueTerms,
            });
            return {
              app: collected.app,
              errors: collected.errors,
              results: collected.countries.flatMap(({ country, rows }) =>
                toPopularityResults({
                  country,
                  genre: collected.genre,
                  periodRows: rows,
                  periods: collected.periods,
                  terms: uniqueTerms,
                }),
              ),
            };
          },
        }),
      );
    });
  },
  topTerms: ({ deps, getGlobalOptions, program, setExitCode }) => {
    addPeriodOptions(
      program
        .command('top-terms')
        .description(
          'most-searched terms in a genre (Apple Ads, credentials required)',
        ),
    )
      .addOption(
        new Option('--limit <n>', 'terms per country and period')
          .argParser(integerInRange({ max: MAX_TOP_TERMS, min: 1 }))
          .default(DEFAULT_TOP_TERMS),
      )
      .action(async (options: TopTermsOptions) => {
        const globalOptions = getGlobalOptions();
        setExitCode(
          await runCommand({
            columns: popularityColumns,
            command: 'top-terms',
            deps,
            globalOptions,
            source: 'apple-ads',
            appId: options.app?.[0],
            work: async () => {
              const collected = await collectPopularity({
                apple,
                deps,
                globalOptions,
                options,
              });
              return {
                app: collected.app,
                errors: collected.errors,
                results: collected.countries.flatMap(({ country, rows }) =>
                  toTopTermResults({
                    country,
                    genre: collected.genre,
                    limit: options.limit,
                    periodRows: rows,
                    periods: collected.periods,
                  }),
                ),
              };
            },
          }),
        );
      });
  },
});
