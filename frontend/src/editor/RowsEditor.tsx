import { changeAxis, fitDraft } from '../model/tableSync';
import { type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { worldToScreen } from '../canvas/camera';
import { center } from '../model/geometry';
import type { ShapeElement } from '../model/types';
import { type Cell, type RowMode, checkItem, columnsOf, dataRows } from '../model/uiRows';
import controls from '../ui/controls.module.css';
import type { Editor } from './Editor';
import {
  type Axis,
  type Operation,
  changeGrid,
  columnName,
  fitsGrid,
  gridText,
  pasteRows,
  rectangular,
} from './rowGrid';
import styles from './RowsEditor.module.css';

const first = { row: 0, col: 0 };

function Actions({
  axis,
  index,
  count,
  change,
}: {
  axis: Axis;
  index: number;
  count: number;
  change: (op: Operation) => void;
}) {
  const row = axis === 'row';
  const label = row ? 'строку' : 'столбец';
  const action = (op: Operation, title: string, icon: string, disabled: boolean) => (
    <button
      type="button"
      className={op === 'remove' ? styles.remove : styles.move}
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={() => change(op)}
    >
      {icon}
    </button>
  );
  return (
    <div className={styles.actions}>
      <span>{row ? 'Строка ' + String(index + 1) : 'Столбец ' + columnName(index)}</span>
      {action(
        'before',
        row ? 'Переместить строку вверх' : 'Переместить столбец влево',
        row ? '↑' : '←',
        index === 0,
      )}
      {action(
        'after',
        row ? 'Переместить строку вниз' : 'Переместить столбец вправо',
        row ? '↓' : '→',
        index === count - 1,
      )}
      {action('remove', 'Удалить ' + label, '×', count === 1)}
    </div>
  );
}

export function RowsEditor({
  editor,
  element,
  mode,
  title,
}: {
  editor: Editor;
  element: ShapeElement;
  mode: RowMode;
  title: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(editor.editingText);
  const [grid, setGrid] = useState(() => {
    const rows = dataRows(mode, text);
    return fitsGrid(rows) ? rectangular(rows) : null;
  });
  const [at, setAt] = useState(editor.editingCell);
  const [focus, setFocus] = useState(editor.editingCell);
  const [fresh, setFresh] = useState(editor.editingNewRows);
  const table = mode === 'table';
  const [borders, setBorders] = useState(element.tableBorders ?? true);
  const columns = grid ? columnsOf(grid) : 1;
  const position = worldToScreen(editor.camera, center(element));
  const plain = grid === null;
  const finish = () => editor.stopEditing();

  useLayoutEffect(() => {
    const field = panel.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(
      plain ? 'textarea' : `[data-cell="${focus.row}-${focus.col}"]`,
    );
    field?.focus({ preventScroll: true });
    field?.select();
    field?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [focus, plain]);

  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (
        e.target instanceof Node &&
        !panel.current?.contains(e.target) &&
        editor.editingId === element.id
      )
        editor.stopEditing();
    };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [editor, element.id]);

  function update(value: string, fromGrid = false) {
    setFresh(false);
    setText(value);
    editor.setEditingText(value, fromGrid);
  }
  function show(rows: string[][], cell: Cell) {
    setGrid(fitsGrid(rows) ? rectangular(rows) : null);
    setAt(cell);
    setFocus({ ...cell });
  }
  function apply(rows: string[][], cell: Cell) {
    update(gridText(rows, mode), true);
    show(rows, cell);
  }
  function change(axis: Axis, op: Operation) {
    if (!grid) return;
    const result = changeGrid(grid, at, axis, op);
    if (editor.tableDraft && result.rows !== grid) {
      fitDraft(editor.tableDraft, gridText(grid, mode));
      changeAxis(editor.tableDraft, axis, axis === 'row' ? at.row : at.col, op);
    }
    apply(result.rows, result.at);
  }
  function write(cell: Cell, value: string) {
    if (!grid) return;
    const next = grid.map((line, i) =>
      i === cell.row ? line.map((old, j) => (j === cell.col ? value : old)) : line,
    );
    setGrid(next);
    update(gridText(next, mode), true);
  }
  function navigate(event: KeyboardEvent<HTMLInputElement>, cell: Cell) {
    if (!grid || event.nativeEvent.isComposing || event.ctrlKey || event.metaKey || event.altKey)
      return;
    const { row, col } = cell;
    const step = event.shiftKey ? -1 : 1;
    let target: Cell;
    if (event.key === 'Tab' && table) {
      const offset = row * columns + col + step;
      if (offset < 0 || offset >= grid.length * columns) return;
      target = { row: Math.floor(offset / columns), col: offset % columns };
    } else if (event.key === 'Enter') {
      if (!table || (step > 0 && row === grid.length - 1)) {
        event.preventDefault();
        change('row', 'insert');
        return;
      }
      target = { row: row + step, col };
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      target = { row: row + (event.key === 'ArrowDown' ? 1 : -1), col };
    } else if (
      event.key === 'Backspace' &&
      !table &&
      !event.currentTarget.value &&
      grid.length > 1
    ) {
      event.preventDefault();
      change('row', 'remove');
      return;
    } else return;
    if (target.row < 0 || target.row >= grid.length) return;
    event.preventDefault();
    setFocus(target);
  }

  return (
    <div
      ref={panel}
      role="dialog"
      aria-label={title}
      className={styles.panel}
      style={{
        left: `clamp(min(48%, 260px), ${position.x}px, max(52%, 100% - 260px))`,
        top: `clamp(min(48%, 228px), ${position.y}px, max(52%, 100% - 228px))`,
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.nativeEvent.isComposing) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          editor.cancelRowEditing();
        }
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          finish();
        }
      }}
      onBlur={(e) => {
        if (
          e.relatedTarget instanceof Node &&
          !e.currentTarget.contains(e.relatedTarget) &&
          editor.editingId === element.id
        )
          finish();
      }}
    >
      <header className={styles.header}>
        <strong>{title}</strong>
        {table && editor.editingNewRows && (
          <label className={styles.borders}>
            <input
              type="checkbox"
              checked={borders}
              onChange={(event) => {
                const enabled = event.target.checked;
                setBorders(enabled);
                editor.setStyle({ tableBorders: enabled });
              }}
            />
            Границы ячеек
          </label>
        )}
        <div className={styles.tabs}>
          <button
            type="button"
            aria-pressed={!!grid}
            disabled={!grid && !fitsGrid(dataRows(mode, text))}
            onClick={() => {
              if (!grid) show(dataRows(mode, text), first);
            }}
          >
            {table ? 'Ячейки' : 'Пункты'}
          </button>
          <button type="button" aria-pressed={!grid} onClick={() => setGrid(null)}>
            Текст
          </button>
        </div>
      </header>
      {grid ? (
        <>
          <div className={styles.body}>
            <table
              className={styles.grid}
              style={{ minWidth: table ? columns * 124 + 36 : undefined }}
            >
              {table && (
                <thead>
                  <tr>
                    <th aria-label="Номер строки" />
                    {grid[0]?.map((_, j) => (
                      <th key={j} className={at.col === j ? styles.active : undefined}>
                        {columnName(j)}
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody>
                {grid.map((row, i) => (
                  <tr key={i}>
                    <th className={at.row === i ? styles.active : undefined}>
                      {mode === 'check' ? (
                        <input
                          type="checkbox"
                          aria-label={`Отметить пункт ${i + 1}`}
                          checked={checkItem(row[0] ?? '').checked}
                          onFocus={() => setAt({ row: i, col: 0 })}
                          onChange={(e) =>
                            write(
                              { row: i, col: 0 },
                              (e.target.checked ? '[x] ' : '[ ] ') + checkItem(row[0] ?? '').text,
                            )
                          }
                        />
                      ) : mode === 'bullet' ? (
                        '•'
                      ) : (
                        i + 1
                      )}
                    </th>
                    {row.map((raw, j) => {
                      const cell = { row: i, col: j };
                      const check = mode === 'check' ? checkItem(raw) : null;
                      const name = table ? `${columnName(j)}${i + 1}` : `Пункт ${i + 1}`;
                      return (
                        <td key={j}>
                          <input
                            aria-label={name}
                            data-cell={`${i}-${j}`}
                            value={check?.text ?? raw}
                            className={check?.checked ? styles.done : undefined}
                            onFocus={() => setAt(cell)}
                            onChange={(e) =>
                              write(
                                cell,
                                check
                                  ? (check.checked ? '[x] ' : '[ ] ') + e.target.value
                                  : e.target.value,
                              )
                            }
                            onKeyDown={(e) => navigate(e, cell)}
                            onPaste={(e) => {
                              const value = e.clipboardData.getData('text/plain');
                              if (
                                !value.includes('\n') &&
                                !value.includes('\r') &&
                                !(
                                  table &&
                                  (value.includes('\t') || (columns > 1 && value.includes('|')))
                                )
                              )
                                return;
                              e.preventDefault();
                              const replace = fresh && i === 0 && j === 0;
                              apply(pasteRows(mode, grid, cell, value, replace), cell);
                            }}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={styles.tools}>
            <Actions
              axis="row"
              index={at.row}
              count={grid.length}
              change={(op) => change('row', op)}
            />
            {table && (
              <Actions
                axis="column"
                index={at.col}
                count={columns}
                change={(op) => change('column', op)}
              />
            )}
          </div>
        </>
      ) : (
        <textarea
          aria-label="Текст фигуры"
          className={styles.text}
          wrap="off"
          value={text}
          onChange={(e) => update(e.target.value)}
        />
      )}
      <footer className={styles.footer}>
        {grid && (
          <div>
            <button type="button" className={styles.add} onClick={() => change('row', 'insert')}>
              {table ? '+ Строка' : '+ Пункт'}
            </button>
            {table && (
              <button
                type="button"
                className={styles.add}
                onClick={() => change('column', 'insert')}
              >
                + Столбец
              </button>
            )}
          </div>
        )}
        <div>
          <button
            type="button"
            className={controls.ghost}
            onClick={() => editor.cancelRowEditing()}
          >
            Отмена
          </button>
          <button type="button" className={controls.primary} onClick={finish}>
            Готово
          </button>
        </div>
      </footer>
    </div>
  );
}
