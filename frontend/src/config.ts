/**
 * Чем фронтенд связан с окружением: адреса сервера и ключи хранилища браузера.
 *
 * Фронтенд и бэкенд всегда открываются с одного адреса (в рабочей сборке их объединяет nginx,
 * при разработке — прокси Vite), поэтому адреса здесь относительные и от сервера не зависят.
 * Константы алгоритмов (допуски распознавания, размеры элементов) живут рядом со своим кодом.
 */

/** Версия приложения: та же, что у бэкенда в /api/health. */
export const APP_VERSION = __APP_VERSION__;

/** Префикс REST API. */
export const API_BASE = '/api';

/** Путь WebSocket-синхронизации досок; id доски добавляет клиент y-websocket. */
export const SYNC_PATH = '/ws/boards';

/**
 * Ключи localStorage и IndexedDB. Общий префикс отделяет данные приложения от соседних
 * на том же домене. Изменение ключа требует учитывать данные прежних версий.
 */
const boardAccessPrefix = (userId: string) => `whatever-access-${userId}-`;
const boardDocumentPrefix = (userId: string) => `whatever-board-user-${userId}:`;

export const storageKeys = {
  theme: 'whatever-theme',
  textSize: (userId: string) => `whatever-text-size-${userId}`,
  /** Последний вошедший пользователь: с ним доски открываются без сети. */
  user: 'whatever-user',
  /** Права пользователя на доску, чтобы без сети открыть её в том же режиме. */
  boardAccessPrefix,
  boardAccess: (userId: string, boardId: string) => `${boardAccessPrefix(userId)}${boardId}`,
  /** Локальная копия документа и канал вкладок принадлежат конкретной учётной записи. */
  boardDocumentPrefix,
  boardDocument: (userId: string, boardId: string) => `${boardDocumentPrefix(userId)}${boardId}`,
  /** Показывать ли мини-карту на досках. */
  minimap: 'whatever-minimap',
  /** Сохранённые цвета пользователя. */
  savedColors: (userId: string) => `whatever-colors-${userId}`,
} as const;
