import { selectionSource } from '../canvas/exportImage';
import { smartSnap } from './guides';
import { changeAxis } from '../model/tableSync';
import { describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { elementBounds, resolveArrow } from '../model/geometry';
import { BoardDocument } from '../model/document';
import { arrows, defined, fileId, shapes, takeTwo } from '../testing/helpers';
import {
  DEFAULT_FILL,
  DEFAULT_PAGE,
  DEFAULT_STICKY_FILL,
  DEFAULT_STROKE,
  type ShapeElement,
} from '../model/types';
import { Editor } from './Editor';

function drag(editor: Editor, from: [number, number], to: [number, number], shift = false) {
  editor.pointerDown({ x: from[0], y: from[1] }, { shift });
  editor.pointerMove({ x: (from[0] + to[0]) / 2, y: (from[1] + to[1]) / 2 }, { shift });
  editor.pointerMove({ x: to[0], y: to[1] }, { shift });
  editor.pointerUp();
}

function rectangle(id: string, x: number, y: number): ShapeElement {
  return {
    id,
    kind: 'rectangle',
    page: DEFAULT_PAGE,
    x,
    y,
    w: 100,
    h: 100,
    text: '',
    stroke: DEFAULT_STROKE,
    fill: DEFAULT_FILL,
    z: 1,
  };
}

describe('Editor', () => {
  it('undoes a slow gesture in one step even with long pauses', () => {
    vi.useFakeTimers();
    try {
      const editor = new Editor();
      editor.setTool('rectangle');
      editor.pointerDown({ x: 100, y: 100 });
      editor.pointerMove({ x: 130, y: 120 });
      vi.advanceTimersByTime(2000);
      editor.pointerMove({ x: 250, y: 200 });
      editor.pointerUp();
      editor.undo();
      expect(editor.doc.size).toBe(0);
      editor.redo();
      expect(editor.doc.list()).toMatchObject([{ w: 150, h: 100 }]);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each(['text', 'rectangle', 'sticky', 'arrow'] as const)(
    'leaves concurrent edits to %s untouched when closing an unchanged draft',
    (kind) => {
      const editor = new Editor();
      if (kind === 'arrow') {
        editor.setTool('arrow');
        drag(editor, [0, 0], [200, 100]);
      } else editor.doc.add({ ...rectangle('id', 0, 0), kind });
      const { id } = defined(editor.doc.list()[0]);
      editor.doc.update(id, { text: 'До' });
      editor.startEditing(id);
      expect(editor.editingText).toBe('До');
      editor.doc.update(id, { text: 'После' });
      editor.stopEditing();
      expect(editor.doc.get(id)?.text).toBe('После');
    },
  );

  it('creates a styled text block in one step and leaves no undo entry for a blank draft', () => {
    const editor = new Editor();
    for (const text of ['Сообщение', '   ']) {
      editor.setTool('text');
      editor.pointerDown({ x: 300, y: 200 });
      editor.pointerUp();
      editor.setEditingText(text);
      editor.setStyle({ fontSize: 32 });
      expect(editor.doc.list()).toHaveLength(text.trim() ? 0 : 1);
      editor.stopEditing();
    }
    expect(editor.doc.list()).toMatchObject([{ text: 'Сообщение', fontSize: 32 }]);
    editor.undo();
    expect(editor.doc.list()).toEqual([]);
    editor.redo();
    expect(editor.doc.list()).toMatchObject([{ text: 'Сообщение', fontSize: 32 }]);
  });

  it('preserves the center and zoom through hidden and resized viewports', () => {
    const editor = new Editor();
    editor.setViewport({ width: 1280, height: 720 });
    editor.setCamera({ x: -45, y: 200, zoom: 2 });
    const center = editor.viewportCenter();
    editor.setViewport({ width: 0, height: 0 });
    editor.setViewport({ width: 390, height: 844 });
    expect(editor.viewportCenter()).toEqual(center);
    expect(editor.camera.zoom).toBe(2);
  });

  it('keeps large standalone text inside its bounds and undoes the resize with the style', () => {
    const editor = new Editor();
    editor.setTool('text');
    editor.pointerDown({ x: 250, y: 200 });
    editor.pointerUp();
    editor.setEditingText('Заголовок');
    editor.stopEditing();
    const before = defined(shapes(editor.doc)[0]);
    editor.setStyle({ fontSize: 96, fontFamily: 'times' });
    const after = defined(shapes(editor.doc)[0]);
    expect(after.w).toBeGreaterThan(before.w);
    expect(after.h).toBeGreaterThanOrEqual(120);
    editor.undo();
    expect(shapes(editor.doc)[0]).toEqual(before);
  });

  it('pulls a straightened elbow around an obstacle and restores it', () => {
    const editor = new Editor();
    editor.setArrowStyle({ route: 'elbow' });
    editor.setTool('line');
    drag(editor, [0, 100], [300, 100]);
    drag(editor, [150, 100], [150, 10]);
    expect(arrows(editor.doc)[0]?.detour).toBeCloseTo(-0.3);
    editor.resetBend();
    expect(arrows(editor.doc)[0]?.detour).toBe(0);
  });

  it('moves a bend without detaching either endpoint, with undo and reset', () => {
    const editor = new Editor();
    editor.doc.add(rectangle('first', 0, 0));
    editor.doc.add(rectangle('last', 400, 200));
    editor.setArrowStyle({ route: 'elbow' });
    editor.setTool('arrow');
    drag(editor, [50, 50], [450, 250]);
    const arrow = defined(arrows(editor.doc)[0]);
    drag(editor, [250, 150], [325, 150]);
    expect(editor.doc.get(arrow.id)).toMatchObject({
      start: arrow.start,
      end: arrow.end,
      elbowPosition: 0.75,
    });
    editor.undo();
    expect(editor.doc.get(arrow.id)).not.toHaveProperty('elbowPosition');
    editor.redo();
    editor.resetBend();
    expect(editor.doc.get(arrow.id)).toMatchObject({ elbowPosition: 0.5 });
  });

  it('drags a curve across the chord and keeps its label formatting in a copy', () => {
    const editor = new Editor();
    editor.setArrowStyle({ route: 'curve' });
    editor.setTool('line');
    drag(editor, [0, 100], [300, 100]);
    drag(editor, [150, 40], [150, 190]);
    const arrow = defined(arrows(editor.doc)[0]);
    expect(arrow.curvature).toBeCloseTo(0.3);
    editor.startEditing(arrow.id);
    editor.setEditingText('Готово');
    editor.stopEditing();
    editor.setStyle({ fontSize: 27, fontFamily: 'times' });
    editor.keyDown({ ctrl: true, key: 'и', code: 'KeyB' });
    editor.duplicateSelection();
    expect(arrows(editor.doc)[1]).toMatchObject({
      curvature: 0.3,
      route: 'curve',
      fontSize: 27,
      fontFamily: 'times',
      bold: true,
      text: 'Готово',
    });
  });

  it('snaps free lines to 45 degrees only while Shift is held', () => {
    const editor = new Editor();
    editor.setTool('line');
    drag(editor, [0, 0], [100, 8], true);
    expect(arrows(editor.doc)[0]?.end.y).toBeCloseTo(0);
  });

  it('snaps a dragged group to visible dots at low zoom and preserves Shift-click', () => {
    const editor = new Editor();
    editor.doc.add(rectangle('a', -73, 9));
    editor.doc.add(rectangle('b', 140, 62));
    editor.selectAll();
    editor.setCamera({ x: 100, y: 30, zoom: 0.25 });
    // 48 world units per visible dot at 25%. Grab the first block away from its corner.
    const start = { x: 18, y: 20 };
    editor.pointerDown(start, { shift: true });
    editor.pointerMove({ x: 23, y: 27 }, { shift: true });
    editor.pointerUp();
    expect(editor.doc.get('a')).toMatchObject({ x: -48, y: 48 });
    expect(editor.doc.get('b')).toMatchObject({ x: 165, y: 101 });
    editor.undo();
    expect(editor.doc.get('a')).toMatchObject({ x: -73, y: 9 });
    expect(editor.doc.get('b')).toMatchObject({ x: 140, y: 62 });
    editor.pointerDown(start, { shift: true });
    editor.pointerMove({ x: 19, y: 21 }, { shift: true });
    editor.pointerUp();
    expect([...editor.selection]).toEqual(['b']);
    expect(editor.doc.get('a')).toMatchObject({ x: -73, y: 9 });
  });

  it('aligns connected blocks on a common edge without overlapping them', () => {
    const editor = new Editor();
    editor.doc.add({ ...rectangle('a', 0, 30), w: 80, h: 40 });
    editor.doc.add({ ...rectangle('b', 180, 0), w: 120 });
    editor.setTool('arrow');
    drag(editor, [40, 50], [240, 50]);
    const arrow = defined(arrows(editor.doc)[0]);
    expect(arrow.start.shapeId).toBe('a');
    expect(arrow.end.shapeId).toBe('b');
    editor.selectAll();

    editor.arrangeSelection('left');

    expect(editor.doc.get('a')).toMatchObject({ x: 0, y: -21 });
    expect(editor.doc.get('b')).toMatchObject({ x: 0, y: 51 });
    expect(editor.doc.get(arrow.id)).toEqual(arrow);
    editor.undo();
    expect(editor.doc.get('a')).toMatchObject({ x: 0, y: 30 });
    expect(editor.doc.get('b')).toMatchObject({ x: 180, y: 0 });
  });

  it.each([
    ['row', { x: -46, y: 35 }, { x: 66, y: 5 }],
    ['column', { x: 30, y: -31 }, { x: 10, y: 41 }],
  ] as const)('lays out two differently sized objects as a %s', (command, first, second) => {
    const editor = new Editor();
    editor.doc.add({ ...rectangle('a', 0, 0), w: 80, h: 40 });
    editor.doc.add({ ...rectangle('b', 20, 10), w: 120 });
    editor.selectAll();
    editor.arrangeSelection(command);
    expect(editor.doc.get('a')).toMatchObject(first);
    expect(editor.doc.get('b')).toMatchObject(second);
  });

  it('only moves the requested axis when collision avoidance is off', () => {
    const editor = new Editor();
    editor.doc.add(rectangle('a', -40, 10));
    editor.doc.add(rectangle('b', 50, 20));
    editor.selectAll();
    editor.arrangeSelection('right', { avoidOverlap: false });
    expect(editor.doc.get('a')).toMatchObject({ x: 50, y: 10 });
    expect(editor.doc.get('b')).toMatchObject({ x: 50, y: 20 });
  });

  it('resolves a chain of collisions locally and keeps the distant block fixed', () => {
    const editor = new Editor();
    for (const [i, y] of [0, 10, 20, 600].entries()) {
      editor.doc.add(rectangle(String(i), i * 120, y));
    }
    editor.selectAll();
    editor.arrangeSelection('left', { gap: 12 });
    for (const [i, y] of [-102, 10, 122, 600].entries()) {
      expect(editor.doc.get(String(i))).toMatchObject({ x: 0, y });
    }
    const update = vi.fn();
    editor.doc.doc.on('update', update);
    editor.arrangeSelection('left', { gap: 12 });
    expect(update).not.toHaveBeenCalled();
  });

  it('distributes objects of different sizes by equal gaps and leaves bound arrows attached', () => {
    const editor = new Editor();
    editor.doc.add({ ...rectangle('a', 0, 0), w: 40 });
    editor.doc.add({ ...rectangle('b', 60, 200), w: 60 });
    editor.doc.add({ ...rectangle('c', 300, 60), w: 80 });
    editor.setTool('arrow');
    drag(editor, [15, 50], [90, 250]);
    const arrow = defined(arrows(editor.doc)[0]);
    expect(arrow.start.shapeId).toBe('a');
    expect(arrow.end.shapeId).toBe('b');
    editor.selectAll();

    editor.arrangeSelection('horizontalGap');

    expect(editor.doc.get('a')).toMatchObject({ x: 0 });
    expect(editor.doc.get('b')).toMatchObject({ x: 140, y: 200 });
    expect(editor.doc.get('c')).toMatchObject({ x: 300 });
    expect(editor.doc.get(arrow.id)).toEqual(arrow);
  });

  it('packs overlapping objects from the leading edge and leaves them in place on repeat', () => {
    const editor = new Editor();
    editor.doc.add({ ...rectangle('wide', 0, 0), w: 500 });
    editor.doc.add({ ...rectangle('middle', 150, 0), w: 80 });
    editor.doc.add(rectangle('right', 360, 0));
    editor.selectAll();

    editor.arrangeSelection('horizontalGap');

    expect(editor.doc.get('middle')).toMatchObject({ x: 0 });
    expect(editor.doc.get('wide')).toMatchObject({ x: 80 });
    expect(editor.doc.get('right')).toMatchObject({ x: 580 });
    const update = vi.fn();
    editor.doc.doc.on('update', update);
    editor.arrangeSelection('horizontalGap');
    expect(update).not.toHaveBeenCalled();
    editor.undo();
    expect(editor.doc.get('middle')).toMatchObject({ x: 150 });
    expect(editor.doc.get('wide')).toMatchObject({ x: 0 });
    expect(editor.doc.get('right')).toMatchObject({ x: 360 });
  });

  it('centers objects on the group and keeps selected contents inside their frame', () => {
    const editor = new Editor();
    editor.doc.add({ ...rectangle('frame', 0, 0), kind: 'frame', w: 200, h: 200 });
    editor.doc.add({ ...rectangle('inside', 20, 30), w: 30, h: 40 });
    editor.doc.add(rectangle('outside', 400, 50));
    editor.selectAll();
    expect(editor.getState().arrangeableCount).toBe(2);

    editor.arrangeSelection('horizontalCenter');

    expect(editor.doc.get('frame')).toMatchObject({ x: 150 });
    expect(editor.doc.get('inside')).toMatchObject({ x: 170, y: -61 });
    expect(editor.doc.get('outside')).toMatchObject({ x: 200 });
  });

  it('applies a batch of pointer positions as one document change', () => {
    const editor = new Editor();
    editor.doc.add(rectangle('a', 0, 0));
    editor.pointerDown({ x: 50, y: 50 });
    const updates = vi.fn();
    editor.doc.doc.on('update', updates);
    editor.pointerMoves([60, 70, 80, 90, 100].map((x) => ({ x, y: 50 })));
    expect(updates).toHaveBeenCalledTimes(1);
    expect(editor.doc.get('a')).toMatchObject({ x: 50, y: 0 });
    editor.pointerUp();
  });

  it('keeps every point of a batch while drawing a stroke', () => {
    const editor = new Editor();
    editor.setSmartDrawing(false);
    editor.setTool('pen');
    editor.pointerDown({ x: 0, y: 0 });
    editor.pointerMoves([10, 20, 30].map((x) => ({ x, y: x })));
    expect(editor.stroke).toHaveLength(4);
    editor.pointerUp();
  });

  it('ignores an empty batch', () => {
    const editor = new Editor();
    const listener = vi.fn();
    editor.subscribe(listener);
    editor.pointerMoves([]);
    expect(listener).not.toHaveBeenCalled();
  });

  it('creates a rectangle by dragging and selects it', () => {
    const editor = new Editor();
    editor.setTool('rectangle');
    drag(editor, [100, 100], [260, 180]);
    const rect = defined(shapes(editor.doc)[0]);
    expect(rect).toMatchObject({ kind: 'rectangle', x: 100, y: 100, w: 160, h: 80 });
    expect(editor.tool).toBe('select');
    expect([...editor.selection]).toEqual([rect.id]);
  });

  it('creates a default-size shape on a click', () => {
    const editor = new Editor();
    editor.setTool('ellipse');
    editor.pointerDown({ x: 200, y: 200 });
    editor.pointerUp();
    expect(shapes(editor.doc)[0]).toMatchObject({ x: 140, y: 140, w: 120, h: 120 });
  });

  it('creates the new shapes with their own defaults', () => {
    const editor = new Editor();
    for (const [tool, x] of [
      ['rounded', 0],
      ['triangle', 300],
      ['sticky', 600],
    ] as const) {
      editor.setTool(tool);
      editor.pointerDown({ x, y: 0 });
      editor.pointerUp();
    }
    const [rounded, triangle, sticky] = shapes(editor.doc);
    expect(rounded).toMatchObject({ kind: 'rounded', w: 160, h: 80 });
    expect(triangle).toMatchObject({ kind: 'triangle', w: 140, h: 120 });
    expect(sticky).toMatchObject({ kind: 'sticky', w: 160, h: 160, fill: DEFAULT_STICKY_FILL });
  });

  it('draws elbow arrows and switches selected arrows in one undo step', () => {
    const editor = new Editor();
    editor.setArrowStyle({ route: 'elbow' });
    editor.setTool('arrow');
    drag(editor, [0, 0], [200, 100]);
    editor.setArrowStyle({ route: 'straight' });
    editor.setTool('arrow');
    drag(editor, [0, 300], [200, 400]);
    const [elbow, straight] = takeTwo(arrows(editor.doc));
    expect(elbow.route).toBe('elbow');
    expect(straight.route).toBe('straight');

    editor.select([elbow.id, straight.id]);
    expect(editor.getState().selectionStyle).toMatchObject({ route: null, endHead: 'arrow' });
    editor.setStyle({ route: 'elbow' });
    expect(arrows(editor.doc).map((a) => a.route)).toEqual(['elbow', 'elbow']);
    expect(editor.getState().selectionStyle?.route).toBe('elbow');
    editor.undo();
    expect(arrows(editor.doc).map((a) => a.route)).toEqual(['elbow', 'straight']);

    editor.select([]);
    expect(editor.getState().selectionStyle).toBeNull();
  });

  it('draws new arrows with the chosen heads and line, and remembers a restyle of selected ones', () => {
    const editor = new Editor();
    editor.setArrowStyle({ startHead: 'diamond', endHead: 'open', strokeStyle: 'dashDot' });
    editor.setTool('arrow');
    drag(editor, [0, 0], [200, 0]);
    const arrow = defined(arrows(editor.doc)[0]);
    expect(arrow).toMatchObject({
      startHead: 'diamond',
      endHead: 'open',
      strokeStyle: 'dashDot',
      text: '',
    });

    const before = editor.getState().selectionStyle;
    editor.pointerMove({ x: 5, y: 5 });
    // Пока оформление выделенного то же, состояние отдаёт тот же объект.
    expect(editor.getState().selectionStyle).toBe(before);
    editor.setStyle({ endHead: 'triangle', strokeWidth: 3 });
    expect(editor.doc.get(arrow.id)).toMatchObject({
      endHead: 'triangle',
      startHead: 'diamond',
      strokeWidth: 3,
    });
    expect(editor.arrowStyle).toMatchObject({ endHead: 'triangle', strokeStyle: 'dashDot' });
  });

  it('draws simple lines without heads, keeping the heads chosen for arrows', () => {
    const editor = new Editor();
    editor.setArrowStyle({ strokeStyle: 'dotted', route: 'elbow' });
    expect(editor.keyDown({ key: 'l', code: 'KeyL' })).toBe(true);
    expect(editor.tool).toBe('line');
    drag(editor, [0, 0], [200, 80]);
    expect(defined(arrows(editor.doc)[0])).toMatchObject({
      startHead: 'none',
      endHead: 'none',
      strokeStyle: 'dotted',
      route: 'elbow',
    });
    expect(editor.tool).toBe('select');
    expect(editor.arrowStyle.endHead).toBe('arrow');
  });

  it('restyles each selected element only with what it has, in one undo step', () => {
    const editor = new Editor();
    editor.setTool('rectangle');
    drag(editor, [0, 0], [100, 100]);
    editor.setTool('arrow');
    drag(editor, [300, 0], [400, 0]);
    const rect = defined(shapes(editor.doc)[0]);
    const arrow = defined(arrows(editor.doc)[0]);
    editor.select([rect.id, arrow.id]);

    const style = editor.getState().selectionStyle;
    expect(style).toMatchObject({ stroke: DEFAULT_STROKE, fill: DEFAULT_FILL, fontSize: 16 });
    expect(style?.route).toBe('straight');
    editor.setStyle({ fill: '#d6e8fa', stroke: '#1971c2', bold: true, endHead: 'open' });
    expect(editor.doc.get(rect.id)).toMatchObject({
      fill: '#d6e8fa',
      stroke: '#1971c2',
      bold: true,
    });
    expect(editor.doc.get(arrow.id)).toMatchObject({ stroke: '#1971c2', endHead: 'open' });
    expect(editor.doc.get(arrow.id)).not.toHaveProperty('fill');
    expect(editor.doc.get(arrow.id)).not.toHaveProperty('bold');

    editor.undo();
    expect(editor.doc.get(rect.id)).toMatchObject({ fill: DEFAULT_FILL, stroke: DEFAULT_STROKE });
    expect(editor.doc.get(arrow.id)).toMatchObject({ stroke: DEFAULT_STROKE, endHead: 'arrow' });
  });

  it('does not restyle anything for a viewer', () => {
    const editor = new Editor();
    editor.setTool('rectangle');
    drag(editor, [0, 0], [100, 100]);
    const rect = defined(shapes(editor.doc)[0]);
    editor.select([rect.id]);
    editor.setReadOnly(true);
    editor.setStyle({ fill: '#d6e8fa' });
    expect(editor.doc.get(rect.id)).toMatchObject({ fill: DEFAULT_FILL });
  });

  it('edits the label of an arrow on double click', () => {
    const editor = new Editor();
    editor.setTool('arrow');
    drag(editor, [0, 0], [200, 0]);
    const arrow = defined(arrows(editor.doc)[0]);
    editor.select([]);
    editor.doubleClick({ x: 100, y: 1 });
    expect(editor.editingId).toBe(arrow.id);
    editor.setEditingText('HTTPS');
    editor.stopEditing();
    expect(editor.doc.get(arrow.id)).toMatchObject({ text: 'HTTPS' });
    // По подписи теперь тоже можно попасть, даже если она шире линии.
    expect(editor.elementAt({ x: 100, y: 8 })?.id).toBe(arrow.id);
  });

  it('moves the selection and undoes the whole drag in one step', () => {
    const editor = new Editor();
    editor.setTool('rectangle');
    drag(editor, [0, 0], [100, 100]);
    drag(editor, [50, 50], [150, 80]);
    expect(shapes(editor.doc)[0]).toMatchObject({ x: 100, y: 30 });
    editor.undo();
    expect(shapes(editor.doc)[0]).toMatchObject({ x: 0, y: 0 });
  });

  it('respects zoom when converting pointer positions', () => {
    const editor = new Editor();
    editor.setCamera({ x: 0, y: 0, zoom: 2 });
    editor.setTool('rectangle');
    drag(editor, [100, 100], [300, 200]);
    expect(shapes(editor.doc)[0]).toMatchObject({ x: 50, y: 50, w: 100, h: 50 });
  });

  it('resizes from a corner handle', () => {
    const editor = new Editor();
    editor.setTool('rectangle');
    drag(editor, [0, 0], [100, 100]);
    drag(editor, [100, 100], [150, 120]);
    expect(shapes(editor.doc)[0]).toMatchObject({ x: 0, y: 0, w: 150, h: 120 });
  });

  it('keeps the proportions of a picture unless Shift is held', () => {
    const editor = new Editor();
    const file = { id: fileId(1), name: 'схема.png', size: 10, type: 'image/png' };
    editor.insert([
      {
        id: 'p',
        kind: 'image',
        page: editor.pageId,
        x: 0,
        y: 0,
        w: 200,
        h: 100,
        text: '',
        stroke: DEFAULT_STROKE,
        fill: DEFAULT_FILL,
        z: 1,
        file,
      },
    ]);
    drag(editor, [200, 100], [300, 110]);
    expect(shapes(editor.doc)[0]).toMatchObject({ w: 300, h: 150 });
    drag(editor, [300, 150], [320, 300], true);
    expect(shapes(editor.doc)[0]).toMatchObject({ w: 320, h: 300 });
  });

  it('finds the file under the pointer and inserts elements as one undo step', () => {
    const editor = new Editor();
    editor.setViewport({ width: 800, height: 600 });
    expect(editor.viewportCenter()).toEqual({ x: 400, y: 300 });
    const file = { id: fileId(1), name: 'план.pdf', size: 10, type: 'application/octet-stream' };
    const card = {
      id: 'c',
      kind: 'file' as const,
      page: editor.pageId,
      x: 0,
      y: 0,
      w: 260,
      h: 72,
      text: '',
      stroke: DEFAULT_STROKE,
      fill: DEFAULT_FILL,
      z: 1,
      file,
    };
    editor.insert([card, { ...card, id: 'elsewhere', page: 'other', x: 400 }]);
    expect([...editor.selection]).toEqual(['c']);
    expect(editor.attachmentAt({ x: 100, y: 30 })).toEqual(file);
    expect(editor.attachmentAt({ x: 600, y: 400 })).toBeUndefined();
    // Двойной щелчок по вложению не открывает ввод текста: у карточки его нет.
    editor.doubleClick({ x: 100, y: 30 });
    expect(editor.editingId).toBeNull();

    editor.undo();
    expect(editor.doc.size).toBe(0);
    editor.setReadOnly(true);
    editor.insert([card]);
    expect(editor.doc.size).toBe(0);
  });

  it('zooms around the middle of the window and shows the whole page or the selection', () => {
    const editor = new Editor();
    editor.setViewport({ width: 1000, height: 800 });
    editor.zoomBy(2);
    expect(editor.camera.zoom).toBe(2);
    expect(editor.viewportCenter()).toEqual({ x: 500, y: 400 });
    editor.resetZoom();
    expect(editor.camera.zoom).toBe(1);

    editor.centerOn({ x: 0, y: 0 });
    expect(editor.viewportCenter()).toEqual({ x: 0, y: 0 });

    // На пустой странице показывать нечего, и камера не меняется.
    const before = editor.camera;
    editor.zoomToFit();
    expect(editor.zoomToSelection()).toBe(false);
    expect(editor.camera).toBe(before);

    editor.setCamera({ x: 0, y: 0, zoom: 1 });
    editor.setTool('rectangle');
    drag(editor, [0, 0], [100, 100]);
    editor.setTool('rectangle');
    drag(editor, [2900, 2000], [3000, 2100]);
    editor.zoomToFit();
    expect(editor.camera.zoom).toBeCloseTo(Math.min(904 / 3000, 704 / 2100));
    expect(editor.zoomToSelection()).toBe(true);
    expect(editor.viewportCenter().x).toBeCloseTo(2950);
  });

  it('places a comment pin with one click without changing the board', () => {
    const editor = new Editor();
    editor.setTool('rectangle');
    drag(editor, [0, 0], [100, 100]);
    const rect = defined(shapes(editor.doc)[0]);
    const placed = vi.fn();
    const stop = editor.onPlaceComment(placed);

    editor.setTool('comment');
    expect(editor.selection.size).toBe(0);
    editor.pointerDown({ x: 50, y: 40 });
    // Метка встаёт, когда кнопку отпускают: к этому времени браузер уже передвинул фокус,
    // и поле нового обсуждения его не потеряет.
    expect(placed).not.toHaveBeenCalled();
    editor.pointerUp();
    expect(placed).toHaveBeenCalledExactlyOnceWith({
      page: DEFAULT_PAGE,
      point: { x: 50, y: 40 },
      element: rect,
    });
    // После метки снова выбрано выделение: следующий щелчок не ставит вторую.
    expect(editor.tool).toBe('select');
    expect(editor.selection.size).toBe(0);
    expect(editor.doc.list()).toEqual([rect]);

    editor.setTool('comment');
    editor.pointerDown({ x: 400, y: 400 });
    editor.pointerUp();
    expect(placed).toHaveBeenLastCalledWith({
      page: DEFAULT_PAGE,
      point: { x: 400, y: 400 },
      element: undefined,
    });

    stop();
    editor.setTool('comment');
    editor.pointerDown({ x: 400, y: 400 });
    editor.pointerUp();
    expect(placed).toHaveBeenCalledTimes(2);
  });

  it('shows a point of a page, moving the camera only when the point is hidden', () => {
    const editor = new Editor();
    // Окно ещё не показано: страница открывается, а камера ждёт.
    editor.showPoint(DEFAULT_PAGE, { x: 5000, y: 5000 });
    expect(editor.camera).toEqual({ x: 0, y: 0, zoom: 1 });

    editor.setViewport({ width: 1000, height: 800 });
    editor.showPoint(DEFAULT_PAGE, { x: 500, y: 400 });
    expect(editor.camera).toEqual({ x: 0, y: 0, zoom: 1 });
    // У самого края точку тоже видно плохо.
    editor.showPoint(DEFAULT_PAGE, { x: 980, y: 400 });
    expect(editor.viewportCenter()).toEqual({ x: 980, y: 400 });

    const second = editor.doc.addPage('Вторая');
    editor.showPoint(second, { x: -2000, y: 300 });
    expect(editor.pageId).toBe(second);
    expect(editor.viewportCenter()).toEqual({ x: -2000, y: 300 });

    const camera = editor.camera;
    editor.showPoint('deleted-page', { x: 0, y: 0 });
    expect(editor.pageId).toBe(second);
    expect(editor.camera).toBe(camera);
  });

  it('reveals the content of a loaded page until the camera has been placed', () => {
    const editor = new Editor();
    // Смотреть не на что или окно ещё не показано: камера ждёт.
    editor.revealContent();
    editor.doc.add(rectangle('far', 3000, 2000));
    editor.revealContent();
    expect(editor.camera).toEqual({ x: 0, y: 0, zoom: 1 });

    editor.setViewport({ width: 800, height: 600 });
    editor.revealContent();
    expect(editor.viewportCenter()).toEqual({ x: 3050, y: 2050 });
    expect(editor.camera.zoom).toBe(1);

    // Камеру уже поставили: новое содержимое её не двигает.
    editor.doc.add(rectangle('farther', 9000, 2000));
    editor.revealContent();
    expect(editor.viewportCenter()).toEqual({ x: 3050, y: 2050 });
  });

  it('does not move the camera once the user starts working with the board', () => {
    const editor = new Editor();
    editor.setViewport({ width: 800, height: 600 });
    editor.pointerDown({ x: 10, y: 10 });
    editor.pointerUp();
    editor.doc.add(rectangle('far', 3000, 2000));
    editor.revealContent();
    expect(editor.camera).toEqual({ x: 0, y: 0, zoom: 1 });
  });

  it('opens a page for the first time showing all of it and returning keeps its camera', () => {
    const editor = new Editor();
    editor.setViewport({ width: 800, height: 600 });
    const page = editor.doc.addPage('Контейнеры');
    editor.doc.add({ ...rectangle('far', 3000, 2000), page });
    editor.setPage(page);
    expect(editor.viewportCenter()).toEqual({ x: 3050, y: 2050 });

    editor.setCamera({ x: 0, y: 0, zoom: 2 });
    editor.setPage(DEFAULT_PAGE);
    expect(editor.camera).toEqual({ x: 0, y: 0, zoom: 1 });
    editor.setPage(page);
    expect(editor.camera).toEqual({ x: 0, y: 0, zoom: 2 });
  });

  it('selects shapes fully inside the marquee', () => {
    const editor = new Editor();
    for (const x of [0, 200, 400]) {
      editor.setTool('rectangle');
      drag(editor, [x, 0], [x + 100, 100]);
    }
    editor.select([]);
    drag(editor, [-10, -10], [320, 120]);
    expect(editor.selection.size).toBe(2);
    expect(editor.marquee).toBeNull();
  });

  it('rotates about the centre, updates hit testing and resizes along the rotated axes', () => {
    const editor = new Editor();
    editor.doc.add({ ...rectangle('a', 100, 100), w: 200 });
    editor.select(['a']);
    drag(editor, [200, 70], [280, 155], true);
    expect(editor.getState().rotation).toBe(90);
    expect(editor.elementAt({ x: 200, y: 65 })?.id).toBe('a');
    expect(editor.elementAt({ x: 110, y: 150 })).toBeUndefined();
    const shape = defined(shapes(editor.doc)[0]);
    const bounds = elementBounds(shape, () => undefined);
    expect(bounds.x).toBeCloseTo(150);
    expect(bounds.y).toBeCloseTo(50);
    expect(bounds.w).toBeCloseTo(100);
    expect(bounds.h).toBeCloseTo(200);
    drag(editor, [200, 250], [200, 300]);
    expect(editor.doc.get('a')).toMatchObject({ x: 75, y: 125, w: 250, h: 100, rotation: 90 });
    editor.undo();
    expect(editor.doc.get('a')).toEqual(shape);
    editor.undo();
    expect(editor.getState().rotation).toBe(0);
  });

  it('keeps the visible endpoints when detaching a link from a rotated shape', () => {
    const editor = new Editor();
    editor.doc.add({ ...rectangle('a', 0, 0), w: 200 });
    editor.setTool('arrow');
    drag(editor, [100, 50], [400, 50]);
    const arrow = defined(arrows(editor.doc)[0]);
    editor.select(['a']);
    editor.setRotation(-270);
    const shown = resolveArrow(arrow, (id) => editor.doc.get(id));
    expect(shown.start.x).toBeCloseTo(150);
    expect(shown.start.y).toBeCloseTo(50);
    editor.select([arrow.id]);
    editor.detachArrow();
    expect(editor.getState().canDetach).toBe(false);
    expect(editor.doc.get(arrow.id)).toEqual({ ...arrow, ...shown });
    editor.undo();
    expect(editor.doc.get(arrow.id)).toEqual(arrow);
  });

  it.each(['line', 'arrow'] as const)(
    'supports free endpoints and temporary Alt for %s',
    (tool) => {
      const editor = new Editor();
      editor.doc.add(rectangle('a', 0, 0));
      editor.doc.add(rectangle('b', 300, 0));
      editor.setAutoBind(false);
      editor.setTool(tool);
      drag(editor, [30, 30], [340, 30]);
      const first = defined(arrows(editor.doc)[0]);
      expect(first.start).toEqual({ x: 30, y: 30 });
      expect(first.end).toEqual({ x: 340, y: 30 });
      editor.setAutoBind(true);
      editor.setTool(tool);
      editor.pointerDown({ x: 40, y: 60 }, { alt: true });
      editor.pointerMove({ x: 360, y: 60 });
      editor.pointerUp();
      const second = defined(arrows(editor.doc)[1]);
      expect(second.start).toEqual({ x: 40, y: 60 });
      expect(second.end.shapeId).toBe('b');
      editor.pointerDown(resolveArrow(second, (id) => editor.doc.get(id)).end);
      editor.pointerMove({ x: 310, y: 60 });
      editor.updateArrowEnd(true);
      editor.pointerUp();
      expect(defined(arrows(editor.doc)[1]).end).toEqual({ x: 310, y: 60 });
    },
  );

  it('binds an arrow to the shapes it starts and ends on', () => {
    const editor = new Editor();
    editor.setTool('rectangle');
    drag(editor, [0, 0], [100, 100]);
    editor.setTool('rectangle');
    drag(editor, [300, 0], [400, 100]);
    const [a, b] = takeTwo(shapes(editor.doc));
    editor.setTool('arrow');
    drag(editor, [50, 50], [350, 50]);
    const arrow = defined(arrows(editor.doc)[0]);
    expect(arrow.start.shapeId).toBe(a.id);
    expect(arrow.end.shapeId).toBe(b.id);

    // Стрелка едет вслед за фигурой.
    editor.select([b.id]);
    drag(editor, [350, 50], [350, 250]);
    expect(arrows(editor.doc)[0]?.end.shapeId).toBe(b.id);
  });

  it.each(['arrow', 'line'] as const)(
    'unbinds and reattaches one end of an existing %s',
    (tool) => {
      const editor = new Editor();
      editor.doc.add(rectangle('a', 0, 0));
      editor.doc.add(rectangle('b', 300, 0));
      editor.setTool(tool);
      drag(editor, [50, 50], [350, 50]);
      editor.setAutoBind(false);
      editor.toggleBinding('start');
      expect(editor.getState()).toMatchObject({ startBinding: 'near', endBinding: 'bound' });
      expect(defined(arrows(editor.doc)[0]).start).toEqual({ x: 100, y: 50 });
      editor.toggleBinding('start');
      expect(defined(arrows(editor.doc)[0]).start.shapeId).toBe('a');
      editor.undo();
      expect(editor.getState().startBinding).toBe('near');
    },
  );

  it('drops an arrow that was only clicked', () => {
    const editor = new Editor();
    editor.setTool('arrow');
    editor.pointerDown({ x: 10, y: 10 });
    editor.pointerUp();
    expect(editor.doc.size).toBe(0);
  });

  it('deletes, duplicates and selects all from the keyboard', () => {
    const editor = new Editor();
    editor.setTool('rectangle');
    drag(editor, [0, 0], [100, 100]);
    expect(editor.keyDown({ key: 'd', code: 'KeyD', ctrl: true })).toBe(true);
    expect(editor.doc.size).toBe(2);
    editor.keyDown({ key: 'a', code: 'KeyA', ctrl: true });
    expect(editor.selection.size).toBe(2);
    editor.keyDown({ key: 'Delete' });
    expect(editor.doc.size).toBe(0);
    editor.keyDown({ key: 'z', code: 'KeyZ', ctrl: true });
    expect(editor.doc.size).toBe(2);
  });

  it('edits text and removes an empty text element', () => {
    const editor = new Editor();
    editor.setTool('text');
    editor.pointerDown({ x: 100, y: 100 });
    editor.pointerUp();
    expect(editor.editingId).not.toBeNull();
    editor.stopEditing();
    expect(editor.doc.size).toBe(0);

    editor.setTool('rectangle');
    drag(editor, [0, 0], [100, 100]);
    editor.doubleClick({ x: 50, y: 50 });
    editor.setEditingText('База данных');
    editor.stopEditing();
    expect(shapes(editor.doc)[0]?.text).toBe('База данных');
  });

  it('selects what is under the pointer before the context menu opens', () => {
    const editor = new Editor();
    editor.setTool('rectangle');
    drag(editor, [0, 0], [100, 100]);
    editor.setTool('rectangle');
    drag(editor, [200, 0], [300, 100]);
    const [first, second] = shapes(editor.doc).map((el) => el.id);
    editor.select([defined(first), defined(second)]);

    // Щелчок по выделенному оставляет всё выделение: меню действует на него.
    editor.contextMenu({ x: 50, y: 50 });
    expect(editor.selection).toEqual(new Set([first, second]));
    // Щелчок по другому элементу выделяет только его, по пустому месту — снимает выделение.
    editor.select([defined(first)]);
    editor.contextMenu({ x: 250, y: 50 });
    expect(editor.selection).toEqual(new Set([second]));
    editor.contextMenu({ x: 500, y: 500 });
    expect(editor.selection.size).toBe(0);

    // Начатый ввод сохраняется, а инструмент сменяется на выделение.
    editor.startEditing(defined(first));
    editor.setEditingText('Сервер');
    editor.setTool('ellipse');
    editor.contextMenu({ x: 50, y: 50 });
    expect(editor.editingId).toBeNull();
    expect(editor.tool).toBe('select');
    expect(shapes(editor.doc)[0]?.text).toBe('Сервер');
    expect(editor.selection).toEqual(new Set([first]));
  });

  it('opens typing right away on a new sticky note, which stays even when left empty', () => {
    const editor = new Editor();
    editor.setTool('sticky');
    drag(editor, [0, 0], [150, 150]);
    const sticky = defined(shapes(editor.doc)[0]);
    expect(editor.editingId).toBe(sticky.id);
    editor.stopEditing();
    expect(editor.doc.size).toBe(1);

    // Остальные фигуры чаще ставят без подписи: ввод не открывается.
    editor.setTool('rectangle');
    drag(editor, [200, 0], [300, 100]);
    expect(editor.editingId).toBeNull();
  });

  it('saves the typed text however editing ends', () => {
    const editor = new Editor();
    editor.setTool('rectangle');
    drag(editor, [0, 0], [100, 100]);
    const rect = defined(shapes(editor.doc)[0]);

    // Щелчок по пустому месту доски.
    editor.startEditing(rect.id);
    editor.setEditingText('API');
    editor.pointerDown({ x: 500, y: 500 });
    editor.pointerUp();
    expect(editor.doc.get(rect.id)).toMatchObject({ text: 'API' });

    // Переход к редактированию другой фигуры.
    editor.setTool('ellipse');
    drag(editor, [200, 0], [300, 100]);
    const ellipse = defined(shapes(editor.doc)[1]);
    editor.startEditing(rect.id);
    editor.setEditingText('API v2');
    editor.startEditing(ellipse.id);
    expect(editor.doc.get(rect.id)).toMatchObject({ text: 'API v2' });

    // Ctrl+Z отменяет ввод одним шагом.
    editor.stopEditing();
    editor.undo();
    expect(editor.doc.get(rect.id)).toMatchObject({ text: 'API' });
  });

  it('drops the draft when another participant deletes the shape', () => {
    const editor = new Editor();
    editor.setTool('rectangle');
    drag(editor, [0, 0], [100, 100]);
    const rect = defined(shapes(editor.doc)[0]);
    editor.startEditing(rect.id);
    editor.setEditingText('Черновик');
    editor.doc.remove([rect.id]);
    expect(editor.editingId).toBeNull();
    editor.stopEditing();
    expect(editor.doc.size).toBe(0);
  });
});

describe('Editor in read-only mode', () => {
  function viewerWithShapes() {
    const editor = new Editor();
    editor.setTool('rectangle');
    drag(editor, [0, 0], [100, 100]);
    editor.setTool('arrow');
    drag(editor, [300, 0], [500, 0]);
    editor.setReadOnly(true);
    const [rect] = shapes(editor.doc);
    const [arrow] = arrows(editor.doc);
    return { editor, rect: defined(rect), arrow: defined(arrow) };
  }

  it('lets a viewer select and look around but not change anything', () => {
    const { editor, rect, arrow } = viewerWithShapes();
    const before = editor.doc.list();

    editor.setTool('rectangle');
    expect(editor.tool).toBe('select');
    drag(editor, [50, 50], [250, 250]);
    expect([...editor.selection]).toEqual([rect.id]);
    expect(editor.handlePositions()).toEqual([]);

    editor.select([arrow.id]);
    expect(editor.selectedArrow()).toBeUndefined();
    drag(editor, [500, 0], [600, 100]);

    editor.select([rect.id]);
    editor.doubleClick({ x: 50, y: 50 });
    expect(editor.editingId).toBeNull();
    editor.deleteSelection();
    editor.duplicateSelection();
    editor.setStyle({ route: 'elbow' });
    expect(editor.cutSelection()).toBeNull();
    expect(editor.paste()).toBe(false);
    editor.undo();
    expect(editor.keyDown({ key: 'Delete' })).toBe(true);
    expect(editor.doc.list()).toEqual(before);

    editor.wheel({ x: 0, y: 0 }, 0, 100, false);
    expect(editor.camera.y).not.toBe(0);
  });

  it('lets a viewer start a discussion', () => {
    const { editor, rect } = viewerWithShapes();
    const placed = vi.fn();
    editor.onPlaceComment(placed);
    expect(editor.keyDown({ key: 'с', code: 'KeyC' })).toBe(true);
    expect(editor.tool).toBe('comment');
    editor.pointerDown({ x: 10, y: 10 });
    editor.pointerUp();
    expect(placed).toHaveBeenCalledWith(expect.objectContaining({ element: rect }));
  });

  it('drops an unfinished edit when access is reduced', () => {
    const editor = new Editor();
    editor.setTool('rectangle');
    drag(editor, [0, 0], [100, 100]);
    const rect = defined(shapes(editor.doc)[0]);
    editor.startEditing(rect.id);
    editor.setEditingText('Не успел');
    editor.setTool('pen');

    editor.setReadOnly(true);
    expect(editor.getState()).toMatchObject({ readOnly: true, editingId: null, tool: 'select' });
    expect(editor.doc.get(rect.id)).toMatchObject({ text: '' });

    editor.setReadOnly(false);
    editor.setTool('ellipse');
    expect(editor.tool).toBe('ellipse');
  });
});

describe('Editor.restoreVersion', () => {
  it('keeps the typed text, then restores the version as one undoable change', () => {
    const editor = new Editor();
    editor.doc.add(rectangle('a', 0, 0));
    const version = new BoardDocument();
    Y.applyUpdate(version.doc, Y.encodeStateAsUpdate(editor.doc.doc));
    editor.doc.add(rectangle('b', 300, 0));
    editor.startEditing('a');
    editor.setEditingText('Набранный текст');
    editor.select(['b']);

    expect(editor.restoreVersion(version)).toBe(true);
    expect(editor.editingId).toBeNull();
    expect(editor.doc.has('b')).toBe(false);
    expect(editor.selection.size).toBe(0);
    editor.undo();
    expect(editor.doc.has('b')).toBe(true);
    expect(editor.doc.get('a')).toMatchObject({ text: 'Набранный текст' });
  });

  it('does nothing while the board is read-only', () => {
    const editor = new Editor();
    editor.doc.add(rectangle('a', 0, 0));
    editor.setReadOnly(true);
    expect(editor.restoreVersion(new BoardDocument())).toBe(false);
    expect(editor.doc.has('a')).toBe(true);
  });
});

describe('макеты', () => {
  it('aligns a group as one object, rotates and scales independent copies', () => {
    const editor = new Editor();
    editor.doc.add(rectangle('a', 0, 0));
    editor.doc.add(rectangle('b', 200, 0));
    editor.selectAll();
    editor.groupSelection();
    const group = defined(editor.selectedGroup);
    expect(editor.getState().arrangeableCount).toBe(1);
    editor.select(['a']);
    expect(editor.selection.size).toBe(2);
    editor.setGeometry({ x: -2.5, w: 600, h: 200 });
    expect(editor.doc.get('b')).toMatchObject({ x: 397.5, w: 200, h: 200 });
    editor.undo();
    expect(editor.selectionBox()).toMatchObject({ x: 0, w: 300, h: 100 });
    editor.setRotation(90);
    expect(editor.selectionBox()?.w).toBeCloseTo(300);
    expect(editor.doc.get('a')).toMatchObject({ rotation: 90 });
    editor.duplicateSelection();
    expect(editor.selectedGroup?.id).not.toBe(group.id);
    editor.nudge(50, 0);
    expect(editor.doc.get('a')).toMatchObject({ x: 100 });
    editor.selectAll();
    editor.arrangeSelection('row', { gap: 24 });
    expect(editor.getState().arrangeableCount).toBe(2);
    editor.groupSelection();
    expect(editor.selectedGroup?.id).not.toBe(group.id);
    editor.selectLayer('a', true);
    editor.leaveGroup();
    expect(editor.selectedGroup?.id).toBe(group.id);
    editor.leaveGroup();
    expect(editor.selection.size).toBe(4);
    editor.ungroupSelection();
    editor.select(['a']);
    expect(editor.selectedGroup?.id).toBe(group.id);
    editor.selectLayer('a', true);
    expect([...editor.selection]).toEqual(['a']);
    editor.leaveGroup();
    editor.ungroupSelection();
    expect(editor.doc.get('b')?.groups).toBeUndefined();
  });

  it('persists layer order and flags, excludes hidden and locked objects from editing', () => {
    const editor = new Editor();
    editor.doc.add(rectangle('a', 0, 0));
    editor.doc.add({ ...rectangle('b', 0, 0), z: 2 });
    editor.reorder(['a'], 'front');
    expect(editor.layers.at(-1)?.id).toBe('a');
    editor.reorder(['a'], { id: 'b', above: false });
    expect(editor.layers.at(-1)?.id).toBe('b');
    editor.selectAll();
    editor.setLayer(['a'], { layerName: 'Секция', locked: true });
    editor.setLayer(['b'], { hidden: true });
    expect(editor.page.list().map((el) => el.layerName)).toEqual(['Секция']);
    expect(editor.selection.size).toBe(0);
    editor.selectAll();
    editor.deleteSelection();
    expect(editor.layers.length).toBe(2);
    editor.setLayer(['a'], { locked: false });
    editor.selectLayer('a');
    expect(editor.nudge(1, 10)).toBe(true);
    expect(editor.doc.get('a')).toMatchObject({ x: 1, y: 10 });
    editor.setReadOnly(true);
    editor.setLayer(['b'], { hidden: false });
    expect(editor.doc.get('b')?.hidden).toBe(true);
  });

  it('copies and exports only visible contents with the frame, keeping bindings internal', () => {
    const editor = new Editor();
    editor.doc.add({ ...rectangle('frame', 0, 0), kind: 'uiPhone', w: 500, h: 500, z: 0 });
    editor.doc.add(rectangle('a', 20, 30));
    editor.doc.add(rectangle('b', 230, 30));
    editor.doc.add({ ...rectangle('c', 30, 180), hidden: true });
    editor.doc.add(rectangle('outside', 450, 450));
    editor.setTool('arrow');
    drag(editor, [70, 80], [280, 80]);
    editor.select(['frame']);
    const copy = defined(editor.copySelection() ?? undefined);
    expect(copy).toHaveLength(4);
    expect(
      selectionSource(editor.page, editor.selection)
        .list()
        .map((el) => el.kind),
    ).toEqual(copy.map((el) => el.kind));
    const arrow = copy.find((el) => el.kind === 'arrow');
    expect(copy.some((el) => el.id === arrow?.start.shapeId)).toBe(true);
    expect(copy.some((el) => el.id === arrow?.end.shapeId)).toBe(true);
    editor.duplicateSelection();
    editor.nudge(9, 3);
    expect(editor.doc.get('a')).toMatchObject({ x: 20, y: 30 });
    editor.select(['frame']);
    editor.setGeometry({ x: 800 });
    expect(editor.doc.get('a')).toMatchObject({ x: 820, y: 30 });
  });

  it('snaps with a screen-space tolerance, toggles Alt mid-drag and clears guides on release', () => {
    const editor = new Editor();
    editor.doc.add(rectangle('a', 0, 0));
    editor.doc.add(rectangle('b', 300, 50));
    editor.pointerDown({ x: 50, y: 50 });
    editor.pointerMove({ x: 100, y: 98 });
    expect(editor.doc.get('a')).toMatchObject({ x: 50, y: 50 });
    expect(editor.guides.some((g) => g.distance === 150)).toBe(true);
    editor.updateMoveSnap(false, true);
    expect(editor.guides).toEqual([]);
    expect(editor.doc.get('a')).toMatchObject({ y: 48 });
    editor.updateMoveSnap(false);
    editor.pointerUp();
    expect(editor.guides).toEqual([]);
    const frame = { x: 0, y: 0, w: 300, h: 300, frame: true };
    const box = { x: 98, y: 98, w: 100, h: 100 };
    expect(smartSnap(box, [frame], 3).dx).toBe(0);
    expect(smartSnap(box, [frame], 1).lines.filter((g) => g.distance === 100)).toHaveLength(4);
    const aligned = smartSnap(
      box,
      [
        { ...frame, w: 60, h: 100 },
        { ...frame, x: 240, w: 60, h: 100 },
      ],
      1,
    );
    const repeat = smartSnap(
      { ...box, x: 242 },
      [
        { ...frame, w: 100, h: 200 },
        { ...frame, x: 120, w: 100, h: 200 },
      ],
      1,
    );
    expect(repeat.dx).toBe(-2);
    expect(repeat.lines.filter((g) => g.distance === 20)).toHaveLength(2);
    expect(aligned.dx).toBe(2);
    expect(aligned.lines.filter((g) => g.distance === 40)).toHaveLength(2);
  });

  it.each(['uiTable', 'uiChecklist', 'uiNumbers', 'uiBullets'] as const)(
    'does not publish an unfinished %s or undo its cancellation',
    (kind) => {
      const a = new Editor(),
        b = new Editor();
      a.setTool('rectangle');
      drag(a, [10, 10], [80, 80]);
      a.setTool(kind);
      a.pointerDown({ x: 300, y: 300 });
      a.pointerUp();
      a.setEditingText('Черновик');
      Y.applyUpdate(b.doc.doc, Y.encodeStateAsUpdate(a.doc.doc));
      expect(b.doc.list()).toMatchObject([{ kind: 'rectangle' }]);
      a.cancelRowEditing();
      a.undo();
      expect(a.doc.size).toBe(0);
    },
  );

  it.each(['text', 'rectangle', 'sticky', 'uiTable'] as const)(
    'does not erase new remote text with a stale empty %s draft',
    (kind) => {
      const a = new Editor(),
        b = new Editor();
      a.doc.add({ ...rectangle('id', 0, 0), kind, text: 'До' });
      Y.applyUpdate(b.doc.doc, Y.encodeStateAsUpdate(a.doc.doc));
      b.startEditing('id');
      b.setEditingText('  ');
      a.doc.update('id', { text: 'Согласовано' });
      Y.applyUpdate(b.doc.doc, Y.encodeStateAsUpdate(a.doc.doc));
      b.stopEditing();
      Y.applyUpdate(a.doc.doc, Y.encodeStateAsUpdate(b.doc.doc));
      expect(a.doc.get('id')?.text).toBe('Согласовано');
    },
  );

  it.each(['click', 'panel', 'offline'])('merges edits to two checklist items (%s)', (method) => {
    const a = new Editor(),
      b = new Editor();
    const send = (source: Editor, target: Editor) =>
      Y.applyUpdate(target.doc.doc, Y.encodeStateAsUpdate(source.doc.doc));
    a.doc.add({
      ...rectangle('check', 100, 100),
      kind: 'uiChecklist',
      w: 300,
      h: 120,
      text: '[ ] А|Б\n[ ] В',
    });
    send(a, b);
    if (method === 'click') {
      a.pointerDown({ x: 114, y: 130 });
      a.pointerUp();
      b.pointerDown({ x: 114, y: 190 });
      b.pointerUp();
    } else {
      a.startEditing('check');
      b.startEditing('check');
      a.setEditingText('[x] А|Б\n[ ] В', true);
      a.stopEditing();
      if (method === 'panel') send(a, b);
      b.setEditingText('[ ] А|Б\n[x] В', true);
      b.stopEditing();
    }
    send(a, b);
    send(b, a);
    for (const editor of [a, b]) expect(editor.doc.get('check')?.text).toBe('[x] А|Б\n[x] В');
    b.undo();
    expect(b.doc.get('check')?.text).toBe('[x] А|Б\n[ ] В');
  });

  it('leaves locked children behind when cutting a container', () => {
    const editor = new Editor();
    editor.doc.add({ ...rectangle('p', 0, 0), kind: 'uiPhone', w: 500, h: 500 });
    editor.doc.add({ ...rectangle('a', 100, 100), locked: true });
    editor.doc.add(rectangle('b', 280, 250));
    editor.select(['p']);
    expect(editor.copySelection()).toHaveLength(3);
    expect(editor.cutSelection()).toHaveLength(2);
    expect(editor.doc.list()).toMatchObject([{ id: 'a', locked: true }]);
    editor.paste();
    expect(editor.doc.size).toBe(3);
    expect(editor.doc.list().filter((el) => el.locked)).toHaveLength(1);
  });

  it('previews large drags locally and commits once, respecting concurrent changes', () => {
    const editor = new Editor();
    editor.doc.transact(() => {
      for (let i = 0; i < 120; i++) editor.doc.add(rectangle(String(i), i * 150, 0));
    });
    editor.selectAll();
    const updates = vi.fn();
    editor.doc.doc.on('update', updates);
    editor.pointerDown({ x: 45, y: 45 });
    editor.pointerMove({ x: 55, y: 65 });
    editor.pointerMove({ x: 95, y: 145 });
    expect(updates).not.toHaveBeenCalled();
    expect(editor.page.get('0')).toMatchObject({ x: 50, y: 100 });
    expect(editor.doc.get('0')).toMatchObject({ x: 0, y: 0 });
    const remote = new Editor();
    Y.applyUpdate(remote.doc.doc, Y.encodeStateAsUpdate(editor.doc.doc));
    remote.doc.update('1', { locked: true });
    remote.doc.update('2', { x: 350 });
    Y.applyUpdate(editor.doc.doc, Y.encodeStateAsUpdate(remote.doc.doc));
    expect(editor.page.get('1')).toMatchObject({ x: 150, y: 0 });
    expect(editor.page.get('2')).toMatchObject({ x: 400, y: 100 });
    updates.mockClear();
    editor.pointerUp();
    expect(updates).toHaveBeenCalledTimes(1);
    expect(editor.doc.get('2')).toMatchObject({ x: 400, y: 100 });
    editor.undo();
    expect(editor.doc.get('2')).toMatchObject({ x: 350, y: 0 });
  });

  it.each(['offline', 'live', 'reordered', 'inserted'])(
    'merges concurrent table drafts (%s)',
    (mode) => {
      const a = new Editor(),
        b = new Editor();
      a.doc.add({ ...rectangle('table', 0, 0), kind: 'uiTable', text: 'А | 1\nБ | 2' });
      const send = (src: Editor, to: Editor) =>
        Y.applyUpdate(to.doc.doc, Y.encodeStateAsUpdate(src.doc.doc));
      send(a, b);
      a.startEditing('table');
      b.startEditing('table');
      if (mode === 'reordered') changeAxis(defined(a.tableDraft), 'row', 0, 'after');
      if (mode === 'inserted') changeAxis(defined(a.tableDraft), 'column', 0, 'insert');
      a.setEditingText(
        mode === 'reordered'
          ? 'Б\t2\nАА\t1'
          : mode === 'inserted'
            ? 'АА\t+\t1\nБ\t-\t2'
            : 'АА\t1\nБ\t2',
        true,
      );
      a.stopEditing();
      if (mode === 'live') send(a, b);
      b.setEditingText('А\t1\nБ\t22', true);
      b.stopEditing();
      send(b, a);
      send(a, b);
      const merged =
        mode === 'reordered'
          ? 'Б\t22\nАА\t1'
          : mode === 'inserted'
            ? 'АА\t+\t1\nБ\t-\t22'
            : 'АА\t1\nБ\t22';
      expect(a.doc.get('table')?.text).toBe(merged);
      expect(b.doc.get('table')?.text).toBe(merged);
      b.undo();
      expect(b.doc.get('table')?.text).toContain('АА');
    },
  );
});
