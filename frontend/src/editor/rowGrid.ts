import { type Cell, type RowMode, columnsOf, dataRows, rowText } from '../model/uiRows';

// Не создаём тысячи полей ввода при вставке большой или сильно разреженной таблицы.
// Для таких данных остаётся редактирование текстом.
export function fitsGrid(rows: string[][]) {
  return rows.length * columnsOf(rows) <= 1000;
}

export function rectangular(rows: string[][]): string[][] {
  const count = columnsOf(rows);
  return rows.map((row) => Array.from({ length: count }, (_, i) => row[i] ?? ''));
}

export function gridText(rows: string[][], mode: RowMode = 'table'): string {
  return rows.map((row) => rowText(row, mode)).join('\n');
}

export function columnName(index: number): string {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26))
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

export type Operation = 'before' | 'after' | 'remove' | 'insert';
export type Axis = 'row' | 'column';

export function changeGrid(rows: string[][], at: Cell, axis: Axis, op: Operation) {
  const next = rows.map((row) => row.slice());
  const index = axis === 'row' ? at.row : at.col;
  const count = axis === 'row' ? rows.length : columnsOf(rows);
  const target = op === 'remove' ? Math.min(index, count - 2) : index + (op === 'before' ? -1 : 1);
  if (target < 0 || (target >= count && op !== 'insert')) return { rows, at };
  function change<T>(values: T[], empty: T) {
    if (op === 'remove') values.splice(index, 1);
    else if (op === 'insert') values.splice(target, 0, empty);
    else {
      const current = values[index];
      if (current !== undefined) {
        values.splice(index, 1);
        values.splice(target, 0, current);
      }
    }
  }
  if (axis === 'row') change(next, Array<string>(columnsOf(rows)).fill(''));
  else for (const row of next) change(row, '');
  return { rows: next, at: axis === 'row' ? { ...at, row: target } : { ...at, col: target } };
}

/** В списке вставка добавляет пункты, в таблице заполняет диапазон от текущей ячейки. */
export function pasteRows(
  mode: RowMode,
  rows: string[][],
  at: Cell,
  text: string,
  replace: boolean,
) {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  const pasted = dataRows(mode, lines);
  if (replace) return pasted;
  if (mode !== 'table') return [...rows.slice(0, at.row), ...pasted, ...rows.slice(at.row + 1)];
  const next = rows.map((row) => row.slice());
  pasted.forEach((values, i) => {
    const line = (next[at.row + i] ??= []);
    while (line.length < at.col) line.push('');
    values.forEach((value, j) => {
      line[at.col + j] = value;
    });
  });
  return next;
}
