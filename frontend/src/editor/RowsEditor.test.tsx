import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defined, shapes } from '../testing/helpers';
import { toWorld } from '../model/geometry';
import { Editor } from './Editor';
import { TextEditor } from './TextEditor';

function place(kind: 'uiBullets' | 'uiNumbers' | 'uiChecklist' | 'uiTable') {
  const editor = new Editor();
  editor.setTool(kind);
  editor.pointerDown({ x: 400, y: 300 });
  editor.pointerUp();
  const element = defined(editor.singleSelected());
  if (element.kind === 'arrow') throw new Error('Expected rows');
  expect(editor.doc.size).toBe(0);
  return { editor, element };
}
const field = (name: string) => screen.getByRole('textbox', { name });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
describe('RowsEditor', () => {
  beforeEach(() => {
    HTMLElement.prototype.scrollIntoView = vi.fn();
  });
  it('adds, moves and checks an item, saves one undoable change', () => {
    const { editor, element } = place('uiChecklist');
    render(<TextEditor editor={editor} id={element.id} />);
    expect(document.activeElement).toBe(field('Пункт 1'));
    fireEvent.keyDown(field('Пункт 1'), { key: 'Enter' });
    expect(document.activeElement).toBe(field('Пункт 2'));
    type('Пункт 2', 'Телефон');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Отметить пункт 2' }));
    click('Переместить строку вверх');
    expect(field('Пункт 1')).toHaveProperty('value', 'Телефон');
    click('Готово');
    expect(editor.doc.get(element.id)?.text).toBe('[x] Телефон\n' + element.text);
    editor.undo();
    expect(editor.doc.get(element.id)).toBeUndefined();
  });
  it('supports direct cell navigation and column operations', () => {
    const { editor, element } = place('uiTable');
    render(<TextEditor editor={editor} id={element.id} />);
    fireEvent.keyDown(field('A1'), { key: 'Tab' });
    expect(document.activeElement).toBe(field('B1'));
    fireEvent.keyDown(field('B1'), { key: 'Enter' });
    expect(document.activeElement).toBe(field('B2'));
    click('+ Столбец');
    type('C2', 'Новая');
    click('Переместить столбец влево');
    expect(field('B2')).toHaveProperty('value', 'Новая');
    click('Удалить столбец');
    click('Готово');
    expect(editor.doc.get(element.id)?.text).toBe('А\t1\nБ\t2\nВ\t3');
  });
  it('keeps explicitly added blank rows and supports bulk editing', () => {
    const { editor, element } = place('uiNumbers');
    render(<TextEditor editor={editor} id={element.id} />);
    click('Текст');
    type('Текст фигуры', 'Первый\nВторой');
    click('Пункты');
    fireEvent.keyDown(field('Пункт 1'), { key: 'ArrowDown' });
    click('+ Пункт');
    fireEvent.keyDown(field('Пункт 3'), { key: 'Enter', ctrlKey: true });
    expect(editor.doc.get(element.id)?.text).toBe('Первый\nВторой\n');
  });
  it('leaves concurrent edits alone when simply viewing the grid', () => {
    const { editor, element } = place('uiTable');
    editor.stopEditing();
    editor.startEditing(element.id);
    editor.doc.update(element.id, { text: 'Новый заголовок' });
    editor.stopEditing();
    expect(editor.doc.get(element.id)?.text).toBe('Новый заголовок');
  });
  it('opens a large paste as text and can return to grid mode without losing edits', () => {
    const { editor, element } = place('uiTable');
    render(<TextEditor editor={editor} id={element.id} />);
    const data = Array<string>(501).fill('А\tБ').join('\n');
    fireEvent.paste(field('A1'), { clipboardData: { getData: () => data } });
    expect(field('Текст фигуры')).toHaveProperty('value', data);
    type('Текст фигуры', 'Задача | Срок');
    click('Ячейки');
    expect(field('B1')).toHaveProperty('value', 'Срок');
    fireEvent.pointerDown(document.body);
    expect(editor.doc.get(element.id)?.text).toBe('Задача | Срок');
  });
  it('saves a borderless table as one operation and keeps pipes literal in a cell', () => {
    const { editor, element } = place('uiTable');
    render(<TextEditor editor={editor} id={element.id} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Границы ячеек' }));
    click('Удалить столбец');
    type('A1', 'Да | Нет');
    click('Текст');
    click('Ячейки');
    expect(field('A1')).toHaveProperty('value', 'Да | Нет');
    expect(screen.queryByRole('textbox', { name: 'B1' })).toBeNull();
    click('Готово');
    expect(editor.doc.get(element.id)).toMatchObject({
      tableBorders: false,
      text: 'Да \\| Нет\n2\n3',
    });
    editor.undo();
    expect(editor.doc.size).toBe(0);
    editor.redo();
    expect(editor.selection.size).toBe(0);
    editor.select([element.id]);
    expect(editor.selectionStyle()?.tableBorders).toBe(false);
    editor.setStyle({ tableBorders: true });
    expect(editor.doc.get(element.id)).toMatchObject({ tableBorders: true });
  });
  it('cancels insertion on Escape', () => {
    const { editor, element } = place('uiBullets');
    render(<TextEditor editor={editor} id={element.id} />);
    fireEvent.keyDown(field('Пункт 1'), { key: 'Escape' });
    expect(editor.doc.get(element.id)).toBeUndefined();
  });
  it('targets the clicked cell even after rotation and preserves the corner on growth', () => {
    const { editor, element } = place('uiTable');
    editor.stopEditing();
    editor.setRotation(90);
    const rotated = defined(shapes(editor.doc)[0]);
    const corner = toWorld(rotated, rotated);
    editor.doubleClick(toWorld(rotated, { x: rotated.x + 240, y: rotated.y + 90 }));
    expect(editor.editingCell).toEqual({ row: 2, col: 1 });
    editor.setEditingText('1\t2\t3\t4\n5\t6\t7\t8');
    editor.stopEditing();
    const grown = defined(shapes(editor.doc)[0]);
    expect(grown.w).toBeGreaterThan(element.w);
    expect(toWorld(grown, grown).x).toBeCloseTo(corner.x);
    expect(toWorld(grown, grown).y).toBeCloseTo(corner.y);
  });
});
