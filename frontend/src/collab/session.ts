import { boardTiming } from './timing';
import { IndexeddbPersistence, clearDocument } from 'y-indexeddb';
import { Awareness } from 'y-protocols/awareness';
import { WebsocketProvider } from 'y-websocket';
import * as Y from 'yjs';
import { reportSignedOut, syncUrl } from '../api';
import { CommentStore } from '../comments/store';
import { storageKeys } from '../config';
import { Editor } from '../editor/Editor';
import { BoardFiles } from '../files/boardFiles';
import { BoardDocument } from '../model/document';
import { VersionStore } from '../versions/store';
import { finishOnExit, forgetAccess, restoreOnLoad } from './boardCache';
import { Follow } from './follow';
import { Presence } from './presence';
import { syncPresence } from './syncPresence';

export type ConnectionStatus =
  'connecting' | 'connected' | 'disconnected' | 'not-found' | 'forbidden';

/** Коды закрытия от сервера. Те, что от 4400 до 4499, окончательные: клиент не переподключается. */
const SIGNED_OUT = 4401;
const FORBIDDEN = 4403;
const BOARD_NOT_FOUND = 4404;
/** Права на доску изменились: клиент переподключится, и сервер проверит их заново. */
const ACCESS_CHANGED = 4100;

/**
 * Сообщение сервера поверх протокола y-websocket: обсуждения доски изменились
 * (COMMENTS_CHANGED в app/sync/room.py). Номер не совпадает с типами самого протокола.
 */
export const COMMENTS_CHANGED = 100;
/** То же для истории версий доски (VERSIONS_CHANGED там же). */
export const VERSIONS_CHANGED = 101;

const isFinal = (status: ConnectionStatus) => status === 'not-found' || status === 'forbidden';

/**
 * Открытая доска: документ, редактор, присутствие участников и их связь с внешним миром.
 *
 * Документ и редактор живут, пока жив объект. Всё, что держит внешние ресурсы
 * (IndexedDB, WebSocket, таймеры awareness), создаётся в start() и освобождается
 * функцией, которую он возвращает, поэтому сессию можно запускать повторно.
 */
export class BoardSession {
  readonly doc = new Y.Doc();
  readonly editor: Editor;
  readonly presence: Presence;
  readonly follow: Follow;
  readonly files: BoardFiles;
  readonly comments: CommentStore;
  readonly versions: VersionStore;
  private currentStatus: ConnectionStatus = 'connecting';
  private retryConnection?: () => void;

  reconnect(): void {
    this.retryConnection?.();
  }

  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly boardId: string,
    private readonly userId: string,
    userName: string,
  ) {
    this.editor = new Editor(new BoardDocument(this.doc));
    this.presence = new Presence(this.doc.clientID, userName);
    this.follow = new Follow(this.editor, this.presence);
    this.files = new BoardFiles(boardId);
    this.comments = new CommentStore(boardId);
    this.versions = new VersionStore(boardId);
  }

  invalidateAccess(status: 'not-found' | 'forbidden'): void {
    if (!isFinal(this.currentStatus)) this.setStatus(status);
  }

  get status(): ConnectionStatus {
    return this.currentStatus;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Подключает локальную копию (доска открывается сразу и работает без сети)
   * и синхронизацию с сервером. Возвращает функцию отключения.
   */
  start(): () => void {
    const started = performance.now();
    let firstSync = true;
    let interrupted: number | undefined;
    this.setStatus('connecting');
    const cacheKey = storageKeys.boardDocument(this.userId, this.boardId);
    const awareness = new Awareness(this.doc);
    const detachPresence = this.presence.attach(awareness);
    const stopEditorSync = syncPresence(this.editor, this.presence, this.follow);

    // Коды закрытия 4400–4499 y-websocket считает окончательными и больше не переподключается.
    const provider = new WebsocketProvider(syncUrl(), this.boardId, this.doc, {
      awareness,
      connect: false,
      // Сервер не возвращает отправителю его же presence. Периодическая сверка
      // даёт ответ даже на пустой доске и позволяет обнаружить зависший сокет.
      resyncInterval: 12_000,
      maxBackoffTime: 8_000,
      params: { user_id: this.userId },
    });
    // По умолчанию y-websocket связывает вкладки только по доске, независимо от аккаунта.
    provider.bcChannel = cacheKey;
    // Сетевой обработчик изменений должен выполниться даже при сбое локальной базы.
    const local = new IndexeddbPersistence(cacheKey, this.doc);
    restoreOnLoad(this.doc, cacheKey);
    let clearing = false;
    const dropAccess = this.subscribe(() => {
      if (!isFinal(this.currentStatus)) return;
      forgetAccess(this.userId, this.boardId);
      provider.disconnect();
      clearing = true;
      void local
        .destroy()
        .then(() => clearDocument(cacheKey))
        .catch(() => undefined);
    });
    let stopped = false;
    let offlineRetry: ReturnType<typeof setTimeout> | undefined;
    let handshake: ReturnType<typeof setTimeout> | undefined;
    let slow: ReturnType<typeof setTimeout> | undefined;
    const clearHandshake = () => {
      clearTimeout(handshake);
      clearTimeout(slow);
    };
    const active = () => !stopped && !isFinal(this.currentStatus);
    const retry = () => {
      if (!active()) return;
      clearTimeout(offlineRetry);
      // Новый сокет, тот же Y.Doc с локальными правками. Старые обработчики
      // и таймеры переподключения контролирует сам y-websocket.
      provider.disconnect();
      provider.connect();
    };
    this.retryConnection = retry;
    provider.on('connection-close', (event) => {
      if (!firstSync) interrupted ??= performance.now();
      clearHandshake();
      if (!active()) return;
      // Даже у сокета, который не успел открыться, бывает close без status.
      this.setStatus(event?.code === ACCESS_CHANGED ? 'connecting' : 'disconnected');
    });
    provider.on('status', ({ status }) => {
      if (!active() || status !== 'connecting') return;
      clearHandshake();
      // Встроенный таймер провайдера следит только за уже открытым соединением.
      slow = setTimeout(() => {
        if (active()) this.setStatus('disconnected');
      }, 6000);
      handshake = setTimeout(retry, 20_000);
    });
    provider.on('closed', ({ code }) => {
      stopped = true;
      if (code === SIGNED_OUT) {
        reportSignedOut();
        return;
      }
      if (code !== BOARD_NOT_FOUND && code !== FORBIDDEN) return;
      this.invalidateAccess(code === FORBIDDEN ? 'forbidden' : 'not-found');
    });

    // Доска открывается так, чтобы было видно её содержимое: по локальной копии, а если её
    // ещё нет — по состоянию с сервера. Если человек уже двигал доску, камера остаётся.
    const reveal = () => {
      this.editor.revealContent();
    };
    local.once('synced', reveal);
    // После каждого подключения обсуждения и версии перечитываются: без связи их изменения
    // не доходили.
    provider.on('sync', (synced: boolean) => {
      if (!synced || !active()) return;
      clearHandshake();
      if (firstSync) boardTiming('sync', started);
      else if (interrupted !== undefined) boardTiming('reconnect', interrupted);
      firstSync = false;
      interrupted = undefined;
      this.setStatus('connected');
      reveal();
      this.comments.refresh();
      this.versions.changed();
    });
    provider.messageHandlers[COMMENTS_CHANGED] = () => {
      this.comments.refresh();
    };
    provider.messageHandlers[VERSIONS_CHANGED] = () => {
      this.versions.changed();
    };
    const offline = () => {
      if (!active()) return;
      // WebKit может оставить сокет открытым после offline. Закрываем явно,
      // правки остаются в том же документе до нового двустороннего обмена.
      provider.disconnect();
      this.setStatus('disconnected');
      clearTimeout(offlineRetry);
      // Событие online после сна вкладки иногда теряется.
      offlineRetry = setTimeout(retry, 15_000);
    };
    const resume = () => {
      if (document.visibilityState !== 'visible') return;
      if (!provider.synced || Date.now() - provider.wsLastMessageReceived > 15_000) retry();
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) retry();
    };
    const finish = () => {
      if (active() && !this.editor.readOnly && this.editor.editingId)
        finishOnExit(this.editor, cacheKey);
    };
    window.addEventListener('pagehide', finish);
    window.addEventListener('offline', offline);
    window.addEventListener('online', retry);
    window.addEventListener('pageshow', restore);
    document.addEventListener('visibilitychange', resume);
    if (navigator.onLine) provider.connect();
    else offline();

    return () => {
      // При переходе внутри приложения успеваем записать ввод до закрытия сокета и базы.
      if (active() && !this.editor.readOnly) this.editor.stopEditing();
      window.removeEventListener('pagehide', finish);
      clearTimeout(offlineRetry);
      stopped = true;
      this.retryConnection = undefined;
      clearHandshake();
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', retry);
      window.removeEventListener('pageshow', restore);
      document.removeEventListener('visibilitychange', resume);
      this.follow.stop();
      stopEditorSync();
      detachPresence();
      dropAccess();
      provider.destroy();
      awareness.destroy();
      if (!clearing) void local.destroy().catch(() => undefined);
    };
  }

  private setStatus(status: ConnectionStatus): void {
    if (status === this.currentStatus) return;
    this.currentStatus = status;
    for (const listener of this.listeners) listener();
  }
}
