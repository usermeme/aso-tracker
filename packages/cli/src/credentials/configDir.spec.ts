import { describe, expect, it } from 'vitest';

import { hasAppleAdsEnv } from './appleAdsEnv.js';
import { resolveConfigDir } from './configDir.js';

describe('resolveConfigDir', () => {
  it('uses an absolute XDG_CONFIG_HOME on any platform', () => {
    expect(
      resolveConfigDir({
        env: { XDG_CONFIG_HOME: '/custom/config' },
        homeDir: '/home/me',
        platform: 'darwin',
      }),
    ).toBe('/custom/config/aso-tracker');
  });

  it('ignores a relative XDG_CONFIG_HOME', () => {
    expect(
      resolveConfigDir({
        env: { XDG_CONFIG_HOME: 'config' },
        homeDir: '/home/me',
        platform: 'linux',
      }),
    ).toBe('/home/me/.config/aso-tracker');
  });

  it('uses ~/.config on macOS and Linux', () => {
    expect(
      resolveConfigDir({ env: {}, homeDir: '/Users/me', platform: 'darwin' }),
    ).toBe('/Users/me/.config/aso-tracker');
  });

  it('uses APPDATA on Windows', () => {
    expect(
      resolveConfigDir({
        env: { APPDATA: 'C:\\Users\\me\\AppData\\Roaming' },
        homeDir: 'C:\\Users\\me',
        platform: 'win32',
      }),
    ).toBe('C:\\Users\\me\\AppData\\Roaming\\aso-tracker');
  });
});

describe('hasAppleAdsEnv', () => {
  it('is true when any Apple Ads variable has a value', () => {
    expect(
      hasAppleAdsEnv({ ASO_TRACKER_APPLE_ADS_AD_ACCOUNT_ID: '42', HOME: '/' }),
    ).toBe(true);
  });

  it('ignores empty Apple Ads variables and other variables', () => {
    expect(
      hasAppleAdsEnv({ ASO_TRACKER_APPLE_ADS_CLIENT_ID: '', HOME: '/' }),
    ).toBe(false);
  });
});
