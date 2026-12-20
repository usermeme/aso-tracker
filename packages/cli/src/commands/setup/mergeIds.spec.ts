import { describe, expect, it } from 'vitest';

import { mergeIds } from './mergeIds.js';

const saved = {
  adAccountId: 42,
  clientId: 'SEARCHADS.client',
  keyId: 'old-key',
  teamId: 'SEARCHADS.team',
};

describe('mergeIds', () => {
  it('keeps saved ids whose flags are missing', () => {
    expect(
      mergeIds({ flags: { adAccountId: 7 }, keyReplaced: false, saved }),
    ).toEqual({ ...saved, adAccountId: 7 });
  });

  it('lets flags replace saved ids', () => {
    expect(
      mergeIds({
        flags: { clientId: 'SEARCHADS.new', teamId: 'SEARCHADS.other' },
        keyReplaced: false,
        saved,
      }),
    ).toEqual({
      ...saved,
      clientId: 'SEARCHADS.new',
      teamId: 'SEARCHADS.other',
    });
  });

  it('drops the saved key id when the key is replaced', () => {
    expect(mergeIds({ flags: {}, keyReplaced: true, saved }).keyId).toBe(
      undefined,
    );
  });

  it('takes --key-id given with a replaced key', () => {
    expect(
      mergeIds({ flags: { keyId: 'new-key' }, keyReplaced: true, saved }).keyId,
    ).toBe('new-key');
  });

  it('removes the saved account with auto', () => {
    expect(
      mergeIds({ flags: { adAccountId: 'auto' }, keyReplaced: false, saved })
        .adAccountId,
    ).toBe(undefined);
  });
});
