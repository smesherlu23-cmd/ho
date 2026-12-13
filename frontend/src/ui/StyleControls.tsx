import { ToolIcon } from './ToolIcon';
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from 'react';
import { HEAD_NAMES } from '../canvas/arrowHeads';
import {
  ARROW_HEADS,
  type ArrowHead,
  type ArrowRoute,
  STROKE_STYLES,
  STROKE_WIDTHS,
  type StrokeStyle,
} from '../model/types';
import { HeadIcon } from './HeadIcon';
import { type Swatch, customHex, pickerValue, swatchColor } from './palette';
import styles from './StyleControls.module.css';
import toolbar from './Toolbar.module.css';
import { useDismiss } from './useDismiss';

/*
 * Переключатели оформления для панели инструментов и панели «Оформление». Значение null
 * значит, что у выделенных элементов оно разное: тогда ни один вариант не отмечен.
 */

/** Ряд кнопок, из которых нажата одна. */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { id: T; label: string; icon?: ReactNode }[];
  value: T | null;
  onChange: (value: T) => void;
}) {
  return (
    <div className={toolbar.segmented} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.icon ? toolbar.wideButton : toolbar.segment}
          aria-label={option.icon ? option.label : undefined}
          title={option.icon ? option.label : undefined}
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
        >
          {option.icon ?? option.label}
        </button>
      ))}
    </div>
  );
}

const ROUTES: readonly { id: ArrowRoute; label: string }[] = [
  { id: 'straight', label: 'Прямая' },
  { id: 'elbow', label: 'Ломаная' },
  { id: 'curve', label: 'Кривая' },
];

export function RoutePicker({
  value,
  onChange,
}: {
  value: ArrowRoute | null;
  onChange: (route: ArrowRoute) => void;
}) {
  return (
    <div role="group" aria-label="Линия стрелки" className={styles.routes}>
      {ROUTES.map(({ id, label }) => (
        <button type="button" key={id} aria-pressed={value === id} onClick={() => onChange(id)}>
          <svg
            width="32"
            height="15"
            viewBox="0 0 32 15"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <path
              d={
                {
                  straight: 'M2 13 L30 2',
                  elbow: 'M2 13 H16 V2 H30',
                  curve: 'M2 13 C4 -4 28 19 30 2',
                }[id]
              }
            />
          </svg>
          {label}
        </button>
      ))}
    </div>
  );
}

export const STROKE_STYLE_NAMES: Record<StrokeStyle, string> = {
  solid: 'Сплошная',
  dashed: 'Штриховая',
  dotted: 'Пунктирная',
  dashDot: 'Штрихпунктирная',
};

const STROKE_STYLE_OPTIONS = STROKE_STYLES.map((style) => ({
  id: style,
  label: STROKE_STYLE_NAMES[style],
  icon: <HeadIcon head="none" side="end" strokeStyle={style} />,
}));

/** Начертание линии: сплошная, штриховая, пунктирная и штрихпунктирная. */
export function StrokeStylePicker({
  value,
  onChange,
}: {
  value: StrokeStyle | null;
  onChange: (style: StrokeStyle) => void;
}) {
  return (
    <Segmented
      label="Начертание линии"
      options={STROKE_STYLE_OPTIONS}
      value={value}
      onChange={onChange}
    />
  );
}

const WIDTH_NAMES = ['Тонкая', 'Средняя', 'Толстая'] as const;

const WIDTH_OPTIONS = STROKE_WIDTHS.map((width, i) => ({
  id: width,
  label: WIDTH_NAMES[i] ?? `${width}`,
  icon: <HeadIcon head="none" side="end" width={width} />,
}));

export function StrokeWidthPicker({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (width: number) => void;
}) {
  return (
    <Segmented label="Толщина линии" options={WIDTH_OPTIONS} value={value} onChange={onChange} />
  );
}

/** Наконечник на одном конце стрелки: кнопка с текущим и список всех под ней. */
export function HeadPicker({
  side,
  value,
  onChange,
}: {
  side: 'start' | 'end';
  value: ArrowHead | null;
  onChange: (head: ArrowHead) => void;
}) {
  const label = side === 'start' ? 'Начало стрелки' : 'Конец стрелки';
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useDismiss(root, open, () => {
    setOpen(false);
  });
  return (
    <div className={toolbar.picker} ref={root}>
      <button
        type="button"
        className={toolbar.wideButton}
        aria-label={`${label}: ${value ? HEAD_NAMES[value] : 'разные'}`}
        title={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span>{side === 'start' ? 'Начало' : 'Конец'}</span>
        <HeadIcon head={value ?? 'none'} side={side} />
      </button>
      {open && (
        <div className={toolbar.popover} role="group" aria-label={label}>
          {ARROW_HEADS.map((head) => (
            <button
              key={head}
              type="button"
              className={toolbar.wideButton}
              aria-label={HEAD_NAMES[head]}
              title={HEAD_NAMES[head]}
              aria-pressed={value === head}
              onClick={() => {
                onChange(head);
                setOpen(false);
              }}
            >
              <HeadIcon head={head} side={side} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Образцы цветов и поле своего цвета последним. */
export function ColorPicker({
  label,
  swatches,
  value,
  onChange,
  palette,
}: {
  label: string;
  swatches: readonly Swatch[];
  value: string | null;
  onChange: (color: string) => void;
  palette: { colors: readonly string[]; toggle: (color: string) => void };
}) {
  const color = customHex(value);
  const own = color !== null && !swatches.some((swatch) => swatch.color === color);
  const saved = color !== null && palette.colors.includes(color);
  return (
    <div className={styles.swatches} role="group" aria-label={label}>
      {swatches.map((swatch) => (
        <button
          key={swatch.color}
          type="button"
          className={styles.swatch}
          data-empty={swatch.color === 'transparent' || undefined}
          style={{ background: swatchColor(swatch.color) }}
          aria-label={swatch.name}
          title={swatch.name}
          aria-pressed={value === swatch.color}
          onClick={() => onChange(swatch.color)}
        />
      ))}
      <label
        className={`${styles.swatch} ${styles.custom}`}
        title="Другой цвет"
        data-pressed={(own && !saved) || undefined}
        style={own ? { background: color } : undefined}
      >
        <OwnColor key={pickerValue(value)} label={label} value={value} onPick={onChange} />
      </label>
      {palette.colors.length > 0 && (
        <div className={styles.savedSwatches} role="group" aria-label="Сохранённые цвета">
          {palette.colors.map((savedColor) => (
            <button
              key={savedColor}
              type="button"
              className={styles.swatch}
              style={{ background: savedColor }}
              aria-label={`Цвет ${savedColor}`}
              title={savedColor}
              aria-pressed={color === savedColor}
              onClick={() => onChange(savedColor)}
            />
          ))}
        </div>
      )}
      {color && (own || saved) && (
        <button type="button" className={styles.saveColor} onClick={() => palette.toggle(color)}>
          {saved ? 'Убрать из палитры' : 'Сохранить цвет'}
        </button>
      )}
    </div>
  );
}

/**
 * Поле своего цвета. Цвет применяется, когда его выбрали, а не на каждое движение по палитре:
 * иначе каждое движение было бы отдельной правкой для всех участников и шагом отмены.
 * Поэтому поле слушает событие change, а не input, которое React называет onChange.
 */
function OwnColor({
  label,
  value,
  onPick,
}: {
  label: string;
  value: string | null;
  onPick: (color: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const pick = useEffectEvent((color: string) => {
    onPick(color);
  });
  useEffect(() => {
    const input = ref.current;
    if (!input) return;
    const listeners = new AbortController();
    input.addEventListener('change', () => pick(input.value), { signal: listeners.signal });
    return () => {
      listeners.abort();
    };
  }, []);
  return (
    <input
      ref={ref}
      type="color"
      aria-label={`${label}: другой цвет`}
      defaultValue={pickerValue(value)}
    />
  );
}

/** Подписанная часть панели «Оформление». */
export function StyleSection({
  title,
  children,
  folded = false,
}: {
  title: string;
  children: ReactNode;
  folded?: boolean;
}) {
  const [expanded, setOpen] = useState<boolean>();
  const open = expanded ?? !folded;
  return (
    <section className={styles.section} aria-label={title}>
      <h3 className={styles.title}>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          {title}
          <ToolIcon name="chevron" />
        </button>
      </h3>
      <div className={styles.rows} hidden={!open}>
        {children}
      </div>
    </section>
  );
}
