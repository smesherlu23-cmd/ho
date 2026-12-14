import {
  ARROW_HEADS,
  type ArrowEnd,
  type ArrowHead,
  type BoardElement,
  type Bounds,
  DEFAULT_ARROW_STYLE,
  DEFAULT_PAGE,
  FONT_FAMILIES,
  type FileRef,
  type FontFamily,
  type LineFormat,
  MAX_FONT_SIZE,
  MAX_STROKE_WIDTH,
  MIN_FONT_SIZE,
  type Page,
  type Point,
  SHAPE_KINDS,
  STROKE_STYLES,
  type ShapeKind,
  type StrokeStyle,
  TEXT_ALIGNS,
  type TextAlign,
  type TextFormat,
} from './types';

/*
 * Проверка данных, пришедших от других участников. Документ доски и присутствие приходят
 * по сети от чужих клиентов, поэтому им не доверяем: элемент с битыми полями пропускается,
 * а не ломает отрисовку у всех.
 */

type Fields = Record<string, unknown>;

export const isRecord = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const isString = (value: unknown): value is string => typeof value === 'string';

// id файла сервер выдаёт сам (UUID), и оно попадает в адрес запроса. Другая строка из чужого
// документа могла бы увести запрос на другой адрес API, например «../../admin/users».
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isPoint(value: unknown): value is Point {
  return isRecord(value) && isNumber(value.x) && isNumber(value.y);
}

/** Прямоугольник с конечными координатами и положительными шириной и высотой. */
export function isBounds(value: unknown): value is Bounds {
  return (
    isRecord(value) &&
    isNumber(value.x) &&
    isNumber(value.y) &&
    isNumber(value.w) &&
    isNumber(value.h) &&
    value.w > 0 &&
    value.h > 0
  );
}

export function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isString);
}

function isShapeKind(value: unknown): value is ShapeKind {
  return SHAPE_KINDS.some((kind) => kind === value);
}

function isArrowHead(value: unknown): value is ArrowHead {
  return ARROW_HEADS.some((head) => head === value);
}

/** Проверка, что значение — один из вариантов списка. */
function oneOf<T extends string>(options: readonly T[]) {
  return (value: unknown): value is T => options.some((option) => option === value);
}

const isStrokeStyle = oneOf<StrokeStyle>(STROKE_STYLES);
const isFontFamily = oneOf<FontFamily>(FONT_FAMILIES);
const isTextAlign = oneOf<TextAlign>(TEXT_ALIGNS);
const isStrokeWidth = (value: unknown): value is number =>
  isNumber(value) && value > 0 && value <= MAX_STROKE_WIDTH;
const isFontSize = (value: unknown): value is number =>
  isNumber(value) && value >= MIN_FONT_SIZE && value <= MAX_FONT_SIZE;
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

/*
 * Необязательные поля оформления: в результат попадают только правильные. Неправильное поле
 * от чужого клиента не портит элемент, а просто не действует.
 */

function parseLineFormat(value: Fields): LineFormat {
  const format: LineFormat = {};
  if (isStrokeStyle(value.strokeStyle)) format.strokeStyle = value.strokeStyle;
  if (isStrokeWidth(value.strokeWidth)) format.strokeWidth = value.strokeWidth;
  return format;
}

function parseTextFormat(value: Fields): TextFormat {
  const format: TextFormat = {};
  if (isFontSize(value.fontSize)) format.fontSize = value.fontSize;
  if (isFontFamily(value.fontFamily)) format.fontFamily = value.fontFamily;
  if (isBoolean(value.bold)) format.bold = value.bold;
  if (isBoolean(value.italic)) format.italic = value.italic;
  if (isTextAlign(value.align)) format.align = value.align;
  if (isString(value.textColor)) format.textColor = value.textColor;
  return format;
}

/**
 * Начертание стрелки. До появления начертаний у стрелки был только признак dashed,
 * и такие стрелки остаются штриховыми.
 */
function arrowStrokeStyle(value: Fields): StrokeStyle {
  if (isStrokeStyle(value.strokeStyle)) return value.strokeStyle;
  return value.dashed === true ? 'dashed' : DEFAULT_ARROW_STYLE.strokeStyle;
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every(isNumber);
}

/** Конец стрелки только с известными полями: чужие лишние поля дальше не идут. */
function parseArrowEnd(value: unknown): ArrowEnd | null {
  if (!isRecord(value) || !isNumber(value.x) || !isNumber(value.y)) return null;
  const { x, y, shapeId, anchor } = value;
  if (shapeId === undefined) return { x, y };
  if (!isString(shapeId)) return null;
  return isPoint(anchor)
    ? { x, y, shapeId, anchor: { x: anchor.x, y: anchor.y } }
    : { x, y, shapeId };
}

/** Файл картинки или вложения только с известными полями. */
function parseFileRef(value: unknown): FileRef | null {
  if (!isRecord(value)) return null;
  const { id, name, size, type } = value;
  if (!isString(id) || !UUID.test(id) || !isString(name) || !isString(type)) return null;
  if (!isNumber(size) || size < 0) return null;
  return { id, name, size, type };
}

/** Элемент доски из данных Yjs или null, если данные не похожи на элемент. */
export function parseElement(value: unknown): BoardElement | null {
  if (!isRecord(value) || !isString(value.id) || !isNumber(value.z) || !isString(value.stroke)) {
    return null;
  }
  const groups = Array.isArray(value.groups)
    ? value.groups.flatMap((g: unknown) =>
        isRecord(g) && isString(g.id) && g.id
          ? [
              {
                id: g.id,
                ...(isString(g.name) && g.name && { name: g.name }),
                ...(isNumber(g.rotation) && { rotation: g.rotation % 360 }),
              },
            ]
          : [],
      )
    : [];
  const layer = {
    ...(groups.length && { groups }),
    ...(value.hidden === true && { hidden: true }),
    ...(value.locked === true && { locked: true }),
    ...(isString(value.layerName) && value.layerName && { layerName: value.layerName }),
  };
  const { id, z, stroke } = value;
  // Элементы, нарисованные до появления страниц, лежат на первой странице.
  const page = isString(value.page) ? value.page : DEFAULT_PAGE;
  if (value.kind === 'arrow') {
    const start = parseArrowEnd(value.start);
    const end = parseArrowEnd(value.end);
    if (!start || !end) return null;
    // У стрелок, нарисованных раньше, части полей нет: они выглядят как раньше —
    // прямая сплошная линия с наконечником на конце и без подписи.
    const defaults = DEFAULT_ARROW_STYLE;
    return {
      id,
      ...layer,
      ...parseTextFormat(value),
      kind: 'arrow',
      page,
      start,
      end,
      text: isString(value.text) ? value.text : '',
      route: value.route === 'elbow' || value.route === 'curve' ? value.route : 'straight',
      ...(isNumber(value.curvature) &&
        Math.abs(value.curvature) <= 2 && { curvature: value.curvature }),
      ...(isNumber(value.detour) && Math.abs(value.detour) <= 2 && { detour: value.detour }),
      ...(isNumber(value.elbowPosition) &&
        value.elbowPosition >= 0.05 &&
        value.elbowPosition <= 0.95 && { elbowPosition: value.elbowPosition }),
      startHead: isArrowHead(value.startHead) ? value.startHead : defaults.startHead,
      endHead: isArrowHead(value.endHead) ? value.endHead : defaults.endHead,
      strokeStyle: arrowStrokeStyle(value),
      ...(isStrokeWidth(value.strokeWidth) && { strokeWidth: value.strokeWidth }),
      stroke,
      z,
    };
  }
  const { kind, x, y, w, h, text, fill, points } = value;
  if (!isShapeKind(kind) || !isNumber(x) || !isNumber(y) || !isNumber(w) || !isNumber(h)) {
    return null;
  }
  if (!isString(text) || !isString(fill)) return null;
  const shape = {
    ...layer,
    id,
    kind,
    page,
    x,
    y,
    w,
    h,
    text,
    fill,
    stroke,
    z,
    ...(kind === 'uiTable' &&
      typeof value.tableBorders === 'boolean' && { tableBorders: value.tableBorders }),
    ...(typeof value.tableHeader === 'boolean' && { tableHeader: value.tableHeader }),
    ...(typeof value.stripedRows === 'boolean' && { stripedRows: value.stripedRows }),
    ...(typeof value.rowDividers === 'boolean' && { rowDividers: value.rowDividers }),
    ...(typeof value.checked === 'boolean' && { checked: value.checked }),
    ...(isNumber(value.rotation) && { rotation: value.rotation % 360 }),
    ...parseLineFormat(value),
    ...parseTextFormat(value),
  };
  if (kind === 'image' || kind === 'file') {
    // Картинка и вложение без файла ничего не показывают.
    const file = parseFileRef(value.file);
    return file ? { ...shape, file } : null;
  }
  if (points === undefined) return shape;
  return isNumberArray(points) ? { ...shape, points } : null;
}

/** Страница из данных Yjs или null, если данные не похожи на страницу. */
export function parsePage(id: string, value: unknown): Page | null {
  if (!isRecord(value) || !isString(value.name) || !isNumber(value.order)) return null;
  return { id, name: value.name, order: value.order };
}
