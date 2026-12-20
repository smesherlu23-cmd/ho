import { movePatch, previewMove } from './move';
import { growTextBox } from './textBox';
import { FONT_SIZE } from '../model/textLayout';
import { guideTargets, smartSnap, type Guide } from './guides';
import {
  container,
  groupKey,
  groupBox,
  transformMember,
  expandGroups,
  members,
  visiblePage,
  withContents,
  type SelectionBox,
} from '../model/layers';
import { fitDraft, type TableDraft } from '../model/tableSync';
import {
  type Camera,
  type ScreenSize,
  centerOn,
  fitCamera,
  initialCamera,
  panBy,
  screenToWorld,
  visibleBounds,
  zoomAt,
} from '../canvas/camera';
import { visibleGridStep } from '../canvas/grid';
import { cloneElements } from '../model/clone';
import { BoardDocument, type ElementSource } from '../model/document';
import {
  arrowPath,
  bendAt,
  bendHandle,
  bindEnd,
  center,
  contains,
  containsElement,
  contentBounds,
  distance,
  elementBounds,
  intersects,
  normalizeBounds,
  resolveArrow,
  rotatePoint,
  touchesStroke,
  toLocal,
  toWorld,
} from '../model/geometry';
import { type Cell, cellAt, columnsOf, dataRows, toggleCheckAt } from '../model/uiRows';
import { newId } from '../model/ids';
import { bindTargetAt, elementAt, hasText, isConnectable } from '../model/queries';
import { type ToolKind, shapeSpec } from '../model/shapes';
import {
  textStyleOf,
  STYLE_KEYS,
  type StyleKey,
  type StyleProps,
  styleOf,
  stylePatchFor,
} from '../model/style';
import {
  type ArrowElement,
  type ArrowEnd,
  type ArrowStyle,
  type BoardElement,
  type Bounds,
  DEFAULT_ARROW_STYLE,
  DEFAULT_PAGE,
  DEFAULT_STROKE,
  type FileRef,
  LINE_HEADS,
  type Point,
  type ShapeElement,
  isArrow,
} from '../model/types';
import { recognize } from '../recognition/recognize';
import {
  type Arrangement,
  type ArrangementOptions,
  arrangementOffsets,
  canArrange,
} from './arrangement';
import { type KeyInput, handleShortcut } from './shortcuts';
import { commitStroke } from './smartDrawing';

/** Фигуры, которые рисуются протягиванием рамки: все из каталога, кроме файлов. */
export type ShapeTool = ToolKind;
/**
 * line — простая линия, то есть стрелка без наконечников. comment ставит метку обсуждения:
 * документ он не меняет, поэтому доступен и зрителю.
 */
export type Tool = 'select' | 'pen' | 'arrow' | 'line' | 'comment' | ShapeTool;

const NON_SHAPE_TOOLS: ReadonlySet<Tool> = new Set(['select', 'pen', 'arrow', 'line', 'comment']);

function isShapeTool(tool: Tool): tool is ShapeTool {
  return !NON_SHAPE_TOOLS.has(tool);
}

/** Куда поставили метку обсуждения: точка страницы и верхний элемент под ней, если он есть. */
export interface CommentPlace {
  page: string;
  point: Point;
  element: BoardElement | undefined;
}

/** Размер холста в экранных пикселях. */
export type ViewportSize = ScreenSize;

/**
 * Заготовка для инструмента фигуры: например, интерфейс — это класс с заранее
 * написанным стереотипом. Размер заготовки заменяет размер из каталога.
 */
export interface ShapePreset {
  text?: string;
  size?: { w: number; h: number };
}

/**
 * Оформление выделенного. Поля нет, если такого свойства нет ни у одного выделенного
 * элемента (например, заливки у стрелки), и оно равно null, если у элементов оно разное.
 */
export type MixedStyle = { readonly [K in StyleKey]?: StyleProps[K] | null };

/** Свойства стрелок, которые запоминаются для следующих стрелок, когда их меняют у выделенных. */
const ARROW_STYLE_KEYS = ['route', 'startHead', 'endHead', 'strokeStyle'] as const;

export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

/** Размер в экранных пикселях: зоны захвата не зависят от масштаба. */
const HIT_TOLERANCE_PX = 6;
const HANDLE_SIZE_PX = 10;
const BIND_DISTANCE_PX = 12;
const MIN_SIZE = 8;
const DUPLICATE_OFFSET = 24;
/** Поля вокруг того, что показывают целиком, в пикселях экрана. */
const FIT_PADDING_PX = 48;
/** Насколько точка должна отстоять от края окна, чтобы считаться видной. */
const SHOW_MARGIN_PX = 64;

function normalizeRotation(degrees: number): number {
  return ((Math.round(degrees) % 360) + 360) % 360;
}

function direction(pivot: Point, point: Point): number {
  return (Math.atan2(point.y - pivot.y, point.x - pivot.x) * 180) / Math.PI;
}

export interface PointerInput {
  button?: number;
  shift?: boolean;
  alt?: boolean;
}

type Interaction =
  | { type: 'none' }
  | { type: 'pan'; last: Point }
  /** carried — то, что лежит в перетаскиваемых контейнерах и едет вместе с ними. */
  | {
      type: 'move';
      origin: Point;
      current: Point;
      anchor: Point;
      bounds: Bounds;
      targets: ReturnType<typeof guideTargets>;
      applied: Point;
      deferred?: ReadonlySet<string>;
      preview?: ElementSource;
      moved: boolean;
      shiftClick: boolean;
      deselectOnClick?: string;
      carried: ReadonlyMap<string, string>;
    }
  | {
      type: 'rotate';
      items: BoardElement[];
      start: SelectionBox;
      id: string;
      pivot: Point;
      offset: number;
      current: Point;
    }
  | {
      type: 'resize';
      items: BoardElement[];
      id: string;
      handle: Handle;
      start: SelectionBox;
      origin: Point;
    }
  | { type: 'create'; id: string; origin: Point }
  | { type: 'bend'; id: string; offset: Point }
  | { type: 'arrowEnd'; id: string; which: 'start' | 'end'; created: boolean; current?: Point }
  | { type: 'marquee'; origin: Point; current: Point; base: Set<string> }
  /** Метка обсуждения встанет, когда кнопку отпустят. */
  | { type: 'comment'; at: Point }
  | { type: 'draw' };

export type BindingState = 'bound' | 'near' | 'free';

export interface EditorState {
  startBinding: BindingState | null;
  endBinding: BindingState | null;
  readOnly: boolean;
  /** Открытая страница доски. */
  pageId: string;
  tool: Tool;
  brush: Brush;
  smartDrawing: boolean;
  autoBind: boolean;
  rotation: number | null;
  geometry: SelectionBox | null;
  canDetach: boolean;
  /** Вид новых стрелок и линий. */
  arrowStyle: ArrowStyle;
  /** Оформление выделенного или null, если у выделенного оформлять нечего. */
  selectionStyle: MixedStyle | null;
  arrangeableCount: number;
  selection: ReadonlySet<string>;
  editingId: string | null;
  camera: Camera;
}

/**
 * Логика редактора без привязки к React и DOM: принимает события указателя и клавиатуры
 * в экранных координатах холста и меняет документ, камеру и выделение.
 */
export interface Brush {
  stroke: string;
  strokeWidth: number;
  smoothing: number;
  eraser: boolean;
}
export class Editor {
  readonly doc: BoardDocument;
  /** Страница, которую видно и правят. Остальные страницы редактор не трогает. */
  pageId: string;
  camera: Camera = initialCamera;
  /** Размер холста. Его сообщает холст, пока он не показан — нули. */
  viewport: ViewportSize = { width: 0, height: 0 };
  tool: Tool = 'select';
  private defaultTextSize = FONT_SIZE;
  selection = new Set<string>();
  editingId: string | null = null;
  private draftText = '';
  private draftFromGrid = false;
  tableDraft?: TableDraft;
  private initialText = '';
  /** Текст, таблицы и списки до завершения первого ввода видны только автору. */
  private pendingShape?: ShapeElement;
  editingCell: Cell = { row: 0, col: 0 };
  editingNewRows = false;
  marquee: Bounds | null = null;
  guides: Guide[] = [];
  spaceHeld = false;
  /** Умное рисование: каждый штрих превращается в ровную фигуру, если он на неё похож. */
  smartDrawing = false;
  brush: Brush = { stroke: DEFAULT_STROKE, strokeWidth: 3, smoothing: 50, eraser: false };
  setBrush(patch: Partial<Brush>) {
    this.brush = { ...this.brush, ...patch };
    this.emit();
  }
  brushPoints(points: Point[]) {
    if (points.length === 1 && points[0])
      return [points[0], { x: points[0].x + 0.001, y: points[0].y }];
    const k = this.brush.smoothing / 200;
    if (!k || this.brush.eraser) return points;
    return points.map((p, i) => {
      const a = points[i - 1],
        b = points[i + 1];
      return a && b
        ? { x: p.x + k * (a.x + b.x - 2 * p.x), y: p.y + k * (a.y + b.y - 2 * p.y) }
        : p;
    });
  }
  autoBind = true;
  arrowStyle: ArrowStyle = DEFAULT_ARROW_STYLE;
  /**
   * Оформление выделенного и то, из чего оно посчитано: выделение и снимок страницы
   * неизменяемы, поэтому, пока ни то ни другое не сменилось, оно не пересчитывается.
   */
  private selectionStyleCache: {
    selection: ReadonlySet<string>;
    elements: readonly BoardElement[];
    style: MixedStyle | null;
    arrangeableCount: number;
  } | null = null;
  /** Элементы, скопированные в этой вкладке: их вставляет пункт меню «Вставить». */
  private clipboard: readonly BoardElement[] = [];
  /** Что вставляли последним и сколько раз подряд: каждая следующая копия сдвигается дальше. */
  private pasteSeries: { key: string; count: number } | null = null;
  /**
   * Только просмотр: можно выделять, смотреть и двигать камеру, но не менять документ.
   * Это удобство для зрителя, а не защита: правки зрителя отбрасывает сервер.
   */
  readOnly = false;
  /** Штрих, который рисуется сейчас, в мировых координатах. */
  stroke: Point[] | null = null;

  private interaction: Interaction = { type: 'none' };
  /** Заготовка для следующей фигуры. Сбрасывается, когда фигура поставлена. */
  private preset: ShapePreset | null = null;
  private readonly listeners = new Set<() => void>();
  private readonly commentListeners = new Set<(place: CommentPlace) => void>();
  /** Камеры страниц, на которых уже побывали: при возврате страница видна как прежде. */
  private readonly cameras = new Map<string, Camera>();
  /**
   * Камеру открытой страницы уже поставили: человек двигал доску или начал на ней работать,
   * за кем-то следуют или страницу открыли переходом. Тогда revealContent её не трогает.
   */
  private cameraPlaced = false;

  constructor(doc: BoardDocument = new BoardDocument()) {
    this.doc = doc;
    this.pageId = doc.pages()[0]?.id ?? DEFAULT_PAGE;
    doc.onChange(() => {
      // Открытую страницу удалили (в том числе другие участники): переходим на первую.
      if (!doc.hasPage(this.pageId)) {
        this.cameras.delete(this.pageId);
        this.setPage(doc.pages()[0]?.id ?? DEFAULT_PAGE);
      }
      // Убираем из выделения то, что удалили.

      if ([...this.selection].some((id) => !this.eligible(id))) {
        this.selection = new Set([...this.selection].filter((id) => this.eligible(id)));
      }
      // Фигуру удалил другой участник, пока здесь шёл ввод: сохранять текст некуда.
      if (this.editingId && !this.eligible(this.editingId)) {
        this.clearDraft();
      }
      this.emit();
    });
  }

  /** Элементы открытой страницы. */
  get page(): ElementSource {
    if (this.interaction.type === 'move' && this.interaction.preview)
      return this.interaction.preview;
    return visiblePage(this.doc.page(this.pageId));
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Подписка на метки обсуждений, которые ставят инструментом «Комментарий». */
  onPlaceComment(listener: (place: CommentPlace) => void): () => void {
    this.commentListeners.add(listener);
    return () => {
      this.commentListeners.delete(listener);
    };
  }

  getState(): EditorState {
    const { style, arrangeableCount } = this.selectionFormatting();
    const single = this.singleSelected();
    const geometry = this.selectionBox();
    return {
      readOnly: this.readOnly,
      pageId: this.pageId,
      tool: this.tool,
      brush: this.brush,
      smartDrawing: this.smartDrawing,
      autoBind: this.autoBind,
      geometry,
      rotation: geometry ? (geometry.rotation ?? 0) : null,
      startBinding: this.bindingState('start'),
      endBinding: this.bindingState('end'),
      canDetach: !!single && isArrow(single) && !!(single.start.shapeId ?? single.end.shapeId),
      arrowStyle: this.arrowStyle,
      selectionStyle: style,
      arrangeableCount,
      selection: this.selection,
      editingId: this.editingId,
      camera: this.camera,
    };
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  /** Все слои, включая скрытые, в порядке от заднего к переднему. */
  get layers() {
    return this.doc.page(this.pageId).list();
  }
  private inside?: string;

  private eligible(id: string) {
    const el = this.lookup(id);
    return !!el && !el.hidden && !el.locked;
  }

  private unit(id: string) {
    return expandGroups(this.layers, [id], this.inside);
  }

  selectLayer(id: string, individual = false, extend = false, group?: string) {
    const el = this.lookup(id);
    if (!el || !this.eligible(id)) return;
    if (individual) {
      const index = el.groups?.findIndex((g) => g.id === group) ?? -1;
      this.inside = group ? el.groups?.[index - 1]?.id : el.groups?.at(-1)?.id;
    }
    const ids = this.unit(id);
    const next = new Set(extend ? this.selection : []);
    const remove = extend && next.has(id);
    for (const key of ids)
      if (remove) next.delete(key);
      else next.add(key);
    this.selection = next;
    this.emit();
  }

  private mutate(action: () => void) {
    if (this.readOnly) return;
    this.doc.stopCapturing();
    this.doc.transact(action);
    this.doc.stopCapturing();
  }

  get selectedGroup() {
    const firstId = this.selection.values().next().value;
    if (!firstId) return;
    const first = this.lookup(firstId);
    const key = first && groupKey(first, this.inside);
    if (!key) return;
    for (const id of this.selection) {
      const item = this.lookup(id);
      if (!item || groupKey(item, this.inside) !== key) return;
    }
    return first.groups?.find((g) => g.id === key);
  }

  groupSelection() {
    if (this.readOnly || this.selection.size < 2 || this.selectedGroup) return;
    const items = this.selectedElements();
    const group = { id: newId() };
    const parent = this.inside;
    if (parent && !items.every((el) => el.groups?.some((g) => g.id === parent))) return;
    this.mutate(() => {
      for (const el of items) {
        const groups = [...(el.groups ?? [])];
        groups.splice(parent ? groups.findIndex((g) => g.id === parent) + 1 : 0, 0, group);
        this.doc.update(el.id, { groups });
      }
    });
    this.selection = new Set(this.selection);
    this.emit();
  }

  ungroupSelection() {
    const group = this.selectedGroup;
    if (!group || this.readOnly) return;
    this.mutate(() => {
      for (const el of members(this.layers, group.id))
        this.doc.update(el.id, { groups: el.groups?.filter((g) => g.id !== group.id) });
    });
    this.selection = new Set(this.selection);
    this.emit();
  }

  leaveGroup() {
    const key = this.inside;
    const items = key ? members(this.layers, key) : [];
    const path = items[0]?.groups;
    const index = path?.findIndex((g) => g.id === key) ?? -1;
    this.inside = path?.[index - 1]?.id;
    this.select(items.map((el) => el.id));
  }

  setLayer(
    ids: readonly string[],
    patch: { layerName?: string; locked?: boolean; hidden?: boolean },
  ) {
    const items = ids.map(this.lookup);
    this.mutate(() => {
      for (const el of items) {
        if (!el || (el.locked && patch.layerName !== undefined)) continue;
        this.doc.update(el.id, patch);
      }
    });
  }

  renameGroup(key: string, name: string) {
    this.mutate(() => {
      for (const el of members(this.layers, key))
        if (!el.locked)
          this.doc.update(el.id, {
            groups: el.groups?.map((g) => (g.id === key ? { ...g, name } : g)),
          });
    });
  }

  reorder(ids: readonly string[], target: 'front' | 'back' | { id: string; above: boolean }) {
    const keys = new Set(ids);
    const moving = this.layers.filter((el) => keys.has(el.id));
    if (!moving.length || moving.some((el) => el.locked)) return;
    const rest = this.layers.filter((el) => !keys.has(el.id));
    const i = typeof target === 'string' ? 0 : rest.findIndex((el) => el.id === target.id);
    if (i < 0) return;
    const index =
      target === 'front' ? rest.length : target === 'back' ? 0 : i + Number(target.above);
    const left = rest[index - 1]?.z,
      right = rest[index]?.z;
    const start = left ?? (right ?? 0) - moving.length - 1;
    const step = right === undefined ? 1 : (right - start) / (moving.length + 1);
    this.mutate(() => {
      if (step > 1e-6)
        moving.forEach((el, j) => this.doc.update(el.id, { z: start + (j + 1) * step }));
      else {
        rest.splice(index, 0, ...moving);
        rest.forEach((el, j) => this.doc.update(el.id, { z: j }));
      }
    });
  }

  selectionBox(): SelectionBox | null {
    const single = this.singleSelected();
    if (single && !isArrow(single))
      return { x: single.x, y: single.y, w: single.w, h: single.h, rotation: single.rotation ?? 0 };
    const group = this.selectedGroup;
    return group ? groupBox(this.selectedElements(), this.lookup, group.rotation ?? 0) : null;
  }

  private transformGroup(items: readonly BoardElement[], from: SelectionBox, to: SelectionBox) {
    const group = this.selectedGroup;
    if (!group || items.some((el) => !this.eligible(el.id))) return;
    const delta = (to.rotation ?? 0) - (from.rotation ?? 0);
    this.doc.transact(() => {
      for (const el of items) {
        const patch = transformMember(el, from, to);
        if (delta)
          patch.groups = el.groups?.map((g, i, path) =>
            i < path.findIndex((item) => item.id === group.id)
              ? g
              : { ...g, rotation: normalizeRotation((g.rotation ?? 0) + delta) },
          );
        this.doc.update(el.id, patch);
      }
    });
  }

  setGeometry(patch: Partial<Bounds>) {
    const box = this.selectionBox();
    if (!box || this.readOnly || Object.values(patch).some((n) => !Number.isFinite(n))) return;
    const next = { ...box, ...patch };
    if (next.w <= 0 || next.h <= 0) return;
    const dx = next.x - box.x,
      dy = next.y - box.y;
    const single = this.singleSelected();
    const carried = [...this.carriedBySelection().keys()].map(this.lookup);
    this.mutate(() => {
      if (single && !isArrow(single)) {
        this.updateShape(single.id, patch);
      } else this.transformGroup(this.selectedElements(), box, next);
      if (dx || dy) for (const item of carried) this.moveElement(item, dx, dy);
    });
  }

  nudge(dx: number, dy: number) {
    if (!this.selection.size || this.readOnly) return false;
    this.mutate(() => this.moveSelection(dx, dy, this.carriedBySelection()));
    return true;
  }

  readonly lookup = (id: string) =>
    this.pendingShape?.id === id ? this.pendingShape : this.page.get(id);

  private updateShape(id: string, patch: Partial<ShapeElement>) {
    if (this.pendingShape?.id !== id) {
      this.doc.update(id, patch);
      return;
    }
    this.pendingShape = { ...this.pendingShape, ...patch };
    this.selectionStyleCache = null;
    this.emit();
  }

  private discardPendingShape() {
    if (!this.pendingShape) return;
    this.pendingShape = undefined;
    this.selection = new Set();
  }

  private arrow(id: string): ArrowElement | undefined {
    const el = this.lookup(id);
    return el && isArrow(el) ? el : undefined;
  }

  private shape(id: string): ShapeElement | undefined {
    const el = this.lookup(id);
    return el && !isArrow(el) ? el : undefined;
  }

  // ---------- Инструменты, выделение, камера ----------

  /** Включает и выключает просмотр. Незавершённое действие и ввод текста отменяются. */
  setReadOnly(readOnly: boolean): void {
    if (readOnly === this.readOnly) return;
    this.readOnly = readOnly;
    if (readOnly) {
      this.doc.stopCapturing();
      this.discardPendingShape();
      this.interaction = { type: 'none' };
      this.stroke = null;
      this.guides = [];
      this.marquee = null;
      this.clearDraft();
      this.tool = 'select';
    }
    this.emit();
  }

  /**
   * Открывает другую страницу. Набранный текст сохраняется, начатое действие отменяется,
   * выделение снимается. Камера у каждой страницы своя.
   */
  setPage(id: string): void {
    if (id === this.pageId || !this.doc.hasPage(id)) return;
    this.stopEditing();
    this.doc.stopCapturing();
    this.interaction = { type: 'none' };
    this.stroke = null;
    this.guides = [];
    this.marquee = null;
    this.selection = new Set();
    this.cameras.set(this.pageId, this.camera);
    this.inside = undefined;
    this.pageId = id;
    // Страница, открытая впервые, показывает своё содержимое целиком.
    this.camera = this.cameras.get(id) ?? this.fittedCamera() ?? initialCamera;
    this.cameraPlaced = true;
    this.emit();
  }

  setSmartDrawing(enabled: boolean): void {
    this.smartDrawing = enabled;
    this.emit();
  }

  private selectedElements(): BoardElement[] {
    return [...this.selection].map(this.lookup).filter((el) => el !== undefined);
  }

  /**
   * Оформление выделенного: общее значение каждого свойства или null, если оно разное.
   * Пока оно не изменилось, отдаётся тот же объект: панель не перерисовывается
   * на каждое движение мыши.
   */
  selectionStyle(): MixedStyle | null {
    return this.selectionFormatting().style;
  }

  private selectionFormatting() {
    // Предпросмотр переноса меняет только координаты.
    const elements = this.doc.page(this.pageId).list();
    const cached = this.selectionStyleCache;
    if (cached?.selection === this.selection && cached.elements === elements) return cached;
    const selected = this.selectedElements();
    const style = this.computeSelectionStyle(selected, cached?.style ?? null);
    const arrangeableCount = this.arrangementUnits(selected).length;
    this.selectionStyleCache = { selection: this.selection, elements, style, arrangeableCount };
    return this.selectionStyleCache;
  }

  /** Оформление выделенного заново; previous возвращается, если оно не изменилось. */
  private computeSelectionStyle(
    selected: readonly BoardElement[],
    previous: MixedStyle | null,
  ): MixedStyle | null {
    const styles = selected.map(styleOf);
    const style: { [K in StyleKey]?: StyleProps[K] | null } = {};
    for (const key of STYLE_KEYS) {
      const values = styles.filter((own) => key in own).map((own) => own[key]);
      if (values.length === 0) continue;
      const [first] = values;
      Object.assign(style, { [key]: values.every((v) => v === first) ? first : null });
    }
    const keys = Object.keys(style);
    if (keys.length === 0) return null;
    const same =
      previous !== null &&
      Object.keys(previous).length === keys.length &&
      STYLE_KEYS.every((key) => previous[key] === style[key]);
    return same ? previous : style;
  }

  /**
   * Меняет оформление выделенного одним шагом отмены. Каждому элементу достаётся только то,
   * что у него есть: заливка не попадёт на стрелку, а размер шрифта — на картинку.
   * Вид линии и наконечники выделенных стрелок запоминаются и для следующих стрелок.
   */
  setStyle(patch: Partial<StyleProps>): void {
    if (this.readOnly) return;
    const changes = this.selectedElements()
      .map((el) => ({ el, change: stylePatchFor(el, patch) }))
      .filter((item) => item.change !== null);
    if (changes.some(({ el }) => isArrow(el))) {
      const remembered: Partial<ArrowStyle> = {};
      for (const key of ARROW_STYLE_KEYS) {
        if (patch[key] !== undefined) Object.assign(remembered, { [key]: patch[key] });
      }
      this.arrowStyle = { ...this.arrowStyle, ...remembered };
    }
    if (changes.length > 0) {
      this.doc.stopCapturing();
      this.doc.transact(() => {
        for (const { el, change } of changes) {
          if (!change) continue;
          if (
            el.kind === 'text' &&
            (change.fontSize ||
              change.fontFamily ||
              change.bold !== undefined ||
              change.italic !== undefined)
          ) {
            this.updateShape(el.id, { ...change, ...growTextBox({ ...el, ...change }) });
          } else if (isArrow(el)) this.doc.update(el.id, change);
          else this.updateShape(el.id, change);
        }
      });
      this.doc.stopCapturing();
    }
    this.emit();
  }

  private arrangementRoots(selected: readonly BoardElement[]): BoardElement[] {
    const eligible = selected.filter(canArrange);
    const containers = eligible.filter(
      (el): el is ShapeElement =>
        !isArrow(el) && el.kind !== 'path' && shapeSpec(el.kind).container === true,
    );
    if (!containers.length) return eligible;
    const containerIds = new Set(containers.map((frame) => frame.id));
    return eligible.filter((el) => {
      const bounds = elementBounds(el, this.lookup);
      return !containers.some(
        (frame) =>
          frame.id !== el.id &&
          containsElement(frame, el, this.lookup) &&
          // Равные рамки независимы: ни одна не может переносить другую.
          (frame.w > bounds.w || frame.h > bounds.h || !containerIds.has(el.id)),
      );
    });
  }

  private arrangementUnits(selected: readonly BoardElement[]) {
    const units = new Map<string, BoardElement[]>();
    for (const el of this.arrangementRoots(selected)) {
      const key = groupKey(el, this.inside) ?? el.id;
      const unit = units.get(key) ?? [];
      unit.push(el);
      units.set(key, unit);
    }
    return [...units].flatMap(([id, items]) => {
      const bounds = contentBounds(items, this.lookup);
      return bounds ? [{ id, items, bounds }] : [];
    });
  }

  /** Группа выравнивается по общей рамке. Содержимое контейнера сдвигается один раз. */
  arrangeSelection(command: Arrangement, options?: ArrangementOptions): void {
    if (this.readOnly) return;
    const units = this.arrangementUnits(this.selectedElements());
    const offsets = arrangementOffsets(command, units, options);
    if (!offsets.size) return;
    const owners = new Map(
      units.flatMap((unit) => unit.items.map((el) => [el.id, unit.id] as const)),
    );
    const carried = this.carriedBySelection(new Set(owners.keys()));
    const moves = [...owners, ...carried].map(([id, owner]) => ({
      item: this.lookup(id),
      delta: offsets.get(owners.get(owner) ?? owner),
    }));
    this.mutate(() => {
      for (const { item, delta } of moves) {
        if (delta) this.moveElement(item, delta.x, delta.y);
      }
    });
  }

  setAutoBind(enabled: boolean): void {
    this.autoBind = enabled;
    this.emit();
  }

  private bindingState(side: 'start' | 'end'): BindingState | null {
    const arrow = this.selectedArrow();
    if (!arrow) return null;
    if (arrow[side].shapeId) return 'bound';
    const other = arrow[side === 'start' ? 'end' : 'start'];
    return this.bindTargetAt(arrow[side], other.shapeId) ? 'near' : 'free';
  }

  toggleBinding(side: 'start' | 'end'): void {
    const arrow = this.selectedArrow();
    if (!arrow) return;
    const point = resolveArrow(arrow, this.lookup)[side];
    const other = arrow[side === 'start' ? 'end' : 'start'];
    const target = arrow[side].shapeId ? undefined : this.bindTargetAt(point, other.shapeId);
    if (!target && !arrow[side].shapeId) return;
    this.doc.stopCapturing();
    this.doc.update(arrow.id, { [side]: target ? bindEnd(target, point) : point });
    this.doc.stopCapturing();
  }

  bindingTarget(): ShapeElement | undefined {
    const it = this.interaction;
    if (it.type !== 'arrowEnd') return;
    const id = this.arrow(it.id)?.[it.which].shapeId;
    return id ? this.shape(id) : undefined;
  }

  resetBend(): void {
    const arrow = this.selectedArrow();
    if (!arrow || arrow.route === 'straight') return;
    this.mutate(() =>
      this.doc.update(
        arrow.id,
        arrow.route === 'curve' ? { curvature: -0.2 } : { elbowPosition: 0.5, detour: 0 },
      ),
    );
  }

  detachArrow(): void {
    const arrow = this.selectedArrow();
    if (!arrow || !(arrow.start.shapeId || arrow.end.shapeId)) return;
    this.doc.stopCapturing();
    this.doc.update(arrow.id, resolveArrow(arrow, this.lookup));
    this.doc.stopCapturing();
  }

  setRotation(degrees: number): void {
    if (this.readOnly || !Number.isFinite(degrees)) return;
    const shape = this.singleSelected();
    if (!shape || isArrow(shape)) {
      const box = this.selectionBox();
      if (box)
        this.mutate(() =>
          this.transformGroup(this.selectedElements(), box, {
            ...box,
            rotation: normalizeRotation(degrees),
          }),
        );
      return;
    }
    const rotation = normalizeRotation(degrees);
    if ((shape.rotation ?? 0) === rotation) return;
    this.doc.stopCapturing();
    this.updateShape(shape.id, { rotation });
    this.doc.stopCapturing();
  }

  /** Меняет вид новых стрелок и линий. */
  setArrowStyle(patch: Partial<ArrowStyle>): void {
    this.arrowStyle = { ...this.arrowStyle, ...patch };
    this.emit();
  }

  setDefaultTextSize(size: number): void {
    this.defaultTextSize = size;
  }

  /** Выбирает инструмент. preset задаёт текст и размер новой фигуры, например для интерфейса. */
  setTool(tool: Tool, preset: ShapePreset | null = null): void {
    if (this.readOnly && tool !== 'select' && tool !== 'comment') return;
    this.tool = tool;
    this.preset = isShapeTool(tool) ? preset : null;
    if (tool !== 'select') {
      this.selection = new Set();
      this.inside = undefined;
    }
    this.emit();
  }

  select(ids: Iterable<string>): void {
    this.selection = expandGroups(this.layers, ids, this.inside);
    this.emit();
  }

  /** Выделяет всё на открытой странице. */
  selectAll(): void {
    this.inside = undefined;
    this.select(this.page.list().map((el) => el.id));
  }

  setCamera(camera: Camera): void {
    this.camera = camera;
    this.cameraPlaced = true;
    this.emit();
  }

  setViewport(size: ViewportSize): void {
    if (size.width <= 0 || size.height <= 0) return;
    const old = this.viewport;
    if (old.width === size.width && old.height === size.height) return;
    if (old.width && old.height) {
      const resize = (camera: Camera) => centerOn(camera, center(visibleBounds(camera, old)), size);
      this.camera = resize(this.camera);
      for (const [id, camera] of this.cameras) this.cameras.set(id, resize(camera));
    }
    this.viewport = size;
    this.emit();
  }

  /** Видимая часть страницы в мировых координатах; null, пока холст не показан. */
  visibleArea(): Bounds | null {
    const { width, height } = this.viewport;
    return width > 0 && height > 0 ? visibleBounds(this.camera, this.viewport) : null;
  }

  /** Середина видимой части холста в мировых координатах. */
  viewportCenter(): Point {
    return this.toWorld({ x: this.viewport.width / 2, y: this.viewport.height / 2 });
  }

  /** Меняет масштаб, а середина окна остаётся на месте. */
  zoomBy(factor: number): void {
    const middle = { x: this.viewport.width / 2, y: this.viewport.height / 2 };
    this.setCamera(zoomAt(this.camera, middle, factor));
  }

  /** Масштаб 100% вокруг середины окна. */
  resetZoom(): void {
    this.zoomBy(1 / this.camera.zoom);
  }

  /** Ставит точку доски в середину окна, не меняя масштаб. */
  centerOn(world: Point): void {
    this.setCamera(centerOn(this.camera, world, this.viewport));
  }

  /**
   * Открывает страницу page и, если точки там не видно, ставит её в середину окна.
   * Точку у самого края тоже переносит: рядом с ней должно быть видно то, к чему она относится.
   */
  showPoint(page: string, point: Point): void {
    this.setPage(page);
    const area = this.visibleArea();
    if (this.pageId !== page || !area) return;
    const margin = this.px(SHOW_MARGIN_PX);
    const inside =
      point.x >= area.x + margin &&
      point.x <= area.x + area.w - margin &&
      point.y >= area.y + margin &&
      point.y <= area.y + area.h - margin;
    if (!inside) this.centerOn(point);
  }

  /** Показывает всё, что есть на странице. Мелкое не увеличивает больше 100%. */
  zoomToFit(): void {
    const camera = this.fittedCamera();
    if (camera) this.setCamera(camera);
  }

  /**
   * Показывает всё, что есть на открытой странице, если её камеру ещё никто не ставил.
   * Так доска, загруженная с сервера, сразу показывает своё содержимое, где бы оно ни было.
   */
  revealContent(): void {
    if (!this.cameraPlaced) this.zoomToFit();
  }

  /** Камера, при которой видно всё содержимое страницы; null, если смотреть не на что. */
  private fittedCamera(): Camera | null {
    const bounds = contentBounds(this.page.list(), this.lookup);
    const { width, height } = this.viewport;
    if (!bounds || width <= 0 || height <= 0) return null;
    return fitCamera(bounds, this.viewport, FIT_PADDING_PX, 1);
  }

  /** Показывает выделенное во всё окно. Возвращает false, если ничего не выделено. */
  zoomToSelection(): boolean {
    const selected = [...this.selection].map(this.lookup).filter((el) => el !== undefined);
    const bounds = contentBounds(selected, this.lookup);
    if (!bounds) return false;
    this.setCamera(fitCamera(bounds, this.viewport, FIT_PADDING_PX));
    return true;
  }

  wheel(screen: Point, deltaX: number, deltaY: number, zoom: boolean): void {
    this.setCamera(
      zoom
        ? zoomAt(this.camera, screen, Math.exp(-deltaY * 0.01))
        : panBy(this.camera, -deltaX, -deltaY),
    );
  }

  private toWorld(screen: Point): Point {
    return screenToWorld(this.camera, screen);
  }

  private px(value: number): number {
    return value / this.camera.zoom;
  }

  // ---------- Поиск под курсором ----------

  elementAt(world: Point): BoardElement | undefined {
    return elementAt(this.page, world, this.px(HIT_TOLERANCE_PX));
  }

  private bindTargetAt(world: Point, exclude?: string): ShapeElement | undefined {
    return bindTargetAt(this.page, world, this.px(BIND_DISTANCE_PX), exclude);
  }

  /** Ручки изменения размера для одной выделенной фигуры. */
  handlePositions(): { handle: Handle; point: Point }[] {
    const el = this.selectionBox();
    if (!el || this.readOnly) return [];
    const { x, y, w, h } = el;
    const xs = { w: x, c: x + w / 2, e: x + w };
    const ys = { n: y, c: y + h / 2, s: y + h };
    const at: Record<Handle, Point> = {
      nw: { x: xs.w, y: ys.n },
      n: { x: xs.c, y: ys.n },
      ne: { x: xs.e, y: ys.n },
      e: { x: xs.e, y: ys.c },
      se: { x: xs.e, y: ys.s },
      s: { x: xs.c, y: ys.s },
      sw: { x: xs.w, y: ys.s },
      w: { x: xs.w, y: ys.c },
    };
    // На маленьких значках боковые ручки закрывают саму фигуру.
    const handles = HANDLES.filter((handle) => {
      if (handle === 'n' || handle === 's') return w >= this.px(32) && h >= this.px(24);
      if (handle === 'e' || handle === 'w') return h >= this.px(32) && w >= this.px(24);
      return true;
    });
    return handles.map((handle) => ({ handle, point: toWorld(el, at[handle]) }));
  }

  rotationHandle(): { top: Point; point: Point } | undefined {
    const el = this.selectionBox();
    if (!el || this.readOnly || this.tool !== 'select') return;
    const top = { x: el.x + el.w / 2, y: el.y };
    return { top: toWorld(el, top), point: toWorld(el, { x: top.x, y: top.y - this.px(30) }) };
  }

  private handleAt(world: Point): Handle | undefined {
    const shape = this.selectionBox();
    if (!shape) return;
    const radius = Math.min(this.px(HANDLE_SIZE_PX), Math.max(shape.w, shape.h) / 4);
    return this.handlePositions().find(
      ({ point }) => Math.abs(point.x - world.x) <= radius && Math.abs(point.y - world.y) <= radius,
    )?.handle;
  }

  private arrowEndAt(world: Point): { id: string; which: 'start' | 'end' } | undefined {
    const el = this.selectedArrow();
    if (!el) return undefined;
    const { start, end } = resolveArrow(el, this.lookup);
    const radius = this.px(HANDLE_SIZE_PX);
    if (distance(start, world) <= radius) return { id: el.id, which: 'start' };
    if (distance(end, world) <= radius) return { id: el.id, which: 'end' };
    return undefined;
  }

  singleSelected(): BoardElement | undefined {
    if (this.selection.size !== 1) return undefined;
    const [id] = this.selection;
    return id === undefined ? undefined : this.lookup(id);
  }

  /** Единственная выделенная стрелка, концы которой можно перетаскивать. */
  selectedArrow(): ArrowElement | undefined {
    const el = this.singleSelected();
    return el && isArrow(el) && !this.readOnly ? el : undefined;
  }

  // ---------- Указатель ----------

  pointerDown(screen: Point, input: PointerInput = {}): void {
    const world = this.toWorld(screen);
    const button = input.button ?? 0;
    this.doc.stopCapturing();
    // Человек уже работает с доской: камера не прыгнет, когда догрузится содержимое.
    this.cameraPlaced = true;

    if (button === 1 || (button === 0 && this.spaceHeld)) {
      this.interaction = { type: 'pan', last: screen };
      return;
    }
    if (button !== 0) return;
    if (this.editingId) this.stopEditing();
    this.doc.beginGesture();

    const { tool } = this;
    if (tool === 'pen') this.beginStroke(world);
    else if (tool === 'arrow' || tool === 'line') this.beginArrow(world, input.alt ?? false);
    else if (tool === 'select') this.beginSelect(world, input.shift ?? false);
    else if (tool === 'comment') this.interaction = { type: 'comment', at: world };
    else if (isShapeTool(tool)) this.beginCreate(tool, world);
  }

  /**
   * Метка ставится одним щелчком, после чего снова выбрано выделение. Ставится она, когда
   * кнопку отпускают, а не нажимают: нажатие на холсте уводит фокус со страницы, и поле нового
   * обсуждения, открытое по нажатию, сразу теряло бы его. Тогда набранный текст уходил бы
   * в сочетания клавиш доски.
   */
  private placeComment(world: Point): void {
    const place: CommentPlace = { page: this.pageId, point: world, element: this.elementAt(world) };
    this.tool = 'select';
    this.selection = new Set();
    for (const listener of this.commentListeners) listener(place);
    this.emit();
  }

  private beginCreate(kind: ShapeTool, world: Point): void {
    const id = newId();
    const spec = shapeSpec(kind);
    const shape: ShapeElement = {
      id,
      kind,
      page: this.pageId,
      x: world.x,
      y: world.y,
      w: 0,
      h: 0,
      stroke: DEFAULT_STROKE,
      fill: spec.fill,
      ...spec.initial,
      ...(kind === 'text' &&
        this.defaultTextSize !== FONT_SIZE && { fontSize: this.defaultTextSize }),
      text: this.preset?.text ?? spec.initial?.text ?? '',
      // Прозрачные рамки лежат под схемой. Слой экрана макета уточняем по его готовому размеру.
      z: spec.container && spec.fill === 'transparent' ? this.doc.bottomZ() : this.doc.nextZ(),
    };
    if (kind === 'text' || spec.rows) this.pendingShape = shape;
    else this.doc.add(shape);
    this.selection = new Set([id]);
    this.interaction = { type: 'create', id, origin: world };
    this.emit();
  }

  private beginArrow(world: Point, alt: boolean): void {
    const id = newId();
    const target = this.autoBind && !alt ? this.bindTargetAt(world) : undefined;
    const start: ArrowEnd = target ? bindEnd(target, world) : world;
    this.doc.add({
      id,
      kind: 'arrow',
      page: this.pageId,
      start,
      end: { x: world.x, y: world.y },
      text: '',
      ...this.arrowStyle,
      ...(this.tool === 'line' && LINE_HEADS),
      stroke: DEFAULT_STROKE,
      z: this.doc.nextZ(),
    });
    this.selection = new Set([id]);
    this.interaction = { type: 'arrowEnd', id, which: 'end', created: true };
    this.emit();
  }

  private beginSelect(world: Point, shift: boolean): void {
    const arrowEnd = this.arrowEndAt(world);
    if (arrowEnd) {
      this.interaction = { type: 'arrowEnd', ...arrowEnd, created: false };
      return;
    }
    const arrow = this.selectedArrow();
    if (arrow && !shift) {
      const handle = bendHandle(arrow, arrowPath(arrow, this.lookup), this.camera.zoom);
      if (handle && distance(handle.grip, world) <= this.px(HANDLE_SIZE_PX)) {
        this.interaction = {
          type: 'bend',
          id: arrow.id,
          offset: { x: handle.point.x - world.x, y: handle.point.y - world.y },
        };
        return;
      }
    }
    const single = this.selectionBox();
    const activeId = this.singleSelected()?.id ?? '';
    const rotation = this.rotationHandle();
    if (single && rotation && distance(world, rotation.point) <= this.px(11)) {
      const pivot = center(single);
      this.interaction = {
        type: 'rotate',
        items: this.selectedElements(),
        start: single,
        id: activeId,
        pivot,
        current: world,
        offset: (single.rotation ?? 0) - direction(pivot, world),
      };
      return;
    }
    const handle = this.handleAt(world);
    if (handle && single) {
      this.interaction = {
        type: 'resize',
        items: this.selectedElements(),
        id: activeId,
        handle,
        start: single,
        origin: world,
      };
      return;
    }
    const hit = this.elementAt(world);
    if (hit) {
      if (this.inside && !hit.groups?.some((g) => g.id === this.inside)) this.inside = undefined;
      const selected = this.selection.has(hit.id);
      if (!selected) {
        const unit = this.unit(hit.id);
        this.selection = shift ? new Set([...this.selection, ...unit]) : unit;
      }
      if (this.readOnly) {
        if (shift && selected) {
          const unit = this.unit(hit.id);
          this.select([...this.selection].filter((id) => !unit.has(id)));
        }
        this.interaction = { type: 'none' };
      } else {
        const carried = this.carriedBySelection();
        const moving = new Set([...this.selection, ...carried.keys()]);
        const bounds =
          contentBounds(this.selectedElements(), this.lookup) ?? elementBounds(hit, this.lookup);
        this.interaction = {
          type: 'move',
          bounds,
          targets:
            isArrow(hit) && this.selection.size === 1
              ? []
              : guideTargets(this.page, moving, this.inside),
          origin: world,
          current: world,
          anchor: this.selectedGroup ? bounds : elementBounds(hit, this.lookup),
          applied: { x: 0, y: 0 },
          deferred: moving.size >= 100 ? moving : undefined,
          moved: false,
          shiftClick: shift,
          deselectOnClick: shift && selected ? hit.id : undefined,
          carried,
        };
      }
      this.emit();
      return;
    }
    if (!shift) this.inside = undefined;
    const base = shift ? new Set(this.selection) : new Set<string>();
    this.selection = new Set(base);
    this.interaction = { type: 'marquee', origin: world, current: world, base };
    this.marquee = normalizeBounds(world, world);
    this.emit();
  }

  /**
   * Несколько положений указателя, накопленных за кадр, по порядку. Штриху нужна каждая точка,
   * а остальным жестам — только последняя: так перетаскивание даёт одну правку документа
   * за кадр, а не по правке на каждое событие мыши, и каждая правка не уходит по сети отдельно.
   */
  pointerMoves(screens: readonly Point[], input: PointerInput = {}): void {
    const last = screens.at(-1);
    if (!last) return;
    if (this.interaction.type === 'draw') {
      for (const screen of screens) this.pointerMove(screen, input);
    } else {
      this.pointerMove(last, input);
    }
  }

  pointerMove(screen: Point, input: PointerInput = {}): void {
    const world = this.toWorld(screen);
    const it = this.interaction;
    switch (it.type) {
      case 'pan':
        this.camera = panBy(this.camera, screen.x - it.last.x, screen.y - it.last.y);
        it.last = screen;
        this.emit();
        return;
      case 'move':
        it.current = world;
        this.updateMoveSnap(input.shift ?? false, input.alt ?? false);
        return;
      case 'rotate':
        it.current = world;
        this.updateRotation(input.shift ?? false);
        return;
      case 'resize':
        this.resize(it, world, input.shift ?? false);
        return;
      case 'create': {
        const b = normalizeBounds(it.origin, world);
        this.updateShape(it.id, b);
        return;
      }
      case 'bend': {
        const arrow = this.arrow(it.id);
        if (!arrow || this.readOnly || !this.eligible(it.id)) return;
        const patch = bendAt(arrow, arrowPath(arrow, this.lookup), {
          x: world.x + it.offset.x,
          y: world.y + it.offset.y,
        });
        if (patch) this.doc.update(arrow.id, patch);
        return;
      }
      case 'arrowEnd':
        it.current = world;
        this.updateArrowEnd(input.alt ?? false, input.shift ?? false);
        return;
      case 'draw':
        this.stroke?.push(world);
        this.emit();
        return;
      case 'marquee': {
        it.current = world;
        const marquee = normalizeBounds(it.origin, world);
        this.marquee = marquee;
        const inside = this.page
          .list()
          .filter((el) => contains(marquee, elementBounds(el, this.lookup)))
          .map((el) => el.id);
        this.selection = expandGroups(this.layers, [...it.base, ...inside], this.inside);
        this.emit();
        return;
      }
    }
  }

  updateArrowEnd(alt: boolean, shift = false): void {
    const it = this.interaction;
    if (it.type !== 'arrowEnd' || !it.current || this.readOnly) return;
    const arrow = this.arrow(it.id);
    if (!arrow || !this.eligible(it.id)) return;
    const other = arrow[it.which === 'start' ? 'end' : 'start'];
    const target = this.autoBind && !alt ? this.bindTargetAt(it.current, other.shapeId) : undefined;
    let point = it.current;
    if (shift && !target && !other.shapeId) {
      const angle =
        (Math.round((Math.atan2(point.y - other.y, point.x - other.x) * 4) / Math.PI) * Math.PI) /
        4;
      const length = distance(other, point);
      point = { x: other.x + Math.cos(angle) * length, y: other.y + Math.sin(angle) * length };
    }
    this.doc.update(it.id, { [it.which]: target ? bindEnd(target, point) : point });
  }

  updateRotation(shift: boolean): void {
    const it = this.interaction;
    if (it.type !== 'rotate' || this.readOnly || distance(it.pivot, it.current) < this.px(1))
      return;
    const degrees = direction(it.pivot, it.current) + it.offset;
    const rotation = normalizeRotation(shift ? Math.round(degrees / 15) * 15 : degrees);
    if (!it.id) {
      this.transformGroup(it.items, it.start, { ...it.start, rotation });
      return;
    }
    if (!this.eligible(it.id)) return;
    const shape = this.shape(it.id);
    if (shape && (shape.rotation ?? 0) !== rotation) this.doc.update(it.id, { rotation });
  }

  /** Пересчитываем с начала жеста: Shift можно переключать даже на неподвижном указателе. */
  updateMoveSnap(shift: boolean, alt = false): void {
    const it = this.interaction;
    if (it.type !== 'move') return;
    let dx = it.current.x - it.origin.x;
    let dy = it.current.y - it.origin.y;
    if (
      !it.moved &&
      ((dx === 0 && dy === 0) || (it.shiftClick && Math.hypot(dx, dy) * this.camera.zoom < 3))
    )
      return;
    it.moved = true;
    this.guides = [];
    if (shift) {
      const step = visibleGridStep(this.camera.zoom);
      dx = Math.round((it.anchor.x + dx) / step) * step - it.anchor.x;
      dy = Math.round((it.anchor.y + dy) / step) * step - it.anchor.y;
    } else if (!alt && it.targets.length) {
      const snap = smartSnap(
        { ...it.bounds, x: it.bounds.x + dx, y: it.bounds.y + dy },
        it.targets,
        this.camera.zoom,
      );
      dx += snap.dx;
      dy += snap.dy;
      this.guides = snap.lines;
    }
    if (it.deferred) {
      // Для большого выделения одна запись в Yjs за жест, а не тысячи за кадр.
      it.preview = previewMove(visiblePage(this.doc.page(this.pageId)), it.deferred, dx, dy);
    } else this.moveSelection(dx - it.applied.x, dy - it.applied.y, it.carried);
    it.applied = { x: dx, y: dy };
    this.emit();
  }

  pointerUp(): void {
    this.guides = [];
    const it = this.interaction;
    this.interaction = { type: 'none' };
    if (it.type === 'move' && it.deferred && it.moved)
      this.moveItems(it.deferred, it.applied.x, it.applied.y);
    if (it.type === 'move' && it.deselectOnClick && !it.moved) {
      const unit = this.unit(it.deselectOnClick);
      this.selection = new Set([...this.selection].filter((id) => !unit.has(id)));
    }
    if (it.type === 'move' && !it.moved && !it.shiftClick && !this.readOnly) {
      const el = this.singleSelected();
      if (el?.kind === 'uiChecklist') {
        const text = toggleCheckAt(el, toLocal(el, it.origin), el.text, textStyleOf(el).fontSize);
        if (text !== undefined) this.doc.update(el.id, { text });
      }
    }
    if (it.type === 'create') this.finishCreate(it.id, it.origin);
    if (it.type === 'arrowEnd' && it.created) this.finishArrow(it.id);
    if (it.type === 'marquee') this.marquee = null;
    if (it.type === 'draw') this.finishStroke();
    if (it.type === 'comment') this.placeComment(it.at);
    this.doc.stopCapturing();
    this.emit();
  }

  // ---------- Умное рисование ----------

  private beginStroke(world: Point): void {
    this.selection = new Set();
    this.stroke = [world];
    this.interaction = { type: 'draw' };
    this.emit();
  }

  private finishStroke(): void {
    const { stroke } = this;
    this.stroke = null;
    if (!stroke?.length) return;
    const { stroke: color, strokeWidth, eraser } = this.brush;
    if (eraser) {
      const gesture = this.brushPoints(stroke);
      const ids = this.page
        .list()
        .filter((el) => el.kind === 'path' && !el.locked && touchesStroke(el, gesture, strokeWidth))
        .map((el) => el.id);
      if (ids.length) this.mutate(() => this.doc.remove(ids));
      return;
    }
    const result = this.smartDrawing && stroke.length > 1 ? recognize(stroke) : null;
    commitStroke(
      this.doc,
      this.pageId,
      this.brushPoints(stroke),
      result,
      this.camera.zoom,
      this.autoBind,
      { stroke: color, strokeWidth },
    );
  }

  private finishCreate(id: string, origin: Point): void {
    const el = this.shape(id);
    if (!el || el.kind === 'path') return;
    const spec = shapeSpec(el.kind);
    const size = this.preset?.size ?? spec.size;
    const change: Partial<ShapeElement> =
      el.w < MIN_SIZE && el.h < MIN_SIZE
        ? { x: origin.x - size.w / 2, y: origin.y - size.h / 2, ...size }
        : { w: Math.max(el.w, MIN_SIZE), h: Math.max(el.h, MIN_SIZE) };
    if (spec.container && spec.fill !== 'transparent') {
      // Карточку можно обвести вокруг готовых полей внутри телефона.
      // Ставим её сразу под нижним из этих полей, оставляя над экраном.
      const frame = { ...el, ...change };
      let previous: number | undefined;
      for (const child of this.page.list()) {
        if (child.id === id) continue;
        if (containsElement(frame, child, this.lookup)) {
          change.z = previous === undefined ? child.z - 1 : (previous + child.z) / 2;
          break;
        }
        previous = child.z;
      }
    }
    if (el.kind === 'text') Object.assign(change, growTextBox({ ...el, ...change }));
    this.updateShape(id, change);
    this.tool = 'select';
    this.preset = null;
    // Для текста, стикеров и строк данных ввод открывается сразу после размещения.
    if (spec.rows) this.startEditing(id, 'new');
    else if (el.kind === 'text' || el.kind === 'sticky') this.startEditing(id);
  }

  private finishArrow(id: string): void {
    const arrow = this.arrow(id);
    if (!arrow) return;
    const { start, end } = resolveArrow(arrow, this.lookup);
    const sameShape =
      arrow.start.shapeId !== undefined && arrow.start.shapeId === arrow.end.shapeId;
    if (distance(start, end) < MIN_SIZE || sameShape) {
      this.doc.remove([id]);
      this.selection = new Set();
    }
    this.tool = 'select';
  }

  /**
   * Элементы, которые целиком лежат в выделенных контейнерах, но сами не выделены.
   * Считаются в начале перетаскивания: то, что окажется в рамке по пути, не подхватывается.
   */
  private carriedBySelection(selection = this.selection): Map<string, string> {
    const containers = [...selection]
      .map((id) => this.shape(id))
      .filter(
        (el): el is ShapeElement =>
          !!el && el.kind !== 'path' && shapeSpec(el.kind).container === true,
      )
      .sort((a, b) => a.w * a.h - b.w * b.h);
    const carried = new Map<string, string>();
    if (containers.length === 0) return carried;
    for (const el of this.page.list()) {
      if (selection.has(el.id) || el.locked) continue;
      const parent = containers.find(
        (candidate) =>
          (!container(el) || candidate.w * candidate.h > el.w * el.h) &&
          containsElement(candidate, el, this.lookup),
      );
      if (parent) carried.set(el.id, parent.id);
    }
    return carried;
  }

  private moveSelection(dx: number, dy: number, carried: ReadonlyMap<string, string>): void {
    this.moveItems([...this.selection, ...carried.keys()], dx, dy);
  }

  private moveItems(ids: Iterable<string>, dx: number, dy: number): void {
    if (dx === 0 && dy === 0) return;
    // Читаем фигуры из одного снимка до первой записи. Иначе после каждого
    // перемещения пришлось бы заново собирать список всей страницы.
    const items = Array.from(ids, this.lookup);
    this.doc.transact(() => {
      for (const item of items) this.moveElement(item, dx, dy);
    });
  }

  private moveElement(el: BoardElement | undefined, dx: number, dy: number): void {
    if (!el) return;
    const patch = movePatch(el, dx, dy);
    if (patch) this.doc.update(el.id, patch);
  }

  /**
   * Тянет ручку размера. Картинка сохраняет пропорции, а с Shift тянется свободно;
   * остальные фигуры наоборот.
   */
  private resize(it: Extract<Interaction, { type: 'resize' }>, world: Point, shift: boolean): void {
    const shape = this.shape(it.id);
    if (it.id && !this.eligible(it.id)) return;
    const keepRatio = shift !== (shape?.kind === 'image');
    const angle = it.start.rotation ?? 0;
    const local = rotatePoint(world, it.origin, -angle);
    const dx = local.x - it.origin.x;
    const dy = local.y - it.origin.y;
    let { x, y, w, h } = it.start;
    if (it.handle.includes('w')) {
      x += dx;
      w -= dx;
    }
    if (it.handle.includes('e')) w += dx;
    if (it.handle.includes('n')) {
      y += dy;
      h -= dy;
    }
    if (it.handle.includes('s')) h += dy;
    if (keepRatio && it.start.w > 0 && it.start.h > 0) {
      const ratio = it.start.w / it.start.h;
      if (Math.abs(w / ratio) > Math.abs(h)) h = w / ratio;
      else w = h * ratio;
      if (it.handle.includes('n')) y = it.start.y + it.start.h - h;
      if (it.handle.includes('w')) x = it.start.x + it.start.w - w;
    }
    // Перетаскивание через противоположную сторону отражает фигуру.
    if (w < 0) {
      x += w;
      w = -w;
    }
    if (h < 0) {
      y += h;
      h = -h;
    }
    w = Math.max(w, MIN_SIZE);
    h = Math.max(h, MIN_SIZE);
    if (angle) {
      // Переносим новый центр обратно в координаты доски, сохраняя противоположную ручку.
      const c = rotatePoint(center({ x, y, w, h }), center(it.start), angle);
      x = c.x - w / 2;
      y = c.y - h / 2;
    }
    if (!it.id) this.transformGroup(it.items, it.start, { x, y, w, h, rotation: angle });
    else this.doc.update(it.id, { x, y, w, h });
  }

  /** Файл картинки или вложения под указателем: его открывают двойным щелчком. */
  attachmentAt(screen: Point): FileRef | undefined {
    const hit = this.elementAt(this.toWorld(screen));
    return hit && !isArrow(hit) ? hit.file : undefined;
  }

  doubleClick(screen: Point): void {
    if (this.readOnly) return;
    const hit = this.elementAt(this.toWorld(screen));
    if (hit?.groups?.length && groupKey(hit, this.inside)) {
      this.selectLayer(hit.id, true);
      return;
    }
    if (hit && hasText(hit)) {
      this.selection = new Set([hit.id]);
      this.startEditing(hit.id, this.toWorld(screen));
    } else if (!hit) {
      this.tool = 'text';
      this.pointerDown(screen);
      this.pointerUp();
    }
  }

  /**
   * Правый щелчок перед контекстным меню. Меню действует на выделенное, поэтому элемент под
   * указателем выделяется, если его ещё нет в выделении, а щелчок по пустому месту выделение
   * снимает. Начатый ввод текста сохраняется, инструмент сменяется на выделение.
   */
  contextMenu(screen: Point): void {
    this.stopEditing();
    this.tool = 'select';
    this.preset = null;
    const hit = this.elementAt(this.toWorld(screen));
    if (!hit) this.selection = new Set();
    else if (!this.selection.has(hit.id)) this.selection = this.unit(hit.id);
    this.emit();
  }

  // ---------- Текст ----------

  /**
   * Открывает редактирование текста фигуры. Набранный текст хранится здесь, а не в поле
   * ввода, чтобы сохранить правки при смене инструмента или щелчке по холсту.
   */
  startEditing(id: string, origin?: Point | 'new'): void {
    if (this.readOnly || this.editingId === id || !this.eligible(id)) return;
    if (this.editingId) this.stopEditing();
    const el = this.lookup(id);
    if (!el || !hasText(el)) return;
    const mode = !isArrow(el) && el.kind !== 'path' && shapeSpec(el.kind).rows;
    this.editingNewRows = !!mode && origin === 'new';
    this.tableDraft = mode === 'table' || mode === 'check' ? this.doc.tableDraft(id) : undefined;
    this.initialText = el.text;
    this.editingCell =
      mode && !isArrow(el) && origin && origin !== 'new'
        ? cellAt(el, toLocal(el, origin), dataRows(mode, el.text))
        : { row: 0, col: 0 };
    this.editingId = id;
    this.draftFromGrid = false;
    this.draftText = el.text;
    this.emit();
  }

  /** Текст, который сейчас набирается. В документ попадёт при завершении ввода. */
  get editingText(): string {
    return this.draftText;
  }

  setEditingText(text: string, fromGrid = false): void {
    if (this.tableDraft && fromGrid) fitDraft(this.tableDraft, text);
    this.draftFromGrid = fromGrid;
    this.draftText = text;
  }

  cancelRowEditing(): void {
    if (!this.editingId || this.readOnly) return;
    this.discardPendingShape();
    this.clearDraft();
    this.emit();
  }

  private clearDraft(): void {
    this.editingId = null;
    this.tableDraft = undefined;
    this.editingNewRows = false;
    this.draftText = '';
  }

  /** Завершает ввод. Новая фигура с её содержимым попадает в историю одним шагом. */
  stopEditing(): void {
    const id = this.editingId;
    if (id === null) return;
    const el = this.lookup(id);
    this.editingId = null;
    if (el && this.doc.hasPage(el.page) && this.eligible(id)) {
      if (this.pendingShape?.id === id || this.draftText !== this.initialText)
        this.saveText(el, this.draftText);
    } else this.discardPendingShape();
    this.clearDraft();
    this.emit();
  }

  private saveText(el: BoardElement, text: string): void {
    const rows = !isArrow(el) && el.kind !== 'path' && shapeSpec(el.kind).rows;
    // В сетке пустая строка добавлена явно. У текста из буфера часто бывает лишний перевод строки.
    if (rows && !this.draftFromGrid) text = text.replace(/(?:\r?\n)+$/, '');
    const creating = this.pendingShape?.id === el.id;
    const blank = !text.trim() && !(rows && this.draftFromGrid);
    // Пустой устаревший черновик не должен удалять или очищать уже изменённый текст.
    if (!creating && !text.trim() && el.text !== this.initialText) return;
    this.doc.stopCapturing();
    if (blank && (el.kind === 'text' || rows)) {
      if (creating) this.discardPendingShape();
      else this.doc.remove([el.id]);
    } else {
      let bounds: Partial<Bounds> = {};
      if (rows && !isArrow(el)) {
        const before = dataRows(rows, el.text);
        const after = dataRows(rows, text);
        const h =
          after.length > before.length
            ? Math.max(el.h, after.length * (textStyleOf(el).lineHeight + 8))
            : el.h;
        const w =
          columnsOf(after) > columnsOf(before) ? Math.max(el.w, columnsOf(after) * 112) : el.w;
        if (w !== el.w || h !== el.h) {
          // При добавлении строк и столбцов сохраняем верхний левый угол, включая поворот.
          const c = toWorld(el, { x: el.x + w / 2, y: el.y + h / 2 });
          bounds = { w, h, x: c.x - w / 2, y: c.y - h / 2 };
        }
      } else if (el.kind === 'text') bounds = growTextBox({ ...el, text });
      if (this.pendingShape?.id === el.id) {
        const shape = this.pendingShape;
        this.pendingShape = undefined;
        this.doc.add({ ...shape, text, ...bounds });
      } else if (el.text !== text) this.doc.update(el.id, { text, ...bounds }, this.tableDraft);
    }
    this.doc.stopCapturing();
  }

  // ---------- Команды ----------

  deleteSelection(): void {
    if (this.readOnly || this.selection.size === 0) return;
    this.doc.stopCapturing();
    this.doc.remove(this.selection);
    this.doc.stopCapturing();
    this.selection = new Set();
    this.emit();
  }

  duplicateSelection(): void {
    if (this.readOnly) return;
    const originals = withContents(this.page, this.selection);
    this.add(
      cloneElements(originals, {
        page: this.pageId,
        offset: originals.some(container)
          ? { x: (contentBounds(originals, this.lookup)?.w ?? 0) + DUPLICATE_OFFSET, y: 0 }
          : { x: DUPLICATE_OFFSET, y: DUPLICATE_OFFSET },
        firstZ: this.doc.nextZ(),
        lookup: this.lookup,
      }),
    );
  }

  /**
   * Копирует выделенное и возвращает копию для системного буфера обмена; null — копировать
   * нечего. Копия не зависит от доски: у неё свои id, а концы стрелок, привязанные к
   * невыделенным фигурам, становятся свободными там, где они видны. Зритель тоже может
   * копировать: например, чтобы перенести часть чужой схемы на свою доску.
   */
  copySelection(): readonly BoardElement[] | null {
    return this.copyElements(withContents(this.page, this.selection));
  }

  private copyElements(originals: readonly BoardElement[]): readonly BoardElement[] | null {
    if (originals.length === 0) return null;
    this.clipboard = cloneElements(originals, {
      page: this.pageId,
      offset: { x: 0, y: 0 },
      firstZ: 0,
      lookup: this.lookup,
    });
    this.emit();
    return this.clipboard;
  }

  /** Копирует и удаляет выделенное. Возвращает то же, что copySelection. */
  cutSelection(
    write?: (elements: readonly BoardElement[]) => boolean,
  ): readonly BoardElement[] | null {
    if (this.readOnly) return null;
    // В буфер вырезаем ровно те элементы, которые можно удалить.
    const originals = withContents(this.page, this.selection).filter((el) => !el.locked);
    const copied = this.copyElements(originals);
    if (copied && (!write || write(copied))) {
      this.selection = new Set(originals.map((el) => el.id));
      this.deleteSelection();
    }
    return copied;
  }

  /** Есть ли что вставить пунктом меню: что-то скопировано в этой вкладке. */
  get canPaste(): boolean {
    return !this.readOnly && this.clipboard.length > 0;
  }

  /**
   * Вставляет скопированные элементы на открытую страницу одним шагом отмены и выделяет их.
   * Со screen копия встаёт серединой в эту точку холста (вставка из контекстного меню).
   * Иначе, если место, откуда копировали, видно, копия встаёт рядом со сдвигом, и каждая
   * следующая вставка того же сдвигается дальше; если не видно — в середину окна.
   * Без elements вставляет скопированное в этой вкладке.
   */
  paste({
    elements = this.clipboard,
    screen,
  }: { elements?: readonly BoardElement[]; screen?: Point } = {}): boolean {
    const [first] = elements;
    if (this.readOnly || !first) return false;
    const byId = new Map(elements.map((el) => [el.id, el]));
    const lookup = (id: string) => byId.get(id);
    const bounds = contentBounds(elements, lookup);
    if (!bounds) return false;
    this.clipboard = elements;
    const count = this.pasteSeries?.key === first.id ? this.pasteSeries.count + 1 : 1;
    this.pasteSeries = { key: first.id, count };
    const area = this.visibleArea();
    const target = screen
      ? this.toWorld(screen)
      : area && !intersects(area, bounds)
        ? this.viewportCenter()
        : null;
    const offset: Point = target
      ? { x: target.x - bounds.x - bounds.w / 2, y: target.y - bounds.y - bounds.h / 2 }
      : elements.some(container)
        ? { x: (bounds.w + DUPLICATE_OFFSET) * count, y: 0 }
        : { x: DUPLICATE_OFFSET * count, y: DUPLICATE_OFFSET * count };
    const firstZ = this.doc.nextZ();
    this.add(cloneElements(elements, { page: this.pageId, offset, firstZ, lookup }));
    return true;
  }

  /** Добавляет копии одним шагом отмены и выделяет их. */
  private add(copies: readonly BoardElement[]): void {
    if (copies.length === 0) return;
    this.doc.stopCapturing();
    this.doc.transact(() => {
      for (const copy of copies) this.doc.add(copy);
    });
    this.doc.stopCapturing();
    this.tool = 'select';
    this.inside = undefined;
    this.selection = new Set(copies.filter((el) => !el.hidden && !el.locked).map((el) => el.id));
    this.emit();
  }

  /** Добавляет готовые элементы на открытую страницу одним шагом отмены и выделяет их. */
  insert(elements: readonly BoardElement[]): void {
    if (this.readOnly || elements.length === 0) return;
    this.doc.stopCapturing();
    this.doc.transact(() => {
      for (const el of elements) this.doc.add(el);
    });
    this.doc.stopCapturing();
    this.tool = 'select';
    // Элементы могли встать на другую страницу: например, их вставили, пока открыта была она.
    this.selection = new Set(
      elements
        .filter((el) => el.page === this.pageId && !el.hidden && !el.locked)
        .map((el) => el.id),
    );
    this.emit();
  }

  /**
   * Делает доску такой, как в версии (см. BoardDocument.restoreFrom): одна правка, которую
   * отменяет Ctrl+Z. Набранный текст сохраняется до этого. Возвращает false, если доску
   * сейчас править нельзя.
   */
  restoreVersion(version: BoardDocument): boolean {
    if (this.readOnly) return false;
    this.stopEditing();
    this.doc.stopCapturing();
    this.interaction = { type: 'none' };
    this.stroke = null;
    this.guides = [];
    this.marquee = null;
    this.doc.restoreFrom(version);
    return true;
  }

  undo(): void {
    if (!this.readOnly) this.doc.undo();
  }

  redo(): void {
    if (!this.readOnly) this.doc.redo();
  }

  /** Возвращает true, если клавиша обработана и браузеру её отдавать не нужно. */
  keyDown(input: KeyInput): boolean {
    if (this.editingId) return false;
    return handleShortcut(this, input);
  }

  /** Как одиночный щелчок в центре видимой области, включая пресеты и историю. */
  placeTool(): boolean {
    if (this.interaction.type !== 'none' || this.spaceHeld || this.editingId) return false;
    if (this.tool === 'select') return !this.readOnly && this.editSelectedText();
    if (this.tool === 'pen' || (this.readOnly && this.tool !== 'comment')) return false;
    const x = this.viewport.width / 2;
    const y = this.viewport.height / 2;
    if (this.tool === 'arrow' || this.tool === 'line') {
      this.pointerDown({ x: x - 60, y }, { alt: true });
      this.pointerMove({ x: x + 60, y }, { alt: true });
    } else this.pointerDown({ x, y });
    this.pointerUp();
    return true;
  }

  /** Обход по слоям не захватывает Tab, которым уходят с холста. */
  cycleLayer(direction: 1 | -1, extend: boolean): boolean {
    if (this.interaction.type !== 'none') return false;
    const items = this.page.list().filter((el) => !el.locked);
    const current = [...this.selection].at(-1);
    const index = items.findIndex((el) => el.id === current);
    const next =
      items[
        index < 0
          ? direction === 1
            ? 0
            : items.length - 1
          : (index + direction + items.length) % items.length
      ];
    if (!next) return false;
    if (this.tool !== 'select') this.setTool('select');
    this.selectLayer(next.id, true, extend);
    return true;
  }

  /** Направление стрелки совпадает с порядком выбора двух фигур. */
  connectSelection(): boolean {
    if (this.readOnly || this.interaction.type !== 'none' || this.selection.size !== 2)
      return false;
    const [a, b] = Array.from(this.selection, this.lookup);
    if (
      !a ||
      !b ||
      !isConnectable(a) ||
      !isConnectable(b) ||
      !this.eligible(a.id) ||
      !this.eligible(b.id)
    )
      return false;
    const id = newId();
    this.mutate(() =>
      this.doc.add({
        id,
        kind: 'arrow',
        page: this.pageId,
        text: '',
        stroke: DEFAULT_STROKE,
        z: this.doc.nextZ(),
        ...this.arrowStyle,
        start: bindEnd(a, center(a)),
        end: bindEnd(b, center(b)),
      }),
    );
    this.select([id]);
    return true;
  }

  /** Начинает редактирование текста единственной выделенной фигуры, если у неё есть текст. */
  editSelectedText(): boolean {
    const el = this.singleSelected();
    if (!el || !hasText(el)) return false;
    this.startEditing(el.id);
    return true;
  }
}
