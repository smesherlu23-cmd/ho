import { Inspector } from './Inspector';
import { Fragment } from 'react';
import type { Tool } from '../editor/Editor';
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
            {tool === 'pen' && (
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
            {(tool === 'arrow' || tool === 'line' || (tool === 'pen' && smartDrawing)) && (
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
