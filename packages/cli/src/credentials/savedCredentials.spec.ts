import type * as FsPromises from 'node:fs/promises';
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CREDENTIALS_FILE,
  PRIVATE_KEY_FILE,
  readSavedCredentials,
  removeSavedCredentials,
  writeSavedCredentials,
} from './savedCredentials.js';

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof FsPromises>();
  return { ...actual, writeFile: vi.fn(actual.writeFile) };
});

const ids = { clientId: 'SEARCHADS.a', keyId: 'k', teamId: 'SEARCHADS.t' };

let parentDir: string;
let configDir: string;

beforeEach(async () => {
  parentDir = await mkdtemp(join(tmpdir(), 'aso-tracker-'));
  configDir = join(parentDir, 'aso-tracker');
});

afterEach(async () => {
  await rm(parentDir, { force: true, recursive: true });
});

const modeOf = async (path: string) => (await stat(path)).mode & 0o777;

describe('saved credentials', () => {
  it('reads nothing saved as no ids and no key', async () => {
    expect(await readSavedCredentials({ configDir })).toEqual({
      status: 'success',
      value: { ids: {}, privateKeyPem: null },
    });
  });

  it('writes the ids and the key, then reads them back', async () => {
    const credentials = { ids, privateKeyPem: 'PEM' };
    expect(await writeSavedCredentials({ configDir, credentials })).toEqual({
      status: 'success',
      value: null,
    });
    expect(await readSavedCredentials({ configDir })).toEqual({
      status: 'success',
      value: credentials,
    });
  });

  it.skipIf(process.platform === 'win32')(
    'keeps the directory and files private',
    async () => {
      await writeSavedCredentials({
        configDir,
        credentials: { ids, privateKeyPem: 'PEM' },
      });
      expect(await modeOf(configDir)).toBe(0o700);
      expect(await modeOf(join(configDir, CREDENTIALS_FILE))).toBe(0o600);
      expect(await modeOf(join(configDir, PRIVATE_KEY_FILE))).toBe(0o600);
    },
  );

  it('leaves the saved key alone when no key is given', async () => {
    await writeSavedCredentials({
      configDir,
      credentials: { ids: {}, privateKeyPem: 'PEM' },
    });
    await writeSavedCredentials({
      configDir,
      credentials: { ids, privateKeyPem: null },
    });
    expect(await readFile(join(configDir, PRIVATE_KEY_FILE), 'utf8')).toBe(
      'PEM',
    );
  });

  it.each([
    ['invalid JSON', '{', 'is not valid JSON'],
    ['unexpected fields', '{"adAccountId":"x"}', 'has unexpected contents'],
  ])('reports %s as an error', async (_, contents, message) => {
    await mkdir(configDir, { recursive: true });
    await writeFile(join(configDir, CREDENTIALS_FILE), contents);
    expect(await readSavedCredentials({ configDir })).toEqual({
      status: 'error',
      message: `${join(configDir, CREDENTIALS_FILE)} ${message}`,
    });
  });

  it('removes the saved files and lists them', async () => {
    await writeSavedCredentials({
      configDir,
      credentials: { ids, privateKeyPem: 'PEM' },
    });
    expect(await removeSavedCredentials({ configDir })).toEqual({
      status: 'success',
      value: [
        join(configDir, CREDENTIALS_FILE),
        join(configDir, PRIVATE_KEY_FILE),
      ],
    });
    expect(await readSavedCredentials({ configDir })).toEqual({
      status: 'success',
      value: { ids: {}, privateKeyPem: null },
    });
  });

  it('changes nothing and leaves no temporary copy when a write fails', async () => {
    await writeSavedCredentials({
      configDir,
      credentials: { ids, privateKeyPem: 'OLD' },
    });
    await mkdir(join(configDir, `${CREDENTIALS_FILE}.tmp`));
    const result = await writeSavedCredentials({
      configDir,
      credentials: { ids: {}, privateKeyPem: 'NEW' },
    });
    expect(result.status).toBe('error');
    expect(await readSavedCredentials({ configDir })).toEqual({
      status: 'success',
      value: { ids, privateKeyPem: 'OLD' },
    });
    expect(await readdir(configDir)).not.toContain(`${PRIVATE_KEY_FILE}.tmp`);
  });

  it('removes a partly written temporary file when its write fails', async () => {
    const actual = await vi.importActual<typeof FsPromises>('node:fs/promises');
    vi.mocked(writeFile).mockImplementationOnce(async (file) => {
      await actual.writeFile(file, 'PARTIAL');
      throw Object.assign(new Error('no space left'), { code: 'ENOSPC' });
    });
    expect(
      await writeSavedCredentials({
        configDir,
        credentials: { ids, privateKeyPem: 'NEW' },
      }),
    ).toEqual({ status: 'error', message: 'no space left' });
    expect(await readdir(configDir)).toEqual([]);
  });

  it('removes a temporary copy left by an interrupted write', async () => {
    await mkdir(configDir, { recursive: true });
    await writeFile(join(configDir, `${PRIVATE_KEY_FILE}.tmp`), 'PEM');
    expect(await removeSavedCredentials({ configDir })).toEqual({
      status: 'success',
      value: [],
    });
    expect(await readdir(configDir)).toEqual([]);
  });

  it('removes nothing when nothing was saved', async () => {
    expect(await removeSavedCredentials({ configDir })).toEqual({
      status: 'success',
      value: [],
    });
  });
});
