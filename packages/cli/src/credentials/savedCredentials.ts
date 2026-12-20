import {
  chmod,
  mkdir,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { join } from 'node:path';

import { z } from 'zod';

import type { LocalResult } from './localResult.js';

export const CREDENTIALS_FILE = 'apple-ads.json';
export const PRIVATE_KEY_FILE = 'apple-ads-key.pem';

const PRIVATE_DIR_MODE = 0o700;
const PRIVATE_FILE_MODE = 0o600;

const savedIdsSchema = z.object({
  adAccountId: z.number().int().positive().optional(),
  clientId: z.string().min(1).optional(),
  keyId: z.string().min(1).optional(),
  teamId: z.string().min(1).optional(),
});

/** The ids `apple setup` saved. Any may be missing: a run without a terminal saves what it has. */
export type SavedIds = z.infer<typeof savedIdsSchema>;

export interface SavedCredentials {
  ids: SavedIds;
  privateKeyPem: string | null;
}

interface ConfigDirProps {
  configDir: string;
}

interface WriteSavedCredentialsProps extends ConfigDirProps {
  credentials: SavedCredentials;
}

const isMissingFile = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && error.code === 'ENOENT';

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const readOptionalFile = async (path: string): Promise<string | null> => {
  try {
    return await readFile(path, 'utf8');
  } catch (error) {
    if (isMissingFile(error)) {
      return null;
    }
    throw error;
  }
};

const parseIds = (path: string, text: string | null): LocalResult<SavedIds> => {
  if (text === null) {
    return { status: 'success', value: {} };
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { status: 'error', message: `${path} is not valid JSON` };
  }
  const parsed = savedIdsSchema.safeParse(json);
  return parsed.success
    ? { status: 'success', value: parsed.data }
    : { status: 'error', message: `${path} has unexpected contents` };
};

/** Reads what `apple setup` saved. Missing files are not an error: they read as no ids and no key. */
export const readSavedCredentials = async ({
  configDir,
}: ConfigDirProps): Promise<LocalResult<SavedCredentials>> => {
  const idsPath = join(configDir, CREDENTIALS_FILE);
  try {
    const [idsText, privateKeyPem] = await Promise.all([
      readOptionalFile(idsPath),
      readOptionalFile(join(configDir, PRIVATE_KEY_FILE)),
    ]);
    const ids = parseIds(idsPath, idsText);
    return ids.status === 'error'
      ? ids
      : { status: 'success', value: { ids: ids.value, privateKeyPem } };
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
};

const TEMPORARY_SUFFIX = '.tmp';

interface PendingFile {
  path: string;
  text: string;
}

const toTemporaryPath = (path: string): string => `${path}${TEMPORARY_SUFFIX}`;

/**
 * Writes one temporary file. Once the stale path is cleared, anything left there after a failed
 * write (a partial file on ENOSPC, say) was created by this call, so it is removed before rethrowing.
 */
const stageFile = async ({ path, text }: PendingFile): Promise<void> => {
  const temporaryPath = toTemporaryPath(path);
  await rm(temporaryPath, { force: true });
  try {
    await writeFile(temporaryPath, text, {
      flag: 'wx',
      mode: PRIVATE_FILE_MODE,
    });
  } catch (error) {
    await rm(temporaryPath, { force: true });
    throw error;
  }
};

const toPendingFiles = (
  configDir: string,
  { ids, privateKeyPem }: SavedCredentials,
): PendingFile[] => [
  ...(privateKeyPem === null
    ? []
    : [{ path: join(configDir, PRIVATE_KEY_FILE), text: privateKeyPem }]),
  {
    path: join(configDir, CREDENTIALS_FILE),
    text: `${JSON.stringify(ids, null, 2)}\n`,
  },
];

const isRejected = (
  outcome: PromiseSettledResult<void>,
): outcome is PromiseRejectedResult => outcome.status === 'rejected';

const stageAll = async (files: readonly PendingFile[]): Promise<void> => {
  const outcomes = await Promise.allSettled(files.map(stageFile));
  const failure = outcomes.find(isRejected);
  if (failure === undefined) {
    return;
  }
  const staged = files.filter(
    (_, index) => outcomes[index]?.status === 'fulfilled',
  );
  await Promise.all(
    staged.map(({ path }) => rm(toTemporaryPath(path), { force: true })),
  );
  throw failure.reason;
};

/**
 * Saves the ids and, when given, the private key. The directory gets mode 700 and the files mode 600.
 * Every file is written to a temporary path before any is renamed into place, so a failed write
 * changes nothing and leaves no temporary copy behind.
 */
export const writeSavedCredentials = async ({
  configDir,
  credentials,
}: WriteSavedCredentialsProps): Promise<LocalResult<null>> => {
  const files = toPendingFiles(configDir, credentials);
  try {
    await mkdir(configDir, { mode: PRIVATE_DIR_MODE, recursive: true });
    await chmod(configDir, PRIVATE_DIR_MODE);
    await stageAll(files);
    for (const { path } of files) {
      await rename(toTemporaryPath(path), path);
    }
    return { status: 'success', value: null };
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
};

const removeIfPresent = async (path: string): Promise<boolean> => {
  try {
    await rm(path);
    return true;
  } catch (error) {
    if (isMissingFile(error)) {
      return false;
    }
    throw error;
  }
};

/**
 * Deletes the saved ids and private key, returning the paths that existed.
 * Temporary copies left by an interrupted write are deleted too, without being listed.
 */
export const removeSavedCredentials = async ({
  configDir,
}: ConfigDirProps): Promise<LocalResult<string[]>> => {
  const paths = [CREDENTIALS_FILE, PRIVATE_KEY_FILE].map((file) =>
    join(configDir, file),
  );
  try {
    const removed = await Promise.all(paths.map(removeIfPresent));
    await Promise.all(
      paths.map((path) => removeIfPresent(toTemporaryPath(path))),
    );
    return {
      status: 'success',
      value: paths.filter((_, index) => removed[index]),
    };
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
};
