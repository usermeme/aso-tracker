import { CliError } from '../../errors/cliError.js';

const STDIN_MARKER = '-';

interface ReadTermsProps {
  readStdin: () => Promise<string>;
  terms: readonly string[];
}

/** Collects terms from the arguments, reading one per line from stdin in place of `-`. */
export const readTerms = async ({
  readStdin,
  terms,
}: ReadTermsProps): Promise<string[]> => {
  const stdinTerms = terms.includes(STDIN_MARKER)
    ? (await readStdin()).split('\n')
    : [];
  const collected = [
    ...terms.filter((term) => term !== STDIN_MARKER),
    ...stdinTerms,
  ]
    .map((term) => term.trim())
    .filter((term) => term.length > 0);
  if (collected.length === 0) {
    throw new CliError(
      'invalid_argument',
      'no terms given: pass them as arguments, or "-" to read them from stdin',
    );
  }
  return [...new Set(collected)];
};
