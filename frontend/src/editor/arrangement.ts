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
  | 'verticalGap'
  | 'row'
  | 'column';

type Axis = 'x' | 'y';
type Anchor = 0 | 0.5 | 1;
interface Entry {
  id: string;
  bounds: Bounds;
}

export const DEFAULT_GAP = 32;
export function validGap(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
}

export interface ArrangementOptions {
  gap?: number;
  avoidOverlap?: boolean;
}
const SIZE = { x: 'w', y: 'h' } as const;
const OTHER_AXIS = { x: 'y', y: 'x' } as const;
const ALIGNMENTS: Record<
  Exclude<Arrangement, 'horizontalGap' | 'verticalGap' | 'row' | 'column'>,
  { axis: Axis; anchor: Anchor }
> = {
  left: { axis: 'x', anchor: 0 },
  horizontalCenter: { axis: 'x', anchor: 0.5 },
  right: { axis: 'x', anchor: 1 },
  top: { axis: 'y', anchor: 0 },
  verticalCenter: { axis: 'y', anchor: 0.5 },
  bottom: { axis: 'y', anchor: 1 },
};

/** Конец привязанной стрелки следует за фигурой: отдельно её не выравниваем. */
export function canArrange(element: BoardElement): boolean {
  return (
    !isArrow(element) || (element.start.shapeId === undefined && element.end.shapeId === undefined)
  );
}

function positionsAlong(entries: readonly Entry[], axis: Axis) {
  return entries.map(({ id, bounds }) => ({ id, start: bounds[axis], size: bounds[SIZE[axis]] }));
}

function extent(positions: readonly { start: number; size: number }[]) {
  let first = Infinity;
  let last = -Infinity;
  let total = 0;
  for (const { start, size } of positions) {
    first = Math.min(first, start);
    last = Math.max(last, start + size);
    total += size;
  }
  return { first, last, total };
}

export function arrangementOffsets(
  command: Arrangement,
  entries: readonly Entry[],
  { gap = DEFAULT_GAP, avoidOverlap = true }: ArrangementOptions = {},
): Map<string, Point> {
  const offsets = new Map<string, Point>();
  if (!validGap(gap)) return offsets;
  const distribute = command === 'horizontalGap' || command === 'verticalGap';
  if (entries.length < (distribute ? 3 : 2)) return offsets;

  const add = (id: string, axis: Axis, shift: number) => {
    if (Math.abs(shift) < 1e-9) return;
    const offset = offsets.get(id) ?? { x: 0, y: 0 };
    offsets.set(id, { ...offset, [axis]: shift });
  };
  const align = (axis: Axis, anchor: Anchor) => {
    const positions = positionsAlong(entries, axis);
    const { first, last } = extent(positions);
    const target = first + (last - first) * anchor;
    for (const { id, start, size } of positions) add(id, axis, target - (start + size * anchor));
  };
  const orderedAlong = (axis: Axis) => {
    const across = OTHER_AXIS[axis];
    return [...entries].sort(
      (a, b) =>
        a.bounds[axis] + a.bounds[SIZE[axis]] / 2 - (b.bounds[axis] + b.bounds[SIZE[axis]] / 2) ||
        a.bounds[across] - b.bounds[across] ||
        a.id.localeCompare(b.id),
    );
  };

  if (command === 'row' || command === 'column' || distribute) {
    const axis = command === 'row' || command === 'horizontalGap' ? 'x' : 'y';
    const positions = positionsAlong(orderedAlong(axis), axis);
    const { first, last, total } = extent(positions);
    const intervals = positions.length - 1;
    const spacing = distribute ? Math.max(0, (last - first - total) / intervals) : gap;
    // Раскладка сохраняет центр выделения; распределение сохраняет его начало.
    let next = distribute ? first : (first + last - total - spacing * intervals) / 2;
    if (!distribute) align(OTHER_AXIS[axis], 0.5);
    for (const { id, start, size } of positions) {
      add(id, axis, next - start);
      next += size + spacing;
    }
  } else {
    const { axis, anchor } = ALIGNMENTS[command];
    align(axis, anchor);
    if (!avoidOverlap) return offsets;
    const across = OTHER_AXIS[axis];
    const positions = positionsAlong(orderedAlong(across), across);
    // Вычитаем накопленные ширины и зазоры. В этих координатах достаточно
    // найти ближайшую неубывающую последовательность (изотоническая регрессия).
    const blocks: { mean: number; count: number }[] = [];
    let packed = 0;
    for (const { start, size } of positions) {
      let mean = start - packed;
      let count = 1;
      for (
        let previous = blocks.at(-1);
        previous && previous.mean > mean;
        previous = blocks.at(-1)
      ) {
        blocks.pop();
        mean = (mean * count + previous.mean * previous.count) / (count + previous.count);
        count += previous.count;
      }
      blocks.push({ mean, count });
      packed += size + gap;
    }
    packed = 0;
    let index = 0;
    for (const { mean, count } of blocks) {
      for (const { id, start, size } of positions.slice(index, index + count)) {
        add(id, across, mean + packed - start);
        packed += size + gap;
      }
      index += count;
    }
  }
  return offsets;
}
