import type { Env } from './configDir.js';

/** What the credential commands need from the machine, injected so tests can use a temporary directory. */
export interface CredentialsDeps {
  configDir: string;
  env: Env;
}
