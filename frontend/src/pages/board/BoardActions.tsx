import { type ReactNode, useId, useRef, useState } from 'react';
import { useDismiss } from '../../ui/useDismiss';
import styles from './BoardActions.module.css';

/** На телефоне действия доски переезжают в раскрывающуюся панель. */
export function BoardActions({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const id = useId();
  useDismiss(ref, open, () => setOpen(false));
  return (
    <div ref={ref} className={styles.root}>
      <button
        type="button"
        className={styles.more}
        aria-label="Действия с доской"
        aria-controls={id}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        •••
      </button>
      <div
        className={styles.actions}
        id={id}
        data-open={open}
        onClick={(e) => {
          if (
            e.target instanceof Element &&
            e.target.closest('button')?.parentElement === e.currentTarget
          )
            setOpen(false);
        }}
      >
        {children}
      </div>
    </div>
  );
}
