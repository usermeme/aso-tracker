import { generateKeyPairSync } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Env } from '../../credentials/configDir.js';
import type { SetupDeps } from '../../credentials/credentialsDeps.js';
import {
  CREDENTIALS_FILE,
  readSavedCredentials,
} from '../../credentials/savedCredentials.js';
import { runCli } from '../../program/runCli.js';
import { fakeAppleAds } from '../../testing/fakeAppleAds.js';
import { createSetupCommand } from './createSetupCommand.js';

const ID_FLAGS = [
  '--client-id',
  'SEARCHADS.client',
  '--team-id',
  'SEARCHADS.team',
  '--key-id',
  'key-1',
];

interface RunOptions {
  answers?: string[];
  env?: Env;
  interactive?: boolean;
  tokenStatus?: number;
}

const appleAdsDeps = (tokenStatus = 200) => ({
  fetch: fakeAppleAds({ tokenStatus }).fetch,
  now: () => new Date('2026-12-20T10:00:00Z'),
  sleep: () => Promise.resolve(),
});

let configDir: string;

beforeEach(async () => {
  configDir = await mkdtemp(join(tmpdir(), 'aso-tracker-'));
});

afterEach(async () => {
  await rm(configDir, { force: true, recursive: true });
});

const run = async (argv: string[], options: RunOptions = {}) => {
  const output = { stderr: '', stdout: '' };
  const answers = [...(options.answers ?? [])];
  const prompt = vi.fn<SetupDeps['prompt']>(() =>
    Promise.resolve(answers.shift() ?? ''),
  );
  const openUrl = vi.fn<SetupDeps['openUrl']>(() => Promise.resolve(true));
  const exitCode = await runCli({
    argv: ['apple', 'setup', ...argv],
    commands: [
      createSetupCommand({
        ...appleAdsDeps(options.tokenStatus),
        configDir,
        env: options.env ?? {},
        interactive: options.interactive ?? false,
        openUrl,
        prompt,
      }),
    ],
    deps: {
      io: {
        stderr: (text) => (output.stderr += text),
        stdout: (text) => (output.stdout += text),
      },
      itunes: {
        lookup: () => Promise.reject(new Error('not used')),
        search: () => Promise.reject(new Error('not used')),
      },
      now: () => new Date('2026-12-20T10:00:00Z'),
      readStdin: () => Promise.resolve(''),
    },
    version: '0.0.0',
  });
  return { exitCode, openUrl, prompt, ...output };
};

const readSaved = async () => {
  const saved = await readSavedCredentials({ configDir });
  if (saved.status === 'error') {
    throw new Error(saved.message);
  }
  return saved.value;
};

const parseResult = (stdout: string): unknown => {
  const envelope: unknown = JSON.parse(stdout);
  return envelope;
};

describe('apple setup without a terminal', () => {
  it('creates and saves a key, then asks for the ids with needs_ids', async () => {
    const { exitCode, stdout } = await run(['--json']);
    expect(exitCode).toBe(0);
    expect(parseResult(stdout)).toMatchObject({
      command: 'setup',
      source: 'local',
      results: [
        {
          status: 'needs_ids',
          configDir,
          keyCreated: true,
          publicKey: expect.stringContaining('BEGIN PUBLIC KEY') as unknown,
          verified: null,
          shadowedByEnvironment: false,
        },
      ],
      errors: [],
    });
    expect((await readSaved()).privateKeyPem).toContain('BEGIN EC PRIVATE KEY');
  });

  it('saves the ids on the second run and passes the checks', async () => {
    await run([]);
    const { privateKeyPem } = await readSaved();
    const { exitCode, stdout } = await run([...ID_FLAGS, '--json']);
    expect(exitCode).toBe(0);
    expect(parseResult(stdout)).toMatchObject({
      results: [{ status: 'saved', keyCreated: false, verified: true }],
    });
    expect(await readSaved()).toEqual({
      ids: {
        clientId: 'SEARCHADS.client',
        keyId: 'key-1',
        teamId: 'SEARCHADS.team',
      },
      privateKeyPem,
    });
  });

  it('keeps the saved ids when only the account changes', async () => {
    await run(ID_FLAGS);
    await run(['--ad-account-id', '42']);
    expect((await readSaved()).ids).toEqual({
      adAccountId: 42,
      clientId: 'SEARCHADS.client',
      keyId: 'key-1',
      teamId: 'SEARCHADS.team',
    });
  });

  it('drops the key id when the key is replaced', async () => {
    await run(ID_FLAGS);
    const { stdout } = await run(['--new-key', '--json']);
    expect(parseResult(stdout)).toMatchObject({
      results: [{ status: 'needs_ids', keyCreated: true }],
    });
    expect((await readSaved()).ids.keyId).toBe(undefined);
  });

  it('prints the public key and the next step in table mode', async () => {
    const { stdout } = await run([]);
    expect(stdout).toContain('Public key for Apple Ads');
    expect(stdout).toContain('BEGIN PUBLIC KEY');
    expect(stdout).toContain('--client-id <id> --team-id <id> --key-id <id>');
  });

  it('warns and says so in the result when environment variables shadow the file', async () => {
    const { stderr, stdout } = await run([...ID_FLAGS, '--json'], {
      env: { ASO_TRACKER_APPLE_ADS_CLIENT_ID: 'other' },
    });
    expect(parseResult(stdout)).toMatchObject({
      results: [
        { status: 'saved', verified: true, shadowedByEnvironment: true },
      ],
    });
    expect(stderr).toContain('ASO_TRACKER_APPLE_ADS_* variables are set');
  });
});

describe('apple setup in a terminal', () => {
  it('shows the key, opens Apple Ads and prompts for the missing ids', async () => {
    const { openUrl, prompt, stderr, stdout } = await run(['--json'], {
      answers: ['SEARCHADS.client', 'SEARCHADS.team', 'key-1'],
      interactive: true,
    });
    expect(openUrl).toHaveBeenCalledWith('https://app-ads.apple.com');
    expect(prompt.mock.calls.map(([question]) => question)).toEqual([
      'Client ID: ',
      'Team ID: ',
      'Key ID: ',
    ]);
    expect(stderr).toContain('BEGIN PUBLIC KEY');
    expect(parseResult(stdout)).toMatchObject({
      results: [{ status: 'saved', verified: true }],
    });
  });

  it('keeps the new key when a prompt is interrupted', async () => {
    const output = { stderr: '' };
    const interrupted = runCli({
      argv: ['apple', 'setup'],
      commands: [
        createSetupCommand({
          ...appleAdsDeps(),
          configDir,
          env: {},
          interactive: true,
          openUrl: () => Promise.resolve(true),
          prompt: () => Promise.reject(new Error('interrupted')),
        }),
      ],
      deps: {
        io: {
          stderr: (text) => (output.stderr += text),
          stdout: () => undefined,
        },
        itunes: {
          lookup: () => Promise.reject(new Error('not used')),
          search: () => Promise.reject(new Error('not used')),
        },
        now: () => new Date('2026-12-20T10:00:00Z'),
        readStdin: () => Promise.resolve(''),
      },
      version: '0.0.0',
    });
    await expect(interrupted).rejects.toThrow('interrupted');
    const { privateKeyPem } = await readSaved();
    expect(privateKeyPem).toContain('BEGIN EC PRIVATE KEY');
    expect(output.stderr).toContain('BEGIN PUBLIC KEY');
  });

  it('does not open the browser with --no-browser', async () => {
    const { openUrl } = await run(['--no-browser'], {
      answers: ['SEARCHADS.client', 'SEARCHADS.team', 'key-1'],
      interactive: true,
    });
    expect(openUrl).not.toHaveBeenCalled();
  });

  it('does not prompt when nothing is missing', async () => {
    await run(ID_FLAGS);
    const { prompt } = await run(['--ad-account-id', 'auto'], {
      interactive: true,
    });
    expect(prompt).not.toHaveBeenCalled();
  });
});

describe('apple setup checks', () => {
  it('saves but reports the failed check when Apple rejects the ids', async () => {
    await run([]);
    const { exitCode, stdout } = await run([...ID_FLAGS, '--json'], {
      tokenStatus: 400,
    });
    expect(exitCode).toBe(4);
    expect(parseResult(stdout)).toMatchObject({
      results: [{ status: 'saved', verified: false }],
      errors: [{ scope: 'item', code: 'auth_failed', check: 'token' }],
    });
    expect((await readSaved()).ids.clientId).toBe('SEARCHADS.client');
  });
});

describe('apple setup errors', () => {
  it('rejects --new-key with --private-key-path', async () => {
    const { exitCode, stdout } = await run([
      '--new-key',
      '--private-key-path',
      'key.pem',
      '--jsonl',
    ]);
    expect(exitCode).toBe(1);
    expect(parseResult(stdout)).toMatchObject({ code: 'invalid_argument' });
  });

  it('imports a P-256 key and rejects other curves', async () => {
    const keyOn = (namedCurve: string) =>
      generateKeyPairSync('ec', { namedCurve })
        .privateKey.export({ format: 'pem', type: 'pkcs8' })
        .toString();
    const goodPath = join(configDir, 'good.pem');
    const badPath = join(configDir, 'bad.pem');
    await writeFile(goodPath, keyOn('prime256v1'));
    await writeFile(badPath, keyOn('secp384r1'));
    const bad = await run(['--private-key-path', badPath, '--jsonl']);
    expect(bad.exitCode).toBe(2);
    expect(parseResult(bad.stdout)).toMatchObject({
      code: 'invalid_private_key',
    });
    await run(['--private-key-path', goodPath]);
    expect((await readSaved()).privateKeyPem).toBe(
      await readFile(goodPath, 'utf8'),
    );
  });

  it('exits 2 with config_error when the saved file is unreadable', async () => {
    await writeFile(join(configDir, CREDENTIALS_FILE), '{');
    const { exitCode, stdout } = await run(['--jsonl']);
    expect(exitCode).toBe(2);
    expect(parseResult(stdout)).toMatchObject({ code: 'config_error' });
  });
});
