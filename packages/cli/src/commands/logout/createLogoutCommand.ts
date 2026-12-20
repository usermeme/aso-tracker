import { runCommand } from '../../command/runCommand.js';
import { hasAppleAdsEnv } from '../../credentials/appleAdsEnv.js';
import type { CredentialsDeps } from '../../credentials/credentialsDeps.js';
import { removeSavedCredentials } from '../../credentials/savedCredentials.js';
import { CliError } from '../../errors/cliError.js';
import type { TableColumn } from '../../output/formatTable.js';
import type { RegisterCommand } from '../../program/createProgram.js';

interface LogoutResult {
  removed: string[];
}

const logoutColumns: readonly TableColumn<LogoutResult>[] = [
  {
    header: 'Removed',
    value: ({ removed }) => (removed.length === 0 ? null : removed.join(', ')),
  },
];

const KEY_STILL_REGISTERED_NOTE =
  'note: the public key is still registered in Apple Ads; remove it under Account Settings > API\n';

const ENV_STILL_SET_NOTE =
  'note: ASO_TRACKER_APPLE_ADS_* variables are set, and the other commands keep using them\n';

/** `apple logout`: deletes the credentials `apple setup` saved. It can't revoke the key at Apple. */
export const createLogoutCommand =
  (credentials: CredentialsDeps): RegisterCommand =>
  ({ deps, getGlobalOptions, program, setExitCode }) => {
    program
      .command('logout')
      .description('delete the Apple Ads credentials saved by setup')
      .action(async () => {
        setExitCode(
          await runCommand({
            columns: logoutColumns,
            command: 'logout',
            deps,
            globalOptions: getGlobalOptions(),
            source: 'local',
            work: async () => {
              const removal = await removeSavedCredentials({
                configDir: credentials.configDir,
              });
              if (removal.status === 'error') {
                throw new CliError('config_error', removal.message);
              }
              if (removal.value.length > 0) {
                deps.io.stderr(KEY_STILL_REGISTERED_NOTE);
              }
              if (hasAppleAdsEnv(credentials.env)) {
                deps.io.stderr(ENV_STILL_SET_NOTE);
              }
              return { errors: [], results: [{ removed: removal.value }] };
            },
          }),
        );
      });
  };
