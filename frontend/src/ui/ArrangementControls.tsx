import type { KeyboardEvent } from 'react';
import type { Arrangement } from '../editor/arrangement';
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
  onArrange: (command: Arrangement) => void;
}) {
  return (
    <StyleSection title="Выравнивание объектов">
      <div
        className={styles.arrangement}
        onKeyDown={keepButtonActivation}
        onKeyUp={keepButtonActivation}
      >
        <div className={styles.arrangementRow}>
          <button type="button" className={styles.layoutButton} onClick={() => onArrange('row')}>
            Собрать в ряд
          </button>
          <button type="button" className={styles.layoutButton} onClick={() => onArrange('column')}>
            Собрать в колонку
          </button>
        </div>
        {GROUPS.map(({ title, options }) => (
          <div key={title} className={styles.arrangementGroup} role="group" aria-label={title}>
            <span className={styles.arrangementLabel}>{title}</span>
            <div className={styles.arrangementRow}>
              {options.map(({ command, text, label }) => (
                <button
                  key={command}
                  type="button"
                  aria-label={label}
                  title={label}
                  onClick={() => onArrange(command)}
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
              onClick={() => onArrange('horizontalGap')}
            >
              По ряду
            </button>
            <button
              type="button"
              aria-label="Распределить по вертикали"
              disabled={count < 3}
              onClick={() => onArrange('verticalGap')}
            >
              По колонке
            </button>
          </div>
        </div>
      </div>
    </StyleSection>
  );
}
