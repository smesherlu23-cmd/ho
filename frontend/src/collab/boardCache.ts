import * as Y from 'yjs';
import type { Editor } from '../editor/Editor';
import { toBase64 } from '../model/base64';
import { clearDocument } from 'y-indexeddb';
import type { Access } from '../api';
import { storageKeys } from '../config';

/*
 * Права на открытые раньше доски. Без сети сервер не спросить, а открыть доску из локальной
 * копии хочется в том же режиме: зрителю — только просмотр. Права запоминаются для каждого
 * пользователя отдельно, ведь браузером могут пользоваться по очереди.
 */

const LEVELS: readonly Access[] = ['view', 'edit', 'manage'];

export function rememberAccess(userId: string, boardId: string, access: Access): void {
  localStorage.setItem(storageKeys.boardAccess(userId, boardId), access);
}

export function forgetAccess(userId: string, boardId: string): void {
  localStorage.removeItem(storageKeys.boardAccess(userId, boardId));
  sessionStorage.removeItem(storageKeys.boardDocument(userId, boardId));
}

export function rememberedAccess(userId: string, boardId: string): Access | null {
  const saved = localStorage.getItem(storageKeys.boardAccess(userId, boardId));
  return LEVELS.find((level) => level === saved) ?? null;
}

/** Удаляет локальные копии пользователя при явном выходе. Палитра и тема сохраняются. */
export async function clearUserBoardCache(userId: string): Promise<void> {
  const accessPrefix = storageKeys.boardAccessPrefix(userId);
  const documentPrefix = storageKeys.boardDocumentPrefix(userId);
  for (const key of Object.keys(sessionStorage)) {
    if (key.startsWith(documentPrefix)) sessionStorage.removeItem(key);
  }
  const names = new Set<string>();
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(accessPrefix)) continue;
    names.add(storageKeys.boardDocument(userId, key.slice(accessPrefix.length)));
    localStorage.removeItem(key);
  }
  if (typeof indexedDB === 'undefined') return;
  // В браузерах без перечисления баз используем сохранённые права как список досок.
  const catalog: Partial<Pick<IDBFactory, 'databases'>> = indexedDB;
  const databases = (await catalog.databases?.().catch(() => [])) ?? [];
  for (const { name } of databases) {
    if (name?.startsWith(documentPrefix)) names.add(name);
  }
  await Promise.all([...names].map(clearDocument));
}

/**
 * Браузер может прервать запись IndexedDB при перезагрузке. В этой вкладке сохраняем
 * только последнюю правку Yjs. Повторное применение той же правки безопасно, в отличие
 * от повторной записи строки поверх уже изменившегося текста.
 */
export function finishOnExit(editor: Editor, key: string): void {
  const { doc } = editor.doc;
  const updates: Uint8Array[] = [];
  const collect = (update: Uint8Array) => updates.push(update);
  doc.on('update', collect);
  try {
    editor.stopEditing();
  } finally {
    doc.off('update', collect);
  }
  if (!updates.length) return;
  try {
    sessionStorage.setItem(key, toBase64(Y.mergeUpdates(updates)));
  } catch {
    // При исчерпанной квоте остаются обычные каналы сохранения.
  }
}

export function restoreOnLoad(doc: Y.Doc, key: string): void {
  try {
    const saved = sessionStorage.getItem(key);
    if (!saved) return;
    sessionStorage.removeItem(key);
    Y.applyUpdate(
      doc,
      Uint8Array.from(atob(saved), (c) => c.charCodeAt(0)),
    );
  } catch {
    // Повреждённая копия не должна мешать открытию доски.
  }
}
