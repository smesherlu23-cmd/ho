import type { KeyboardEvent } from 'react';
import type { Arrangement } from '../editor/arrangement';
import { StyleSection } from './StyleControls';
import styles from './StyleControls.module.css';
import toolbar from './Toolbar.module.css';

const OPTIONS = [
  { command: 'left', label: 'Выровнять по левому краю', icon: 'start' },
  { command: 'horizontalCenter', label: 'Выровнять центры по горизонтали', icon: 'center' },
  { command: 'right', label: 'Выровнять по правому краю', icon: 'end' },
  { command: 'top', label: 'Выровнять по верхнему краю', icon: 'start', vertical: true },
  {
    command: 'verticalCenter',
    label: 'Выровнять центры по вертикали',
    icon: 'center',
    vertical: true,
  },
  { command: 'bottom', label: 'Выровнять по нижнему краю', icon: 'end', vertical: true },
  { command: 'horizontalGap', label: 'Распределить по горизонтали', icon: 'gap' },
  { command: 'verticalGap', label: 'Распределить по вертикали', icon: 'gap', vertical: true },
] satisfies readonly {
  command: Arrangement;
  label: string;
  icon: 'start' | 'center' | 'end' | 'gap';
  vertical?: boolean;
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
        {OPTIONS.map(({ command, label, icon, vertical }) => (
          <button
            key={command}
            className={toolbar.wideButton}
            type="button"
            aria-label={label}
            title={icon === 'gap' && count < 3 ? `${label} (выделите три объекта)` : label}
            disabled={icon === 'gap' && count < 3}
            onClick={() => onArrange(command)}
          >
            <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" fill="currentColor">
              <g transform={vertical ? 'matrix(0 1 1 0 0 0)' : undefined}>
                {icon === 'gap' ? (
                  <path d="M2 3h1.5v14H2zm14.5 0H18v14h-1.5zM6 6h2.5v8H6zm5.5 0H14v8h-2.5z" />
                ) : (
                  <g transform={icon === 'end' ? 'translate(20) scale(-1 1)' : undefined}>
                    {icon === 'center' ? (
                      <path d="M9.25 2h1.5v16h-1.5zM4 5h12v3H4zm2.5 7h7v3h-7z" />
                    ) : (
                      <path d="M2 2h1.5v16H2zm3.5 3h12v3h-12zm0 7h7v3h-7z" />
                    )}
                  </g>
                )}
              </g>
            </svg>
          </button>
        ))}
      </div>
    </StyleSection>
  );
}
