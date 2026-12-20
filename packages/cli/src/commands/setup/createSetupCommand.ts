import { Option } from 'commander';

import { runCommand } from '../../command/runCommand.js';
import type { SetupDeps } from '../../credentials/credentialsDeps.js';
import type { RegisterCommand } from '../../program/createProgram.js';
import { nonEmptyText, parseAdAccountId } from '../../program/parseOptions.js';
import {
  APPLE_ADS_URL,
  runSetup,
  type SetupOptions,
  type SetupResult,
} from './runSetup.js';

const NEXT_STEP_COMMAND =
  'aso-tracker apple setup --client-id <id> --team-id <id> --key-id <id>';

const formatSummary = (result: SetupResult): string => {
  if (result.status === 'needs_ids') {
    return `Saved the key to ${result.configDir}. After saving the public key in Apple Ads (${APPLE_ADS_URL}, Account Settings > API), run:\n  ${NEXT_STEP_COMMAND}\n`;
  }
  return result.verified === true
    ? `Saved to ${result.configDir}. The checks passed.\n`
    : `Saved to ${result.configDir}. Some checks failed; run aso-tracker apple doctor after fixing them.\n`;
};

/** Table mode for `setup`: the public key while the ids are still needed, then the next step. In a terminal the prompts have shown the key already. */
export const formatSetupText = (results: readonly SetupResult[]): string =>
  results
    .map((result) => {
      const key =
        result.status === 'needs_ids'
          ? `Public key for Apple Ads (Account Settings > API):\n\n${result.publicKey}\n`
          : '';
      return `${key}${formatSummary(result)}`;
    })
    .join('');

/** `apple setup`: saves Apple Ads credentials so the other `apple` commands need no environment variables. */
export const createSetupCommand =
  (setup: SetupDeps): RegisterCommand =>
  ({ deps, getGlobalOptions, program, setExitCode }) => {
    program
      .command('setup')
      .description(
        'save Apple Ads credentials: create a key pair, then take the ids Apple Ads shows',
      )
      .addOption(
        new Option('--client-id <id>', 'client id from Apple Ads').argParser(
          nonEmptyText,
        ),
      )
      .addOption(
        new Option('--team-id <id>', 'team id from Apple Ads').argParser(
          nonEmptyText,
        ),
      )
      .addOption(
        new Option('--key-id <id>', 'key id from Apple Ads').argParser(
          nonEmptyText,
        ),
      )
      .addOption(
        new Option(
          '--ad-account-id <id|auto>',
          'ad account to use, or auto to pick the only one',
        ).argParser(parseAdAccountId),
      )
      .option(
        '--private-key-path <path>',
        'import this EC P-256 private key instead of creating one',
      )
      .option('--new-key', 'replace the saved key pair')
      .option('--no-browser', 'do not open Apple Ads in the browser')
      .action(async (options: SetupOptions) => {
        setExitCode(
          await runCommand({
            command: 'setup',
            deps,
            formatText: formatSetupText,
            globalOptions: getGlobalOptions(),
            source: 'local',
            work: () => runSetup({ io: deps.io, options, setup }),
          }),
        );
      });
  };
