/** The `doctor` checks, in the order they run. */
export type CheckName =
  'ad_account' | 'client_secret' | 'credentials' | 'private_key' | 'token';

export const REQUIRED_IDS = ['clientId', 'teamId', 'keyId'] as const;
