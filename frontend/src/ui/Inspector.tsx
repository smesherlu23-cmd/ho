import { type ReactNode, useId, useState, useSyncExternalStore } from 'react';
import { ToolIcon } from './ToolIcon';
import styles from './Inspector.module.css';

export function compactWorkspace() {
  return window.innerWidth <= 720 || window.innerHeight <= 520;
}

function watchSize(listener: () => void) {
  window.addEventListener('resize', listener);
  return () => window.removeEventListener('resize', listener);
}

/** Один и тот же угол холста для свойств выделения и настроек текущего инструмента. */
export function Inspector({
  title,
  label,
  children,
}: {
  title: string;
  label: string;
  children: ReactNode;
}) {
  const id = useId();
  const compact = useSyncExternalStore(watchSize, compactWorkspace);
  const [expanded, setOpen] = useState<boolean>();
  const open = expanded ?? !compact;
  return (
    <aside data-inspector="" aria-label={label} className={styles.panel} data-expanded={open}>
      <button
        type="button"
        className={styles.heading}
        aria-label={(open ? 'Свернуть настройки — ' : 'Развернуть настройки — ') + title}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        title={open ? 'Свернуть настройки' : 'Развернуть настройки'}
      >
        <ToolIcon name="adjust" />
        <span>{title}</span>
        <ToolIcon name="chevron" />
      </button>
      <div id={id} className={styles.body} hidden={!open}>
        {children}
      </div>
    </aside>
  );
}
