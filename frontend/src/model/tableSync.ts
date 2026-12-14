import type * as Y from 'yjs';
import { newId } from './ids';
import { columnsOf, dataRows, rowText } from './uiRows';

// Старым таблицам не нужна миграция. Индексы исходного текста дают одинаковые
// ключи на всех клиентах, даже если первую правку сделали одновременно офлайн.
type Fields = Y.Map<unknown>;
type Axis = 'row' | 'column';
interface Entry {
  id: string;
  pos: number;
}
export interface TableDraft {
  mode: 'check' | 'table';
  original: string[][];
  initial: Record<Axis, Entry[]>;
  row: Entry[];
  column: Entry[];
}

function readAxis(map: Fields, axis: Axis, size: number) {
  const items = new Map<string, number>();
  for (let i = 0; i < size; i++) items.set(String(i), i);
  const prefix = axis + ':';
  map.forEach((value, key) => {
    if (!key.startsWith(prefix)) return;
    const id = key.slice(prefix.length);
    if (value === null) items.delete(id);
    else if (typeof value === 'number' && Number.isFinite(value)) items.set(id, value);
  });
  return [...items]
    .map(([id, pos]) => ({ id, pos }))
    .sort((a, b) => a.pos - b.pos || (a.id < b.id ? -1 : 1));
}

// Каждый пункт чек-листа хранится как одна ячейка, в том числе со знаками | и табуляцией.
function rowMode(map: Fields) {
  return map.get('kind') === 'uiChecklist' ? 'check' : 'table';
}

function originalText(map: Fields) {
  const base = map.get('tableBase');
  const text = map.get('text');
  return typeof base === 'string' ? base : typeof text === 'string' ? text : '';
}

function axes(map: Fields, base: string[][]) {
  return {
    row: readAxis(map, 'row', base.length),
    column: readAxis(map, 'column', columnsOf(base)),
  };
}

const cell = (r: string, c: string) => `cell:${r}:${c}`;

export function tableText(map: Fields, text: string): string {
  if (!map.has('tableBase')) return text;
  const mode = rowMode(map);
  const base = dataRows(mode, originalText(map));
  const { row, column } = axes(map, base);
  // Некорректные данные не должны превращать разреженную таблицу в гигантский массив.
  if (
    !row.length ||
    !column.length ||
    row.length * column.length > Math.max(1000000, text.length * 2)
  )
    return text;
  const current = dataRows(mode, text);
  let matches = current.length === row.length && columnsOf(current) === column.length;
  const result = row
    .map((r, i) =>
      rowText(
        column.map((c, j) => {
          const value = map.get(cell(r.id, c.id));
          const actual =
            typeof value === 'string' ? value : (base[Number(r.id)]?.[Number(c.id)] ?? '');
          if (actual !== (current[i]?.[j] ?? '')) matches = false;
          return actual;
        }),
        mode,
      ),
    )
    .join('\n');
  return matches ? text : result;
}

export function startTable(map: Fields, text: string): TableDraft {
  const mode = rowMode(map);
  const initial = axes(map, dataRows(mode, originalText(map)));
  return {
    initial,
    mode,
    original: dataRows(mode, text),
    row: initial.row.slice(),
    column: initial.column.slice(),
  };
}

function insert(entries: Entry[], index: number) {
  const left = entries[index - 1]?.pos ?? -1;
  const right = entries[index]?.pos ?? left + 2;
  entries.splice(index, 0, { id: 'n' + newId(), pos: (left + right) / 2 });
}

export function changeAxis(
  draft: TableDraft,
  axis: Axis,
  index: number,
  op: 'insert' | 'remove' | 'before' | 'after',
) {
  const entries = draft[axis];
  if (op === 'insert') insert(entries, index + 1);
  else if (op === 'remove') entries.splice(index, 1);
  else {
    const other = index + (op === 'before' ? -1 : 1);
    const a = entries[index],
      b = entries[other];
    if (a && b) {
      entries[index] = { ...b, pos: a.pos };
      entries[other] = { ...a, pos: b.pos };
    }
  }
}

function fit(entries: Entry[], size: number) {
  if (entries.length > size) entries.length = size;
  while (entries.length < size) insert(entries, entries.length);
}

export function fitDraft(draft: TableDraft, text: string) {
  const grid = dataRows(draft.mode, text);
  fit(draft.row, grid.length);
  fit(draft.column, columnsOf(grid));
}

/** Меняем только затронутые поля относительно снимка при открытии редактора.
 * text — совместимая копия для прежних клиентов, при чтении приоритет у ячеек. */
export function writeTable(map: Fields, draft: TableDraft, text: string) {
  const next = dataRows(draft.mode, text);
  fit(draft.row, next.length);
  fit(draft.column, columnsOf(next));

  const indices = (axis: Axis) => {
    const old = new Map(draft.initial[axis].map((e, i) => [e.id, { ...e, index: i }]));
    const retained = new Set(draft[axis].map((e) => e.id));
    for (const id of old.keys()) if (!retained.has(id)) map.set(axis + ':' + id, null);
    return draft[axis].map(({ id, pos }) => {
      const previous = old.get(id);
      if (previous?.pos !== pos) map.set(axis + ':' + id, pos);
      return previous?.index ?? -1;
    });
  };
  const rows = indices('row'),
    cols = indices('column');
  draft.row.forEach((r, i) => {
    const before = draft.original[rows[i] ?? -1];
    const after = next[i];
    const length = Math.min(draft.column.length, Math.max(after?.length ?? 0, before?.length ?? 0));
    for (let j = 0; j < length; j++) {
      const c = draft.column[j];
      const value = after?.[j] ?? '';
      if (c && (before?.[cols[j] ?? -1] ?? '') !== value) map.set(cell(r.id, c.id), value);
    }
  });
  map.set('text', text);
}
