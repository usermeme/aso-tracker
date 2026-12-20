import { createPublicKey, verify } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import {
  generatePrivateKeyPem,
  parsePrivateKey,
} from '../credentials/privateKey.js';
import { createClientSecret } from './clientSecret.js';

const decode = (part: string): unknown =>
  JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

describe('createClientSecret', () => {
  it('signs an ES256 JWT that verifies with the public key', () => {
    const parsed = parsePrivateKey(generatePrivateKeyPem());
    if (parsed.status === 'error') {
      throw new Error(parsed.message);
    }
    const secret = createClientSecret({
      ids: { clientId: 'SEARCHADS.c', keyId: 'k1', teamId: 'SEARCHADS.t' },
      now: new Date('2026-12-20T10:00:00Z'),
      privateKey: parsed.value,
    });
    const [header = '', claims = '', signature = ''] = secret.split('.');
    expect(decode(header)).toEqual({ alg: 'ES256', kid: 'k1' });
    expect(decode(claims)).toEqual({
      aud: 'https://appleid.apple.com',
      exp: 1_797_760_800 + 3600,
      iat: 1_797_760_800,
      iss: 'SEARCHADS.t',
      sub: 'SEARCHADS.c',
    });
    expect(Buffer.from(signature, 'base64url')).toHaveLength(64);
    expect(
      verify(
        'sha256',
        Buffer.from(`${header}.${claims}`),
        { dsaEncoding: 'ieee-p1363', key: createPublicKey(parsed.value) },
        Buffer.from(signature, 'base64url'),
      ),
    ).toBe(true);
  });
});
