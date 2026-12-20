import type { CommandOutcome } from '../command/runCommand.js';
import type { CheckName } from '../credentials/checkCredentials.js';
import { CliError, type CliErrorItem } from '../errors/cliError.js';
import { createAppleAdsApi, requestAccessToken } from './appleAdsApi.js';
import { createClientSecret } from './clientSecret.js';
import {
  type AppleAdsDeps,
  loadPrivateKey,
  pickAdAccount,
  requireIds,
} from './connectAppleAds.js';
import type { ResolvedCredentials } from './resolveCredentials.js';

export interface CheckResult {
  check: CheckName;
  status: 'fail' | 'pass';
  detail: string;
}

interface Checked<Value> {
  detail: string;
  value: Value;
}

/** Records each check's result and the `item` error of the first that fails. */
const createRecorder = () => {
  const outcome: CommandOutcome<CheckResult> = { errors: [], results: [] };
  const run = async <Value>(
    check: CheckName,
    work: () => Checked<Value> | Promise<Checked<Value>>,
  ): Promise<Value | undefined> => {
    try {
      const { detail, value } = await work();
      outcome.results.push({ check, status: 'pass', detail });
      return value;
    } catch (error) {
      if (!(error instanceof CliError)) {
        throw error;
      }
      outcome.results.push({ check, status: 'fail', detail: error.message });
      const failure: CliErrorItem = {
        scope: 'item',
        code: error.code,
        message: error.message,
        check,
      };
      outcome.errors.push(failure);
      return undefined;
    }
  };
  return { outcome, run };
};

const describeSource = ({ source }: ResolvedCredentials): string =>
  source === 'environment'
    ? 'found in the ASO_TRACKER_APPLE_ADS_* variables'
    : 'found in the saved file';

interface RunDoctorChecksProps {
  apple: AppleAdsDeps;
  /** Where the credentials come from: the usual lookup, or for `setup` the file it just saved. */
  resolve: () => Promise<ResolvedCredentials>;
}

/**
 * The `doctor` checks, in order, stopping at the first failure because each needs the one before: the ids are
 * set, the key is usable, a client secret is signed, Apple issues a token and an ad account is accessible.
 */
export const runDoctorChecks = async ({
  apple,
  resolve,
}: RunDoctorChecksProps): Promise<CommandOutcome<CheckResult>> => {
  const { outcome, run } = createRecorder();
  const credentials = await run('credentials', async () => {
    const resolved = await resolve();
    return {
      detail: describeSource(resolved),
      value: { ids: requireIds(resolved), resolved },
    };
  });
  if (!credentials) {
    return outcome;
  }
  const privateKey = await run('private_key', () => ({
    detail: 'EC P-256 key',
    value: loadPrivateKey(credentials.resolved),
  }));
  if (!privateKey) {
    return outcome;
  }
  const clientSecret = await run('client_secret', () => ({
    detail: 'signed',
    value: createClientSecret({
      ids: credentials.ids,
      now: apple.now(),
      privateKey,
    }),
  }));
  if (!clientSecret) {
    return outcome;
  }
  const accessToken = await run('token', async () => ({
    detail: 'issued',
    value: await requestAccessToken({
      clientId: credentials.ids.clientId,
      clientSecret,
      fetch: apple.fetch,
      sleep: apple.sleep,
    }),
  }));
  if (!accessToken) {
    return outcome;
  }
  await run('ad_account', async () => {
    const api = createAppleAdsApi({
      accessToken,
      fetch: apple.fetch,
      sleep: apple.sleep,
    });
    const account = pickAdAccount(
      await api.listAdAccounts(),
      credentials.resolved.ids.adAccountId,
    );
    return {
      detail: `${account.name} (${account.adAccountId})`,
      value: account,
    };
  });
  return outcome;
};
