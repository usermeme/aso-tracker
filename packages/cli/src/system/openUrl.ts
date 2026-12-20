import { spawn } from 'node:child_process';

const openerFor = (
  platform: NodeJS.Platform,
  url: string,
): [command: string, args: string[]] => {
  if (platform === 'darwin') {
    return ['open', [url]];
  }
  if (platform === 'win32') {
    return ['rundll32', ['url.dll,FileProtocolHandler', url]];
  }
  return ['xdg-open', [url]];
};

/** Opens a URL in the default browser without waiting for it. Resolves to false when no opener could start. */
export const createOpenUrl =
  (platform: NodeJS.Platform) =>
  (url: string): Promise<boolean> =>
    new Promise((resolve) => {
      const [command, args] = openerFor(platform, url);
      const child = spawn(command, args, { detached: true, stdio: 'ignore' });
      child.once('error', () => {
        resolve(false);
      });
      child.once('spawn', () => {
        child.unref();
        resolve(true);
      });
    });
