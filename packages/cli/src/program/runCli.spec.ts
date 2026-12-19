import { describe, expect, it } from 'vitest';

import { runCommand } from '../command/runCommand.js';
import { CliError } from '../errors/cliError.js';
import type { RegisterCommand } from './createProgram.js';
import { runCli } from './runCli.js';

const echoCommand: RegisterCommand = ({
  deps,
  getGlobalOptions,
  program,
  setExitCode,
}) => {
  program
    .command('echo')
    .argument('[terms...]')
    .option('--fail', 'fail with a usage error')
    .action(async (terms: string[], options: { fail?: boolean }) => {
      const globalOptions = getGlobalOptions();
      setExitCode(
        await runCommand({
          columns: [
            { header: 'Term', value: (row: { term: string }) => row.term },
          ],
          command: 'echo',
          deps,
          globalOptions,
          source: 'bundled',
          work: () => {
            if (options.fail) {
              throw new CliError('invalid_argument', 'bad input');
            }
            const results = globalOptions.country.flatMap((country) =>
              terms.map((term) => ({ country, term })),
            );
            return Promise.resolve({ errors: [], results });
          },
        }),
      );
    });
};

const run = async (argv: string[]) => {
  const output = { stderr: '', stdout: '' };
  const exitCode = await runCli({
    argv,
    commands: [echoCommand],
    deps: {
      io: {
        stderr: (text) => (output.stderr += text),
        stdout: (text) => (output.stdout += text),
      },
      now: () => new Date('2026-12-19T10:00:00Z'),
    },
    version: '1.2.3',
  });
  return { exitCode, ...output };
};

describe('runCli', () => {
  it('prints help and exits 0', async () => {
    const { exitCode, stdout } = await run(['--help']);
    expect(exitCode).toBe(0);
    expect(stdout).toContain('Usage: aso-tracker');
  });

  it('prints the version and exits 0', async () => {
    expect(await run(['--version'])).toMatchObject({
      exitCode: 0,
      stdout: '1.2.3\n',
    });
  });

  it('accepts global options after the command', async () => {
    const { exitCode, stdout } = await run([
      'echo',
      'quiz',
      '--country',
      'US,gb',
      '--json',
    ]);
    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout)).toMatchObject({
      schemaVersion: 1,
      command: 'echo',
      store: 'apple',
      generatedAt: '2026-12-19T10:00:00.000Z',
      results: [
        { country: 'us', term: 'quiz' },
        { country: 'gb', term: 'quiz' },
      ],
    });
  });

  it.each([
    ['an unknown option', ['echo', '--nope']],
    ['an invalid country', ['echo', '--country', 'usa']],
    ['both --json and --jsonl', ['echo', '--json', '--jsonl']],
  ])('exits 1 with empty stdout for %s', async (_, argv) => {
    expect(await run(argv)).toMatchObject({ exitCode: 1, stdout: '' });
  });

  it('prints a command error envelope for --store google', async () => {
    const { exitCode, stdout } = await run([
      'echo',
      'quiz',
      '--store',
      'google',
      '--json',
    ]);
    expect(exitCode).toBe(1);
    expect(JSON.parse(stdout)).toMatchObject({
      store: 'google',
      results: [],
      errors: [{ scope: 'command', code: 'unsupported_store' }],
    });
  });

  it('prints a command error line when the work throws a CliError', async () => {
    const { exitCode, stderr, stdout } = await run([
      'echo',
      '--fail',
      '--jsonl',
    ]);
    expect(exitCode).toBe(1);
    expect(JSON.parse(stdout)).toMatchObject({
      type: 'error',
      scope: 'command',
      code: 'invalid_argument',
    });
    expect(stderr).toBe('error: bad input [invalid_argument]\nNo results.\n');
  });
});
