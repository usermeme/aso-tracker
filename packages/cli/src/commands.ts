import { registerAppsCommand } from './commands/apps/registerAppsCommand.js';
import { registerGenresCommand } from './commands/genres/registerGenresCommand.js';
import { registerRankCommand } from './commands/rank/registerRankCommand.js';
import type { RegisterCommand } from './program/createProgram.js';

export const commands: readonly RegisterCommand[] = [
  registerAppsCommand,
  registerGenresCommand,
  registerRankCommand,
];
