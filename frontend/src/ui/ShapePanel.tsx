import { useState } from 'react';
import type { ShapePreset, Tool } from '../editor/Editor';
import styles from './ShapePanel.module.css';
import { ShapeIcon } from './ShapeIcon';
import { SHAPE_LIBRARY, UI_LIBRARY } from './shapeLibrary';

/**
 * Панель «Фигуры»: схемы и макеты интерфейсов. Поиск работает по обеим вкладкам.
 * Выбранная фигура ставится на доску щелчком или протягиванием, как фигуры с панели
 * инструментов.
 */
export function ShapePanel({
  tool,
  onPick,
  onClose,
}: {
  tool: Tool;
  onPick: (tool: Tool, preset: ShapePreset | null) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'Схемы' | 'UI/UX'>('Схемы');
  const [picked, setPicked] = useState<string | null>(null);
  const needle = query.trim().toLowerCase();
  const library = mode === 'UI/UX' ? UI_LIBRARY : SHAPE_LIBRARY;
  const groups = needle
    ? [...SHAPE_LIBRARY, ...UI_LIBRARY]
        .map((group) => ({
          ...group,
          items: group.items.filter((item) =>
            [item.label, item.keywords, group.ui && 'ui/ux макеты интерфейс'].some(
              (term) => term && term.toLowerCase().includes(needle),
            ),
          ),
        }))
        .filter((group) => group.items.length > 0)
    : library;

  return (
    <aside className={styles.panel} aria-label="Фигуры">
      <header className={styles.header}>
        <input
          className={styles.search}
          type="search"
          placeholder="Найти фигуру"
          aria-label="Найти фигуру"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button
          type="button"
          className={styles.close}
          aria-label="Закрыть фигуры"
          onClick={onClose}
        >
          ✕
        </button>
      </header>
      <div className={styles.modes} role="group" aria-label="Библиотека фигур">
        {(['Схемы', 'UI/UX'] as const).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={!needle && mode === name}
            onClick={() => {
              setMode(name);
              setQuery('');
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div key={needle ? 'search' : mode} className={styles.groups}>
        {groups.map((group) => (
          <section key={group.title} aria-label={group.title}>
            <h3 className={styles.title}>{group.title}</h3>
            <div className={group.ui ? styles.components : styles.grid}>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={styles.item}
                  aria-label={item.label}
                  title={item.label}
                  aria-pressed={tool === item.kind && picked === item.id}
                  onClick={() => {
                    setMode(group.ui ? 'UI/UX' : 'Схемы');
                    setPicked(item.id);
                    onPick(item.kind, item.preset ?? null);
                  }}
                >
                  <ShapeIcon kind={item.kind} />
                  {group.ui && <span>{item.label}</span>}
                </button>
              ))}
            </div>
          </section>
        ))}
        {groups.length === 0 && <p className={styles.empty}>Таких фигур нет</p>}
      </div>
    </aside>
  );
}
