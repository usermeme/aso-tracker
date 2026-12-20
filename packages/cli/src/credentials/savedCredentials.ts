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

const writePrivateFile = async (path: string, text: string): Promise<void> => {
  const temporaryPath = `${path}.tmp`;
  await writeFile(temporaryPath, text, { mode: PRIVATE_FILE_MODE });
  await chmod(temporaryPath, PRIVATE_FILE_MODE);
  await rename(temporaryPath, path);
};

/**
 * Saves the ids and, when given, the private key. The directory gets mode 700 and the files mode 600.
 * Each file is written to a temporary path first, so a failed write never leaves half a file.
 */
export const writeSavedCredentials = async ({
  configDir,
  credentials,
}: WriteSavedCredentialsProps): Promise<LocalResult<null>> => {
  try {
    await mkdir(configDir, { mode: PRIVATE_DIR_MODE, recursive: true });
    await chmod(configDir, PRIVATE_DIR_MODE);
    if (credentials.privateKeyPem !== null) {
      await writePrivateFile(
        join(configDir, PRIVATE_KEY_FILE),
        credentials.privateKeyPem,
      );
    }
    await writePrivateFile(
      join(configDir, CREDENTIALS_FILE),
      `${JSON.stringify(credentials.ids, null, 2)}\n`,
    );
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

/** Deletes the saved ids and private key, returning the paths that existed. */
export const removeSavedCredentials = async ({
  configDir,
}: ConfigDirProps): Promise<LocalResult<string[]>> => {
  const paths = [CREDENTIALS_FILE, PRIVATE_KEY_FILE].map((file) =>
    join(configDir, file),
  );
  try {
    const removed = await Promise.all(paths.map(removeIfPresent));
    return {
      status: 'success',
      value: paths.filter((_, index) => removed[index]),
    };
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
};
