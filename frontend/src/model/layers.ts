import type { ElementSource } from './document';
import { center, containsElement, contentBounds, rotatePoint } from './geometry';
import { shapeSpec } from './shapes';
import { type BoardElement, type ShapeElement, type Bounds, type Point, isArrow } from './types';

export function layerLabel(el: BoardElement): string {
  const title = el.text.split('\n')[0]?.trim();
  if (el.layerName) return el.layerName;
  if (title) return title;
  return isArrow(el) ? 'Стрелка' : el.kind === 'path' ? 'Штрих' : shapeSpec(el.kind).label;
}

export function container(el: BoardElement): el is ShapeElement {
  return !isArrow(el) && el.kind !== 'path' && !!shapeSpec(el.kind).container;
}

export function withContents(
  source: ElementSource,
  selection: ReadonlySet<string>,
): BoardElement[] {
  const all = source.list();
  const frames = all.filter(container).filter((el) => selection.has(el.id));
  return all.filter(
    (el) =>
      !el.hidden &&
      (selection.has(el.id) ||
        frames.some(
          (frame) =>
            (!container(el) || frame.w * frame.h > el.w * el.h) &&
            containsElement(frame, el, (id) => source.get(id)),
        )),
  );
}

// Путь от внешней группы к вложенной. Группа не добавляет невидимую фигуру на холст.
export function groupKey(el: BoardElement, inside?: string) {
  const path = el.groups;
  if (!path) return;
  const depth = inside ? path.findIndex((g) => g.id === inside) + 1 : 0;
  return path[depth]?.id;
}

export function members(elements: readonly BoardElement[], id: string) {
  return elements.filter((el) => el.groups?.some((group) => group.id === id));
}

export function expandGroups(
  elements: readonly BoardElement[],
  ids: Iterable<string>,
  inside?: string,
) {
  const selected = new Set(ids);
  const groups = new Set<string>();
  for (const el of elements) {
    if (!selected.has(el.id)) continue;
    const group = groupKey(el, inside);
    if (group) groups.add(group);
  }
  for (const el of elements) {
    if (el.groups?.some((group) => groups.has(group.id))) selected.add(el.id);
    if (el.hidden || el.locked) selected.delete(el.id);
  }
  return selected;
}

export interface SelectionBox extends Bounds {
  rotation?: number;
}
export function groupBox(
  elements: readonly BoardElement[],
  lookup: ElementSource['get'],
  rotation: number,
): SelectionBox | null {
  const origin = { x: 0, y: 0 };
  const turn = (p: Point) => rotatePoint(p, origin, -rotation);
  const local = elements.map((el): BoardElement => {
    if (isArrow(el))
      return {
        ...el,
        start: { ...el.start, ...turn(el.start) },
        end: { ...el.end, ...turn(el.end) },
      };
    const c = turn(center(el));
    return { ...el, x: c.x - el.w / 2, y: c.y - el.h / 2, rotation: (el.rotation ?? 0) - rotation };
  });
  const byId = new Map(local.map((el) => [el.id, el]));
  const box = contentBounds(local, (id) => byId.get(id) ?? lookup(id));
  if (!box) return null;
  const c = rotatePoint(center(box), origin, rotation);
  return { ...box, x: c.x - box.w / 2, y: c.y - box.h / 2, rotation };
}

export function transformMember(
  el: BoardElement,
  from: SelectionBox,
  to: SelectionBox,
): Partial<BoardElement> {
  const sx = from.w ? to.w / from.w : 1,
    sy = from.h ? to.h / from.h : 1;
  const angle = (to.rotation ?? 0) - (from.rotation ?? 0);
  const move = (point: Point) => {
    const p = rotatePoint(point, center(from), -(from.rotation ?? 0));
    return rotatePoint(
      { x: to.x + (p.x - from.x) * sx, y: to.y + (p.y - from.y) * sy },
      center(to),
      to.rotation ?? 0,
    );
  };
  if (isArrow(el))
    return {
      ...(!el.start.shapeId && { start: move(el.start) }),
      ...(!el.end.shapeId && { end: move(el.end) }),
    };
  const c = move(center(el));
  // Масштабируем оси дочерней фигуры с учётом её поворота внутри группы.
  const radians = (((el.rotation ?? 0) - (from.rotation ?? 0)) * Math.PI) / 180;
  const cos = Math.cos(radians),
    sin = Math.sin(radians);
  const w = el.w * Math.hypot(sx * cos, sy * sin),
    h = el.h * Math.hypot(sx * sin, sy * cos);
  return {
    x: c.x - w / 2,
    y: c.y - h / 2,
    w,
    h,
    rotation: ((el.rotation ?? 0) + angle + 360) % 360,
  };
}

const visibleViews = new WeakMap<ElementSource, ElementSource>();
export function visiblePage(source: ElementSource): ElementSource {
  let view = visibleViews.get(source);
  if (!view) {
    let last: readonly BoardElement[] | undefined;
    let visible: readonly BoardElement[] = [];
    view = {
      list: () => {
        const next = source.list();
        if (last !== next) {
          last = next;
          visible = next.some((el) => el.hidden) ? next.filter((el) => !el.hidden) : next;
        }
        return visible;
      },
      get: (id) => source.get(id),
    };
    visibleViews.set(source, view);
  }
  return view;
}
