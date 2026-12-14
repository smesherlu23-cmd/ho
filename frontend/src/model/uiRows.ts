import { TEXT_PADDING } from './textLayout';
import type { Bounds, Point } from './types';

/** Табуляцию вставляют электронные таблицы, вертикальную черту удобно набирать вручную. */
export function tableCells(text: string): string[][] {
  return text.split('\n').map((line) => {
    if (line.includes('\t')) return line.split('\t').map((cell) => cell.trim());
    return line.split(/(?<!\\)\|/).map((cell) => cell.replaceAll('\\|', '|').trim());
  });
}

/** В одной ячейке нет табуляции, поэтому экранируем буквальную вертикальную черту. */
export function rowText(row: readonly string[], mode: RowMode): string {
  const value = row.join('\t');
  return mode === 'table' && row.length === 1 ? value.replaceAll('|', '\\|') : value;
}

export function checkItem(line: string) {
  const match = /^\s*\[([ xXхХ✓]?)\]\s*/.exec(line);
  return { checked: !!match?.[1]?.trim(), text: line.slice(match?.[0].length ?? 0) };
}

// После ручного сжатия фигуры уменьшаем шрифт пропорционально, без искажения букв.
export function rowFontSize(fontSize: number, height: number) {
  return Math.min(fontSize, height * 0.8);
}

export function checkBoxSize(fontSize: number) {
  return fontSize * 0.9;
}

/** Щелчок по флажку, в локальных координатах фигуры. */
export function toggleCheckAt(
  box: Bounds,
  point: Point,
  text: string,
  fontSize: number,
): string | undefined {
  const x = point.x - box.x - TEXT_PADDING;
  if (x < 0 || x > checkBoxSize(fontSize)) return;
  const lines = text.split('\n');
  const h = box.h / lines.length;
  const size = checkBoxSize(rowFontSize(fontSize, h));
  if (x > size) return;
  const index = Math.floor((point.y - box.y) / h);
  const line = lines[index];
  if (line === undefined || Math.abs(point.y - box.y - (index + 0.5) * h) > size / 2) return;
  const item = checkItem(line);
  lines[index] = (item.checked ? '[ ] ' : '[x] ') + item.text;
  return lines.join('\n');
}

export type RowMode = 'bullet' | 'number' | 'check' | 'table';
export interface Cell {
  row: number;
  col: number;
}

export function columnsOf(rows: string[][]): number {
  return rows.reduce((max, row) => Math.max(max, row.length), 1);
}

export function dataRows(mode: RowMode, text: string): string[][] {
  return mode === 'table' ? tableCells(text) : text.split('\n').map((line) => [line]);
}

/** Общая сетка для открытия нужной ячейки двойным щелчком и отрисовки. */
export function cellAt(box: Bounds, point: Point, rows: string[][]): Cell {
  function index(offset: number, size: number, count: number) {
    return Math.max(0, Math.min(count - 1, Math.floor((offset / size) * count)));
  }
  return {
    row: index(point.y - box.y, box.h, rows.length),
    col: index(point.x - box.x, box.w, columnsOf(rows)),
  };
}
