import type { ElementSource } from './document';
import { hitTest } from './geometry';
import { shapeSpec } from './shapes';
import type { BoardElement, Point, ShapeElement } from './types';
import { isArrow } from './types';

/** Верхний элемент под точкой. tolerance — в мировых единицах. */
export function elementAt(
  source: ElementSource,
  world: Point,
  tolerance: number,
): BoardElement | undefined {
  const elements = source.list();
  const lookup = (id: string) => source.get(id);
  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i];
    if (el && !el.hidden && !el.locked && hitTest(el, world, lookup, tolerance)) return el;
  }
  return undefined;
}

/** Фигуры, к которым можно привязать стрелку: всё, кроме стрелок и рукописных штрихов. */
export function isConnectable(el: BoardElement): el is ShapeElement {
  return !isArrow(el) && el.kind !== 'path';
}

/** Можно ли отредактировать текст фигуры или подпись стрелки. */
export function hasText(el: BoardElement): boolean {
  if (isArrow(el)) return true;
  return el.kind !== 'path' && shapeSpec(el.kind).text !== 'none';
}

/** Верхняя фигура рядом с точкой, к которой можно привязать конец стрелки. */
export function bindTargetAt(
  source: ElementSource,
  world: Point,
  tolerance: number,
  exclude?: string,
): ShapeElement | undefined {
  const elements = source.list();
  const lookup = (id: string) => source.get(id);
  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i];
    if (!el || el.hidden || el.id === exclude || !isConnectable(el)) continue;
    if (hitTest(el, world, lookup, tolerance)) return el;
  }
  return undefined;
}
