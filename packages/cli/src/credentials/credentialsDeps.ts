import type { Sleep } from '../http/requestJson.js';
import type { Env } from './configDir.js';

/** What the credential commands need from the machine, injected so tests can use a temporary directory. */
export interface CredentialsDeps {
  configDir: string;
  env: Env;
}

/** What the Apple Ads commands also need: the network and the clock, injected so tests can fake them. */
export interface AppleAdsDeps extends CredentialsDeps {
  fetch: typeof globalThis.fetch;
  now: () => Date;
  sleep: Sleep;
}

/** What `apple setup` also needs: whether it can prompt, a way to prompt, and a way to open the browser. */
export interface SetupDeps extends AppleAdsDeps {
  interactive: boolean;
  /** Resolves to false when no browser could be started. */
  openUrl: (url: string) => Promise<boolean>;
  prompt: (question: string) => Promise<string>;
}
