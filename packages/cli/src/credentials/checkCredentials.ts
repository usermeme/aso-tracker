import type { ErrorCode } from '../errors/cliError.js';
import { parsePrivateKey } from './privateKey.js';
import type { SavedCredentials } from './savedCredentials.js';

/** The `doctor` checks, in the order they run. */
export type CheckName =
  'ad_account' | 'client_secret' | 'credentials' | 'private_key' | 'token';

export interface CheckFailure {
  check: CheckName;
  code: ErrorCode;
  message: string;
}

export const REQUIRED_IDS = ['clientId', 'teamId', 'keyId'] as const;

/**
 * Runs the checks that need no network: every required id is saved and the private key is a usable
 * EC P-256 key. Returns the first failure, because each check depends on the one before it.
 */
export const checkCredentialsLocally = ({
  ids,
  privateKeyPem,
}: SavedCredentials): CheckFailure[] => {
  const missing = REQUIRED_IDS.filter((id) => ids[id] === undefined);
  if (missing.length > 0) {
    return [
      {
        check: 'credentials',
        code: 'missing_credentials',
        message: `missing ${missing.join(', ')}`,
      },
    ];
  }
  if (privateKeyPem === null) {
    return [
      {
        check: 'private_key',
        code: 'missing_credentials',
        message: 'no private key saved',
      },
    ];
  }
  const parsed = parsePrivateKey(privateKeyPem);
  return parsed.status === 'error'
    ? [
        {
          check: 'private_key',
          code: 'invalid_private_key',
          message: parsed.message,
        },
      ]
    : [];
};
