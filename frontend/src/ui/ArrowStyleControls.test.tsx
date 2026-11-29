import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_ARROW_STYLE } from '../model/types';
import { ArrowStyleControls } from './ArrowStyleControls';

describe('ArrowStyleControls', () => {
  it('picks the route, a head for each end and the line of new arrows', () => {
    const onChange = vi.fn();
    render(<ArrowStyleControls style={DEFAULT_ARROW_STYLE} heads onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Ломаная' }));
    expect(onChange).toHaveBeenCalledWith({ route: 'elbow' });

    const end = screen.getByRole('button', { name: 'Конец стрелки: Стрелка' });
    fireEvent.click(end);
    const heads = screen.getByRole('group', { name: 'Конец стрелки' });
    expect(within(heads).getAllByRole('button')).toHaveLength(11);
    fireEvent.click(within(heads).getByRole('button', { name: 'Один или много' }));
    expect(onChange).toHaveBeenCalledWith({ endHead: 'many' });
    expect(screen.queryByRole('group', { name: 'Конец стрелки' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Начало стрелки: Без наконечника' }));
    fireEvent.click(screen.getByRole('button', { name: 'Пустой ромб: агрегация' }));
    expect(onChange).toHaveBeenCalledWith({ startHead: 'diamond' });

    const line = screen.getByRole('group', { name: 'Начертание линии' });
    expect(
      within(line)
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label')),
    ).toEqual(['Сплошная', 'Штриховая', 'Пунктирная', 'Штрихпунктирная']);
    expect(
      within(line).getByRole('button', { name: 'Сплошная' }).getAttribute('aria-pressed'),
    ).toBe('true');
    fireEvent.click(within(line).getByRole('button', { name: 'Штрихпунктирная' }));
    expect(onChange).toHaveBeenCalledWith({ strokeStyle: 'dashDot' });
  });

  it('has no heads for a simple line', () => {
    render(<ArrowStyleControls style={DEFAULT_ARROW_STYLE} heads={false} onChange={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /Конец стрелки/ })).toBeNull();
    expect(screen.getByRole('group', { name: 'Начертание линии' })).toBeTruthy();
  });
});
