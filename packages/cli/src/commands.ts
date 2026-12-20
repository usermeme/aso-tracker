import { registerAppsCommand } from './commands/apps/registerAppsCommand.js';
import { registerGenresCommand } from './commands/genres/registerGenresCommand.js';
import { createLogoutCommand } from './commands/logout/createLogoutCommand.js';
import { registerRankCommand } from './commands/rank/registerRankCommand.js';
import type { CredentialsDeps } from './credentials/credentialsDeps.js';
import type { RegisterCommand } from './program/createProgram.js';

export const createCommands = (
  credentials: CredentialsDeps,
): readonly RegisterCommand[] => [
  registerAppsCommand,
  registerGenresCommand,
  createLogoutCommand(credentials),
  registerRankCommand,
];
