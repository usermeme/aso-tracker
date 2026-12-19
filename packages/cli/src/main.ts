#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { text as readStreamText } from 'node:stream/consumers';
import { setTimeout as sleep } from 'node:timers/promises';

import { commands } from './commands.js';
import { INTERNAL_ERROR_EXIT_CODE } from './errors/getExitCode.js';
import { createItunesClient } from './itunes/createItunesClient.js';
import type { Io } from './output/renderOutput.js';
import { runCli } from './program/runCli.js';

interface PackageManifest {
  version: string;
}

const isPackageManifest = (value: unknown): value is PackageManifest =>
  typeof value === 'object' &&
  value !== null &&
  'version' in value &&
  typeof value.version === 'string';

const readVersion = (): string => {
  const manifest: unknown = JSON.parse(
    readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
  );
  return isPackageManifest(manifest) ? manifest.version : 'unknown';
};

const io: Io = {
  stderr: (text) => process.stderr.write(text),
  stdout: (text) => process.stdout.write(text),
};

try {
  process.exitCode = await runCli({
    argv: process.argv.slice(2),
    commands,
    deps: {
      io,
      itunes: createItunesClient({ fetch, now: Date.now, sleep }),
      now: () => new Date(),
      readStdin: () => readStreamText(process.stdin),
    },
    version: readVersion(),
  });
} catch (error) {
  const details =
    error instanceof Error ? (error.stack ?? error.message) : String(error);
  io.stderr(`aso-tracker: internal error, please report it\n${details}\n`);
  process.exitCode = INTERNAL_ERROR_EXIT_CODE;
}
