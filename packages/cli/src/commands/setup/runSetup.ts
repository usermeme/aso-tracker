import { runDoctorChecks } from '../../appleAds/runDoctorChecks.js';
import type { CommandOutcome } from '../../command/runCommand.js';
import { hasAppleAdsEnv } from '../../credentials/appleAdsEnv.js';
import { REQUIRED_IDS } from '../../credentials/checkCredentials.js';
import type { SetupDeps } from '../../credentials/credentialsDeps.js';
import { toPublicKeyPem } from '../../credentials/privateKey.js';
import {
  readSavedCredentials,
  type SavedCredentials,
  type SavedIds,
  writeSavedCredentials,
} from '../../credentials/savedCredentials.js';
import { CliError } from '../../errors/cliError.js';
import type { Io } from '../../output/renderOutput.js';
import { type IdFlags, mergeIds } from './mergeIds.js';
import { type PreparedKey, prepareKey } from './prepareKey.js';

export const APPLE_ADS_URL = 'https://app-ads.apple.com';

export interface SetupOptions extends IdFlags {
  browser: boolean;
  newKey?: boolean;
  privateKeyPath?: string;
}

export interface SetupResult {
  status: 'needs_ids' | 'saved';
  configDir: string;
  keyCreated: boolean;
  publicKey: string;
  verified: boolean | null;
  shadowedByEnvironment: boolean;
}

interface RunSetupProps {
  io: Io;
  options: SetupOptions;
  setup: SetupDeps;
}

const ID_LABELS = {
  clientId: 'Client ID',
  keyId: 'Key ID',
  teamId: 'Team ID',
} as const;

const SHADOWED_NOTE =
  'note: ASO_TRACKER_APPLE_ADS_* variables are set; the other commands will use them instead of the saved credentials\n';

const findMissingIds = (ids: SavedIds) =>
  REQUIRED_IDS.filter((id) => ids[id] === undefined);

const readSaved = async (configDir: string): Promise<SavedCredentials> => {
  const saved = await readSavedCredentials({ configDir });
  if (saved.status === 'error') {
    throw new CliError('config_error', saved.message);
  }
  return saved.value;
};

const showKeyInstructions = async (
  { io, options, setup }: RunSetupProps,
  publicKey: string,
): Promise<void> => {
  io.stderr(
    `Paste this public key into Apple Ads under Account Settings > API, then enter the ids it shows:\n\n${publicKey}\n`,
  );
  const opened = options.browser && (await setup.openUrl(APPLE_ADS_URL));
  io.stderr(
    opened
      ? `Opened ${APPLE_ADS_URL} in the browser.\n`
      : `Sign in at ${APPLE_ADS_URL}.\n`,
  );
};

const promptForMissingIds = async (
  prompt: SetupDeps['prompt'],
  ids: SavedIds,
): Promise<SavedIds> => {
  let collected = ids;
  for (const id of findMissingIds(ids)) {
    const answer = (await prompt(`${ID_LABELS[id]}: `)).trim();
    collected = answer === '' ? collected : { ...collected, [id]: answer };
  }
  return collected;
};

const promptIfNeeded = async (
  props: RunSetupProps,
  key: PreparedKey,
  ids: SavedIds,
): Promise<SavedIds> => {
  const { setup } = props;
  const needsApple = key.replaced || findMissingIds(ids).length > 0;
  if (!setup.interactive || !needsApple) {
    return ids;
  }
  await showKeyInstructions(props, toPublicKeyPem(key.key));
  return promptForMissingIds(setup.prompt, ids);
};

const assertCompatibleKeyOptions = (options: SetupOptions): void => {
  if (options.newKey === true && options.privateKeyPath !== undefined) {
    throw new CliError(
      'invalid_argument',
      '--new-key and --private-key-path cannot be used together',
    );
  }
};

const save = async (
  configDir: string,
  credentials: SavedCredentials,
): Promise<void> => {
  const written = await writeSavedCredentials({ configDir, credentials });
  if (written.status === 'error') {
    throw new CliError('config_error', written.message);
  }
};

const noteShadowing = (io: Io, env: SetupDeps['env']): boolean => {
  const shadowed = hasAppleAdsEnv(env);
  if (shadowed) {
    io.stderr(SHADOWED_NOTE);
  }
  return shadowed;
};

const checkSaved = async (setup: SetupDeps) => {
  const { errors } = await runDoctorChecks({
    apple: setup,
    resolve: async () => ({
      ...(await readSaved(setup.configDir)),
      source: 'saved',
    }),
  });
  return errors;
};

const finish = async (
  setup: SetupDeps,
  ids: SavedIds,
  result: Omit<SetupResult, 'status' | 'verified'>,
): Promise<CommandOutcome<SetupResult>> => {
  if (findMissingIds(ids).length > 0) {
    return {
      errors: [],
      results: [{ ...result, status: 'needs_ids', verified: null }],
    };
  }
  const errors = await checkSaved(setup);
  return {
    errors,
    results: [{ ...result, status: 'saved', verified: errors.length === 0 }],
  };
};

/**
 * `apple setup`: prepares the key pair, saves it with the ids from flags and saved values, prompts in a
 * terminal for the ids still missing, saves those and checks what was saved. The key is saved before
 * any prompt, so an interrupted prompt never loses a key whose public half is already in Apple Ads.
 * Missing ids without a terminal end in `needs_ids`.
 */
export const runSetup = async (
  props: RunSetupProps,
): Promise<CommandOutcome<SetupResult>> => {
  const { io, options, setup } = props;
  assertCompatibleKeyOptions(options);
  const saved = await readSaved(setup.configDir);
  const key = await prepareKey({
    newKey: options.newKey === true,
    privateKeyPath: options.privateKeyPath,
    savedPem: saved.privateKeyPem,
  });
  const merged = mergeIds({
    flags: options,
    keyReplaced: key.replaced,
    saved: saved.ids,
  });
  await save(setup.configDir, {
    ids: merged,
    privateKeyPem: key.replaced ? key.pem : null,
  });
  const ids = await promptIfNeeded(props, key, merged);
  if (ids !== merged) {
    await save(setup.configDir, { ids, privateKeyPem: null });
  }
  return finish(setup, ids, {
    configDir: setup.configDir,
    keyCreated: key.replaced,
    publicKey: toPublicKeyPem(key.key),
    shadowedByEnvironment: noteShadowing(io, setup.env),
  });
};
