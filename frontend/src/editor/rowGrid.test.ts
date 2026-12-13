import { describe, expect, it } from 'vitest';
import { cellAt } from '../model/uiRows';
import { changeGrid, columnName, fitsGrid, gridText, pasteRows, rectangular } from './rowGrid';

const grid = [
  ['А', 'Б'],
  ['В', 'Г'],
];
const first = { row: 0, col: 0 };
describe('row and cell operations', () => {
  it('moves complete columns, inserts a blank row and keeps the original intact', () => {
    const moved = changeGrid(grid, first, 'column', 'after');
    expect(moved).toEqual({
      rows: [
        ['Б', 'А'],
        ['Г', 'В'],
      ],
      at: { row: 0, col: 1 },
    });
    const added = changeGrid(moved.rows, moved.at, 'row', 'insert');
    expect(added.rows).toEqual([
      ['Б', 'А'],
      ['', ''],
      ['Г', 'В'],
    ]);
    expect(changeGrid(added.rows, added.at, 'row', 'remove')).toEqual({ ...moved, at: added.at });
    expect(gridText(grid)).toBe('А\tБ\nВ\tГ');
  });
  it('keeps at least one row and column and clamps hits to the edges', () => {
    for (const axis of ['row', 'column'] as const) {
      expect(changeGrid([['1']], first, axis, 'remove')).toEqual({ rows: [['1']], at: first });
      expect(changeGrid(grid, first, axis, 'before')).toEqual({ rows: grid, at: first });
    }
    expect(cellAt({ x: 10, y: 15, w: 110, h: 50 }, { x: 120, y: 13 }, grid)).toEqual({
      row: 0,
      col: 1,
    });
  });
  it('pastes only into the requested area and expands irregular rows without overwriting neighbours', () => {
    const pasted = pasteRows('table', grid, { row: 1, col: 1 }, '1\t2\r\n3\t4\r\n', false);
    expect(rectangular(pasted)).toEqual([
      ['А', 'Б', ''],
      ['В', '1', '2'],
      ['', '3', '4'],
    ]);
    expect(pasteRows('table', grid, first, 'Имя | Роль\nИван | Редактор', true)).toEqual([
      ['Имя', 'Роль'],
      ['Иван', 'Редактор'],
    ]);
    expect(pasteRows('bullet', [['А'], ['Б']], first, '1\n2', false)).toEqual([
      ['1'],
      ['2'],
      ['Б'],
    ]);
  });
  it('uses spreadsheet column names and avoids expanding large sparse data into input fields', () => {
    expect([0, 25, 26, 27, 701, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
    expect(fitsGrid([Array<string>(600).fill(''), ['']])).toBe(false);
  });
});
