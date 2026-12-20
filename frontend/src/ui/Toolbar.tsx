import { Inspector } from './Inspector';
import { Fragment } from 'react';
import type { Brush, Tool } from '../editor/Editor';
import type { ArrowStyle } from '../model/types';
import { ArrowStyleControls } from './ArrowStyleControls';
import { type IconName, ToolIcon } from './ToolIcon';
import styles from './Toolbar.module.css';

interface ToolButtonSpec {
  id: Tool & IconName;
  label: string;
  key: string;
}

/** Метка обсуждения. Её ставит и зритель, поэтому кнопка есть и в режиме просмотра. */
export const COMMENT_TOOL: ToolButtonSpec = { id: 'comment', label: 'Комментарий', key: 'C' };

const SHAPES: readonly ToolButtonSpec[] = [
  { id: 'rectangle', label: 'Прямоугольник', key: 'R' },
  { id: 'rounded', label: 'Скруглённый прямоугольник', key: 'U' },
  { id: 'ellipse', label: 'Эллипс', key: 'O' },
  { id: 'diamond', label: 'Ромб', key: 'D' },
  { id: 'triangle', label: 'Треугольник', key: 'Y' },
];

const TOOLS: readonly ToolButtonSpec[] = [
  { id: 'select', label: 'Выделение', key: 'V' },
  { id: 'pen', label: 'Рисование', key: 'P' },
  { id: 'rectangle', label: 'Прямоугольник', key: 'R' },
  { id: 'arrow', label: 'Стрелка', key: 'A' },
  { id: 'line', label: 'Линия', key: 'L' },
  { id: 'text', label: 'Текст', key: 'T' },
  { id: 'sticky', label: 'Стикер', key: 'S' },
  COMMENT_TOOL,
];

export function IconButton({
  icon,
  label,
  shortcut,
  pressed,
  onClick,
}: {
  icon: IconName;
  label: string;
  shortcut: string;
  pressed?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.button}
      aria-label={label}
      aria-pressed={pressed}
      title={`${label} (${shortcut})`}
      data-tip={`${label} · ${shortcut}`}
      onClick={onClick}
    >
      <ToolIcon name={icon} />
    </button>
  );
}

export function Toolbar({
  tool,
  onChange,
  brush,
  onBrushChange,
  smartDrawing,
  onSmartDrawingChange,
  autoBind,
  onAutoBindChange,
  arrowStyle,
  onArrowStyleChange,
  layersOpen,
  onLayersToggle,
  shapesOpen,
  onShapesToggle,
  onInsertFile,
  onUndo,
  onRedo,
}: {
  tool: Tool;
  onChange: (tool: Tool) => void;
  brush?: Brush;
  onBrushChange?: (patch: Partial<Brush>) => void;
  smartDrawing: boolean;
  autoBind: boolean;
  onAutoBindChange: (enabled: boolean) => void;
  onSmartDrawingChange: (enabled: boolean) => void;
  /** Вид новых стрелок и линий. Выделенные меняет панель «Оформление». */
  arrowStyle: ArrowStyle;
  onArrowStyleChange: (patch: Partial<ArrowStyle>) => void;
  /** Открыта ли панель «Фигуры». */
  layersOpen?: boolean;
  onLayersToggle?: () => void;
  shapesOpen: boolean;
  onShapesToggle: () => void;
  /** Выбор картинки или файла с диска. */
  onInsertFile: () => void;
  onUndo: () => void;
  onRedo: () => void;
}) {
  const settings =
    tool === 'arrow' ? 'Стрелка' : tool === 'line' ? 'Линия' : tool === 'pen' ? 'Рисование' : null;
  const shape = SHAPES.find((s) => s.id === tool);
  return (
    <>
      <div className={styles.library} role="group" aria-label="Объекты и правки">
        <button
          type="button"
          className={styles.named}
          data-library-toggle=""
          aria-pressed={shapesOpen}
          title="Фигуры и макеты UI/UX"
          onClick={onShapesToggle}
        >
          <ToolIcon name="shapes" />
          Фигуры
        </button>
        {onLayersToggle && (
          <button
            type="button"
            className={styles.named}
            data-library-toggle=""
            aria-pressed={layersOpen}
            title="Слои"
            onClick={onLayersToggle}
          >
            <ToolIcon name="layers" />
            Слои
          </button>
        )}
        <span className={styles.divider} />
        <IconButton icon="undo" label="Отменить" shortcut="Ctrl+Z" onClick={onUndo} />
        <IconButton icon="redo" label="Повторить" shortcut="Ctrl+Shift+Z" onClick={onRedo} />
      </div>
      <div className={styles.toolbar} role="toolbar" aria-label="Инструменты">
        {TOOLS.map((spec) => {
          const t = spec.id === 'rectangle' && shape ? shape : spec;
          return (
            <Fragment key={spec.id}>
              {(t.id === 'text' || t.id === 'comment') && <span className={styles.divider} />}
              <IconButton
                icon={t.id}
                label={t.label}
                shortcut={t.key}
                pressed={tool === t.id}
                onClick={() => onChange(t.id)}
              />
              {t.id === 'sticky' && (
                <button
                  type="button"
                  className={styles.button}
                  aria-label="Картинка или файл"
                  title="Картинка или файл с диска"
                  data-tip="Картинка или файл"
                  onClick={onInsertFile}
                >
                  <ToolIcon name="image" />
                </button>
              )}
            </Fragment>
          );
        })}
      </div>
      {settings && (
        <Inspector title={settings} label="Настройки инструмента">
          <div className={styles.options}>
            {tool === 'pen' && brush && onBrushChange && (
              <>
                <div className={styles.brush}>
                  {[false, true].map((eraser) => (
                    <button
                      type="button"
                      key={String(eraser)}
                      aria-pressed={brush.eraser === eraser}
                      onClick={() => onBrushChange({ eraser })}
                    >
                      {eraser ? 'Ластик' : 'Кисть'}
                    </button>
                  ))}
                </div>
                {brush.eraser ? (
                  <small>Проведите по штрихам, чтобы удалить их целиком.</small>
                ) : (
                  <div className={styles.brush}>
                    {['#43434a', '#1971c2', '#0ca678', '#f59f00', '#e03131', '#845ef7'].map(
                      (stroke) => (
                        <button
                          key={stroke}
                          type="button"
                          aria-label={'Цвет ' + stroke}
                          aria-pressed={brush.stroke === stroke}
                          style={{ background: stroke }}
                          onClick={() => onBrushChange({ stroke })}
                        />
                      ),
                    )}
                    <input
                      aria-label="Цвет кисти"
                      type="color"
                      value={brush.stroke}
                      onChange={(e) => onBrushChange({ stroke: e.target.value })}
                    />
                  </div>
                )}
                <label className={styles.switch}>
                  Размер
                  <input
                    type="range"
                    min="1"
                    max="16"
                    value={brush.strokeWidth}
                    onChange={(e) => onBrushChange({ strokeWidth: e.target.valueAsNumber })}
                  />
                  {brush.strokeWidth} px
                </label>
                {!brush.eraser && (
                  <label className={styles.switch}>
                    Сглаживание
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={brush.smoothing}
                      onChange={(e) => onBrushChange({ smoothing: e.target.valueAsNumber })}
                    />
                    {brush.smoothing}%
                  </label>
                )}
              </>
            )}
            {tool === 'pen' && !brush?.eraser && (
              <label
                className={styles.switch}
                title="Набросок от руки превращается в ровную фигуру или стрелку"
              >
                <input
                  type="checkbox"
                  role="switch"
                  checked={smartDrawing}
                  onChange={(e) => onSmartDrawingChange(e.target.checked)}
                />
                Умное рисование
              </label>
            )}
            {(tool === 'arrow' ||
              tool === 'line' ||
              (tool === 'pen' && !brush?.eraser && smartDrawing)) && (
              <label
                className={styles.switch}
                title="Привязывать концы к фигурам. Для свободного конца линии или стрелки удерживайте Alt"
              >
                <input
                  type="checkbox"
                  role="switch"
                  checked={autoBind}
                  onChange={(event) => {
                    onAutoBindChange(event.target.checked);
                    event.target.blur();
                  }}
                />
                Привязка
              </label>
            )}
            {(tool === 'arrow' || tool === 'line') && (
              <ArrowStyleControls
                style={arrowStyle}
                heads={tool === 'arrow'}
                onChange={onArrowStyleChange}
              />
            )}
          </div>
        </Inspector>
      )}
    </>
  );
}
