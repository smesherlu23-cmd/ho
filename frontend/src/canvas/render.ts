import { drawGuides } from './guides';
import type { Peer } from '../collab/presence';
import type { Editor } from '../editor/Editor';
import { elementBounds, arrowPath, bendHandle } from '../model/geometry';
import { isArrow } from '../model/types';
import { screenToWorld, worldToScreen } from './camera';
import { drawGrid } from './grid';
import { type ImageLookup, type Theme, drawScene, paint, polyline, rotateContext } from './scene';

const HANDLE_PX = 8;
const PEER_LABEL_FONT_SIZE = 12;

function drawSelection(ctx: CanvasRenderingContext2D, editor: Editor, theme: Theme): void {
  const zoom = editor.camera.zoom;
  const lookup = (id: string) => editor.page.get(id);
  ctx.strokeStyle = theme.selection;
  ctx.lineWidth = 1.25 / zoom;
  ctx.setLineDash(editor.selection.size > 1 ? [4 / zoom, 3 / zoom] : []);
  const group = editor.selectedGroup && editor.selectionBox();
  if (group) {
    ctx.save();
    rotateContext(ctx, group);
    const d = 4 / zoom;
    ctx.strokeRect(group.x - d, group.y - d, group.w + 2 * d, group.h + 2 * d);
    ctx.restore();
  } else
    for (const id of editor.selection) {
      const el = editor.lookup(id);
      if (!el || isArrow(el)) continue;
      const pad = 4 / zoom;
      ctx.save();
      rotateContext(ctx, el);
      ctx.strokeRect(el.x - pad, el.y - pad, el.w + pad * 2, el.h + pad * 2);
      ctx.restore();
    }
  ctx.setLineDash([]);

  const size = HANDLE_PX / zoom;
  ctx.fillStyle = theme.handleFill;
  for (const { point } of editor.handlePositions()) {
    ctx.fillRect(point.x - size / 2, point.y - size / 2, size, size);
    ctx.strokeRect(point.x - size / 2, point.y - size / 2, size, size);
  }

  const rotation = editor.rotationHandle();
  if (rotation) {
    const { top, point } = rotation;
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(point.x, point.y, 9 / zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(point.x, point.y, 4.5 / zoom, -Math.PI / 2, Math.PI);
    ctx.lineTo(point.x - 7 / zoom, point.y + 2.5 / zoom);
    ctx.moveTo(point.x - 4.5 / zoom, point.y);
    ctx.lineTo(point.x - 2 / zoom, point.y + 2.5 / zoom);
    ctx.stroke();
  }

  const target = editor.bindingTarget();
  if (target) {
    ctx.save();
    rotateContext(ctx, target);
    const pad = 4 / zoom;
    ctx.setLineDash([4 / zoom, 3 / zoom]);
    ctx.strokeRect(target.x - pad, target.y - pad, target.w + 2 * pad, target.h + 2 * pad);
    ctx.restore();
  }
  const arrow = editor.selectedArrow();
  if (arrow) {
    const endpoints = arrowPath(arrow, lookup);
    const handle = bendHandle(arrow, endpoints, zoom)?.grip;
    if (handle && !editor.editingId) {
      ctx.save();
      ctx.translate(handle.x, handle.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = theme.handleFill;
      ctx.fillRect(-size / 2, -size / 2, size, size);
      ctx.strokeRect(-size / 2, -size / 2, size, size);
      ctx.restore();
    }
    for (const side of ['start', 'end'] as const) {
      const p = endpoints[side];
      ctx.fillStyle = arrow[side].shapeId ? theme.selection : theme.handleFill;
      ctx.beginPath();
      ctx.arc(p.x, p.y, size / 2 + 1 / zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}

/** Штрих, который рисуется прямо сейчас. */
function drawStroke(ctx: CanvasRenderingContext2D, editor: Editor, theme: Theme): void {
  if (!editor.stroke) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = editor.brush.eraser ? '#ee555580' : paint(editor.brush.stroke, theme);
  ctx.lineWidth = editor.brush.strokeWidth;
  ctx.beginPath();
  polyline(ctx, editor.brushPoints(editor.stroke));
  ctx.stroke();
  ctx.restore();
}

/** Выделения и курсоры других участников на той же странице, каждый своим цветом. */
function drawPeers(
  ctx: CanvasRenderingContext2D,
  editor: Editor,
  everyone: readonly Peer[],
  dpr: number,
  theme: Theme,
): void {
  const { zoom } = editor.camera;
  const peers = everyone.filter((peer) => peer.page === editor.pageId);
  const lookup = (id: string) => editor.page.get(id);
  for (const peer of peers) {
    ctx.strokeStyle = peer.color;
    ctx.lineWidth = 2 / zoom;
    for (const id of peer.selection) {
      const el = editor.page.get(id);
      if (!el) continue;
      const b = elementBounds(el, lookup);
      const pad = 6 / zoom;
      ctx.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2);
    }
  }

  // Курсоры рисуются в экранных координатах, чтобы не зависеть от масштаба.
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.font = `${PEER_LABEL_FONT_SIZE}px ${theme.fontFamily}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  for (const peer of peers) {
    if (!peer.cursor) continue;
    const p = worldToScreen(editor.camera, peer.cursor);
    ctx.fillStyle = peer.color;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + 3.5, p.y + 15);
    ctx.lineTo(p.x + 7, p.y + 9.5);
    ctx.lineTo(p.x + 13, p.y + 9);
    ctx.closePath();
    ctx.fill();
    const label = peer.name;
    const width = ctx.measureText(label).width + 12;
    ctx.beginPath();
    ctx.roundRect(p.x + 12, p.y + 14, width, 20, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, p.x + 18, p.y + 24);
  }
  ctx.restore();
}

/** Что нужно для кадра, кроме редактора. width и height — размер холста в CSS-пикселях. */
export interface LayerSize {
  width: number;
  height: number;
  /** Сколько пикселей экрана в одном CSS-пикселе. */
  dpr: number;
  theme: Theme;
}

export interface SceneOptions extends LayerSize {
  images?: ImageLookup;
}

export interface OverlayOptions extends LayerSize {
  /** Другие участники: их курсоры и выделения. */
  peers?: readonly Peer[];
}

/**
 * Слой сцены: фон, сетка и элементы, попавшие в видимую область. Он меняется только вместе
 * с документом, камерой, темой или картинками.
 */
export function renderScene(
  ctx: CanvasRenderingContext2D,
  editor: Editor,
  { width, height, dpr, theme, images }: SceneOptions,
): void {
  const { camera } = editor;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = theme.background;
  ctx.fillRect(0, 0, width, height);
  drawGrid(ctx, camera, width, height, theme.grid);

  setWorldTransform(ctx, editor, dpr);
  const topLeft = screenToWorld(camera, { x: 0, y: 0 });
  const bottomRight = screenToWorld(camera, { x: width, y: height });
  const viewport = {
    x: topLeft.x,
    y: topLeft.y,
    w: bottomRight.x - topLeft.x,
    h: bottomRight.y - topLeft.y,
  };
  drawScene(ctx, editor.page, theme, { viewport, editingId: editor.editingId, images });
}

/**
 * Прозрачный слой поверх сцены: курсоры и выделения участников, своё выделение, штрих
 * и рамка выделения. Чужой курсор движется 20 раз в секунду, и перерисовывается только он.
 */
export function renderOverlay(
  ctx: CanvasRenderingContext2D,
  editor: Editor,
  { width, height, dpr, theme, peers = [] }: OverlayOptions,
): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  setWorldTransform(ctx, editor, dpr);

  drawPeers(ctx, editor, peers, dpr, theme);
  drawSelection(ctx, editor, theme);
  drawGuides(ctx, editor.guides, editor.camera.zoom, theme);
  drawStroke(ctx, editor, theme);

  if (editor.marquee) {
    const m = editor.marquee;
    ctx.fillStyle = theme.marqueeFill;
    ctx.fillRect(m.x, m.y, m.w, m.h);
    ctx.strokeStyle = theme.selection;
    ctx.lineWidth = 1 / editor.camera.zoom;
    ctx.strokeRect(m.x, m.y, m.w, m.h);
  }
}

/** Дальше рисуется в мировых координатах. */
function setWorldTransform(ctx: CanvasRenderingContext2D, editor: Editor, dpr: number): void {
  const { camera } = editor;
  const scale = dpr * camera.zoom;
  ctx.setTransform(scale, 0, 0, scale, scale * camera.x, scale * camera.y);
}
