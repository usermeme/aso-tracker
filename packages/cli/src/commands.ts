import { createAccountsCommand } from './commands/accounts/createAccountsCommand.js';
import { registerAppsCommand } from './commands/apps/registerAppsCommand.js';
import { createDoctorCommand } from './commands/doctor/createDoctorCommand.js';
import { registerGenresCommand } from './commands/genres/registerGenresCommand.js';
import { createLogoutCommand } from './commands/logout/createLogoutCommand.js';
import { createPopularityCommands } from './commands/popularity/createPopularityCommands.js';
import { registerRankCommand } from './commands/rank/registerRankCommand.js';
import { createSetupCommand } from './commands/setup/createSetupCommand.js';
import type { SetupDeps } from './credentials/credentialsDeps.js';
import type { RegisterCommand } from './program/createProgram.js';

export const createCommands = (
  setup: SetupDeps,
): readonly RegisterCommand[] => {
  const { popularity, topTerms } = createPopularityCommands(setup);
  return [
    createAccountsCommand(setup),
    registerAppsCommand,
    createDoctorCommand(setup),
    registerGenresCommand,
    createLogoutCommand(setup),
    popularity,
    registerRankCommand,
    createSetupCommand(setup),
    topTerms,
  ];
};
