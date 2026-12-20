import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Env } from '../../credentials/configDir.js';
import {
  CREDENTIALS_FILE,
  PRIVATE_KEY_FILE,
  writeSavedCredentials,
} from '../../credentials/savedCredentials.js';
import { runCli } from '../../program/runCli.js';
import { createLogoutCommand } from './createLogoutCommand.js';

let configDir: string;

beforeEach(async () => {
  configDir = await mkdtemp(join(tmpdir(), 'aso-tracker-'));
});

afterEach(async () => {
  await rm(configDir, { force: true, recursive: true });
});

const run = async (argv: string[], env: Env = {}) => {
  const output = { stderr: '', stdout: '' };
  const exitCode = await runCli({
    argv: ['apple', 'logout', ...argv],
    commands: [createLogoutCommand({ configDir, env })],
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
  return { exitCode, ...output };
};

describe('apple logout', () => {
  it('removes the saved files and reminds that the key is still at Apple', async () => {
    await writeSavedCredentials({
      configDir,
      credentials: { ids: { clientId: 'SEARCHADS.a' }, privateKeyPem: 'PEM' },
    });
    const { exitCode, stderr, stdout } = await run(['--json']);
    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout)).toMatchObject({
      command: 'logout',
      source: 'local',
      results: [
        {
          removed: [
            join(configDir, CREDENTIALS_FILE),
            join(configDir, PRIVATE_KEY_FILE),
          ],
        },
      ],
      errors: [],
    });
    expect(stderr).toContain('still registered in Apple Ads');
  });

  it('succeeds with nothing removed when nothing was saved', async () => {
    const { exitCode, stderr, stdout } = await run([]);
    expect(exitCode).toBe(0);
    expect(stdout).toBe('Removed\n-\n');
    expect(stderr).toBe('');
  });

  it('warns that Apple Ads variables keep being used', async () => {
    const { stderr } = await run([], { ASO_TRACKER_APPLE_ADS_KEY_ID: 'k' });
    expect(stderr).toContain('ASO_TRACKER_APPLE_ADS_* variables are set');
  });

  it('exits 2 with config_error when a saved file cannot be removed', async () => {
    await mkdir(join(configDir, CREDENTIALS_FILE, 'blocker'), {
      recursive: true,
    });
    await writeFile(join(configDir, CREDENTIALS_FILE, 'blocker', 'x'), '');
    const { exitCode, stdout } = await run(['--jsonl']);
    expect(exitCode).toBe(2);
    expect(JSON.parse(stdout)).toMatchObject({
      type: 'error',
      scope: 'command',
      code: 'config_error',
    });
  });
});
