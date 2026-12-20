import { readFile } from 'node:fs/promises';

import { hasAppleAdsEnv } from '../credentials/appleAdsEnv.js';
import type { Env } from '../credentials/configDir.js';
import type { CredentialsDeps } from '../credentials/credentialsDeps.js';
import {
  readSavedCredentials,
  type SavedCredentials,
  type SavedIds,
} from '../credentials/savedCredentials.js';
import { CliError } from '../errors/cliError.js';

export type CredentialsSource = 'environment' | 'saved';

/** Credentials as found, before any check: ids may be missing and the key may be unusable. */
export interface ResolvedCredentials extends SavedCredentials {
  source: CredentialsSource;
}

const POSITIVE_WHOLE_NUMBER = /^[1-9]\d*$/;

const readEnv = (env: Env, name: string): string | undefined => {
  const value = env[`ASO_TRACKER_APPLE_ADS_${name}`]?.trim();
  return value === '' ? undefined : value;
};

const parseAdAccountEnv = (value: string | undefined): number | undefined => {
  if (value === undefined) {
    return undefined;
  }
  const parsed = Number(value);
  if (!POSITIVE_WHOLE_NUMBER.test(value) || !Number.isSafeInteger(parsed)) {
    throw new CliError(
      'config_error',
      `ASO_TRACKER_APPLE_ADS_AD_ACCOUNT_ID must be an ad account id, got "${value}"`,
    );
  }
  return parsed;
};

const readKeyFromPath = async (path: string): Promise<string> => {
  try {
    return await readFile(path, 'utf8');
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new CliError(
      'invalid_private_key',
      `can't read ASO_TRACKER_APPLE_ADS_PRIVATE_KEY_PATH: ${reason}`,
    );
  }
};

const readPrivateKeyEnv = async (env: Env): Promise<string | null> => {
  const pem = readEnv(env, 'PRIVATE_KEY');
  if (pem !== undefined) {
    return pem.replaceAll('\\n', '\n');
  }
  const path = readEnv(env, 'PRIVATE_KEY_PATH');
  return path === undefined ? null : readKeyFromPath(path);
};

const fromEnvironment = async (env: Env): Promise<ResolvedCredentials> => {
  const adAccountId = parseAdAccountEnv(readEnv(env, 'AD_ACCOUNT_ID'));
  const entries: [keyof SavedIds, string | undefined][] = [
    ['clientId', readEnv(env, 'CLIENT_ID')],
    ['keyId', readEnv(env, 'KEY_ID')],
    ['teamId', readEnv(env, 'TEAM_ID')],
  ];
  const ids: SavedIds = Object.fromEntries(
    entries.filter(([, value]) => value !== undefined),
  );
  return {
    ids: adAccountId === undefined ? ids : { ...ids, adAccountId },
    privateKeyPem: await readPrivateKeyEnv(env),
    source: 'environment',
  };
};

/**
 * Finds the Apple Ads credentials: the `ASO_TRACKER_APPLE_ADS_*` variables when any is set, otherwise the file
 * `apple setup` saved. Throws `config_error` when the saved file or an account id can't be read, and
 * `invalid_private_key` when the key path can't be read.
 */
export const resolveCredentials = async ({
  configDir,
  env,
}: CredentialsDeps): Promise<ResolvedCredentials> => {
  if (hasAppleAdsEnv(env)) {
    return fromEnvironment(env);
  }
  const saved = await readSavedCredentials({ configDir });
  if (saved.status === 'error') {
    throw new CliError('config_error', saved.message);
  }
  return { ...saved.value, source: 'saved' };
};
