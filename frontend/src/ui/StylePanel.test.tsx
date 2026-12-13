import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { storageKeys } from '../config';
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
        userId="user-1"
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
        userId="user-1"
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
    const input = screen.getByLabelText('Свой размер шрифта');
    fireEvent.change(input, { target: { value: '27.5' } });
    fireEvent.blur(input);
    expect(onChange).toHaveBeenLastCalledWith({ fontSize: 27.5 });
    fireEvent.change(input, { target: { value: '999' } });
    fireEvent.blur(input);
    expect(onChange).not.toHaveBeenCalledWith({ fontSize: 999 });
    fireEvent.change(screen.getByLabelText('Шрифт'), { target: { value: 'times' } });
    expect(onChange).toHaveBeenLastCalledWith({ fontFamily: 'times' });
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
    render(<StylePanel userId="user-1" style={{ fill: '#123456' }} onChange={onChange} />);
    const own = screen.getByLabelText<HTMLInputElement>('Заливка: другой цвет');
    expect(own.value).toBe('#123456');
    expect(own.closest('label')?.hasAttribute('data-pressed')).toBe(true);
    fireEvent.input(own, { target: { value: '#abcdef' } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(own, { target: { value: '#abcdef' } });
    expect(onChange).toHaveBeenCalledWith({ fill: '#abcdef' });
  });

  it('saves a custom colour for the same account and reapplies it to a different property', () => {
    const userId = 'palette-user';
    localStorage.removeItem(storageKeys.savedColors(userId));
    const onChange = vi.fn();
    const fill = render(
      <StylePanel userId={userId} style={{ fill: '#ABCDEF' }} onChange={onChange} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить цвет' }));
    expect(screen.getByRole('button', { name: 'Цвет #abcdef' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fill.unmount();

    const other = render(
      <StylePanel
        userId="another-palette-user"
        style={{ stroke: DEFAULT_STROKE }}
        onChange={onChange}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Цвет #abcdef' })).toBeNull();
    other.unmount();

    const line = render(
      <StylePanel userId={userId} style={{ stroke: DEFAULT_STROKE }} onChange={onChange} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Цвет #abcdef' }));
    expect(onChange).toHaveBeenLastCalledWith({ stroke: '#abcdef' });
    line.rerender(<StylePanel userId={userId} style={{ stroke: '#abcdef' }} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Убрать из палитры' }));
    expect(screen.queryByRole('button', { name: 'Цвет #abcdef' })).toBeNull();
  });

  it('marks nothing where the selection differs', () => {
    render(
      <StylePanel
        userId="user-1"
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
    render(<StylePanel userId="user-1" style={{ fontSize: 18 }} onChange={vi.fn()} />);
    expect(screen.getByLabelText<HTMLSelectElement>('Размер шрифта').value).toBe('18');
  });
});
