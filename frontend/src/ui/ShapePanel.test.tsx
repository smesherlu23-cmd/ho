import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ShapePreset, Tool } from '../editor/Editor';
import { ShapePanel } from './ShapePanel';

describe('ShapePanel', () => {
  it('opens on the basic, flowchart and infrastructure sets', () => {
    render(<ShapePanel tool="select" onPick={vi.fn()} onClose={vi.fn()} />);
    const groups = screen.getAllByRole('region');
    expect(groups.slice(0, 3).map((group) => group.getAttribute('aria-label'))).toEqual([
      'Основные',
      'Блок-схема',
      'Инфраструктура и C4',
    ]);
    for (const group of groups.slice(0, 3))
      expect(within(group).getAllByRole('button')).toHaveLength(8);
  });

  it('finds infrastructure by alias and selects the technology', () => {
    const pick = vi.fn();
    render(<ShapePanel tool="select" onPick={pick} onClose={vi.fn()} />);
    for (const [query, label, kind] of [
      ['докер', 'Docker', 'tech_docker'],
      ['k8s', 'Kubernetes', 'tech_kubernetes'],
      ['редис', 'Redis', 'tech_redis'],
      ['реббит', 'RabbitMQ', 'tech_rabbitmq'],
    ] as const) {
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: query } });
      fireEvent.click(screen.getByRole('button', { name: label }));
      expect(pick).toHaveBeenLastCalledWith(kind, null);
    }
  });
  it('excludes retired technologies from browsing and search', () => {
    render(<ShapePanel tool="select" onPick={vi.fn()} onClose={vi.fn()} />);
    expect(screen.queryByText('Бизнес-приложения')).toBeNull();
    for (const value of ['Kibana', 'Podman', 'Salesforce', 'Jira', 'AWS Lambda']) {
      fireEvent.change(screen.getByRole('searchbox'), { target: { value } });
      expect(screen.getByText('Таких фигур нет')).toBeTruthy();
    }
  });
  it('offers only the phone, browser and avatar as blocks', () => {
    const onPick = vi.fn();
    render(<ShapePanel tool="select" onPick={onPick} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Блоки' }));
    const blocks = screen
      .getAllByRole('region')
      .flatMap((group) => within(group).getAllByRole('button'));
    expect(blocks.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Телефон',
      'Браузер',
      'Аватар',
    ]);
    for (const button of blocks) fireEvent.click(button);
    expect(onPick.mock.calls).toEqual([
      ['uiPhone', null],
      ['uiBrowser', null],
      ['uiAvatar', null],
    ]);
  });

  it('searches only visible shapes across tabs', () => {
    render(<ShapePanel tool="select" onPick={vi.fn()} onClose={vi.fn()} />);
    const search = screen.getByRole('searchbox');
    for (const value of ['переключатель', 'dropdown', 'divider', 'skeleton', 'Квадрат', 'кружок']) {
      fireEvent.change(search, { target: { value } });
      expect(screen.getByText('Таких фигур нет')).toBeTruthy();
    }
    fireEvent.change(search, { target: { value: 'avatar' } });
    expect(screen.getByRole('button', { name: 'Аватар' })).toBeTruthy();
  });

  it('keeps standalone UI symbols and editable lists separate from controls', () => {
    const onPick = vi.fn();
    render(<ShapePanel tool="select" onPick={onPick} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'UI/UX' }));
    expect(screen.queryByRole('button', { name: 'Телефон' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Основа' })).toBeNull();
    const lists = within(screen.getByRole('region', { name: 'Списки и данные' }));
    expect(lists.getAllByRole('button')).toHaveLength(4);
    expect(lists.queryByRole('paragraph')).toBeNull();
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
