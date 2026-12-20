import { describe, expect, it } from 'vitest';

import { fakeAppleAds } from '../../testing/fakeAppleAds.js';
import {
  credentialsEnv,
  runAppleAdsCli,
} from '../../testing/runAppleAdsCli.js';
import { createDoctorCommand } from './createDoctorCommand.js';

const doctor = (options: Partial<Parameters<typeof runAppleAdsCli>[0]> = {}) =>
  runAppleAdsCli({
    argv: ['apple', 'doctor', '--json'],
    createCommands: (apple) => [createDoctorCommand(apple)],
    ...options,
  });

describe('apple doctor', () => {
  it('passes every check with working credentials', async () => {
    const { exitCode, json } = await doctor();
    expect(exitCode).toBe(0);
    expect(json).toMatchObject({
      command: 'doctor',
      results: [
        {
          check: 'credentials',
          status: 'pass',
          detail: 'found in the ASO_TRACKER_APPLE_ADS_* variables',
        },
        { check: 'private_key', status: 'pass' },
        { check: 'client_secret', status: 'pass' },
        { check: 'token', status: 'pass' },
        { check: 'ad_account', status: 'pass', detail: 'Main (111)' },
      ],
      errors: [],
    });
  });

  it('stops at the first failed check and exits 2', async () => {
    const { exitCode, json } = await doctor({
      fake: fakeAppleAds({ tokenStatus: 401 }),
    });
    expect(exitCode).toBe(2);
    expect(json).toMatchObject({
      results: [
        { check: 'credentials', status: 'pass' },
        { check: 'private_key', status: 'pass' },
        { check: 'client_secret', status: 'pass' },
        { check: 'token', status: 'fail' },
      ],
      errors: [{ scope: 'item', code: 'auth_failed', check: 'token' }],
    });
  });

  it('names the missing ids', async () => {
    const { exitCode, json } = await doctor({
      env: credentialsEnv({ ASO_TRACKER_APPLE_ADS_KEY_ID: '' }),
    });
    expect(exitCode).toBe(2);
    expect(json).toMatchObject({
      results: [{ check: 'credentials', status: 'fail' }],
      errors: [
        {
          code: 'missing_credentials',
          message: expect.stringContaining('keyId') as unknown,
        },
      ],
    });
  });

  it('fails the ad account check when several are accessible and none is chosen', async () => {
    const { json } = await doctor({
      fake: fakeAppleAds({
        accounts: [
          { id: 1, name: 'One' },
          { id: 2, name: 'Two' },
        ],
      }),
    });
    expect(json).toMatchObject({
      errors: [{ code: 'account_not_found', check: 'ad_account' }],
    });
  });

  it('passes the ad account check for a chosen accessible account', async () => {
    const { json } = await doctor({
      env: credentialsEnv({ ASO_TRACKER_APPLE_ADS_AD_ACCOUNT_ID: '2' }),
      fake: fakeAppleAds({
        accounts: [
          { id: 1, name: 'One' },
          { id: 2, name: 'Two' },
        ],
      }),
    });
    expect(json).toMatchObject({
      results: [{}, {}, {}, {}, { check: 'ad_account', detail: 'Two (2)' }],
    });
  });
});
