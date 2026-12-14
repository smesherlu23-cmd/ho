import { fontStack } from '../model/style';
import { Inspector } from './Inspector';
import { GeometryControls } from './GeometryControls';
import type { ComponentProps } from 'react';
import type { Arrangement, ArrangementOptions } from '../editor/arrangement';
import type { BindingState, MixedStyle } from '../editor/Editor';
import type { StyleProps } from '../model/style';
import {
  FONT_FAMILIES,
  FONT_SIZES,
  MIN_FONT_SIZE,
  MAX_FONT_SIZE,
  type FontFamily,
  TEXT_ALIGNS,
  type TextAlign,
} from '../model/types';
import { ArrangementControls } from './ArrangementControls';
import { FILL_SWATCHES, STROKE_SWATCHES } from './palette';
import {
  ColorPicker,
  HeadPicker,
  RoutePicker,
  Segmented,
  StrokeStylePicker,
  StrokeWidthPicker,
  StyleSection,
} from './StyleControls';
import controls from './StyleControls.module.css';
import styles from './StylePanel.module.css';
import { useSavedColors } from './useSavedColors';

const FONT_NAMES: Record<FontFamily, string> = {
  sans: 'Без засечек',
  times: 'Times New Roman',
  arial: 'Arial',
  inter: 'Inter',
  roboto: 'Roboto',
  openSans: 'Open Sans',
  georgia: 'Georgia',
  verdana: 'Verdana',
  trebuchet: 'Trebuchet MS',
  courier: 'Courier New',

  serif: 'С засечками',
  mono: 'Моноширинный',
};

const ALIGN_NAMES: Record<TextAlign, string> = {
  left: 'По левому краю',
  center: 'По центру',
  right: 'По правому краю',
};

/** Иконка выравнивания: три строки, прижатые к краю или к середине. */
function AlignIcon({ align }: { align: TextAlign }) {
  const lines = [14, 10, 14];
  const x = (w: number) => ({ left: 3, center: 10 - w / 2, right: 17 - w })[align];
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
      {lines.map((w, i) => (
        <rect key={i} x={x(w)} y={5 + i * 4} width={w} height="1.6" rx="0.8" fill="currentColor" />
      ))}
    </svg>
  );
}

const ALIGN_OPTIONS = TEXT_ALIGNS.map((align) => ({
  id: align,
  label: ALIGN_NAMES[align],
  icon: <AlignIcon align={align} />,
}));

/** Включено ли свойство: у всех выделенных — да, у части — «разное» (null). */
function toggleState(value: boolean | null | undefined): 'true' | 'false' | 'mixed' {
  if (value === null) return 'mixed';
  return value === true ? 'true' : 'false';
}

/**
 * Панель «Оформление» выделенного: цвета, линия, наконечники стрелок и текст. Показывает
 * только то, что есть у выделенных элементов; если у них значение разное, ничего не отмечено.
 */
export function StylePanel({
  title,
  defaults,
  style,
  onChange,
  userId,
  geometry,
  arrangement,
  rotation,
  binding,
  onDetach,
}: {
  title?: string;
  defaults?: { size: number; save: (size: number) => void };
  geometry?: ComponentProps<typeof GeometryControls>;
  style: MixedStyle;
  rotation?: { degrees: number; onChange: (degrees: number) => void };
  binding?: {
    start: BindingState;
    end: BindingState;
    resetBend: () => void;
    toggle: (side: 'start' | 'end') => void;
    auto: boolean;
    setAuto: (enabled: boolean) => void;
  };
  onDetach?: () => void;
  onChange: (patch: Partial<StyleProps>) => void;
  userId: string;
  arrangement?: {
    count: number;
    onArrange: (command: Arrangement, options: ArrangementOptions) => void;
  };
}) {
  const hasLine = style.strokeStyle !== undefined || style.strokeWidth !== undefined;
  const palette = useSavedColors(userId);
  return (
    <Inspector label="Оформление" title={title ?? 'Оформление'}>
      {geometry && <GeometryControls {...geometry} />}
      {style.stripedRows !== undefined && (
        <StyleSection title="Оформление строк">
          {(
            [
              ['tableBorders', 'Границы ячеек'],
              ['tableHeader', 'Строка заголовков'],
              ['rowDividers', 'Разделители'],
              ['stripedRows', 'Чередовать фон'],
            ] as const
          ).map(
            ([key, label]) =>
              style[key] !== undefined && (
                <label key={key} className={styles.rowOption}>
                  <input
                    type="checkbox"
                    checked={style[key] === true}
                    ref={(node) => {
                      if (node) node.indeterminate = style[key] === null;
                    }}
                    onChange={(event) => onChange({ [key]: event.target.checked })}
                  />
                  {label}
                </label>
              ),
          )}
        </StyleSection>
      )}
      {style.checked !== undefined && (
        <StyleSection title="Состояние">
          <Segmented
            label="Состояние элемента"
            options={[
              { id: 0, label: 'Выкл.' },
              { id: 1, label: 'Вкл.' },
            ]}
            value={style.checked === null ? null : Number(style.checked)}
            onChange={(value) => onChange({ checked: value === 1 })}
          />
        </StyleSection>
      )}
      {rotation && (
        <StyleSection title="Поворот">
          <div className={styles.rotation}>
            <button
              type="button"
              aria-label="Повернуть влево на 90°"
              onClick={() => rotation.onChange(rotation.degrees - 90)}
            >
              −90°
            </button>
            <label>
              <input
                key={rotation.degrees}
                type="number"
                aria-label="Угол поворота"
                defaultValue={rotation.degrees}
                onBlur={(event) => {
                  const input = event.currentTarget;
                  if (Number.isFinite(input.valueAsNumber)) rotation.onChange(input.valueAsNumber);
                  input.value = String(rotation.degrees);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') event.currentTarget.value = String(rotation.degrees);
                  if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur();
                }}
              />
              °
            </label>
            <button
              type="button"
              aria-label="Повернуть вправо на 90°"
              onClick={() => rotation.onChange(rotation.degrees + 90)}
            >
              +90°
            </button>
          </div>
        </StyleSection>
      )}
      {binding && (
        <StyleSection title="Привязка">
          {(['start', 'end'] as const).map((side) => {
            const label = side === 'start' ? 'Начало' : 'Конец';
            const action = binding[side] === 'bound' ? 'Отвязать' : 'Привязать';
            return (
              <div key={side} className={styles.endpoint}>
                {label}
                {binding[side] === 'free' ? (
                  <span>Свободно</span>
                ) : (
                  <button
                    type="button"
                    className={styles.detach}
                    aria-label={action + ' ' + label.toLowerCase()}
                    onClick={() => binding.toggle(side)}
                  >
                    {action}
                  </button>
                )}
              </div>
            );
          })}
          {onDetach && (
            <button type="button" className={styles.detach} onClick={onDetach}>
              Отвязать от фигур
            </button>
          )}
          <label className={styles.endpoint}>
            Автопривязка на доске
            <input
              type="checkbox"
              checked={binding.auto}
              onChange={(event) => binding.setAuto(event.target.checked)}
            />
          </label>
        </StyleSection>
      )}
      {arrangement && arrangement.count >= 2 && <ArrangementControls {...arrangement} />}
      {palette.error && (
        <p className={controls.paletteError} role="alert">
          Не удалось сохранить изменения палитры в браузере.
        </p>
      )}
      {style.stroke !== undefined && (
        <StyleSection title="Цвет линии">
          <ColorPicker
            label="Цвет линии"
            swatches={STROKE_SWATCHES}
            value={style.stroke}
            palette={palette}
            onChange={(stroke) => onChange({ stroke })}
          />
        </StyleSection>
      )}
      {style.fill !== undefined && (
        <StyleSection title="Заливка">
          <ColorPicker
            label="Заливка"
            swatches={FILL_SWATCHES}
            value={style.fill}
            palette={palette}
            onChange={(fill) => onChange({ fill })}
          />
        </StyleSection>
      )}
      {hasLine && (
        <StyleSection title="Линия" folded={!!title && !binding}>
          {style.strokeStyle !== undefined && (
            <StrokeStylePicker
              value={style.strokeStyle}
              onChange={(strokeStyle) => onChange({ strokeStyle })}
            />
          )}
          {style.strokeWidth !== undefined && (
            <StrokeWidthPicker
              value={style.strokeWidth}
              onChange={(strokeWidth) => onChange({ strokeWidth })}
            />
          )}
        </StyleSection>
      )}
      {style.route !== undefined && (
        <StyleSection title="Стрелка">
          <RoutePicker value={style.route} onChange={(route) => onChange({ route })} />
          {binding && (style.route === 'elbow' || style.route === 'curve') && (
            <div className={styles.bend}>
              <span>
                {style.route === 'curve' ? 'Потяните ромб на дуге' : 'Потяните ромб на сгибе'}
              </span>
              <button type="button" className={styles.detach} onClick={binding.resetBend}>
                Сбросить изгиб
              </button>
            </div>
          )}
          <HeadPicker
            side="start"
            value={style.startHead ?? null}
            onChange={(startHead) => onChange({ startHead })}
          />
          <HeadPicker
            side="end"
            value={style.endHead ?? null}
            onChange={(endHead) => onChange({ endHead })}
          />
          {style.startHead && style.endHead && style.startHead !== style.endHead && (
            <button
              type="button"
              className={styles.detach}
              onClick={() => {
                if (style.startHead && style.endHead)
                  onChange({ startHead: style.endHead, endHead: style.startHead });
              }}
            >
              Поменять наконечники местами
            </button>
          )}
        </StyleSection>
      )}
      {style.fontSize !== undefined && (
        <StyleSection title="Текст" folded={!!title && title !== 'Текст'}>
          <select
            className={controls.select}
            aria-label="Шрифт"
            style={{ width: '100%', fontFamily: fontStack(style.fontFamily ?? 'sans', 'inherit') }}
            value={style.fontFamily ?? ''}
            onChange={(e) => {
              const family = FONT_FAMILIES.find((f) => f === e.target.value);
              if (family) onChange({ fontFamily: family });
            }}
          >
            {style.fontFamily === null && <option value="">Разные</option>}
            {FONT_FAMILIES.map((family) => (
              <option
                key={family}
                value={family}
                style={{ fontFamily: fontStack(family, 'var(--font)') }}
              >
                {FONT_NAMES[family]}
              </option>
            ))}
          </select>
          <FontSizeControl value={style.fontSize} onChange={(fontSize) => onChange({ fontSize })} />
          {defaults && style.fontSize != null && (
            <button
              type="button"
              className={styles.detach}
              disabled={defaults.size === style.fontSize}
              onClick={() => {
                if (style.fontSize != null) defaults.save(style.fontSize);
              }}
            >
              {defaults.size === style.fontSize
                ? 'Размер по умолчанию · ' + String(defaults.size) + ' px'
                : 'Сделать размером по умолчанию'}
            </button>
          )}
          <div className={styles.toggles}>
            <button
              type="button"
              className={styles.toggle}
              aria-label="Жирный"
              title="Жирный (Ctrl+B)"
              aria-pressed={toggleState(style.bold)}
              onClick={() => onChange({ bold: style.bold !== true })}
            >
              <b>Ж</b>
            </button>
            <button
              type="button"
              className={styles.toggle}
              aria-label="Курсив"
              title="Курсив (Ctrl+I)"
              aria-pressed={toggleState(style.italic)}
              onClick={() => onChange({ italic: style.italic !== true })}
            >
              <i>К</i>
            </button>
          </div>
          <Segmented
            label="Выравнивание"
            options={ALIGN_OPTIONS}
            value={style.align ?? null}
            onChange={(align) => onChange({ align })}
          />
          <ColorPicker
            label="Цвет текста"
            swatches={STROKE_SWATCHES}
            value={style.textColor ?? null}
            palette={palette}
            onChange={(textColor) => onChange({ textColor })}
          />
        </StyleSection>
      )}
    </Inspector>
  );
}

function FontSizeControl({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (size: number) => void;
}) {
  return (
    <div className={styles.sizeRow}>
      <label>
        Размер
        <input
          className={controls.select}
          aria-label="Свой размер шрифта"
          type="number"
          step="any"
          min={MIN_FONT_SIZE}
          max={MAX_FONT_SIZE}
          key={value}
          placeholder="—"
          defaultValue={value ?? ''}
          onBlur={(event) => {
            const field = event.currentTarget;
            const size = field.valueAsNumber;
            if (Number.isFinite(size) && field.validity.valid && size !== value) onChange(size);
            else field.value = String(value ?? '');
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') event.currentTarget.value = String(value ?? '');
            if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur();
          }}
        />
      </label>
      <select
        className={controls.select}
        aria-label="Размер шрифта"
        value={value ?? ''}
        onChange={(e) => e.target.value && onChange(Number(e.target.value))}
      >
        {value === null && <option value="">—</option>}
        {/* Размер из чужого документа, которого нет в списке, тоже виден. */}
        {value !== null && !FONT_SIZES.some((size) => size === value) && (
          <option value={value}>{value}</option>
        )}
        {FONT_SIZES.map((size) => (
          <option key={size} value={size}>
            {size} px
          </option>
        ))}
      </select>
    </div>
  );
}

export function TextDefaults({ size, save }: { size: number; save: (size: number) => void }) {
  return (
    <Inspector title="Текст" label="Настройки инструмента">
      <StyleSection title="Размер по умолчанию">
        <FontSizeControl value={size} onChange={save} />
        <span className={styles.hint}>
          Для новых текстовых блоков на всех досках в этом браузере.
        </span>
      </StyleSection>
    </Inspector>
  );
}
