import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ShapePreset, Tool } from '../editor/Editor';
import { ShapePanel } from './ShapePanel';

describe('ShapePanel', () => {
  it('opens on the basic, flowchart and infrastructure sets', () => {
    render(<ShapePanel tool="select" onPick={vi.fn()} onClose={vi.fn()} />);
    const groups = screen.getAllByRole('region');
    expect(groups.map((group) => group.getAttribute('aria-label'))).toEqual([
      'Основные',
      'Блок-схема',
      'Инфраструктура и C4',
    ]);
    for (const group of groups) expect(within(group).getAllByRole('button')).toHaveLength(8);
  });

  it('shows labelled UI controls and searches all libraries by common names', () => {
    const onPick = vi.fn();
    render(<ShapePanel tool="select" onPick={onPick} onClose={vi.fn()} />);
    const search = screen.getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'переключатель' } });
    expect(screen.getByRole('button', { name: 'Тумблер' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Блоки' }));
    expect(
      screen.getAllByRole('region').map((group) => within(group).getAllByRole('button').length),
    ).toEqual([6, 9, 3]);
    fireEvent.click(screen.getByRole('button', { name: 'Поле ввода' }));
    expect(onPick).toHaveBeenLastCalledWith('uiInput', null);
    fireEvent.change(search, { target: { value: 'dropdown' } });
    expect(screen.getByRole('button', { name: 'Список' })).toBeTruthy();
  });

  it('keeps standalone UI symbols and editable lists separate from controls', () => {
    const onPick = vi.fn();
    render(<ShapePanel tool="select" onPick={onPick} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'UI/UX' }));
    expect(screen.queryByRole('button', { name: 'Телефон' })).toBeNull();
    for (const [name, kind] of [
      ['Галочка', 'uiCheck'],
      ['Крестик', 'uiCross'],
      ['Таблица', 'uiTable'],
    ] as const) {
      fireEvent.click(screen.getByRole('button', { name }));
      expect(onPick).toHaveBeenLastCalledWith(kind, null);
    }
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'сортировка' } });
    fireEvent.click(screen.getByRole('button', { name: 'Порядок' }));
    expect(onPick).toHaveBeenLastCalledWith('uiSort', null);
  });

  it('picks a shape with its preset', () => {
    const onPick = vi.fn<(tool: Tool, preset: ShapePreset | null) => void>();
    const { rerender } = render(<ShapePanel tool="select" onPick={onPick} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Контейнер C4' }));
    const [kind, preset] = onPick.mock.lastCall ?? [];
    expect(kind).toBe('rounded');
    expect(preset).toMatchObject({ text: 'Сервис\n[Технология]' });

    // Скруглённый прямоугольник есть и среди основных, но нажата только выбранная кнопка.
    rerender(<ShapePanel tool="rounded" onPick={onPick} onClose={vi.fn()} />);
    const pressed = screen
      .getAllByRole('region')
      .flatMap((group) => within(group).queryAllByRole('button', { pressed: true }));
    expect(pressed.map((button) => button.getAttribute('aria-label'))).toEqual(['Контейнер C4']);

    fireEvent.click(screen.getByRole('button', { name: 'Решение' }));
    expect(onPick).toHaveBeenLastCalledWith('diamond', null);
  });

  it('finds shapes by name and closes', () => {
    const onClose = vi.fn();
    render(<ShapePanel tool="select" onPick={vi.fn()} onClose={onClose} />);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Найти фигуру' }), {
      target: { value: 'база' },
    });
    expect(screen.getAllByRole('region').map((group) => group.getAttribute('aria-label'))).toEqual([
      'Инфраструктура и C4',
    ]);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'звездолёт' } });
    expect(screen.getByText('Таких фигур нет')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Закрыть фигуры' }));
    expect(onClose).toHaveBeenCalled();
  });
});
