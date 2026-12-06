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
}

export function rememberedAccess(userId: string, boardId: string): Access | null {
  const saved = localStorage.getItem(storageKeys.boardAccess(userId, boardId));
  return LEVELS.find((level) => level === saved) ?? null;
}

/** Удаляет локальные копии пользователя при явном выходе. Палитра и тема сохраняются. */
export async function clearUserBoardCache(userId: string): Promise<void> {
  const accessPrefix = storageKeys.boardAccessPrefix(userId);
  const documentPrefix = storageKeys.boardDocumentPrefix(userId);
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
