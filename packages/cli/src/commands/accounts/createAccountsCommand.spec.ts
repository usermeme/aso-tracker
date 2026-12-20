import { describe, expect, it } from 'vitest';

import { fakeAppleAds } from '../../testing/fakeAppleAds.js';
import { runAppleAdsCli } from '../../testing/runAppleAdsCli.js';
import { createAccountsCommand } from './createAccountsCommand.js';

describe('apple accounts', () => {
  it('lists the accessible ad accounts with the bearer token', async () => {
    const { exitCode, json, requests } = await runAppleAdsCli({
      argv: ['apple', 'accounts', '--json'],
      createCommands: (apple) => [createAccountsCommand(apple)],
      fake: fakeAppleAds({ accounts: [{ id: 42, name: 'Example', orgId: 7 }] }),
    });
    expect(exitCode).toBe(0);
    expect(json).toMatchObject({
      source: 'apple-ads',
      results: [
        {
          adAccountId: 42,
          name: 'Example',
          orgId: 7,
          roles: ['API Account Read Only'],
        },
      ],
    });
    expect(requests[0]?.headers.authorization).toBe('Bearer token-1');
  });

  it('exits 2 with missing_credentials when nothing is set up', async () => {
    const { exitCode, json } = await runAppleAdsCli({
      argv: ['apple', 'accounts', '--json'],
      createCommands: (apple) => [createAccountsCommand(apple)],
      env: { ASO_TRACKER_APPLE_ADS_CLIENT_ID: 'x' },
    });
    expect(exitCode).toBe(2);
    expect(json).toMatchObject({
      errors: [{ scope: 'command', code: 'missing_credentials' }],
    });
  });
});
