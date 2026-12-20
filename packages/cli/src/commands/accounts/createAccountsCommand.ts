import type { AdAccount } from '../../appleAds/appleAdsApi.js';
import {
  type AppleAdsDeps,
  connectAppleAds,
} from '../../appleAds/connectAppleAds.js';
import { runCommand } from '../../command/runCommand.js';
import type { TableColumn } from '../../output/formatTable.js';
import type { RegisterCommand } from '../../program/createProgram.js';

const accountColumns: readonly TableColumn<AdAccount>[] = [
  { header: 'Ad account', value: (account) => account.adAccountId },
  { header: 'Name', value: (account) => account.name },
  { header: 'Org', value: (account) => account.orgId },
  { header: 'Roles', value: (account) => account.roles.join(', ') },
];

/** `apple accounts`: the Apple Ads ad accounts the API user can access. */
export const createAccountsCommand =
  (apple: AppleAdsDeps): RegisterCommand =>
  ({ deps, getGlobalOptions, program, setExitCode }) => {
    program
      .command('accounts')
      .description('list the Apple Ads ad accounts the API user can access')
      .action(async () => {
        setExitCode(
          await runCommand({
            columns: accountColumns,
            command: 'accounts',
            deps,
            globalOptions: getGlobalOptions(),
            source: 'apple-ads',
            work: async () => {
              const { api } = await connectAppleAds(apple);
              return { errors: [], results: await api.listAdAccounts() };
            },
          }),
        );
      });
  };
