import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { Editor } from '../editor/Editor';
import { useEditorState } from '../editor/useEditorState';
import { LayersPanel } from './LayersPanel';
import { GeometryControls } from './GeometryControls';

it('selects, searches, renames and locks nested layers', () => {
  const editor = new Editor();
  for (const x of [100, 400]) {
    editor.setTool('rectangle');
    editor.pointerDown({ x, y: 200 });
    editor.pointerUp();
  }
  editor.selectAll();
  editor.groupSelection();
  function Panel() {
    useEditorState(editor);
    return <LayersPanel editor={editor} onClose={vi.fn()} />;
  }
  render(<Panel />);
  const button = (name: string) => screen.getByRole('button', { name });
  fireEvent.click(button('Свернуть Группа'));
  expect(screen.queryAllByText('Прямоугольник')).toHaveLength(0);
  fireEvent.click(button('Раскрыть Группа'));
  fireEvent.doubleClick(button('Группа'));
  const input = screen.getByLabelText('Имя слоя');
  fireEvent.change(input, { target: { value: 'Список' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  const search = screen.getByLabelText('Поиск по слоям');
  fireEvent.change(search, { target: { value: 'другое' } });
  expect(screen.queryByText('Список')).toBeNull();
  fireEvent.change(search, { target: { value: 'СПИ' } });
  fireEvent.click(button('Заблокировать Список'));
  expect(editor.selection.size).toBe(0);
  fireEvent.click(button('Разблокировать Список'));
  fireEvent.click(button('Скрыть Список'));
  expect(editor.page.list()).toHaveLength(0);
  fireEvent.click(button('Показать Список'));
  fireEvent.click(button('Список'));
  expect(editor.selection.size).toBe(2);
  fireEvent.click(button('Разгруппировать'));
  expect(editor.selectedGroup).toBeUndefined();
});

it('applies decimals with aspect ratio and cancels drafts on Escape', () => {
  const change = vi.fn();
  render(<GeometryControls box={{ x: 0, y: 0, w: 50, h: 25 }} change={change} />);
  fireEvent.click(screen.getByLabelText('Сохранять пропорции'));
  const field = screen.getByLabelText('Ширина');
  field.focus();
  fireEvent.change(field, { target: { value: '120,5' } });
  fireEvent.keyDown(field, { key: 'Enter' });
  expect(change).toHaveBeenCalledWith({ w: 120.5, h: 60.25 });
  field.focus();
  fireEvent.change(field, { target: { value: '123' } });
  fireEvent.keyDown(field, { key: 'Escape' });
  expect(change).toHaveBeenCalledTimes(1);
});
