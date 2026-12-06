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

const DIAGRAM_GAP = 32;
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
): Map<string, Point> {
  const offsets = new Map<string, Point>();
  const distribute = command === 'horizontalGap' || command === 'verticalGap';
  if (entries.length < (distribute ? 3 : 2)) return offsets;

  const add = (id: string, axis: Axis, shift: number) => {
    if (shift === 0) return;
    const offset = offsets.get(id) ?? { x: 0, y: 0 };
    offsets.set(id, { ...offset, [axis]: shift });
  };
  const align = (axis: Axis, anchor: Anchor) => {
    const positions = positionsAlong(entries, axis);
    const { first, last } = extent(positions);
    const target = first + (last - first) * anchor;
    for (const { id, start, size } of positions) add(id, axis, target - (start + size * anchor));
  };
  const spread = (axis: Axis, minimumGap: number) => {
    const positions = positionsAlong(entries, axis);
    const { first, last, total } = extent(positions);
    const gap = Math.max(minimumGap, (last - first - total) / (positions.length - 1));
    positions.sort((a, b) => a.start + a.size / 2 - (b.start + b.size / 2));
    let next = first;
    for (const { id, start, size } of positions) {
      add(id, axis, next - start);
      next += size + gap;
    }
  };

  if (command === 'row' || command === 'column') {
    const axis = command === 'row' ? 'x' : 'y';
    align(OTHER_AXIS[axis], 0.5);
    spread(axis, DIAGRAM_GAP);
  } else if (distribute) {
    spread(command === 'horizontalGap' ? 'x' : 'y', 0);
  } else {
    const { axis, anchor } = ALIGNMENTS[command];
    align(axis, anchor);
    // На общей линии фигуры могут перекрыться. Раздвигаем их поперёк оси выравнивания,
    // сохраняя порядок и уже существующие промежутки, где это возможно.
    const across = OTHER_AXIS[axis];
    const ordered = [...entries].sort(
      (a, b) =>
        a.bounds[across] +
          a.bounds[SIZE[across]] / 2 -
          (b.bounds[across] + b.bounds[SIZE[across]] / 2) || a.bounds[axis] - b.bounds[axis],
    );
    let end = -Infinity;
    for (const { id, start, size } of positionsAlong(ordered, across)) {
      const target = start < end ? end + DIAGRAM_GAP : start;
      add(id, across, target - start);
      end = target + size;
    }
  }
  return offsets;
}
