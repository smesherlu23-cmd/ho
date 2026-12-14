import type { ElementSource } from '../model/document';
import { isArrow, type ArrowEnd, type BoardElement } from '../model/types';

export function movePatch(el: BoardElement, dx: number, dy: number) {
  if (el.hidden || el.locked) return;
  if (!isArrow(el))
    return {
      ...(dx !== 0 && { x: el.x + dx }),
      ...(dy !== 0 && { y: el.y + dy }),
    };
  // Привязанные концы следуют за фигурой, свободные двигаются вместе со стрелкой.
  if (el.start.shapeId && el.end.shapeId) return;
  const shift = (end: ArrowEnd) => ({ x: end.x + dx, y: end.y + dy });
  return {
    ...(!el.start.shapeId && { start: shift(el.start) }),
    ...(!el.end.shapeId && { end: shift(el.end) }),
  };
}

/** Сдвигаем видимые элементы для кадра. При сетевой правке пересчитываем по свежему снимку. */
export function previewMove(
  source: ElementSource,
  ids: ReadonlySet<string>,
  dx: number,
  dy: number,
): ElementSource {
  let previous: readonly BoardElement[] | undefined;
  let list: readonly BoardElement[] = [];
  const moved = new Map<string, BoardElement>();
  function refresh() {
    const current = source.list();
    if (current === previous) return;
    previous = current;
    moved.clear();
    list = current.map((el) => {
      if (!ids.has(el.id)) return el;
      const patch = movePatch(el, dx, dy);
      if (!patch) return el;
      const next = { ...el, ...patch };
      moved.set(el.id, next);
      return next;
    });
  }
  return {
    list: () => {
      refresh();
      return list;
    },
    get: (id) => {
      refresh();
      return moved.get(id) ?? source.get(id);
    },
  };
}
