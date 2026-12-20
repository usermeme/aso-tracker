import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  type KeyObject,
} from 'node:crypto';

import type { LocalResult } from './localResult.js';

const APPLE_ADS_CURVE = 'prime256v1';

/** Creates an EC P-256 private key as SEC1 PEM, the format Apple's OAuth guide uses. */
export const generatePrivateKeyPem = (): string =>
  generateKeyPairSync('ec', { namedCurve: APPLE_ADS_CURVE })
    .privateKey.export({ format: 'pem', type: 'sec1' })
    .toString();

const isAppleAdsKey = (key: KeyObject): boolean =>
  key.asymmetricKeyType === 'ec' &&
  key.asymmetricKeyDetails?.namedCurve === APPLE_ADS_CURVE;

/** Reads a PEM private key (SEC1 or PKCS#8) and accepts only the EC P-256 keys Apple Ads signs with. */
export const parsePrivateKey = (pem: string): LocalResult<KeyObject> => {
  let key: KeyObject;
  try {
    key = createPrivateKey(pem);
  } catch {
    return { status: 'error', message: 'not a PEM private key' };
  }
  return isAppleAdsKey(key)
    ? { status: 'success', value: key }
    : {
        status: 'error',
        message: 'expected an EC P-256 (prime256v1) private key',
      };
};

/** The public half of a private key as SPKI PEM, the text pasted into Apple Ads. */
export const toPublicKeyPem = (privateKey: KeyObject): string =>
  createPublicKey(privateKey)
    .export({ format: 'pem', type: 'spki' })
    .toString();
