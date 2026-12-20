import { type CliErrorItem, commandErrorExitCodes } from './cliError.js';

export const SUCCESS_EXIT_CODE = 0;
export const USAGE_EXIT_CODE = 1;
export const CONFIGURATION_EXIT_CODE = 2;
export const NO_RESULTS_EXIT_CODE = 3;
export const PARTIAL_RESULTS_EXIT_CODE = 4;
export const INTERNAL_ERROR_EXIT_CODE = 70;

interface GetExitCodeProps {
  errors: readonly CliErrorItem[];
  resultCount: number;
}

export const getExitCode = ({
  errors,
  resultCount,
}: GetExitCodeProps): number => {
  const commandError = errors.find((error) => error.scope === 'command');
  if (commandError) {
    return commandErrorExitCodes[commandError.code];
  }
  if (errors.length === 0) {
    return SUCCESS_EXIT_CODE;
  }
  return resultCount === 0 ? NO_RESULTS_EXIT_CODE : PARTIAL_RESULTS_EXIT_CODE;
};
