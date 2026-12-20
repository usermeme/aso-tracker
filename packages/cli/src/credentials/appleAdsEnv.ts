import type { Env } from './configDir.js';

const APPLE_ADS_ENV_PREFIX = 'ASO_TRACKER_APPLE_ADS_';

/** Whether any `ASO_TRACKER_APPLE_ADS_*` variable is set; if so, commands ignore the saved file entirely. */
export const hasAppleAdsEnv = (env: Env): boolean =>
  Object.entries(env).some(
    ([name, value]) =>
      name.startsWith(APPLE_ADS_ENV_PREFIX) &&
      value !== undefined &&
      value !== '',
  );
