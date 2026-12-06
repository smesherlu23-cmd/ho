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
import { forgetAccess } from './boardCache';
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
    this.setStatus('connecting');
    const cacheKey = storageKeys.boardDocument(this.userId, this.boardId);
    const local = new IndexeddbPersistence(cacheKey, this.doc);
    const awareness = new Awareness(this.doc);
    const detachPresence = this.presence.attach(awareness);
    const stopEditorSync = syncPresence(this.editor, this.presence, this.follow);

    // Коды закрытия 4400–4499 y-websocket считает окончательными и больше не переподключается.
    const provider = new WebsocketProvider(syncUrl(), this.boardId, this.doc, {
      awareness,
      connect: false,
      params: { user_id: this.userId },
    });
    // По умолчанию y-websocket связывает вкладки только по доске, независимо от аккаунта.
    provider.bcChannel = cacheKey;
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
    // Переподключение после смены прав — не обрыв связи, «нет связи» тут не показывается.
    let recheckingAccess = false;
    provider.on('connection-close', (event) => {
      recheckingAccess = event?.code === ACCESS_CHANGED;
    });
    provider.on('status', ({ status }) => {
      if (isFinal(this.currentStatus)) return;
      if (status === 'disconnected' && recheckingAccess) {
        this.setStatus('connecting');
        return;
      }
      // Пока клиент переподключается после обрыва, для пользователя это всё ещё «нет связи».
      if (status === 'connecting' && this.currentStatus === 'disconnected') return;
      this.setStatus(status);
    });
    provider.on('closed', ({ code }) => {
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
      if (!synced) return;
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
    provider.connect();

    return () => {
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
