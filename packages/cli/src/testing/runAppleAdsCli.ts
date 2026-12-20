import type { Env } from '../credentials/configDir.js';
import type { AppleAdsDeps } from '../credentials/credentialsDeps.js';
import { generatePrivateKeyPem } from '../credentials/privateKey.js';
import type { ItunesClient } from '../itunes/createItunesClient.js';
import type { ItunesApp } from '../itunes/itunesApp.js';
import type { RegisterCommand } from '../program/createProgram.js';
import { runCli } from '../program/runCli.js';
import { fakeAppleAds } from './fakeAppleAds.js';

export const NOW = new Date('2026-12-20T10:00:00Z');

/** Apple Ads credentials in the environment, with a fresh key. */
export const credentialsEnv = (overrides: Env = {}): Env => ({
  ASO_TRACKER_APPLE_ADS_CLIENT_ID: 'SEARCHADS.client',
  ASO_TRACKER_APPLE_ADS_KEY_ID: 'key-1',
  ASO_TRACKER_APPLE_ADS_PRIVATE_KEY: generatePrivateKeyPem(),
  ASO_TRACKER_APPLE_ADS_TEAM_ID: 'SEARCHADS.team',
  ...overrides,
});

export const itunesApp = (overrides: Partial<ItunesApp> = {}): ItunesApp => ({
  appId: 570060128,
  developer: 'Duolingo',
  genreIds: [6017, 6005],
  name: 'Duolingo',
  primaryGenreId: 6017,
  rating: 4.7,
  ratingCount: 1000,
  url: 'https://apps.apple.com/us/app/id570060128',
  ...overrides,
});

interface RunAppleAdsCliProps {
  apps?: ItunesApp[];
  argv: string[];
  createCommands: (apple: AppleAdsDeps) => readonly RegisterCommand[];
  env?: Env;
  fake?: ReturnType<typeof fakeAppleAds>;
}

const fakeItunes = (apps: readonly ItunesApp[]): ItunesClient => ({
  lookup: ({ appIds }) =>
    Promise.resolve({
      status: 'success',
      value: apps.filter((app) => appIds.includes(app.appId)),
    }),
  search: () => Promise.reject(new Error('not used')),
});

/** Runs `aso-tracker <argv>` with Apple Ads commands against a fake Apple Ads and a fake iTunes. */
export const runAppleAdsCli = async ({
  apps = [itunesApp()],
  argv,
  createCommands,
  env = credentialsEnv(),
  fake = fakeAppleAds(),
}: RunAppleAdsCliProps) => {
  const output = { stderr: '', stdout: '' };
  const exitCode = await runCli({
    argv,
    commands: createCommands({
      configDir: '/nonexistent',
      env,
      fetch: fake.fetch,
      now: () => NOW,
      sleep: () => Promise.resolve(),
    }),
    deps: {
      io: {
        stderr: (text) => (output.stderr += text),
        stdout: (text) => (output.stdout += text),
      },
      itunes: fakeItunes(apps),
      now: () => NOW,
      readStdin: () => Promise.resolve(''),
    },
    version: '0.0.0',
  });
  const parsed: unknown =
    output.stdout.startsWith('{') && !output.stdout.includes('\n{')
      ? JSON.parse(output.stdout)
      : undefined;
  return { ...output, exitCode, json: parsed, requests: fake.requests };
};
