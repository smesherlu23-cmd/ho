import { toBase64 } from '../model/base64';
import * as Y from 'yjs';
import { BoardDocument, type ElementSource } from '../model/document';
import { DEFAULT_PAGE } from '../model/types';

/** Содержимое новой доски: состояние документа одним обновлением Yjs в base64. */
export function encodeBoard(board: BoardDocument): string {
  return toBase64(Y.encodeStateAsUpdate(board.doc));
}

/** Первая страница доски: её показывает превью шаблона. */
export function previewPage(board: BoardDocument): ElementSource {
  return board.page(board.pages()[0]?.id ?? DEFAULT_PAGE);
}

/** Первая страница доски по её содержимому с сервера; null, если содержимое повреждено. */
export function contentPreview(content: Uint8Array): ElementSource | null {
  const doc = new Y.Doc();
  try {
    Y.applyUpdate(doc, content);
  } catch {
    return null;
  }
  return previewPage(new BoardDocument(doc));
}
