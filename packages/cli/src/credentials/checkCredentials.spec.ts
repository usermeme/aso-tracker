import { describe, expect, it } from 'vitest';

import { checkCredentialsLocally } from './checkCredentials.js';
import { generatePrivateKeyPem } from './privateKey.js';

const ids = { clientId: 'SEARCHADS.c', keyId: 'k', teamId: 'SEARCHADS.t' };

describe('checkCredentialsLocally', () => {
  it('passes with every id and a P-256 key', () => {
    expect(
      checkCredentialsLocally({ ids, privateKeyPem: generatePrivateKeyPem() }),
    ).toEqual([]);
  });

  it('fails the credentials check, naming the missing ids', () => {
    expect(
      checkCredentialsLocally({
        ids: { clientId: 'SEARCHADS.c' },
        privateKeyPem: null,
      }),
    ).toEqual([
      {
        check: 'credentials',
        code: 'missing_credentials',
        message: 'missing teamId, keyId',
      },
    ]);
  });

  it('fails the private key check without a key', () => {
    expect(checkCredentialsLocally({ ids, privateKeyPem: null })).toEqual([
      {
        check: 'private_key',
        code: 'missing_credentials',
        message: 'no private key saved',
      },
    ]);
  });

  it('fails the private key check for a key that does not parse', () => {
    expect(checkCredentialsLocally({ ids, privateKeyPem: 'nope' })).toEqual([
      {
        check: 'private_key',
        code: 'invalid_private_key',
        message: 'not a PEM private key',
      },
    ]);
  });
});
