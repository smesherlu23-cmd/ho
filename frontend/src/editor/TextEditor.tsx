import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { worldToScreen } from '../canvas/camera';
import { arrowPath, labelAnchor, toWorld, center as boxCenter } from '../model/geometry';
import { shapeSpec } from '../model/shapes';
import { fontStack, textStyleOf } from '../model/style';
import {
  FONT_SIZE,
  LABEL_MAX_WIDTH,
  LABEL_PADDING,
  LINE_HEIGHT,
  SECTION_PADDING,
  SMALL_FONT_SIZE,
  SMALL_LINE_HEIGHT,
  TEXT_PADDING,
  estimateMeasure,
  wrapText,
} from '../model/textLayout';
import {
  type BoardElement,
  type Bounds,
  DEFAULT_STROKE,
  type FontFamily,
  type TextAlign,
  isArrow,
} from '../model/types';
import type { Editor } from './Editor';
import styles from './TextEditor.module.css';
import { RowsEditor } from './RowsEditor';

interface Frame {
  /** Где стоит текст, в мировых координатах. */
  box: Bounds;
  fontSize: number;
  lineHeight: number;
  fontWeight?: number;
  fontFamily: FontFamily;
  italic: boolean;
  align: TextAlign;
  /** Цвет текста из документа. */
  color: string;
  /** Отступ текста сверху; null — по центру по вертикали, как на холсте. */
  top: number | null;
  /** Одна строка: Enter завершает ввод. */
  singleLine: boolean;
  /** Подпись стрелки закрывает линию, как на холсте. */
  opaque: boolean;
  /** Заголовок дорожки пишется снизу вверх, и поле повёрнуто так же. */
  vertical: boolean;
}

const base = {
  fontSize: FONT_SIZE,
  lineHeight: LINE_HEIGHT,
  fontFamily: 'sans',
  italic: false,
  align: 'center',
  top: null,
  singleLine: false,
  opaque: false,
  vertical: false,
} as const;

/** Место и вид текста элемента: те же, что при отрисовке на холсте. */
function frameOf(element: BoardElement, editor: Editor, text: string): Frame {
  if (isArrow(element)) {
    const anchor = labelAnchor(arrowPath(element, (id) => editor.page.get(id)));
    const style = textStyleOf(element);
    const lines = wrapText(estimateMeasure(style.fontSize), text, LABEL_MAX_WIDTH).length;
    const h = lines * style.lineHeight + LABEL_PADDING * 2;
    return {
      ...base,
      box: { x: anchor.x - LABEL_MAX_WIDTH / 2, y: anchor.y - h / 2, w: LABEL_MAX_WIDTH, h },
      ...style,
      fontWeight: style.bold ? 700 : undefined,
      singleLine: true,
      opaque: true,
    };
  }
  const color = element.stroke;
  if (element.kind === 'path') return { ...base, color, box: element };
  const spec = shapeSpec(element.kind);
  const box = spec.textBox(element);
  const small = { fontSize: SMALL_FONT_SIZE, lineHeight: SMALL_LINE_HEIGHT };
  switch (spec.text) {
    case 'compartments':
      return { ...base, ...small, color, box, align: 'left', top: SECTION_PADDING };
    case 'title':
      return { ...base, ...small, color, box, fontWeight: 600, align: 'left', singleLine: true };
    case 'vertical':
      return { ...base, ...small, color, box, fontWeight: 600, singleLine: true, vertical: true };
    // У картинок и вложений текста нет, и поле для них не открывается (см. hasText).
    case 'none':
    case 'label':
    case 'center': {
      const style = textStyleOf(element);
      return {
        ...base,
        box,
        singleLine: spec.text === 'label',
        fontSize: style.fontSize,
        lineHeight: style.lineHeight,
        fontWeight: style.bold ? 700 : undefined,
        fontFamily: style.fontFamily,
        italic: style.italic,
        align: style.align,
        color: style.color,
      };
    }
  }
}

/**
 * Сколько строк займёт текст в поле: с переносами по ширине, как на холсте. Ширина строки
 * оценивается без холста, как для подписей стрелок: поле ввода только ставит текст по высоте.
 */
function lineCount(text: string, frame: Frame, width: number): number {
  const room = width - TEXT_PADDING * 2;
  return Math.max(1, wrapText(estimateMeasure(frame.fontSize), text, room).length);
}

/** Поле ввода поверх фигуры или подписи стрелки, текст которой сейчас редактируется. */
export function TextEditor({ editor, id }: { editor: Editor; id: string }) {
  const element = editor.page.get(id);
  const [value, setValue] = useState(() => editor.editingText);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  // У текстового блока поле и инспектор образуют одну область ввода.
  // В Safari при нажатии на кнопку relatedTarget бывает null, поэтому
  // учитываем и нажатие мышью, и переход фокуса клавишей Tab.
  const standalone = element?.kind === 'text';
  useEffect(() => {
    const input = ref.current;
    if (!standalone || !input) return;
    const stage = input.parentElement;
    const leave = (event: Event) => {
      const target = event.target;
      if (
        target === input ||
        (target instanceof Element && stage?.contains(target.closest('[data-inspector]')))
      )
        return;
      if (editor.editingId === id) editor.stopEditing();
    };
    document.addEventListener('pointerdown', leave, true);
    document.addEventListener('focusin', leave, true);
    return () => {
      document.removeEventListener('pointerdown', leave, true);
      document.removeEventListener('focusin', leave, true);
    };
  }, [standalone, editor, id]);

  if (!element) return null;
  if (!isArrow(element) && element.kind !== 'path') {
    const { rows, label } = shapeSpec(element.kind);
    if (rows) return <RowsEditor editor={editor} element={element} mode={rows} title={label} />;
  }
  const { zoom } = editor.camera;
  const frame = frameOf(element, editor, value);
  const { box } = frame;
  // Повёрнутое поле: до поворота его ширина — высота полосы, высота — её ширина.
  const [w, boxHeight] = frame.vertical ? [box.h, box.w] : [box.w, box.h];
  const position = boxCenter(box);
  const center = worldToScreen(
    editor.camera,
    isArrow(element) ? position : toWorld(element, position),
  );
  const angle = (isArrow(element) ? 0 : (element.rotation ?? 0)) - (frame.vertical ? 90 : 0);
  const isLabel =
    !isArrow(element) && element.kind !== 'path' && shapeSpec(element.kind).text === 'label';
  const lines = isLabel ? 1 : lineCount(value, frame, w);

  const h =
    element.kind === 'text'
      ? Math.max(boxHeight, lines * frame.lineHeight + TEXT_PADDING * 2)
      : boxHeight;
  const style: CSSProperties = {
    left: center.x - (w * zoom) / 2,
    top: center.y - (h * zoom) / 2,
    width: w * zoom,
    paddingInline: frame.opaque ? 0 : TEXT_PADDING * zoom,
    overflowY: h < lines * frame.lineHeight ? 'auto' : 'hidden',
    height: h * zoom,
    fontSize: frame.fontSize * zoom,
    fontWeight: frame.fontWeight,
    fontStyle: frame.italic ? 'italic' : undefined,
    fontFamily: fontStack(frame.fontFamily, 'inherit'),
    lineHeight: `${frame.lineHeight * zoom}px`,
    textAlign: frame.align,
    paddingTop: (frame.top ?? Math.max(0, (h - frame.lineHeight * lines) / 2)) * zoom,
    transform: angle ? `rotate(${angle}deg)` : undefined,
    // Цвет по умолчанию берётся из темы, как на холсте.
    color: frame.color === DEFAULT_STROKE ? 'var(--shape-stroke)' : frame.color,
    background: frame.opaque ? 'var(--canvas-bg)' : undefined,
  };

  const finish = () => {
    editor.stopEditing();
  };

  return (
    <textarea
      ref={ref}
      data-board-text=""
      className={styles.input}
      aria-label={isArrow(element) ? 'Подпись стрелки' : 'Текст фигуры'}
      wrap={isLabel ? 'off' : 'soft'}
      value={value}
      style={style}
      onChange={(e) => {
        const next = isLabel ? e.target.value.replace(/[\r\n]+/g, ' ') : e.target.value;
        setValue(next);
        editor.setEditingText(next);
      }}
      onBlur={standalone ? undefined : finish}
      onKeyDown={(e) => {
        // Подпись и заголовок — короткие строки: Enter завершает ввод, Shift+Enter переносит.
        const submit = frame.singleLine ? !e.shiftKey : e.ctrlKey || e.metaKey;
        if (e.key === 'Escape' || (e.key === 'Enter' && submit)) {
          e.preventDefault();
          finish();
        }
      }}
    />
  );
}
