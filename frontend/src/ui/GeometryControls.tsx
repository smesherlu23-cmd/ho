import { useState } from 'react';
import type { Bounds } from '../model/types';
import { StyleSection } from './StyleControls';
import styles from './StylePanel.module.css';

const names = { x: 'Координата X', y: 'Координата Y', w: 'Ширина', h: 'Высота' };

export function GeometryControls({
  box,
  change,
}: {
  box: Bounds;
  change: (patch: Partial<Bounds>) => void;
}) {
  const [linked, setLinked] = useState(false);
  const [draft, setDraft] = useState<{ field: keyof Bounds; value: string }>();
  return (
    <StyleSection title="Положение и размер">
      <div className={styles.geometry}>
        {(['x', 'y', 'w', 'h'] as const).map((field) => {
          const editing = draft?.field === field;
          const display = String(Number(box[field].toFixed(4)));
          return (
            <label key={field}>
              {field.toUpperCase()}
              <input
                type="text"
                inputMode="decimal"
                aria-label={names[field]}
                value={editing ? draft.value : display}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => setDraft({ field, value: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                  if (e.key === 'Escape') {
                    setDraft(undefined);
                    e.currentTarget.value = '';
                    e.currentTarget.blur();
                  }
                }}
                onBlur={(e) => {
                  const raw = e.currentTarget.value.trim().replace(',', '.');
                  setDraft(undefined);
                  const n = Number(raw);
                  if (!editing || !raw || !Number.isFinite(n) || n === box[field]) return;
                  const patch: Partial<Bounds> = { [field]: n };
                  if (linked && field === 'w') patch.h = (n * box.h) / box.w;
                  if (linked && field === 'h') patch.w = (n * box.w) / box.h;
                  change(patch);
                }}
              />
            </label>
          );
        })}
      </div>
      <label className={styles.rowOption}>
        <input type="checkbox" checked={linked} onChange={(e) => setLinked(e.target.checked)} />
        Сохранять пропорции
      </label>
    </StyleSection>
  );
}
