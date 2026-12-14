import { describe, expect, it } from 'vitest';
import { arrows, defined, shapes } from '../testing/helpers';
import { Editor } from './Editor';

function drag(editor: Editor, from: [number, number], to: [number, number]) {
  editor.pointerDown({ x: from[0], y: from[1] });
  editor.pointerMove({ x: (from[0] + to[0]) / 2, y: (from[1] + to[1]) / 2 });
  editor.pointerMove({ x: to[0], y: to[1] });
  editor.pointerUp();
}

function click(editor: Editor, at: [number, number]) {
  editor.pointerDown({ x: at[0], y: at[1] });
  editor.pointerUp();
}

describe('Editor with shapes from the catalog', () => {
  it('places a shape with its preset text and catalog size', () => {
    const editor = new Editor();
    editor.setTool('class', { text: 'Заказ\n--\nid: uuid' });
    click(editor, [300, 300]);
    expect(shapes(editor.doc)[0]).toMatchObject({
      kind: 'class',
      text: 'Заказ\n--\nid: uuid',
      w: 200,
      h: 130,
      x: 200,
    });
    // Заготовка действует на одну фигуру.
    editor.setTool('class');
    click(editor, [800, 300]);
    expect(shapes(editor.doc)[1]).toMatchObject({ text: '' });
    // Заготовка не переживает смену инструмента на не-фигуру.
    editor.setTool('rectangle', { size: { w: 10, h: 10 } });
    editor.setTool('arrow');
    editor.setTool('rectangle');
    click(editor, [0, 600]);
    expect(shapes(editor.doc)[2]).toMatchObject({ w: 160, h: 80 });
  });

  it.each(['uiCheck', 'uiCross', 'uiDivider'] as const)(
    'drags a selected %s by its centre without resizing it',
    (kind) => {
      const editor = new Editor();
      editor.setTool(kind);
      click(editor, [100, 100]);
      const original = defined(shapes(editor.doc)[0]);
      expect(editor.selectionStyle()).not.toHaveProperty('fill');
      expect(editor.editSelectedText()).toBe(false);
      drag(editor, [100, 100], [120, 130]);
      expect(shapes(editor.doc)[0]).toMatchObject({
        x: original.x + 20,
        y: original.y + 30,
        w: original.w,
        h: original.h,
      });
      editor.setStyle({ stroke: '#f10000', strokeWidth: 3 });
      expect(shapes(editor.doc)[0]).toMatchObject({ stroke: '#f10000', strokeWidth: 3 });
    },
  );

  it.each(['uiBullets', 'uiNumbers', 'uiChecklist', 'uiTable'] as const)(
    'opens %s for immediate data entry and grows for pasted rows',
    (kind) => {
      const editor = new Editor();
      editor.setTool(kind);
      click(editor, [250, 250]);
      const original = defined(editor.singleSelected());
      if (original.kind === 'arrow') throw new Error('Expected rows');
      expect(editor.editingText).toBe(original.text);
      const text = 'Один\nДва\nТри\nЧетыре\nПять';
      editor.setEditingText(text + '\n');
      editor.stopEditing();
      expect(shapes(editor.doc)[0]).toMatchObject({ text, y: original.y, h: 140 });
      editor.undo();
      expect(editor.doc.size).toBe(0);
    },
  );

  it('toggles a check mark on click, never on a drag, and supports undo', () => {
    const editor = new Editor();
    editor.setTool('uiChecklist');
    click(editor, [300, 300]);
    editor.setEditingText('Профиль\nУведомления\nВыход');
    editor.stopEditing();
    click(editor, [159, 300]);
    expect(shapes(editor.doc)[0]?.text).toBe('Профиль\n[x] Уведомления\nВыход');
    editor.undo();
    expect(shapes(editor.doc)[0]?.text).toBe('Профиль\nУведомления\nВыход');
    drag(editor, [159, 300], [169, 310]);
    expect(shapes(editor.doc)[0]).toMatchObject({
      x: 154,
      y: 256,
      text: 'Профиль\nУведомления\nВыход',
    });
  });

  it('layers a card above its screen and below existing controls, then moves the whole screen', () => {
    const editor = new Editor();
    editor.setTool('uiPhone');
    click(editor, [400, 400]);
    editor.setTool('uiButton');
    drag(editor, [300, 240], [500, 288]);
    editor.setTool('uiCard');
    drag(editor, [250, 160], [550, 320]);
    expect(shapes(editor.doc).map((el) => el.kind)).toEqual(['uiPhone', 'uiCard', 'uiButton']);
    expect(editor.elementAt({ x: 400, y: 260 })?.kind).toBe('uiButton');
    expect(editor.elementAt({ x: 400, y: 170 })?.kind).toBe('uiCard');
    expect(editor.elementAt({ x: 400, y: 500 })).toBeUndefined();
    drag(editor, [400, 60], [450, 70]);
    expect(shapes(editor.doc).map(({ x, y }) => [x, y])).toEqual([
      [270, 50],
      [300, 170],
      [350, 250],
    ]);
    editor.undo();
    expect(shapes(editor.doc)[2]).toMatchObject({ x: 300, y: 240, text: 'Продолжить' });
  });

  it.each(['uiSwitch', 'uiRadio', 'uiCheckbox'] as const)(
    'edits the state and label of %s',
    (kind) => {
      const editor = new Editor();
      editor.setTool(kind);
      click(editor, [300, 300]);
      editor.doubleClick({ x: 300, y: 300 });
      editor.setEditingText('Получать письма');
      editor.stopEditing();
      editor.setStyle({ checked: false });
      expect(shapes(editor.doc)[0]).toMatchObject({
        kind,
        text: 'Получать письма',
        checked: false,
      });
      editor.undo();
      expect(editor.selectionStyle()?.checked).toBe(true);
    },
  );

  it('puts a new container under everything already drawn', () => {
    const editor = new Editor();
    editor.setTool('rectangle');
    drag(editor, [100, 100], [200, 200]);
    editor.setTool('frame');
    drag(editor, [0, 0], [500, 400]);
    const [frame, rect] = shapes(editor.doc);
    expect(frame?.kind).toBe('frame');
    expect(defined(frame).z).toBeLessThan(defined(rect).z);
  });

  it('carries what lies in a container when the container is dragged', () => {
    const editor = new Editor();
    editor.setTool('frame');
    drag(editor, [0, 0], [500, 400]);
    editor.setTool('rectangle');
    drag(editor, [100, 100], [200, 200]);
    editor.setTool('rectangle');
    drag(editor, [600, 100], [700, 200]);
    editor.setTool('arrow');
    drag(editor, [250, 300], [400, 300]);
    const [frame, inside, outside] = shapes(editor.doc);
    const free = defined(arrows(editor.doc)[0]);

    // Рамку берут за заголовок: внутри неё указатель проходит к фигурам.
    editor.select([]);
    drag(editor, [250, 10], [300, 60]);
    expect(editor.selection).toEqual(new Set([defined(frame).id]));
    expect(editor.doc.get(defined(inside).id)).toMatchObject({ x: 150, y: 150 });
    expect(editor.doc.get(defined(outside).id)).toMatchObject({ x: 600, y: 100 });
    expect(editor.doc.get(free.id)).toMatchObject({ start: { x: 300, y: 350 } });

    // Одно Ctrl+Z возвращает всё на место.
    editor.undo();
    expect(editor.doc.get(defined(inside).id)).toMatchObject({ x: 100, y: 100 });
  });

  it('attaches a message to a lifeline at the height where it starts', () => {
    const editor = new Editor();
    editor.setTool('lifeline');
    drag(editor, [0, 0], [120, 400]);
    editor.setTool('lifeline');
    drag(editor, [400, 0], [520, 400]);
    editor.setTool('arrow');
    drag(editor, [60, 150], [460, 150]);
    const message = defined(arrows(editor.doc)[0]);
    expect(message.start).toMatchObject({ anchor: { x: 0.5, y: 0.375 } });
    expect(message.end).toMatchObject({ anchor: { x: 0.5, y: 0.375 } });
  });
});
