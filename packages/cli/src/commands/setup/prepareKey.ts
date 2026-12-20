import type { KeyObject } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import {
  generatePrivateKeyPem,
  parsePrivateKey,
} from '../../credentials/privateKey.js';
import { CliError } from '../../errors/cliError.js';

interface PrepareKeyProps {
  newKey: boolean;
  privateKeyPath: string | undefined;
  savedPem: string | null;
}

export interface PreparedKey {
  key: KeyObject;
  pem: string;
  /** Whether this run created or imported the key, so the old key id no longer applies. */
  replaced: boolean;
}

const parseOrThrow = (pem: string, description: string): KeyObject => {
  const parsed = parsePrivateKey(pem);
  if (parsed.status === 'error') {
    throw new CliError(
      'invalid_private_key',
      `${description}: ${parsed.message}`,
    );
  }
  return parsed.value;
};

const importKey = async (path: string): Promise<PreparedKey> => {
  let pem: string;
  try {
    pem = await readFile(path, 'utf8');
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new CliError('invalid_private_key', `can't read ${path}: ${reason}`);
  }
  return { key: parseOrThrow(pem, path), pem, replaced: true };
};

/**
 * Picks the key pair for this run: the imported key, a new one (`--new-key`, or nothing saved yet),
 * or the saved one. An unusable key is an `invalid_private_key` command error.
 */
export const prepareKey = async ({
  newKey,
  privateKeyPath,
  savedPem,
}: PrepareKeyProps): Promise<PreparedKey> => {
  if (privateKeyPath !== undefined) {
    return importKey(privateKeyPath);
  }
  if (newKey || savedPem === null) {
    const pem = generatePrivateKeyPem();
    return { key: parseOrThrow(pem, 'the new key'), pem, replaced: true };
  }
  return {
    key: parseOrThrow(
      savedPem,
      'the saved private key (run setup --new-key to replace it)',
    ),
    pem: savedPem,
    replaced: false,
  };
};
