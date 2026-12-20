import type { AppleAdsDeps } from '../../appleAds/connectAppleAds.js';
import { resolveCredentials } from '../../appleAds/resolveCredentials.js';
import {
  type CheckResult,
  runDoctorChecks,
} from '../../appleAds/runDoctorChecks.js';
import { runCommand } from '../../command/runCommand.js';
import {
  CONFIGURATION_EXIT_CODE,
  SUCCESS_EXIT_CODE,
} from '../../errors/getExitCode.js';
import type { TableColumn } from '../../output/formatTable.js';
import type { RegisterCommand } from '../../program/createProgram.js';

const checkColumns: readonly TableColumn<CheckResult>[] = [
  { header: 'Check', value: (result) => result.check },
  { header: 'Status', value: (result) => result.status },
  { header: 'Detail', value: (result) => result.detail },
];

/** `apple doctor`: checks the Apple Ads credentials step by step. Exits 2 when any check fails. */
export const createDoctorCommand =
  (apple: AppleAdsDeps): RegisterCommand =>
  ({ deps, getGlobalOptions, program, setExitCode }) => {
    program
      .command('doctor')
      .description('check the Apple Ads credentials step by step')
      .action(async () => {
        const exitCode = await runCommand({
          columns: checkColumns,
          command: 'doctor',
          deps,
          globalOptions: getGlobalOptions(),
          source: 'apple-ads',
          work: () =>
            runDoctorChecks({
              apple,
              resolve: () => resolveCredentials(apple),
            }),
        });
        setExitCode(
          exitCode === SUCCESS_EXIT_CODE ? exitCode : CONFIGURATION_EXIT_CODE,
        );
      });
  };
