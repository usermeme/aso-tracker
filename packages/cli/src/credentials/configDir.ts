import { isAbsolute, join, win32 } from 'node:path';

const APP_DIR_NAME = 'aso-tracker';

export type Env = Readonly<Record<string, string | undefined>>;

interface ResolveConfigDirProps {
  env: Env;
  homeDir: string;
  platform: NodeJS.Platform;
}

/**
 * The directory `apple setup` writes to: `$XDG_CONFIG_HOME/aso-tracker` when it is an absolute path,
 * otherwise `%APPDATA%\aso-tracker` on Windows and `~/.config/aso-tracker` everywhere else.
 */
export const resolveConfigDir = ({
  env,
  homeDir,
  platform,
}: ResolveConfigDirProps): string => {
  const xdgConfigHome = env.XDG_CONFIG_HOME;
  if (xdgConfigHome !== undefined && isAbsolute(xdgConfigHome)) {
    return join(xdgConfigHome, APP_DIR_NAME);
  }
  if (platform === 'win32') {
    const appData = env.APPDATA ?? win32.join(homeDir, 'AppData', 'Roaming');
    return win32.join(appData, APP_DIR_NAME);
  }
  return join(homeDir, '.config', APP_DIR_NAME);
};
