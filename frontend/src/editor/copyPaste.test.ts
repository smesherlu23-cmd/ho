import { describe, expect, it } from 'vitest';
import { arrows, defined, shapes } from '../testing/helpers';
import { DEFAULT_FILL, DEFAULT_PAGE, DEFAULT_STROKE, type ShapeElement } from '../model/types';
import { Editor } from './Editor';

function rectangle(id: string, x: number): ShapeElement {
  return {
    id,
    kind: 'rectangle',
    page: DEFAULT_PAGE,
    x,
    y: 0,
    w: 100,
    h: 100,
    text: id,
    stroke: DEFAULT_STROKE,
    fill: DEFAULT_FILL,
    z: 1,
  };
}

/** Редактор с двумя фигурами и стрелкой между ними, окно 1000×800 в начале координат. */
function setup() {
  const editor = new Editor();
  editor.setViewport({ width: 1000, height: 800 });
  editor.doc.add(rectangle('a', 0));
  editor.doc.add(rectangle('b', 300));
  editor.doc.add({
    id: 'link',
    kind: 'arrow',
    page: DEFAULT_PAGE,
    start: { x: 100, y: 50, shapeId: 'a' },
    end: { x: 300, y: 50, shapeId: 'b' },
    text: '',
    route: 'straight',
    startHead: 'none',
    endHead: 'arrow',
    strokeStyle: 'solid',
    stroke: DEFAULT_STROKE,
    z: 2,
  });
  return editor;
}

describe('Editor copy and paste', () => {
  it('pastes a copy next to the original, each next paste further, in one undo step each', () => {
    const editor = setup();
    editor.select(['a', 'b', 'link']);
    const copied = defined(editor.copySelection());
    expect(copied).toHaveLength(3);
    expect(copied.map((el) => el.id)).not.toContain('a');

    expect(editor.paste()).toBe(true);
    expect(editor.paste()).toBe(true);
    const [, , first, , second] = shapes(editor.doc);
    expect(first).toMatchObject({ x: 24, y: 24, text: 'a' });
    expect(second).toMatchObject({ x: 48, y: 48, text: 'a' });
    // Стрелка копии связывает копии фигур, а не оригиналы.
    const pasted = defined(arrows(editor.doc)[1]);
    expect(pasted.start.shapeId).toBe(first?.id);
    expect(editor.selection).toEqual(
      new Set(
        editor.doc
          .list()
          .slice(-3)
          .map((el) => el.id),
      ),
    );

    editor.undo();
    expect(editor.doc.list()).toHaveLength(6);
  });

  it('frees arrow ends bound to shapes that were not copied', () => {
    const editor = setup();
    editor.select(['a', 'link']);
    const [, arrow] = defined(editor.copySelection());
    expect(arrow).toMatchObject({ kind: 'arrow', end: { x: 300, y: 50 } });
    expect(arrow && 'end' in arrow && arrow.end.shapeId).toBeUndefined();
  });

  it('pastes into the middle of the window when the copied place is not visible', () => {
    const editor = setup();
    editor.select(['a']);
    const copied = defined(editor.copySelection());
    editor.setCamera({ x: -5000, y: -5000, zoom: 1 });
    editor.paste({ elements: copied });
    const pasted = defined(editor.page.get(defined([...editor.selection][0])));
    expect(pasted).toMatchObject({ x: 5000 + 500 - 50, y: 5000 + 400 - 50 });
  });

  it('pastes at the point of the context menu', () => {
    const editor = setup();
    editor.select(['b']);
    editor.copySelection();
    editor.paste({ screen: { x: 600, y: 500 } });
    const pasted = defined(editor.page.get(defined([...editor.selection][0])));
    expect(pasted).toMatchObject({ x: 550, y: 450 });
  });

  it('cuts: copies and deletes the selection', () => {
    const editor = setup();
    editor.select(['b']);
    expect(editor.cutSelection()).toHaveLength(1);
    expect(editor.page.get('b')).toBeUndefined();
    expect(editor.canPaste).toBe(true);
    editor.paste();
    expect(shapes(editor.doc).map((el) => el.text)).toEqual(['a', 'b']);
  });

  it('lets a viewer copy but not paste', () => {
    const editor = setup();
    editor.setReadOnly(true);
    editor.select(['a']);
    expect(editor.copySelection()).toHaveLength(1);
    expect(editor.canPaste).toBe(false);
    expect(editor.paste()).toBe(false);
    expect(editor.doc.list()).toHaveLength(3);
  });

  it('copies nothing without a selection and pastes nothing without a copy', () => {
    const editor = setup();
    expect(editor.copySelection()).toBeNull();
    expect(editor.canPaste).toBe(false);
    expect(editor.paste()).toBe(false);
  });
});
