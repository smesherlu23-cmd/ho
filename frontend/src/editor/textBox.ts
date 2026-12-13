import type { Bounds, ShapeElement } from '../model/types';
import { cssFont, textStyleOf, type TextStyle } from '../model/style';
import { TEXT_PADDING, estimateMeasure, wrapText, type Measure } from '../model/textLayout';

export function measureFor(style: TextStyle): Measure {
  const ctx =
    typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1).getContext('2d') : null;
  if (!ctx) return estimateMeasure(style.fontSize);
  ctx.font = cssFont(
    style,
    getComputedStyle(document.documentElement).getPropertyValue('--font') || 'sans-serif',
  );
  return (text) => ctx.measureText(text).width;
}

/** У отдельного текста расширяем рамку под длинное слово и добавленные строки.
 * Рамка не уменьшается, чтобы сохранить размер, заданный вручную. */
export function growTextBox(
  el: ShapeElement,
  measure = measureFor(textStyleOf(el)),
): Partial<Bounds> {
  const style = textStyleOf(el);
  const pad = 2 * TEXT_PADDING;
  let w = el.w;
  for (const word of el.text.split(/\s+/)) w = Math.max(w, Math.ceil(measure(word)) + pad);
  const lines = wrapText(measure, el.text, w - pad);
  const h = Math.max(el.h, lines.length * style.lineHeight + pad);
  if (w === el.w && h === el.h) return {};
  return { x: el.x + (el.w - w) / 2, y: el.y + (el.h - h) / 2, w, h };
}
