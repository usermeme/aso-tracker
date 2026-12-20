export type CellValue = number | string | null;

export interface TableColumn<Row> {
  header: string;
  value: (row: Row) => CellValue;
}

interface FormatTableProps<Row> {
  columns: readonly TableColumn<Row>[];
  rows: readonly Row[];
}

const EMPTY_CELL = '-';
const COLUMN_GAP = '  ';

const formatCell = (value: CellValue): string =>
  value === null ? EMPTY_CELL : String(value);

export const formatTable = <Row>({
  columns,
  rows,
}: FormatTableProps<Row>): string => {
  const paddedColumns = columns.map((column) => {
    const cells = [
      column.header,
      ...rows.map((row) => formatCell(column.value(row))),
    ];
    const width = Math.max(...cells.map((cell) => cell.length));
    return cells.map((cell) => cell.padEnd(width));
  });
  const lines = Array.from({ length: rows.length + 1 }, (_, lineIndex) =>
    paddedColumns
      .map((cells) => cells[lineIndex] ?? '')
      .join(COLUMN_GAP)
      .trimEnd(),
  );
  return `${lines.join('\n')}\n`;
};
