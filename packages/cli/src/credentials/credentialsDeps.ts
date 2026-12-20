import type { Env } from './configDir.js';

/** What the credential commands need from the machine, injected so tests can use a temporary directory. */
export interface CredentialsDeps {
  configDir: string;
  env: Env;
}

/** What `apple setup` also needs: whether it can prompt, a way to prompt, and a way to open the browser. */
export interface SetupDeps extends CredentialsDeps {
  interactive: boolean;
  /** Resolves to false when no browser could be started. */
  openUrl: (url: string) => Promise<boolean>;
  prompt: (question: string) => Promise<string>;
}
