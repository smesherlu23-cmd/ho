import type { BoardElement, Bounds, Point } from '../model/types';
import { isArrow } from '../model/types';

export type Arrangement =
  | 'left'
  | 'horizontalCenter'
  | 'right'
  | 'top'
  | 'verticalCenter'
  | 'bottom'
  | 'horizontalGap'
  | 'verticalGap';

const ARRANGEMENTS: Record<Arrangement, { axis: 'x' | 'y'; anchor: 0 | 0.5 | 1 | 'gap' }> = {
  left: { axis: 'x', anchor: 0 },
  horizontalCenter: { axis: 'x', anchor: 0.5 },
  right: { axis: 'x', anchor: 1 },
  top: { axis: 'y', anchor: 0 },
  verticalCenter: { axis: 'y', anchor: 0.5 },
  bottom: { axis: 'y', anchor: 1 },
  horizontalGap: { axis: 'x', anchor: 'gap' },
  verticalGap: { axis: 'y', anchor: 'gap' },
};

/** Конец привязанной стрелки следует за фигурой: отдельно её не выравниваем. */
export function canArrange(element: BoardElement): boolean {
  return (
    !isArrow(element) || (element.start.shapeId === undefined && element.end.shapeId === undefined)
  );
}

/** Сдвиги относительно общей рамки. Если места мало, объекты встают вплотную от её начала. */
export function arrangementOffsets(
  command: Arrangement,
  entries: readonly { id: string; bounds: Bounds }[],
): Map<string, Point> {
  const { axis, anchor } = ARRANGEMENTS[command];
  const offsets = new Map<string, Point>();
  if (entries.length < (anchor === 'gap' ? 3 : 2)) return offsets;

  const dimension = axis === 'x' ? 'w' : 'h';
  const positions = entries.map(({ id, bounds }) => ({
    id,
    start: bounds[axis],
    size: bounds[dimension],
  }));
  let first = Infinity;
  let last = -Infinity;
  let totalSize = 0;
  for (const { start, size } of positions) {
    first = Math.min(first, start);
    last = Math.max(last, start + size);
    totalSize += size;
  }

  const add = (id: string, shift: number) => {
    if (shift !== 0) offsets.set(id, axis === 'x' ? { x: shift, y: 0 } : { x: 0, y: shift });
  };
  if (anchor === 'gap') {
    const gap = Math.max(0, last - first - totalSize) / (positions.length - 1);
    positions.sort((a, b) => a.start + a.size / 2 - (b.start + b.size / 2));
    let next = first;
    for (const { id, start, size } of positions) {
      add(id, next - start);
      next += size + gap;
    }
  } else {
    const target = first + (last - first) * anchor;
    for (const { id, start, size } of positions) add(id, target - (start + size * anchor));
  }
  return offsets;
}
