import { useState, type KeyboardEvent } from 'react';
import type { Arrangement, ArrangementOptions } from '../editor/arrangement';
import { DEFAULT_GAP, validGap } from '../editor/arrangement';
import { StyleSection } from './StyleControls';
import styles from './StyleControls.module.css';

const GROUPS = [
  {
    title: 'В колонке',
    options: [
      { command: 'left', text: 'Слева', label: 'Выровнять по левому краю' },
      { command: 'horizontalCenter', text: 'По центру', label: 'Выровнять центры по горизонтали' },
      { command: 'right', text: 'Справа', label: 'Выровнять по правому краю' },
    ],
  },
  {
    title: 'В ряду',
    options: [
      { command: 'top', text: 'Сверху', label: 'Выровнять по верхнему краю' },
      { command: 'verticalCenter', text: 'По центру', label: 'Выровнять центры по вертикали' },
      { command: 'bottom', text: 'Снизу', label: 'Выровнять по нижнему краю' },
    ],
  },
] satisfies readonly {
  title: string;
  options: { command: Arrangement; text: string; label: string }[];
}[];

/** Пробел и Enter активируют кнопку в фокусе. Остальные сочетания обрабатывает холст. */
function keepButtonActivation(event: KeyboardEvent<HTMLDivElement>): void {
  if (event.code === 'Space' || event.key === 'Enter') event.stopPropagation();
}

export function ArrangementControls({
  count,
  onArrange,
}: {
  count: number;
  onArrange: (command: Arrangement, options: ArrangementOptions) => void;
}) {
  const [spacing, setSpacing] = useState(String(DEFAULT_GAP));
  const [avoidOverlap, setAvoidOverlap] = useState(true);
  const gap = Number(spacing);
  const valid = spacing.trim() !== '' && validGap(gap);
  const apply = (command: Arrangement) =>
    onArrange(command, { gap: valid ? gap : DEFAULT_GAP, avoidOverlap });
  return (
    <StyleSection title="Выравнивание объектов">
      <div
        className={styles.arrangement}
        onKeyDown={keepButtonActivation}
        onKeyUp={keepButtonActivation}
      >
        <label className={styles.spacing}>
          Зазор, ед.
          <input
            type="number"
            min="0"
            step="any"
            value={spacing}
            aria-invalid={!valid}
            onChange={(event) => setSpacing(event.target.value)}
          />
        </label>
        <div className={styles.arrangementRow}>
          <button
            type="button"
            disabled={!valid}
            className={styles.layoutButton}
            onClick={() => apply('row')}
          >
            Собрать в ряд
          </button>
          <button
            type="button"
            disabled={!valid}
            className={styles.layoutButton}
            onClick={() => apply('column')}
          >
            Собрать в колонку
          </button>
        </div>
        <label className={styles.overlap}>
          <input
            type="checkbox"
            checked={avoidOverlap}
            onChange={(event) => setAvoidOverlap(event.target.checked)}
          />
          Раздвигать при выравнивании
        </label>
        {GROUPS.map(({ title, options }) => (
          <div key={title} className={styles.arrangementGroup} role="group" aria-label={title}>
            <span className={styles.arrangementLabel}>{title}</span>
            <div className={styles.arrangementRow}>
              {options.map(({ command, text, label }) => (
                <button
                  key={command}
                  disabled={avoidOverlap && !valid}
                  type="button"
                  aria-label={label}
                  title={label}
                  onClick={() => apply(command)}
                >
                  {text}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className={styles.arrangementGroup} role="group" aria-label="Равные промежутки">
          <span className={styles.arrangementLabel}>Равные промежутки</span>
          <div className={styles.arrangementRow}>
            <button
              type="button"
              aria-label="Распределить по горизонтали"
              disabled={count < 3}
              onClick={() => apply('horizontalGap')}
            >
              По ряду
            </button>
            <button
              type="button"
              aria-label="Распределить по вертикали"
              disabled={count < 3}
              onClick={() => apply('verticalGap')}
            >
              По колонке
            </button>
          </div>
        </div>
      </div>
    </StyleSection>
  );
}
