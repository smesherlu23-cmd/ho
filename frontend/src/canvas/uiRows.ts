import { checkBoxSize, checkItem, tableCells, rowFontSize } from '../model/uiRows';
import type { ShapeSpec } from '../model/shapes';
import { cssFont, type TextStyle } from '../model/style';
import { TEXT_PADDING } from '../model/textLayout';
import type { Bounds } from '../model/types';

type Mode = NonNullable<ShapeSpec['rows']>;

/** Рисуем только существующие ячейки, даже если длины строк сильно различаются. */
export function drawRows(
  ctx: CanvasRenderingContext2D,
  box: Bounds,
  mode: Mode,
  text: string,
  style: TextStyle,
  uiFont: string,
  fit: (value: string, width: number) => string,
) {
  const rows = mode === 'table' ? tableCells(text) : text.split('\n').map((line) => [line]);
  const columns = rows.reduce((max, row) => Math.max(max, row.length), 1);
  const height = box.h / rows.length;
  const width = box.w / columns;
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();
  if (mode === 'table') {
    ctx.beginPath();
    for (let i = 1; i < columns; i++) {
      const x = box.x + i * width;
      ctx.moveTo(x, box.y);
      ctx.lineTo(x, box.y + box.h);
    }
    for (let i = 1; i < rows.length; i++) {
      const y = box.y + i * height;
      ctx.moveTo(box.x, y);
      ctx.lineTo(box.x + box.w, y);
    }
    ctx.stroke();
  }
  const fontSize = rowFontSize(style.fontSize, height);
  if (fontSize !== style.fontSize) ctx.font = cssFont({ ...style, fontSize }, uiFont);
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = Math.max(1, fontSize / 11);
  const marker =
    mode === 'number' ? ctx.measureText(`${rows.length}.`).width + TEXT_PADDING : fontSize * 1.5;
  const indent = mode === 'table' ? 0 : marker;
  const room = width - indent - 2 * TEXT_PADDING;
  const left = box.x + TEXT_PADDING;
  const offset = { left: 0, center: room / 2, right: room }[style.align];
  rows.forEach((row, i) => {
    const y = box.y + (i + 0.5) * height;
    if (mode === 'bullet') {
      ctx.beginPath();
      ctx.arc(left + fontSize * 0.4, y, fontSize * 0.16, 0, Math.PI * 2);
      ctx.fill();
    } else if (mode === 'number') {
      ctx.textAlign = 'right';
      ctx.fillText(`${i + 1}.`, left + marker - TEXT_PADDING, y);
    } else if (mode === 'check') {
      const item = checkItem(row[0] ?? '');
      row[0] = item.text;
      const s = checkBoxSize(fontSize);
      ctx.beginPath();
      ctx.roundRect(left, y - s / 2, s, s, s / 5);
      if (item.checked) {
        ctx.moveTo(left + 0.2 * s, y);
        ctx.lineTo(left + 0.42 * s, y + 0.22 * s);
        ctx.lineTo(left + 0.82 * s, y - 0.22 * s);
      }
      ctx.stroke();
    }
    ctx.textAlign = style.align;
    if (room > 0)
      row.forEach((cell, j) =>
        ctx.fillText(fit(cell, room), left + indent + offset + j * width, y),
      );
  });
  ctx.restore();
}
