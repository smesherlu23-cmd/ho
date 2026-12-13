import type { Guide } from '../editor/guides';
import type { Theme } from './scene';

export function drawGuides(
  ctx: CanvasRenderingContext2D,
  lines: Guide[],
  zoom: number,
  theme: Theme,
) {
  if (!lines.length) return;
  ctx.save();
  ctx.lineWidth = 1 / zoom;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${11 / zoom}px ${theme.fontFamily}`;
  for (const { a, b, distance } of lines) {
    ctx.strokeStyle = distance === undefined ? '#aa4ad1' : '#147bd1';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    if (distance !== undefined) {
      const offset = 4 / zoom;
      const x = a.x === b.x ? offset : 0,
        y = x ? 0 : offset;
      for (const p of [a, b]) {
        ctx.moveTo(p.x - x, p.y - y);
        ctx.lineTo(p.x + x, p.y + y);
      }
    }
    ctx.stroke();
    if (distance === undefined) continue;
    const label = String(distance);
    const w = ctx.measureText(label).width + 10 / zoom;
    const x = (a.x + b.x) / 2 + (a.x === b.x ? w / 2 + 6 / zoom : 0);
    const y = (a.y + b.y) / 2 - (a.y === b.y ? 12 / zoom : 0);
    ctx.fillStyle = '#1264ac';
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 8 / zoom, w, 16 / zoom, 4 / zoom);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(label, x, y);
  }
  ctx.restore();
}
