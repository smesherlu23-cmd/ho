import { storageKeys } from '../config';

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
  await Promise.all(
    [...names].map(
      (name) =>
        new Promise<void>((resolve, reject) => {
          const deletion = indexedDB.deleteDatabase(name);
          deletion.onsuccess = () => resolve();
          deletion.onerror = () =>
            reject(
              new Error('Не удалось удалить локальную копию доски', { cause: deletion.error }),
            );
        }),
    ),
  );
}
