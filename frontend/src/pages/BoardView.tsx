import { compactWorkspace } from '../ui/Inspector';
import { shapeSpec } from '../model/shapes';
import { ToolIcon } from '../ui/ToolIcon';
import { LayersPanel } from '../ui/LayersPanel';
import { type ReactNode, useRef, useState, useEffect } from 'react';
import { ZOOM_STEP } from '../canvas/camera';
import { Board } from '../canvas/Board';
import { Minimap } from '../canvas/Minimap';
import type { Follow } from '../collab/follow';
import type { Presence } from '../collab/presence';
import { storageKeys } from '../config';
import type { Editor } from '../editor/Editor';
import { TextEditor } from '../editor/TextEditor';
import { useEditorState } from '../editor/useEditorState';
import type { BoardFiles } from '../files/boardFiles';
import type { Point } from '../model/types';
import { ShapePanel } from '../ui/ShapePanel';
import { FONT_SIZE } from '../model/textLayout';
import { MIN_FONT_SIZE, MAX_FONT_SIZE } from '../model/types';
import { StylePanel, TextDefaults } from '../ui/StylePanel';
import { COMMENT_TOOL, IconButton, Toolbar } from '../ui/Toolbar';
import { useStoredFlag } from '../ui/useStoredFlag';
import { ZoomControls } from '../ui/ZoomControls';
import { BoardMenu } from './board/BoardMenu';
import { FollowNotice } from './board/FollowNotice';
import { PageTabs } from './board/PageTabs';
import { useFileInsert } from './board/useFileInsert';
import { useLeader } from './board/useFollow';
import styles from './pages.module.css';

function selectionTitle(editor: Editor) {
  const group = editor.selectedGroup;
  if (group) return group.name ?? 'Группа';
  const shape = editor.singleSelected();
  if (!shape) return 'Выбрано · ' + String(editor.selection.size);
  if (shape.layerName) return shape.layerName;
  if (shape.kind === 'arrow') return 'Связь';
  return shape.kind === 'path' ? 'Штрих' : shapeSpec(shape.kind).label;
}

/**
 * Холст с панелью инструментов. Шапку страницы целиком передаёт родитель, как и слой поверх
 * холста (метки обсуждений), боковую панель и плашку, которая заменяет панель инструментов.
 * Пока пользователь следует за участником, доска обведена цветом участника, а любое
 * нажатие на ней прекращает следование: пользователь взялся за доску сам.
 */
export function BoardView({
  editor,
  userId,
  presence,
  follow,
  files,
  header,
  banner,
  pendingAccess,
  overlay,
  aside,
}: {
  editor: Editor;
  userId: string;
  presence?: Presence;
  follow?: Follow;
  files: BoardFiles;
  header: ReactNode;
  /** Вместо панели инструментов, например пока видна версия доски. */
  banner?: ReactNode;
  pendingAccess?: boolean;
  /** Поверх холста, под панелями управления. */
  overlay?: ReactNode;
  /** Справа от холста. Холст становится уже. */
  aside?: ReactNode;
}) {
  const state = useEditorState(editor);
  const stage = useRef<HTMLDivElement>(null);
  const focusCanvas = () =>
    stage.current
      ?.querySelector<HTMLCanvasElement>('canvas[tabindex]')
      ?.focus({ preventScroll: true });
  useEffect(() => {
    if (
      !state.editingId &&
      document.activeElement === document.body &&
      !document.querySelector('dialog[open]')
    )
      focusCanvas();
  }, [editor, state.editingId]);
  const pickTool = (...args: Parameters<Editor['setTool']>) => {
    editor.setTool(...args);
    focusCanvas();
  };
  const sizeKey = storageKeys.textSize(userId);
  const [textSize, setTextSize] = useState(() => {
    const saved = Number(localStorage.getItem(sizeKey));
    return saved >= MIN_FONT_SIZE && saved <= MAX_FONT_SIZE ? saved : FONT_SIZE;
  });
  useEffect(() => {
    editor.setDefaultTextSize(textSize);
  }, [editor, textSize]);
  const saveSize = (size: number) => {
    editor.setDefaultTextSize(size);
    setTextSize(size);
    localStorage.setItem(sizeKey, String(size));
  };
  const textBlock = editor.singleSelected()?.kind === 'text';
  const returnToText = () => {
    if (textBlock && editor.editingId)
      stage.current
        ?.querySelector<HTMLTextAreaElement>('[data-board-text]')
        ?.focus({ preventScroll: true });
  };
  const [layersOpen, setLayersOpen] = useState(false);
  const [shapesOpen, setShapesOpen] = useState(false);
  /** Где открыто контекстное меню холста; null — закрыто. */
  const [menuAt, setMenuAt] = useState<Point | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const { insert, uploading, error, dismissError } = useFileInsert(editor, files);
  const picker = useRef<HTMLInputElement>(null);
  const [minimap, setMinimap] = useStoredFlag(storageKeys.minimap, false);
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    if (!focus) return;
    const showPanels = (e: KeyboardEvent) => {
      if (
        e.key !== 'Escape' ||
        e.defaultPrevented ||
        editor.editingId ||
        document.querySelector('dialog[open]')
      )
        return;
      if (
        e.target instanceof Element &&
        e.target.closest('input,textarea,[contenteditable=true],[role=menu]')
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      setFocus(false);
    };
    window.addEventListener('keydown', showPanels, true);
    return () => window.removeEventListener('keydown', showPanels, true);
  }, [focus, editor]);
  const toolsHidden = focus && !banner;
  const leader = useLeader(follow);
  return (
    <div className={styles.app}>
      {header}
      <main className={styles.main}>
        <div
          ref={stage}
          onKeyDown={(e) => {
            if (
              e.key !== 'Escape' ||
              e.defaultPrevented ||
              (!shapesOpen && !layersOpen) ||
              !(e.target instanceof Element) ||
              !e.target.closest(
                '[data-library-toggle],aside[aria-label="Фигуры"],aside[aria-label="Слои"]',
              ) ||
              e.target.matches(
                'input:not([type=search]),input[type=search]:not(:placeholder-shown)',
              )
            )
              return;
            e.preventDefault();
            setShapesOpen(false);
            setLayersOpen(false);
            stage.current
              ?.querySelector<HTMLButtonElement>('[data-library-toggle][aria-pressed=true]')
              ?.focus();
          }}
          onBlur={(e) => {
            if (e.relatedTarget || !e.target.matches('input,textarea,[contenteditable=true]'))
              return;
            queueMicrotask(() => {
              if (
                document.activeElement === document.body &&
                !document.querySelector('dialog[open]')
              )
                focusCanvas();
            });
          }}
          className={styles.stage}
          data-map={minimap}
          data-focus={toolsHidden}
          data-library={!state.readOnly && (shapesOpen || layersOpen)}
          onPointerDownCapture={(event) => {
            follow?.stop();
            // При создании блока pointerdown холста предшествует blur поля размера.
            if (
              state.tool === 'text' &&
              event.target instanceof HTMLCanvasElement &&
              document.activeElement instanceof HTMLInputElement &&
              stage.current?.contains(document.activeElement)
            )
              document.activeElement.blur();
          }}
        >
          <Board
            editor={editor}
            boardId={files.boardId}
            presence={presence}
            images={files.images}
            onOpenFile={(file) => files.open(file)}
            onInsertFiles={state.readOnly ? undefined : (chosen, at) => void insert(chosen, at)}
            onContextMenu={setMenuAt}
          />
          <span className={styles.selectionStatus} aria-live="polite" aria-atomic="true">
            {state.selection.size > 0 && selectionTitle(editor)}
            {state.selection.size === 1 &&
              ' ' + (editor.singleSelected()?.text.slice(0, 120) ?? '')}
          </span>
          {overlay}
          {leader && (
            <div
              className={styles.followFrame}
              style={{ borderColor: leader.color }}
              aria-hidden="true"
            />
          )}
          {state.editingId && (
            <TextEditor key={state.editingId} editor={editor} id={state.editingId} />
          )}
          <div className={styles.toolbar} data-chrome="">
            {banner || state.readOnly ? (
              <div className={styles.banner}>
                {banner ??
                  (pendingAccess ? (
                    <p className={styles.viewerBar} role="status">
                      Проверяем права…
                    </p>
                  ) : (
                    <div className={styles.viewerBar}>
                      <IconButton
                        icon={COMMENT_TOOL.id}
                        label={COMMENT_TOOL.label}
                        shortcut={COMMENT_TOOL.key}
                        pressed={state.tool === COMMENT_TOOL.id}
                        onClick={() => pickTool('comment')}
                      />
                      <p className={styles.readOnly} role="status">
                        Только просмотр
                      </p>
                    </div>
                  ))}
              </div>
            ) : (
              <Toolbar
                tool={state.tool}
                onChange={pickTool}
                brush={state.brush}
                onBrushChange={(patch) => editor.setBrush(patch)}
                smartDrawing={state.smartDrawing}
                autoBind={state.autoBind}
                onAutoBindChange={(enabled) => editor.setAutoBind(enabled)}
                onSmartDrawingChange={(enabled) => editor.setSmartDrawing(enabled)}
                arrowStyle={state.arrowStyle}
                onArrowStyleChange={(patch) => editor.setArrowStyle(patch)}
                shapesOpen={shapesOpen}
                onShapesToggle={() => {
                  setLayersOpen(false);
                  setShapesOpen(!shapesOpen);
                }}
                layersOpen={layersOpen}
                onLayersToggle={() => {
                  setShapesOpen(false);
                  setLayersOpen(!layersOpen);
                }}
                onInsertFile={() => picker.current?.click()}
                onUndo={() => editor.undo()}
                onRedo={() => editor.redo()}
              />
            )}
          </div>
          <input
            ref={picker}
            type="file"
            multiple
            hidden
            aria-label="Картинки и файлы для вставки"
            onChange={(e) => {
              const chosen = Array.from(e.target.files ?? []);
              // Тот же файл можно будет выбрать снова.
              e.target.value = '';
              if (chosen.length > 0) void insert(chosen, editor.viewportCenter());
            }}
          />
          <div className={styles.notices}>
            {follow && leader && <FollowNotice leader={leader} onStop={() => follow.stop()} />}
            {uploading > 0 && (
              <p className={styles.notice} role="status">
                {uploading === 1 ? 'Загружается файл…' : `Загружаются файлы: ${uploading}…`}
              </p>
            )}
            {copyFailed && (
              <p className={styles.notice} role="alert">
                Не удалось записать в системный буфер. Используйте Ctrl+C или Ctrl+X.
                <button
                  type="button"
                  className={styles.noticeClose}
                  onClick={() => setCopyFailed(false)}
                >
                  Закрыть
                </button>
              </p>
            )}
            {error && uploading === 0 && (
              <p className={styles.notice} role="alert">
                {error}
                <button type="button" className={styles.noticeClose} onClick={dismissError}>
                  Закрыть
                </button>
              </p>
            )}
          </div>
          {layersOpen && !state.readOnly && (
            <LayersPanel editor={editor} onClose={() => setLayersOpen(false)} />
          )}
          {shapesOpen && !state.readOnly && (
            <ShapePanel
              tool={state.tool}
              onPick={(tool, preset) => {
                pickTool(tool, preset);
                if (compactWorkspace()) setShapesOpen(false);
              }}
              onClose={() => setShapesOpen(false)}
            />
          )}
          {!state.readOnly && state.tool === 'text' && state.selection.size === 0 && (
            <TextDefaults size={textSize} save={saveSize} />
          )}
          {!state.readOnly &&
            !editor.editingNewRows &&
            (state.selectionStyle !== null ||
              state.arrangeableCount >= 2 ||
              state.rotation !== null) && (
              <StylePanel
                defaults={
                  textBlock
                    ? {
                        size: textSize,
                        save: (size) => {
                          saveSize(size);
                          returnToText();
                        },
                      }
                    : undefined
                }
                title={selectionTitle(editor)}
                key={userId}
                userId={userId}
                style={state.selectionStyle ?? {}}
                geometry={
                  state.geometry
                    ? { box: state.geometry, change: (patch) => editor.setGeometry(patch) }
                    : undefined
                }
                rotation={
                  state.rotation === null
                    ? undefined
                    : {
                        degrees: state.rotation,
                        onChange: (degrees) => editor.setRotation(degrees),
                      }
                }
                binding={
                  state.startBinding && state.endBinding
                    ? {
                        start: state.startBinding,
                        end: state.endBinding,
                        resetBend: () => editor.resetBend(),
                        toggle: (side) => editor.toggleBinding(side),
                        auto: state.autoBind,
                        setAuto: (enabled) => editor.setAutoBind(enabled),
                      }
                    : undefined
                }
                onDetach={state.canDetach ? () => editor.detachArrow() : undefined}
                onChange={(patch) => {
                  editor.setStyle(patch);
                  if (!(document.activeElement instanceof HTMLInputElement)) returnToText();
                }}
                arrangement={{
                  count: state.arrangeableCount,
                  onArrange: (command, options) => editor.arrangeSelection(command, options),
                }}
              />
            )}
          {menuAt && (
            <BoardMenu
              editor={editor}
              boardId={files.boardId}
              onCopyResult={(written) => setCopyFailed(!written)}
              at={menuAt}
              onClose={() => {
                setMenuAt(null);
              }}
            />
          )}
          {!banner && (
            <button
              type="button"
              className={styles.focus}
              title={toolsHidden ? 'Показать панели (Esc)' : 'Скрыть панели'}
              aria-label={toolsHidden ? 'Показать панели' : 'Скрыть панели'}
              aria-pressed={toolsHidden}
              onClick={() => setFocus(!focus)}
            >
              <ToolIcon name="focus" />
            </button>
          )}
          <PageTabs editor={editor} pageId={state.pageId} readOnly={state.readOnly} />
          <div className={styles.navigator}>
            {minimap && <Minimap editor={editor} presence={presence} />}
            <ZoomControls
              zoom={state.camera.zoom}
              onZoomOut={() => editor.zoomBy(1 / ZOOM_STEP)}
              onZoomIn={() => editor.zoomBy(ZOOM_STEP)}
              onReset={() => editor.resetZoom()}
              onFit={() => editor.zoomToFit()}
              minimap={minimap}
              onMinimapToggle={() => setMinimap(!minimap)}
            />
          </div>
        </div>
        {aside}
      </main>
    </div>
  );
}
