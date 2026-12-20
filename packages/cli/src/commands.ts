import { registerAppsCommand } from './commands/apps/registerAppsCommand.js';
import { registerGenresCommand } from './commands/genres/registerGenresCommand.js';
import { createLogoutCommand } from './commands/logout/createLogoutCommand.js';
import { registerRankCommand } from './commands/rank/registerRankCommand.js';
import { createSetupCommand } from './commands/setup/createSetupCommand.js';
import type { SetupDeps } from './credentials/credentialsDeps.js';
import type { RegisterCommand } from './program/createProgram.js';

export const createCommands = (
  setup: SetupDeps,
): readonly RegisterCommand[] => [
  registerAppsCommand,
  registerGenresCommand,
  createLogoutCommand(setup),
  registerRankCommand,
  createSetupCommand(setup),
];
