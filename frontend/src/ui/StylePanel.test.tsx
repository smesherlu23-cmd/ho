import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_FILL, DEFAULT_STROKE } from '../model/types';
import { StylePanel } from './StylePanel';

const pressed = (group: HTMLElement) =>
  within(group)
    .getAllByRole('button')
    .filter((button) => button.getAttribute('aria-pressed') === 'true')
    .map((button) => button.getAttribute('aria-label'));

describe('StylePanel', () => {
  it('shows only what the selection has: an arrow has no fill and no text', () => {
    render(
      <StylePanel
        style={{
          stroke: DEFAULT_STROKE,
          strokeStyle: 'dashed',
          strokeWidth: 1.5,
          route: 'straight',
          startHead: 'none',
          endHead: 'arrow',
        }}
        onChange={vi.fn()}
      />,
    );
    const panel = screen.getByRole('complementary', { name: 'Оформление' });
    expect(
      within(panel)
        .getAllByRole('heading')
        .map((h) => h.textContent),
    ).toEqual(['Цвет линии', 'Линия', 'Стрелка']);
    expect(pressed(screen.getByRole('group', { name: 'Начертание линии' }))).toEqual(['Штриховая']);
    expect(pressed(screen.getByRole('group', { name: 'Толщина линии' }))).toEqual(['Тонкая']);
    expect(pressed(screen.getByRole('group', { name: 'Цвет линии' }))).toEqual(['Основной']);
  });

  it('changes colours, line and text of the selection', () => {
    const onChange = vi.fn();
    render(
      <StylePanel
        style={{
          stroke: DEFAULT_STROKE,
          fill: DEFAULT_FILL,
          strokeStyle: 'solid',
          strokeWidth: 1.5,
          textColor: DEFAULT_STROKE,
          fontSize: 16,
          fontFamily: 'sans',
          bold: false,
          italic: null,
          align: 'center',
        }}
        onChange={onChange}
      />,
    );
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Заливка' })).getByRole('button', { name: 'Синий' }),
    );
    expect(onChange).toHaveBeenLastCalledWith({ fill: '#d6e8fa' });
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Цвет линии' })).getByRole('button', {
        name: 'Красный',
      }),
    );
    expect(onChange).toHaveBeenLastCalledWith({ stroke: '#d9480f' });
    fireEvent.click(screen.getByRole('button', { name: 'Штрихпунктирная' }));
    expect(onChange).toHaveBeenLastCalledWith({ strokeStyle: 'dashDot' });
    fireEvent.click(screen.getByRole('button', { name: 'Толстая' }));
    expect(onChange).toHaveBeenLastCalledWith({ strokeWidth: 5 });

    fireEvent.change(screen.getByLabelText('Размер шрифта'), { target: { value: '32' } });
    expect(onChange).toHaveBeenLastCalledWith({ fontSize: 32 });
    fireEvent.change(screen.getByLabelText('Шрифт'), { target: { value: 'mono' } });
    expect(onChange).toHaveBeenLastCalledWith({ fontFamily: 'mono' });
    fireEvent.click(screen.getByRole('button', { name: 'Жирный' }));
    expect(onChange).toHaveBeenLastCalledWith({ bold: true });
    // Курсив у части выделенного: кнопка показывает «разное» и включает курсив у всех.
    const italic = screen.getByRole('button', { name: 'Курсив' });
    expect(italic.getAttribute('aria-pressed')).toBe('mixed');
    fireEvent.click(italic);
    expect(onChange).toHaveBeenLastCalledWith({ italic: true });
    fireEvent.click(screen.getByRole('button', { name: 'По левому краю' }));
    expect(onChange).toHaveBeenLastCalledWith({ align: 'left' });
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Цвет текста' })).getByRole('button', {
        name: 'Зелёный',
      }),
    );
    expect(onChange).toHaveBeenLastCalledWith({ textColor: '#2b8a3e' });
  });

  it('applies an own colour once it is chosen, not on every move in the palette', () => {
    const onChange = vi.fn();
    render(<StylePanel style={{ fill: '#123456' }} onChange={onChange} />);
    const own = screen.getByLabelText<HTMLInputElement>('Заливка: другой цвет');
    expect(own.value).toBe('#123456');
    expect(own.closest('label')?.hasAttribute('data-pressed')).toBe(true);
    fireEvent.input(own, { target: { value: '#abcdef' } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(own, { target: { value: '#abcdef' } });
    expect(onChange).toHaveBeenCalledWith({ fill: '#abcdef' });
  });

  it('marks nothing where the selection differs', () => {
    render(
      <StylePanel
        style={{ fill: null, fontSize: null, fontFamily: null, align: null }}
        onChange={vi.fn()}
      />,
    );
    expect(pressed(screen.getByRole('group', { name: 'Заливка' }))).toEqual([]);
    expect(screen.getByLabelText<HTMLSelectElement>('Размер шрифта').value).toBe('');
    expect(screen.getByLabelText<HTMLSelectElement>('Шрифт').value).toBe('');
    expect(pressed(screen.getByRole('group', { name: 'Выравнивание' }))).toEqual([]);
  });

  it('shows a font size from another client that is not in the list', () => {
    render(<StylePanel style={{ fontSize: 18 }} onChange={vi.fn()} />);
    expect(screen.getByLabelText<HTMLSelectElement>('Размер шрифта').value).toBe('18');
  });
});
