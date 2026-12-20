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
import {
  type Io,
  type OutputMode,
  renderOutput,
  type TextOutput,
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

type RunCommandProps<Result extends object> = TextOutput<Result> & {
  appId?: number;
  command: string;
  deps: CommandDeps;
  globalOptions: GlobalOptions;
  source: Source;
  work: () => Promise<CommandOutcome<Result>>;
};

const pickTextOutput = <Result extends object>(
  props: TextOutput<Result>,
): TextOutput<Result> =>
  'formatText' in props
    ? { formatText: props.formatText }
    : { columns: props.columns };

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
export const runCommand = async <Result extends object>(
  props: RunCommandProps<Result>,
): Promise<number> => {
  const { appId, command, deps, globalOptions, source, work } = props;
  const generatedAt = deps.now().toISOString();
  const { app, errors, results } = await collectOutcome(work);
  renderOutput({
    ...pickTextOutput(props),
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
