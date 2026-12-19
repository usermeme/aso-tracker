import { registerAppsCommand } from './commands/apps/registerAppsCommand.js';
import type { RegisterCommand } from './program/createProgram.js';

export const commands: readonly RegisterCommand[] = [registerAppsCommand];
