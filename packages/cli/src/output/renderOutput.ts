import type { CliErrorItem } from '../errors/cliError.js';
import { type Envelope, toLines } from './envelope.js';
import { formatTable, type TableColumn } from './formatTable.js';

export type OutputMode = 'json' | 'jsonl' | 'table';

export interface Io {
  stderr: (text: string) => void;
  stdout: (text: string) => void;
}

interface RenderOutputProps<Result extends object> {
  columns: readonly TableColumn<Result>[];
  envelope: Envelope<Result>;
  io: Io;
  mode: OutputMode;
}

const formatItemContext = ({ appId, country, term }: CliErrorItem): string => {
  const parts = [
    term === undefined ? undefined : `term "${term}"`,
    country === undefined ? undefined : `country ${country}`,
    appId === undefined ? undefined : `app ${appId}`,
  ].filter((part) => part !== undefined);
  return parts.length === 0 ? '' : ` (${parts.join(', ')})`;
};

const formatErrorMessage = (error: CliErrorItem): string =>
  `error: ${error.message}${formatItemContext(error)} [${error.code}]\n`;

const writeData = <Result extends object>({
  columns,
  envelope,
  io,
  mode,
}: RenderOutputProps<Result>): void => {
  if (mode === 'json') {
    io.stdout(`${JSON.stringify(envelope, null, 2)}\n`);
    return;
  }
  if (mode === 'jsonl') {
    toLines(envelope).forEach((line) => {
      io.stdout(`${JSON.stringify(line)}\n`);
    });
    return;
  }
  if (envelope.results.length > 0) {
    io.stdout(formatTable({ columns, rows: envelope.results }));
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
  if (envelope.results.length === 0 && envelope.errors.length === 0) {
    io.stderr('No results.\n');
  }
};
