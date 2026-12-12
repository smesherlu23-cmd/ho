import { TEXT_PADDING } from './textLayout';
import type { Bounds, Point } from './types';

/** Табуляцию вставляют электронные таблицы, вертикальную черту удобно набирать вручную. */
export function tableCells(text: string): string[][] {
  return text
    .split('\n')
    .map((line) => line.split(line.includes('\t') ? '\t' : '|').map((cell) => cell.trim()));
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
