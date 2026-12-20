import type { SavedIds } from '../../credentials/savedCredentials.js';

export type AdAccountChoice = number | 'auto';

export interface IdFlags {
  adAccountId?: AdAccountChoice;
  clientId?: string;
  keyId?: string;
  teamId?: string;
}

interface MergeIdsProps {
  flags: IdFlags;
  keyReplaced: boolean;
  saved: SavedIds;
}

const chooseAdAccountId = (
  flag: AdAccountChoice | undefined,
  saved: number | undefined,
): number | undefined => (flag === 'auto' ? undefined : (flag ?? saved));

/**
 * Combines the saved ids with the flags of a rerun: a flag replaces its saved id and a missing flag
 * keeps it. A new or imported key drops the saved key id, which belongs to the old public key, unless
 * `--key-id` comes with it. `--ad-account-id auto` removes the saved account.
 */
export const mergeIds = ({
  flags,
  keyReplaced,
  saved,
}: MergeIdsProps): SavedIds => {
  const keyId = flags.keyId ?? (keyReplaced ? undefined : saved.keyId);
  return {
    adAccountId: chooseAdAccountId(flags.adAccountId, saved.adAccountId),
    clientId: flags.clientId ?? saved.clientId,
    keyId,
    teamId: flags.teamId ?? saved.teamId,
  };
};
