import { type Camera, screenToWorld } from './camera';

export const GRID_STEP = 24;

/** Шаг между видимыми точками в координатах доски. */
export function visibleGridStep(zoom: number): number {
  let step = GRID_STEP;
  while (step * zoom < 12) step *= 2;
  return step;
}

/** Рисует точечную сетку только в видимой области. */
export function drawGrid(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  width: number,
  height: number,
  color: string,
): void {
  const step = visibleGridStep(camera.zoom);
  const topLeft = screenToWorld(camera, { x: 0, y: 0 });
  const bottomRight = screenToWorld(camera, { x: width, y: height });
  const startX = Math.floor(topLeft.x / step) * step;
  const startY = Math.floor(topLeft.y / step) * step;
  const size = Math.max(1, Math.min(2, camera.zoom));

  ctx.fillStyle = color;
  for (let x = startX; x <= bottomRight.x; x += step) {
    for (let y = startY; y <= bottomRight.y; y += step) {
      const sx = (x + camera.x) * camera.zoom;
      const sy = (y + camera.y) * camera.zoom;
      ctx.fillRect(sx - size / 2, sy - size / 2, size, size);
    }
  }
}
