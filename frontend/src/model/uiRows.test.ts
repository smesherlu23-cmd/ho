import { describe, expect, it } from 'vitest';
import { checkItem, tableCells } from './uiRows';

describe('UI data rows', () => {
  it('keeps pasted cells, blank columns and literal pipes in tab-separated lines', () => {
    expect(tableCells('Имя | Телефон | Почта\nА | Б\t\tmail')).toEqual([
      ['Имя', 'Телефон', 'Почта'],
      ['А | Б', '', 'mail'],
    ]);
  });
  it('recognises typed marks in both keyboard layouts without stripping other text', () => {
    for (const prefix of ['[х]', '[X]', '[✓]'])
      expect(checkItem(prefix + ' Тема')).toEqual({ checked: true, text: 'Тема' });
    for (const prefix of ['', '[ ]', '[]'])
      expect(checkItem(prefix + 'Тема')).toEqual({ checked: false, text: 'Тема' });
    expect(checkItem('[UI] Экран')).toEqual({ checked: false, text: '[UI] Экран' });
  });
});
