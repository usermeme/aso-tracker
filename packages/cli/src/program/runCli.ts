import { CommanderError } from 'commander';

import type { CommandDeps } from '../command/runCommand.js';
import { SUCCESS_EXIT_CODE, USAGE_EXIT_CODE } from '../errors/getExitCode.js';
import { createProgram, type RegisterCommand } from './createProgram.js';

interface RunCliProps {
  argv: readonly string[];
  commands: readonly RegisterCommand[];
  deps: CommandDeps;
  version: string;
}

/** Parses the arguments, runs the chosen command and returns the process exit code. */
export const runCli = async ({
  argv,
  commands,
  deps,
  version,
}: RunCliProps): Promise<number> => {
  let exitCode = SUCCESS_EXIT_CODE;
  const program = createProgram({
    commands,
    deps,
    setExitCode: (commandExitCode) => {
      exitCode = commandExitCode;
    },
    version,
  });
  try {
    await program.parseAsync(argv, { from: 'user' });
    return exitCode;
  } catch (error) {
    if (!(error instanceof CommanderError)) {
      throw error;
    }
    return error.exitCode === SUCCESS_EXIT_CODE
      ? SUCCESS_EXIT_CODE
      : USAGE_EXIT_CODE;
  }
};
