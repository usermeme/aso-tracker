import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { writeSavedCredentials } from '../credentials/savedCredentials.js';
import { resolveCredentials } from './resolveCredentials.js';

let configDir: string;

beforeEach(async () => {
  configDir = await mkdtemp(join(tmpdir(), 'aso-tracker-'));
});

afterEach(async () => {
  await rm(configDir, { force: true, recursive: true });
});

describe('resolveCredentials', () => {
  it('reads the saved file when no variable is set', async () => {
    await writeSavedCredentials({
      configDir,
      credentials: { ids: { clientId: 'saved' }, privateKeyPem: 'PEM' },
    });
    expect(await resolveCredentials({ configDir, env: {} })).toEqual({
      ids: { clientId: 'saved' },
      privateKeyPem: 'PEM',
      source: 'saved',
    });
  });

  it('ignores the saved file entirely when any variable is set', async () => {
    await writeSavedCredentials({
      configDir,
      credentials: { ids: { teamId: 'saved' }, privateKeyPem: 'PEM' },
    });
    expect(
      await resolveCredentials({
        configDir,
        env: { ASO_TRACKER_APPLE_ADS_CLIENT_ID: 'env' },
      }),
    ).toEqual({
      ids: { clientId: 'env' },
      privateKeyPem: null,
      source: 'environment',
    });
  });

  it('reads every variable, with escaped newlines in the key and the key path as a fallback', async () => {
    const keyPath = join(configDir, 'key.pem');
    await writeFile(keyPath, 'FROM FILE');
    const env = {
      ASO_TRACKER_APPLE_ADS_AD_ACCOUNT_ID: '42',
      ASO_TRACKER_APPLE_ADS_CLIENT_ID: 'c',
      ASO_TRACKER_APPLE_ADS_KEY_ID: 'k',
      ASO_TRACKER_APPLE_ADS_PRIVATE_KEY_PATH: keyPath,
      ASO_TRACKER_APPLE_ADS_TEAM_ID: 't',
    };
    expect(await resolveCredentials({ configDir, env })).toEqual({
      ids: { adAccountId: 42, clientId: 'c', keyId: 'k', teamId: 't' },
      privateKeyPem: 'FROM FILE',
      source: 'environment',
    });
    expect(
      (
        await resolveCredentials({
          configDir,
          env: { ...env, ASO_TRACKER_APPLE_ADS_PRIVATE_KEY: 'a\\nb' },
        })
      ).privateKeyPem,
    ).toBe('a\nb');
  });

  it.each([
    [{ ASO_TRACKER_APPLE_ADS_AD_ACCOUNT_ID: 'abc' }, 'config_error'],
    [
      { ASO_TRACKER_APPLE_ADS_PRIVATE_KEY_PATH: '/missing.pem' },
      'invalid_private_key',
    ],
  ])('rejects %o', async (env, code) => {
    await expect(resolveCredentials({ configDir, env })).rejects.toMatchObject({
      code,
    });
  });
});
