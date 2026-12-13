import { contains, elementBounds, union } from '../model/geometry';
import type { ElementSource } from '../model/document';
import { container, groupKey } from '../model/layers';
import { type Bounds, type Point, isArrow } from '../model/types';

export interface Guide {
  a: Point;
  b: Point;
  distance?: number;
}
interface Target extends Bounds {
  frame: boolean;
}

export function guideTargets(
  page: ElementSource,
  skip: ReadonlySet<string>,
  inside?: string,
): Target[] {
  const targets: Target[] = [];
  const groups = new Map<string, Bounds>();
  for (const el of page.list()) {
    if (isArrow(el) || el.hidden || skip.has(el.id)) continue;
    const bounds = elementBounds(el, (id) => page.get(id));
    const key = groupKey(el, inside);
    if (key) {
      const previous = groups.get(key);
      groups.set(key, previous ? union(previous, bounds) : bounds);
    }
    if (!key || container(el)) targets.push({ ...bounds, frame: container(el) });
  }
  for (const bounds of groups.values()) targets.push({ ...bounds, frame: false });
  return targets;
}

function axisGuide(box: Bounds, targets: Target[], horizontal: boolean, zoom: number) {
  const key = horizontal ? 'x' : 'y',
    size = horizontal ? 'w' : 'h';
  const cross = horizontal ? 'y' : 'x',
    span = horizontal ? 'h' : 'w';
  const lo = box[key],
    hi = lo + box[size],
    mid = box[cross] + box[span] / 2;
  const point = (at: number, other: number) =>
    horizontal ? { x: at, y: other } : { x: other, y: at };
  let delta = Infinity;
  let line: Guide | undefined;
  let before = -Infinity,
    after = Infinity;
  let frame: Target | undefined;
  let previous: Target | undefined;
  let next: Target | undefined;
  const threshold = 4 / zoom;
  for (const other of targets) {
    const l = other[key],
      r = l + other[size];
    const start = other[cross],
      end = start + other[span];
    if (start > box[cross] + box[span] + 600 / zoom || end < box[cross] - 600 / zoom) continue;
    for (const [pos, anchor] of [
      [l, lo],
      [r, hi],
      [(l + r) / 2, (lo + hi) / 2],
      [l, hi],
      [r, lo],
    ] as const) {
      const diff = pos - anchor;
      if (Math.abs(diff) <= threshold && Math.abs(diff) < Math.abs(delta)) {
        delta = diff;
        line = {
          a: point(pos, Math.min(start, box[cross]) - 5 / zoom),
          b: point(pos, Math.max(end, box[cross] + box[span]) + 5 / zoom),
        };
      }
    }
    if (start >= box[cross] + box[span] || end <= box[cross]) continue;
    if (r <= lo && r > before) {
      before = r;
      previous = other;
    }
    if (l >= hi && l < after) {
      after = l;
      next = other;
    }
    if (other.frame && contains(other, box) && (!frame || other.w * other.h < frame.w * frame.h))
      frame = other;
  }
  if (frame) {
    before = Math.max(before, frame[key]);
    after = Math.min(after, frame[key] + frame[size]);
  }
  // Одинаковый зазор до соседей или внутренних границ экрана.
  const equal = (after + before - hi - lo) / 2;
  if (Math.abs(equal) <= threshold && Math.abs(equal) < Math.abs(delta)) {
    delta = equal;
    line = undefined;
  }
  // Продолжение ряда. Сравниваем с промежутком за ближайшим соседом,
  // не перебирая все пары на странице.
  let repeated: [number, number] | undefined;
  for (const neighbor of [previous, next]) {
    if (!neighbor) continue;
    const left = neighbor === previous;
    const near = left ? before : after;
    if (near !== (left ? neighbor[key] + neighbor[size] : neighbor[key])) continue;
    const gap = left ? lo - before : after - hi;
    if (gap * zoom >= 600) continue;
    const outer = left ? neighbor[key] : neighbor[key] + neighbor[size];
    let distance = Infinity;
    for (const other of targets) {
      if (
        other === neighbor ||
        other[cross] >= box[cross] + box[span] ||
        other[cross] + other[span] <= box[cross]
      )
        continue;
      const d = left ? outer - other[key] - other[size] : other[key] - outer;
      if (d >= 0 && d < distance) distance = d;
    }
    const diff = (distance - gap) * (left ? 1 : -1);
    if (distance > 0 && Math.abs(diff) <= threshold && Math.abs(diff) < Math.abs(delta)) {
      delta = diff;
      line = undefined;
      repeated = left ? [outer - distance, outer] : [outer, outer + distance];
    }
  }
  if (!Number.isFinite(delta)) delta = 0;
  const lines: Guide[] = line ? [line] : [];
  for (const [a, b] of [
    ...(repeated ? [repeated] : []),
    [before, lo + delta],
    [hi + delta, after],
  ] as const) {
    const length = b - a;
    if (length > 0 && length * zoom < 600)
      lines.push({ a: point(a, mid), b: point(b, mid), distance: Math.round(length * 10) / 10 });
  }
  return { delta, lines };
}

export function smartSnap(box: Bounds, targets: Target[], zoom: number) {
  const x = axisGuide(box, targets, true, zoom);
  const y = axisGuide({ ...box, x: box.x + x.delta }, targets, false, zoom);
  return { dx: x.delta, dy: y.delta, lines: [...x.lines, ...y.lines] };
}
