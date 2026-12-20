import {
  CliError,
  type CliErrorItem,
  toCommandError,
} from '../errors/cliError.js';
import { getExitCode } from '../errors/getExitCode.js';
import type { ItunesClient } from '../itunes/createItunesClient.js';
import {
  type AppSummary,
  SCHEMA_VERSION,
  type Source,
  type Store,
} from '../output/envelope.js';
import type { TableColumn } from '../output/formatTable.js';
import {
  type Io,
  type OutputMode,
  renderOutput,
} from '../output/renderOutput.js';

/** The root options, plus the store of the command group the command runs in. */
export interface GlobalOptions {
  country: string[];
  json?: boolean;
  jsonl?: boolean;
  store: Store;
}

export interface CommandDeps {
  io: Io;
  itunes: ItunesClient;
  now: () => Date;
  readStdin: () => Promise<string>;
}

export interface CommandOutcome<Result extends object> {
  app?: AppSummary;
  errors: CliErrorItem[];
  results: Result[];
}

interface RunCommandProps<Result extends object> {
  appId?: number;
  columns: readonly TableColumn<Result>[];
  command: string;
  deps: CommandDeps;
  globalOptions: GlobalOptions;
  source: Source;
  work: () => Promise<CommandOutcome<Result>>;
}

const getOutputMode = ({ json, jsonl }: GlobalOptions): OutputMode => {
  if (json) {
    return 'json';
  }
  return jsonl ? 'jsonl' : 'table';
};

const collectOutcome = async <Result extends object>(
  work: () => Promise<CommandOutcome<Result>>,
): Promise<CommandOutcome<Result>> => {
  try {
    return await work();
  } catch (error) {
    if (!(error instanceof CliError)) {
      throw error;
    }
    return { errors: [toCommandError(error)], results: [] };
  }
};

/** Runs one command's work, prints its output in the requested mode and returns the exit code. */
export const runCommand = async <Result extends object>({
  appId,
  columns,
  command,
  deps,
  globalOptions,
  source,
  work,
}: RunCommandProps<Result>): Promise<number> => {
  const generatedAt = deps.now().toISOString();
  const { app, errors, results } = await collectOutcome(work);
  renderOutput({
    columns,
    envelope: {
      schemaVersion: SCHEMA_VERSION,
      command,
      store: globalOptions.store,
      source,
      generatedAt,
      ...(app && { app }),
      results,
      errors,
    },
    io: deps.io,
    mode: getOutputMode(globalOptions),
    ...(appId !== undefined && { requestedAppId: appId }),
  });
  return getExitCode({ errors, resultCount: results.length });
};
