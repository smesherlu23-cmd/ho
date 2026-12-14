import { technologyKinds } from './technology';
import type { Point } from '../canvas/camera';

/**
 * Вид фигуры. Как каждая выглядит, где у неё текст и как в неё попадает указатель,
 * описывает каталог model/shapes.ts. path — рукописный штрих, который не распознан.
 */
export const SHAPE_KINDS = [
  // Основные
  'rectangle',
  'rounded',
  'ellipse',
  'diamond',
  'triangle',
  'sticky',
  'text',
  'note',
  // Блок-схемы
  'terminal',
  'data',
  'document',
  'subprocess',
  'hexagon',
  // Инфраструктура и C4
  'database',
  'queue',
  'server',
  ...technologyKinds,
  'cloud',
  'person',
  'browser',
  'mobile',
  // Макеты интерфейсов
  'uiPhone',
  'uiBrowser',
  'uiCard',
  'uiDialog',
  'uiHeader',
  'uiNavigation',
  'uiButton',
  'uiInput',
  'uiSearch',
  'uiSelect',
  'uiCheckbox',
  'uiRadio',
  'uiSwitch',
  'uiSlider',
  'uiBadge',
  'uiAvatar',
  'uiImage',
  'uiListItem',
  // Значки, разделители и строки данных
  'uiCheck',
  'uiCross',
  'uiPlus',
  'uiMinus',
  'uiStar',
  'uiHeart',
  'uiInfo',
  'uiAlert',
  'uiBack',
  'uiForward',
  'uiChevronRight',
  'uiChevronDown',
  'uiHome',
  'uiMenu',
  'uiMore',
  'uiGrid',
  'uiMagnifier',
  'uiFilter',
  'uiSort',
  'uiTune',
  'uiPencil',
  'uiTrash',
  'uiCopy',
  'uiDownload',
  'uiProfile',
  'uiEnvelope',
  'uiChat',
  'uiBell',
  'uiBox',
  'uiRing',
  'uiDivider',
  'uiBar',
  'uiBullets',
  'uiNumbers',
  'uiChecklist',
  'uiTable',
  // UML и ER
  'class',
  'entity',
  'component',
  'package',
  'actor',
  'lifeline',
  // BPMN
  'startEvent',
  'endEvent',
  'gateway',
  // Контейнеры: в них кладут другие фигуры
  'frame',
  'group',
  'lane',
  // Файлы с диска: картинка и карточка вложения
  'image',
  'file',
  'path',
] as const;

export type ShapeKind = (typeof SHAPE_KINDS)[number];

/** straight — отрезок, elbow — ломаная под прямыми углами, curve — дуга Безье. */
export type ArrowRoute = 'straight' | 'elbow' | 'curve';

/**
 * Наконечник на конце стрелки. Кроме обычных стрелок, это обозначения UML (пустой
 * треугольник — наследование, ромбы — агрегация и композиция) и нотации «воронья лапка»
 * для связей ER: one — ровно один, zeroOrOne — ноль или один, many — один или много,
 * zeroOrMany — ноль или много.
 */
export type ArrowHead =
  | 'none'
  | 'arrow'
  | 'open'
  | 'triangle'
  | 'diamond'
  | 'filledDiamond'
  | 'circle'
  | 'one'
  | 'zeroOrOne'
  | 'many'
  | 'zeroOrMany';

export const ARROW_HEADS: readonly ArrowHead[] = [
  'none',
  'arrow',
  'open',
  'triangle',
  'diamond',
  'filledDiamond',
  'circle',
  'one',
  'zeroOrOne',
  'many',
  'zeroOrMany',
];

/** Начертание линии: сплошная, штриховая, пунктирная (точки) и штрихпунктирная. */
export const STROKE_STYLES = ['solid', 'dashed', 'dotted', 'dashDot'] as const;
export type StrokeStyle = (typeof STROKE_STYLES)[number];

/** Вид стрелки, который выбирают на панели: линия, наконечники и начертание. */
export interface ArrowStyle {
  route: ArrowRoute;
  startHead: ArrowHead;
  endHead: ArrowHead;
  strokeStyle: StrokeStyle;
}

/** Так выглядят новые стрелки и стрелки, нарисованные до появления наконечников. */
export const DEFAULT_ARROW_STYLE: ArrowStyle = Object.freeze({
  route: 'straight',
  startHead: 'none',
  endHead: 'arrow',
  strokeStyle: 'solid',
});

/** Простая линия — стрелка без наконечников. */
export const LINE_HEADS = Object.freeze({ startHead: 'none', endHead: 'none' } as const);

/** Толщины линии на панели, в мировых единицах. */
export const STROKE_WIDTHS = [1.5, 3, 5] as const;
/** Толщина, которую ещё принимаем от других участников: дальше линия закрывает всё вокруг. */
export const MAX_STROKE_WIDTH = 16;

/** Стабильные ключи шрифтов в документе. */
export const FONT_FAMILIES = [
  'sans',
  'serif',
  'mono',
  'times',
  'arial',
  'inter',
  'roboto',
  'openSans',
  'georgia',
  'verdana',
  'trebuchet',
  'courier',
] as const;
export type FontFamily = (typeof FONT_FAMILIES)[number];

export const TEXT_ALIGNS = ['left', 'center', 'right'] as const;
export type TextAlign = (typeof TEXT_ALIGNS)[number];

/** Размеры шрифта на панели. */
export const FONT_SIZES = [
  8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 26, 28, 30, 32, 36, 40, 44, 48, 56, 60, 64, 72,
  80, 96, 112, 128, 144, 160,
] as const;
/** Границы размера шрифта, который принимаем от других участников. */
export const MIN_FONT_SIZE = 8;
export const MAX_FONT_SIZE = 160;

/**
 * Оформление текста фигуры. Поля необязательны: у фигур, нарисованных раньше, их нет,
 * и текст выглядит как прежде (см. model/style.ts). Каждое поле хранится отдельно, поэтому
 * один участник делает текст жирным, другой меняет размер, и оба изменения сохраняются.
 */
export interface TextFormat {
  fontSize?: number;
  fontFamily?: FontFamily;
  bold?: boolean;
  italic?: boolean;
  align?: TextAlign;
  /** Цвет текста. Если его нет, текст того же цвета, что и обводка. */
  textColor?: string;
}

/** Линия контура или стрелки. Если полей нет, линия такая, как задумана для вида фигуры. */
export interface LineFormat {
  strokeStyle?: StrokeStyle;
  strokeWidth?: number;
}

/** Страница, на которой лежат элементы, нарисованные до появления страниц. */
export const DEFAULT_PAGE = 'main';

/** Страница доски. Порядок вкладок задаёт order, а не место в документе. */
export interface Page {
  id: string;
  name: string;
  order: number;
}

/** Файл на сервере, который показывает картинка или карточка вложения. */
export interface FileRef {
  /** id файла на доске: адрес файла — /api/boards/<доска>/files/<id>. */
  id: string;
  name: string;
  /** Размер в байтах. */
  size: number;
  /** Тип содержимого, который определил сервер. */
  type: string;
}

export interface LayerGroup {
  id: string;
  name?: string;
  rotation?: number;
}
interface Layer {
  groups?: LayerGroup[];
  layerName?: string;
  hidden?: boolean;
  locked?: boolean;
}

export interface ShapeElement extends TextFormat, LineFormat, Layer {
  /** Угол по часовой стрелке вокруг центра, в градусах. */
  rotation?: number;
  /** Выбранное состояние элемента макета. */
  checked?: boolean;
  /** Оформление строк списков и таблиц. */
  tableBorders?: boolean;
  tableHeader?: boolean;
  stripedRows?: boolean;
  rowDividers?: boolean;
  id: string;
  kind: ShapeKind;
  /** id страницы. У элементов, нарисованных до появления страниц, — DEFAULT_PAGE. */
  page: string;
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  stroke: string;
  fill: string;
  z: number;
  /** Только для path: точки x0, y0, x1, y1, … в долях рамки (0..1). */
  points?: number[];
  /** Только для image и file: файл, который они показывают. */
  file?: FileRef;
}

/** Конец стрелки: свободная точка или привязка к фигуре. */
export interface ArrowEnd {
  x: number;
  y: number;
  shapeId?: string;
  /**
   * Точка привязки в долях рамки фигуры. Есть только у концов, привязанных к линии жизни:
   * сообщение остаётся на той высоте, где его провели.
   */
  anchor?: Point;
}

export interface ArrowElement extends ArrowStyle, TextFormat, Layer {
  id: string;
  strokeWidth?: number;
  kind: 'arrow';
  /** Отклонение середины дуги от хорды в долях длины хорды. */
  curvature?: number;
  /** Положение среднего участка ломаной между концами. */
  elbowPosition?: number;
  /** Обход для концов на одной оси, в долях длины соединения. */
  detour?: number;
  page: string;
  start: ArrowEnd;
  end: ArrowEnd;
  /** Подпись посередине линии. */
  text: string;
  stroke: string;
  z: number;
}

export type BoardElement = ShapeElement | ArrowElement;

export interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type { Point };

export function isArrow(el: BoardElement): el is ArrowElement {
  return el.kind === 'arrow';
}

export const DEFAULT_STROKE = '#43434a';
export const DEFAULT_FILL = '#ffffff';
/** Цвет стикера по умолчанию. На экране, как и остальные цвета по умолчанию, зависит от темы. */
export const DEFAULT_STICKY_FILL = '#fbe9a0';
