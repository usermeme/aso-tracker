import { type KeyObject, sign } from 'node:crypto';

export const APPLE_ID_AUDIENCE = 'https://appleid.apple.com';

/** How long a client secret stays valid. Apple allows up to 180 days; each run makes a fresh one. */
export const CLIENT_SECRET_LIFETIME_SECONDS = 3600;

const MILLISECONDS_PER_SECOND = 1000;

export interface ClientIds {
  clientId: string;
  keyId: string;
  teamId: string;
}

interface CreateClientSecretProps {
  ids: ClientIds;
  now: Date;
  privateKey: KeyObject;
}

const base64UrlJson = (value: object): string =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

/**
 * Signs the client secret Apple's OAuth token endpoint expects: an ES256 JWT with the key id as `kid`, the team
 * id as issuer and the client id as subject. The signature is raw R‖S, as JWS requires, not DER.
 */
export const createClientSecret = ({
  ids,
  now,
  privateKey,
}: CreateClientSecretProps): string => {
  const issuedAt = Math.floor(now.getTime() / MILLISECONDS_PER_SECOND);
  const signingInput = `${base64UrlJson({ alg: 'ES256', kid: ids.keyId })}.${base64UrlJson(
    {
      aud: APPLE_ID_AUDIENCE,
      exp: issuedAt + CLIENT_SECRET_LIFETIME_SECONDS,
      iat: issuedAt,
      iss: ids.teamId,
      sub: ids.clientId,
    },
  )}`;
  const signature = sign('sha256', Buffer.from(signingInput), {
    dsaEncoding: 'ieee-p1363',
    key: privateKey,
  });
  return `${signingInput}.${signature.toString('base64url')}`;
};
