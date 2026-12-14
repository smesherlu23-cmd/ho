/**
 * Оформление элементов: какие свойства есть у элемента, какие у них значения по умолчанию
 * и как их рисовать. Общее для холста, поля ввода текста и панели «Оформление»,
 * чтобы панель показывала ровно то, что видно на доске.
 */
import { shapeSpec } from './shapes';
import { FONT_SIZE, LABEL_FONT_SIZE } from './textLayout';
import {
  type ArrowElement,
  type ArrowHead,
  type ArrowRoute,
  type BoardElement,
  type FontFamily,
  type ShapeElement,
  type StrokeStyle,
  type TextAlign,
  isArrow,
} from './types';

/** Свойства, которые меняют на панели «Оформление». */
export interface StyleProps {
  tableBorders: boolean;
  tableHeader: boolean;
  stripedRows: boolean;
  rowDividers: boolean;
  checked: boolean;
  stroke: string;
  fill: string;
  strokeStyle: StrokeStyle;
  strokeWidth: number;
  textColor: string;
  fontSize: number;
  fontFamily: FontFamily;
  bold: boolean;
  italic: boolean;
  align: TextAlign;
  route: ArrowRoute;
  startHead: ArrowHead;
  endHead: ArrowHead;
}

export type StyleKey = keyof StyleProps;

export const STYLE_KEYS: readonly StyleKey[] = [
  'tableBorders',
  'tableHeader',
  'stripedRows',
  'rowDividers',
  'checked',
  'stroke',
  'fill',
  'strokeStyle',
  'strokeWidth',
  'textColor',
  'fontSize',
  'fontFamily',
  'bold',
  'italic',
  'align',
  'route',
  'startHead',
  'endHead',
];

/** Обычная толщина линии фигур и стрелок. */
export const LINE_WIDTH = 1.5;
/** Толщина обводки фигур с жирным контуром: конечное событие BPMN. */
export const BOLD_LINE_WIDTH = 3.5;
/** Толщина рукописного штриха. */
export const PATH_WIDTH = 2;

/** Полностью разобранное оформление текста: у каждого поля есть значение. */
export interface TextStyle {
  fontSize: number;
  lineHeight: number;
  fontFamily: FontFamily;
  bold: boolean;
  italic: boolean;
  align: TextAlign;
  color: string;
}

/** Межстрочный интервал для размера шрифта: 16 → 20, как у текста фигур до оформления. */
export function lineHeightFor(fontSize: number): number {
  return Math.round(fontSize * 1.25);
}

/** Есть ли у фигуры свободный текст по центру, который можно оформлять. */
function hasFormattedText(el: ShapeElement): boolean {
  if (el.kind === 'path') return false;
  const mode = shapeSpec(el.kind).text;
  return mode === 'center' || mode === 'label';
}

/** Оформление текста фигуры с учётом значений по умолчанию. */
export function textStyleOf(el: BoardElement): TextStyle {
  const fontSize = el.fontSize ?? (isArrow(el) ? LABEL_FONT_SIZE : FONT_SIZE);
  return {
    fontSize,
    lineHeight: lineHeightFor(fontSize),
    fontFamily: el.fontFamily ?? 'sans',
    bold: el.bold ?? false,
    italic: el.italic ?? false,
    align: el.align ?? 'center',
    color: el.textColor ?? el.stroke,
  };
}

/** Начертание и толщина линии. */
export type LineStyle = Pick<StyleProps, 'strokeStyle' | 'strokeWidth'>;

/** Линия фигуры с учётом того, как задуман её вид: граница группы, например, штриховая. */
function shapeLine(el: ShapeElement): LineStyle | null {
  if (el.kind === 'path') {
    return { strokeStyle: el.strokeStyle ?? 'solid', strokeWidth: el.strokeWidth ?? PATH_WIDTH };
  }
  const spec = shapeSpec(el.kind);
  if (spec.stroke === 'none' || (spec.rows === 'table' && el.tableBorders === false)) return null;
  return {
    strokeStyle: el.strokeStyle ?? (spec.dashed ? 'dashed' : 'solid'),
    strokeWidth: el.strokeWidth ?? (spec.stroke === 'bold' ? BOLD_LINE_WIDTH : LINE_WIDTH),
  };
}

export function arrowLine(el: ArrowElement): LineStyle {
  return { strokeStyle: el.strokeStyle, strokeWidth: el.strokeWidth ?? LINE_WIDTH };
}

/** Линия, которой рисуется элемент; null — линии у него нет (стикер, текст, картинка). */
export function lineOf(el: BoardElement): LineStyle | null {
  return isArrow(el) ? arrowLine(el) : shapeLine(el);
}

/**
 * Оформление элемента: только те свойства, которые у него есть. У картинки и вложения
 * оформления нет, у стикера нет обводки, у рукописного штриха нет заливки и текста.
 */
export function styleOf(el: BoardElement): Partial<StyleProps> {
  if (isArrow(el)) {
    const { stroke, route, startHead, endHead } = el;
    const line = { stroke, route, startHead, endHead, ...arrowLine(el) };
    if (!el.text) return line;
    const { fontSize, fontFamily, bold, italic, color, align } = textStyleOf(el);
    return { ...line, fontSize, fontFamily, bold, italic, textColor: color, align };
  }
  if (el.kind === 'image' || el.kind === 'file') return {};
  const line = shapeLine(el);
  if (el.kind === 'path') return { stroke: el.stroke, ...line };
  const spec = shapeSpec(el.kind);
  const style: Partial<StyleProps> = {
    ...(!spec.strokeOnly && { fill: el.fill }),
    ...(line && { stroke: el.stroke, ...line }),
  };
  if (spec.rows) {
    style.stripedRows = el.stripedRows ?? false;
    if (spec.rows === 'table') {
      style.tableBorders = el.tableBorders ?? true;
      style.tableHeader = el.tableHeader ?? false;
    } else style.rowDividers = el.rowDividers ?? false;
  }
  const checked = spec.initial?.checked;
  if (checked !== undefined) style.checked = el.checked ?? checked;
  if (!hasFormattedText(el)) return style;
  const text = textStyleOf(el);
  return {
    ...style,
    textColor: text.color,
    fontSize: text.fontSize,
    fontFamily: text.fontFamily,
    bold: text.bold,
    italic: text.italic,
    align: text.align,
  };
}

/** Часть правки patch, которая относится к элементу el: остальные свойства у него не меняются. */
export function stylePatchFor(
  el: BoardElement,
  patch: Partial<StyleProps>,
): Partial<StyleProps> | null {
  const own = styleOf(el);
  const result: Partial<StyleProps> = {};
  let changed = false;
  for (const key of STYLE_KEYS) {
    if (key in own && patch[key] !== undefined && own[key] !== patch[key]) {
      Object.assign(result, { [key]: patch[key] });
      changed = true;
    }
  }
  return changed ? result : null;
}

/**
 * Рисунок штриха для setLineDash и stroke-dasharray. Штрихи растут вместе с толщиной линии,
 * чтобы толстая штриховая не сливалась в сплошную. Точки — отрезки нулевой длины:
 * при скруглённых концах линии они рисуются кружками толщиной в линию.
 */
export function dashPattern(style: StrokeStyle, width: number): number[] {
  const k = Math.max(width, LINE_WIDTH) / LINE_WIDTH;
  switch (style) {
    case 'solid':
      return [];
    case 'dashed':
      return [6 * k, 5 * k];
    case 'dotted':
      return [0, 4 * k];
    case 'dashDot':
      return [10 * k, 4 * k, 0, 4 * k];
  }
}

/** Во сколько раз крупнее наконечник у линии толщиной width: растёт медленнее самой линии. */
export function headScale(width: number): number {
  return Math.sqrt(Math.max(width, LINE_WIDTH) / LINE_WIDTH);
}

/** Системные шрифты и локальные файлы Fontsource с поддержкой кириллицы. */
const FONT_STACKS: Record<Exclude<FontFamily, 'sans'>, string> = {
  times: '"Times New Roman", Tinos, "Liberation Serif", serif',
  arial: 'Arial, "Liberation Sans", sans-serif',
  inter: '"Inter Variable", Inter, sans-serif',
  roboto: '"Roboto Variable", Roboto, sans-serif',
  openSans: '"Open Sans Variable", "Open Sans", sans-serif',
  georgia: 'Georgia, "Times New Roman", Tinos, serif',
  verdana: 'Verdana, Geneva, sans-serif',
  trebuchet: '"Trebuchet MS", Arial, sans-serif',
  courier: '"Courier New", "Liberation Mono", monospace',
  serif: 'Georgia, "PT Serif", "Times New Roman", serif',
  mono: '"JetBrains Mono", "Cascadia Mono", Consolas, "DejaVu Sans Mono", monospace',
};

/** Семейство шрифта для CSS и холста. Без засечек — шрифт интерфейса uiFont. */
export function fontStack(family: FontFamily, uiFont: string): string {
  return family === 'sans' ? uiFont : FONT_STACKS[family];
}

/** Шрифт в записи CSS (свойство font) для холста. */
export function cssFont(style: TextStyle, uiFont: string): string {
  const italic = style.italic ? 'italic ' : '';
  const weight = style.bold ? '700 ' : '';
  return `${italic}${weight}${style.fontSize}px ${fontStack(style.fontFamily, uiFont)}`;
}
