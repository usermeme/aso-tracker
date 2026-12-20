import { generateKeyPairSync } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import {
  generatePrivateKeyPem,
  parsePrivateKey,
  toPublicKeyPem,
} from './privateKey.js';

describe('private keys', () => {
  it('generates a SEC1 PEM key that parses back as EC P-256', () => {
    const pem = generatePrivateKeyPem();
    expect(pem).toMatch(/^-----BEGIN EC PRIVATE KEY-----\n/);
    expect(parsePrivateKey(pem).status).toBe('success');
  });

  it('accepts a PKCS#8 P-256 key', () => {
    const pem = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
      .privateKey.export({ format: 'pem', type: 'pkcs8' })
      .toString();
    expect(parsePrivateKey(pem).status).toBe('success');
  });

  it('rejects a key on another curve', () => {
    const pem = generateKeyPairSync('ec', { namedCurve: 'secp384r1' })
      .privateKey.export({ format: 'pem', type: 'pkcs8' })
      .toString();
    expect(parsePrivateKey(pem)).toEqual({
      status: 'error',
      message: 'expected an EC P-256 (prime256v1) private key',
    });
  });

  it('rejects text that is not a key', () => {
    expect(parsePrivateKey('not a key')).toEqual({
      status: 'error',
      message: 'not a PEM private key',
    });
  });

  it('derives the public key as SPKI PEM', () => {
    const parsed = parsePrivateKey(generatePrivateKeyPem());
    if (parsed.status === 'error') {
      throw new Error(parsed.message);
    }
    expect(toPublicKeyPem(parsed.value)).toMatch(
      /^-----BEGIN PUBLIC KEY-----\n[\s\S]+\n-----END PUBLIC KEY-----\n$/,
    );
  });
});
