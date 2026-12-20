import { Command, InvalidArgumentError, Option } from 'commander';

import type { CommandDeps, GlobalOptions } from '../command/runCommand.js';

export interface RegisterCommandProps {
  deps: CommandDeps;
  getGlobalOptions: () => GlobalOptions;
  /** The store group the command is added to, such as `aso-tracker apple`. */
  program: Command;
  setExitCode: (exitCode: number) => void;
}

export type RegisterCommand = (props: RegisterCommandProps) => void;

interface CreateProgramProps {
  commands: readonly RegisterCommand[];
  deps: CommandDeps;
  setExitCode: (exitCode: number) => void;
  version: string;
}

const APPLE_STORE = 'apple';

const COUNTRY_CODE = /^[a-z]{2}$/;

export const parseCountries = (value: string): string[] => {
  const countries = value
    .split(',')
    .map((country) => country.trim().toLowerCase());
  const invalid = countries.filter((country) => !COUNTRY_CODE.test(country));
  if (invalid.length > 0) {
    throw new InvalidArgumentError(
      `expected two-letter storefront codes, got "${invalid.join('", "')}"`,
    );
  }
  return [...new Set(countries)];
};

export const createProgram = ({
  commands,
  deps,
  setExitCode,
  version,
}: CreateProgramProps): Command => {
  const program = new Command('aso-tracker')
    .description(
      'Track App Store keyword popularity and search rank. Stateless: prints results, stores nothing.',
    )
    .version(version, '-v, --version', 'show version')
    .helpOption('-h, --help', 'show help')
    .addOption(
      new Option('--json', 'print one JSON document').conflicts('jsonl'),
    )
    .addOption(
      new Option('--jsonl', 'print one JSON object per result or error'),
    )
    .addOption(
      new Option('--country <list>', 'storefront codes, comma-separated')
        .argParser(parseCountries)
        .default(['us'], 'us'),
    )
    .configureOutput({ writeErr: deps.io.stderr, writeOut: deps.io.stdout })
    .exitOverride();
  const appleCommands = program
    .command(APPLE_STORE)
    .description('App Store: iTunes and Apple Ads');
  const getGlobalOptions = (): GlobalOptions => ({
    ...program.opts<Omit<GlobalOptions, 'store'>>(),
    store: APPLE_STORE,
  });
  commands.forEach((register) => {
    register({ deps, getGlobalOptions, program: appleCommands, setExitCode });
  });
  return program;
};
