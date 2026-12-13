import { ToolIcon } from './ToolIcon';
import { useState, useSyncExternalStore } from 'react';
import type { Editor } from '../editor/Editor';
import { layerLabel } from '../model/layers';
import type { BoardElement } from '../model/types';
import panel from './ShapePanel.module.css';
import styles from './LayersPanel.module.css';

interface Row {
  key: string;
  group?: string;
  name: string;
  items: BoardElement[];
  depth: number;
}

function tree(items: BoardElement[], closed: Set<string>, query: string, depth = 0): Row[] {
  const siblings = new Map<string, Row>();
  for (const el of items) {
    const g = el.groups?.[depth];
    const key = g ? 'g:' + g.id : 'e:' + el.id;
    const row = siblings.get(key) ?? {
      key,
      group: g?.id,
      name: g ? (g.name ?? 'Группа') : layerLabel(el),
      items: [] as BoardElement[],
      depth,
    };
    row.items.push(el);
    siblings.set(key, row);
  }
  const rows: Row[] = [];
  for (const row of siblings.values()) {
    const matches =
      row.name.toLowerCase().includes(query) ||
      (!row.group && row.items.some((el) => el.text.toLowerCase().includes(query)));
    const children =
      row.group && (!closed.has(row.key) || query)
        ? tree(row.items, closed, matches ? '' : query, depth + 1)
        : [];
    if (matches || children.length) rows.push(row, ...children);
  }
  return rows;
}

function LayerIcon({ lock, active }: { lock?: boolean; active: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      aria-hidden="true"
    >
      {lock ? (
        <>
          <rect x="4" y="9" width="12" height="9" rx="2" />
          <path d={active ? 'M6 9V6a4 4 0 0 1 8 0v3' : 'M6 9V6a4 4 0 0 1 8 0'} />
        </>
      ) : (
        <>
          <path d="M1 10Q10 -3 19 10Q10 23 1 10Z" />
          <circle cx="10" cy="10" r="2.6" />
          {active && <path d="M2 2l16 16" />}
        </>
      )}
    </svg>
  );
}

export function LayersPanel({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const layers = useSyncExternalStore(
    (fn) => editor.subscribe(fn),
    () => editor.layers,
  );
  const [search, setSearch] = useState('');
  const [closed, setClosed] = useState(new Set<string>());
  const [renaming, rename] = useState('');
  const [drag, setDrag] = useState<string[]>([]);
  const [drop, setDrop] = useState('');
  const rows = tree([...layers].reverse(), closed, search.trim().toLowerCase());
  const selected = [...editor.selection];
  const grouped = editor.selectedGroup;
  return (
    <aside className={[panel.panel, styles.panel].join(' ')} aria-label="Слои">
      <div className={panel.header}>
        <ToolIcon name="search" />
        <input
          className={panel.search}
          type="search"
          aria-label="Поиск по слоям"
          placeholder="Поиск по слоям"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button className={panel.close} type="button" aria-label="Закрыть слои" onClick={onClose}>
          ✕
        </button>
      </div>
      <div className={styles.actions}>
        <button
          type="button"
          disabled={selected.length < 2 && !grouped}
          title={grouped ? 'Ctrl+Shift+G' : 'Ctrl+G'}
          onClick={() => (grouped ? editor.ungroupSelection() : editor.groupSelection())}
        >
          {grouped ? 'Разгруппировать' : 'Сгруппировать'}
        </button>
        <button
          type="button"
          title="На передний план"
          aria-label="На передний план"
          disabled={!selected.length}
          onClick={() => editor.reorder(selected, 'front')}
        >
          ↑
        </button>
        <button
          type="button"
          title="На задний план"
          aria-label="На задний план"
          disabled={!selected.length}
          onClick={() => editor.reorder(selected, 'back')}
        >
          ↓
        </button>
      </div>
      <div className={styles.list}>
        {!rows.length && (
          <p>{layers.length ? 'Ничего не найдено' : 'На странице пока нет объектов'}</p>
        )}
        {rows.map(({ key, group, name, items, depth }) => {
          const ids = items.map((el) => el.id);
          const locked = items.every((el) => el.locked);
          const hidden = items.every((el) => el.hidden);
          const eyeLabel = (hidden ? 'Показать ' : 'Скрыть ') + name;
          const lockLabel = (locked ? 'Разблокировать ' : 'Заблокировать ') + name;
          const expanded = !closed.has(key) || !!search;
          const active = ids.every((id) => editor.selection.has(id));
          return (
            <div
              key={key}
              className={styles.row}
              style={{ paddingLeft: 4 + Math.min(depth, 6) * 12 }}
              data-selected={active}
              data-drop={drop === key + 'up' ? 'up' : drop === key + 'down' ? 'down' : ''}
              draggable={!items.some((el) => el.locked) && renaming !== key}
              onDragStart={(e) => {
                setDrag(ids);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', name);
              }}
              onDragEnd={() => {
                setDrag([]);
                setDrop('');
              }}
              onDragOver={(e) => {
                if (!drag.length || ids.some((id) => drag.includes(id))) return;
                e.preventDefault();
                const rect = e.currentTarget.getBoundingClientRect();
                setDrop(key + (e.clientY < rect.top + rect.height / 2 ? 'up' : 'down'));
              }}
              onDrop={(e) => {
                if (!drag.length) return;
                e.preventDefault();
                const above = drop === key + 'up';
                const id = above ? ids[0] : ids.at(-1);
                if (id) editor.reorder(drag, { id, above });
                setDrop('');
                setDrag([]);
              }}
            >
              {group ? (
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-label={(expanded ? 'Свернуть ' : 'Раскрыть ') + name}
                  onClick={() => {
                    const next = new Set(closed);
                    if (expanded) next.add(key);
                    else next.delete(key);
                    setClosed(next);
                  }}
                >
                  {expanded ? '▾' : '▸'}
                </button>
              ) : (
                <span aria-hidden="true">◇</span>
              )}
              {renaming === key ? (
                <input
                  autoFocus
                  aria-label="Имя слоя"
                  defaultValue={name}
                  onFocus={(e) => e.currentTarget.select()}
                  maxLength={100}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                    if (e.key === 'Escape') {
                      e.currentTarget.value = name;
                      e.currentTarget.blur();
                    }
                  }}
                  onBlur={(e) => {
                    const value = e.currentTarget.value.trim();
                    if (value !== name) {
                      if (group) editor.renameGroup(group, value);
                      else editor.setLayer(ids, { layerName: value });
                    }
                    rename('');
                  }}
                />
              ) : (
                <button
                  type="button"
                  className={styles.name}
                  aria-pressed={active}
                  title={name + ' · Двойной щелчок для переименования'}
                  data-muted={hidden || locked}
                  onClick={(e) => {
                    const el = items.find((el) => !el.locked && !el.hidden);
                    if (el) editor.selectLayer(el.id, true, e.shiftKey, group);
                  }}
                  onDoubleClick={() => {
                    if (!items.some((el) => el.locked)) rename(key);
                  }}
                >
                  {name}
                </button>
              )}
              <button
                type="button"
                title={eyeLabel}
                aria-label={eyeLabel}
                onClick={() => editor.setLayer(ids, { hidden: !hidden })}
              >
                <LayerIcon active={hidden} />
              </button>
              <button
                type="button"
                title={lockLabel}
                aria-label={lockLabel}
                onClick={() => editor.setLayer(ids, { locked: !locked })}
              >
                <LayerIcon lock active={locked} />
              </button>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
