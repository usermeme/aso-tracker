import type { CliErrorItem } from '../errors/cliError.js';
import { type Envelope, toLines } from './envelope.js';
import { formatTable, type TableColumn } from './formatTable.js';

export type OutputMode = 'json' | 'jsonl' | 'table';

export interface Io {
  stderr: (text: string) => void;
  stdout: (text: string) => void;
}

/** How table mode prints results: as columns, or as free text such as `setup`'s public key. */
export type TextOutput<Result> =
  | { columns: readonly TableColumn<Result>[] }
  | { formatText: (results: readonly Result[]) => string };

type RenderOutputProps<Result extends object> = TextOutput<Result> & {
  envelope: Envelope<Result>;
  io: Io;
  mode: OutputMode;
  requestedAppId?: number;
};

const itemContextParts: readonly ((error: CliErrorItem) => string | null)[] = [
  ({ check }) => (check === undefined ? null : `check ${check}`),
  ({ term }) => (term === undefined ? null : `term "${term}"`),
  ({ country }) => (country === undefined ? null : `country ${country}`),
  ({ period }) =>
    period === undefined ? null : `period ${period.start}..${period.end}`,
  ({ appId }) => (appId === undefined ? null : `app ${appId}`),
];

const formatItemContext = (error: CliErrorItem): string => {
  const parts = itemContextParts
    .map((formatPart) => formatPart(error))
    .filter((part) => part !== null);
  return parts.length === 0 ? '' : ` (${parts.join(', ')})`;
};

const formatErrorMessage = (error: CliErrorItem): string =>
  `error: ${error.message}${formatItemContext(error)} [${error.code}]\n`;

const formatResults = <Result extends object>(
  output: TextOutput<Result>,
  results: readonly Result[],
): string =>
  'formatText' in output
    ? output.formatText(results)
    : formatTable({ columns: output.columns, rows: results });

const writeData = <Result extends object>(
  props: RenderOutputProps<Result>,
): void => {
  const { envelope, io, mode, requestedAppId } = props;
  if (mode === 'json') {
    io.stdout(`${JSON.stringify(envelope, null, 2)}\n`);
    return;
  }
  if (mode === 'jsonl') {
    toLines(envelope, requestedAppId).forEach((line) => {
      io.stdout(`${JSON.stringify(line)}\n`);
    });
    return;
  }
  if (envelope.results.length > 0) {
    io.stdout(formatResults(props, envelope.results));
  }
};

export const renderOutput = <Result extends object>(
  props: RenderOutputProps<Result>,
): void => {
  const { envelope, io } = props;
  writeData(props);
  envelope.errors.forEach((error) => {
    io.stderr(formatErrorMessage(error));
  });
  if (envelope.results.length === 0) {
    io.stderr('No results.\n');
  }
};
