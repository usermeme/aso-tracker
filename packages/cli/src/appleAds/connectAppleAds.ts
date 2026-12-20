import type { KeyObject } from 'node:crypto';

import { REQUIRED_IDS } from '../credentials/checkCredentials.js';
import type { AppleAdsDeps } from '../credentials/credentialsDeps.js';
import { parsePrivateKey } from '../credentials/privateKey.js';
import { CliError } from '../errors/cliError.js';
import {
  type AdAccount,
  type AppleAdsApi,
  createAppleAdsApi,
  requestAccessToken,
} from './appleAdsApi.js';
import { type ClientIds, createClientSecret } from './clientSecret.js';
import {
  resolveCredentials,
  type ResolvedCredentials,
} from './resolveCredentials.js';

export type { AppleAdsDeps } from '../credentials/credentialsDeps.js';

const SETUP_HINT = 'run "aso-tracker apple setup"';

/** The client, team and key ids. Throws `missing_credentials` naming the missing ones. */
export const requireIds = ({ ids, source }: ResolvedCredentials): ClientIds => {
  const { clientId, keyId, teamId } = ids;
  if (clientId === undefined || keyId === undefined || teamId === undefined) {
    const missing = REQUIRED_IDS.filter((id) => ids[id] === undefined);
    const where =
      source === 'environment'
        ? 'in the ASO_TRACKER_APPLE_ADS_* variables'
        : `in the saved credentials; ${SETUP_HINT}`;
    throw new CliError(
      'missing_credentials',
      `missing ${missing.join(', ')} ${where}`,
    );
  }
  return { clientId, keyId, teamId };
};

/** The private key as a key object. Throws `missing_credentials` or `invalid_private_key`. */
export const loadPrivateKey = ({
  privateKeyPem,
  source,
}: ResolvedCredentials): KeyObject => {
  if (privateKeyPem === null) {
    throw new CliError(
      'missing_credentials',
      source === 'environment'
        ? 'set ASO_TRACKER_APPLE_ADS_PRIVATE_KEY or ASO_TRACKER_APPLE_ADS_PRIVATE_KEY_PATH'
        : `no private key saved; ${SETUP_HINT}`,
    );
  }
  const parsed = parsePrivateKey(privateKeyPem);
  if (parsed.status === 'error') {
    throw new CliError('invalid_private_key', parsed.message);
  }
  return parsed.value;
};

const describeAccounts = (accounts: readonly AdAccount[]): string =>
  accounts
    .map((account) => `${account.adAccountId} (${account.name})`)
    .join(', ');

/**
 * The ad account to use: the chosen one when the API user can access it, or the only one. Throws
 * `account_not_found` when there is none, the chosen one isn't accessible, or several are and none is chosen.
 */
export const pickAdAccount = (
  accounts: readonly AdAccount[],
  chosenId: number | undefined,
): AdAccount => {
  if (chosenId !== undefined) {
    const chosen = accounts.find((account) => account.adAccountId === chosenId);
    if (chosen) {
      return chosen;
    }
    throw new CliError(
      'account_not_found',
      `ad account ${chosenId} is not accessible; the API user can access ${describeAccounts(accounts) || 'none'}`,
    );
  }
  const [only, ...others] = accounts;
  if (only === undefined) {
    throw new CliError(
      'account_not_found',
      'the API user has no ad account in Apple Ads',
    );
  }
  if (others.length > 0) {
    throw new CliError(
      'account_not_found',
      `the API user can access several ad accounts: ${describeAccounts(accounts)}; choose one with "aso-tracker apple setup --ad-account-id <id>" or ASO_TRACKER_APPLE_ADS_AD_ACCOUNT_ID`,
    );
  }
  return only;
};

interface Connection {
  api: AppleAdsApi;
  credentials: ResolvedCredentials;
}

/** Finds the credentials, signs a client secret and gets an access token. Throws the first failure. */
export const connectAppleAds = async (
  deps: AppleAdsDeps,
): Promise<Connection> => {
  const credentials = await resolveCredentials(deps);
  const ids = requireIds(credentials);
  const clientSecret = createClientSecret({
    ids,
    now: deps.now(),
    privateKey: loadPrivateKey(credentials),
  });
  const accessToken = await requestAccessToken({
    clientId: ids.clientId,
    clientSecret,
    fetch: deps.fetch,
    sleep: deps.sleep,
  });
  return {
    api: createAppleAdsApi({
      accessToken,
      fetch: deps.fetch,
      sleep: deps.sleep,
    }),
    credentials,
  };
};

/**
 * The ad account id for account-scoped requests: the chosen one as is, which saves a request, or else the only
 * account the API user can access.
 */
export const resolveAdAccountId = async ({
  api,
  credentials,
}: Connection): Promise<number> =>
  credentials.ids.adAccountId ??
  pickAdAccount(await api.listAdAccounts(), undefined).adAccountId;
