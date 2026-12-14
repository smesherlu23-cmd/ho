import { isRecord, parseElement } from '../model/validate';
import type { BoardElement } from '../model/types';
import { isArrow } from '../model/types';

/**
 * Элементы доски в буфере обмена. Свой тип данных, а не text/plain: так вставка в другой
 * вкладке или на другой доске узнаёт свои элементы, а в обычный текстовый редактор
 * вставляется просто текст фигур.
 */
export const CLIPBOARD_TYPE = 'application/x-whatever-elements+json';

const FORMAT = 'whatever/elements';
const VERSION = 1;

interface Payload {
  format: typeof FORMAT;
  version: typeof VERSION;
  /** Доска, с которой скопировали: файлы картинок и вложений лежат на ней. */
  board: string;
  elements: readonly BoardElement[];
}

/** Запись для буфера обмена: элементы, скопированные с доски board. */
export function encodeClipboard(elements: readonly BoardElement[], board: string): string {
  const payload: Payload = { format: FORMAT, version: VERSION, board, elements };
  return JSON.stringify(payload);
}

/**
 * Элементы из буфера обмена для вставки на доску board, или null, если там не наши данные.
 * Буфер мог заполнить кто угодно, поэтому каждый элемент проверяется, как данные от другого
 * участника. Картинки и вложения с другой доски не вставляются: их файлы доступны только
 * участникам той доски, и здесь вместо них были бы пустые заглушки.
 */
export function decodeClipboard(data: string, board: string): BoardElement[] | null {
  let payload: unknown;
  try {
    payload = JSON.parse(data);
  } catch {
    return null;
  }
  if (!isRecord(payload) || payload.format !== FORMAT || payload.version !== VERSION) return null;
  if (!Array.isArray(payload.elements)) return null;
  const sameBoard = payload.board === board;
  return payload.elements
    .map(parseElement)
    .filter((el) => el !== null)
    .filter((el) => sameBoard || isArrow(el) || el.file === undefined);
}

/** Текст элементов по порядку: его получит программа, которая не знает элементов доски. */
export function clipboardText(elements: readonly BoardElement[]): string {
  return elements
    .map((el) => el.text.trim())
    .filter((text) => text !== '')
    .join('\n');
}

export function writeClipboard(
  data: DataTransfer,
  elements: readonly BoardElement[],
  board: string,
): void {
  data.setData(CLIPBOARD_TYPE, encodeClipboard(elements, board));
  data.setData('text/plain', clipboardText(elements));
}

/** Событие copy сохраняет тот же MIME-тип, что и Ctrl+C. У ClipboardItem он получил бы префикс web. */
export function copyFromMenu(elements: readonly BoardElement[], board: string): boolean {
  let written = false;
  const copy = (event: ClipboardEvent) => {
    event.stopImmediatePropagation();
    event.preventDefault();
    if (!event.clipboardData) return;
    writeClipboard(event.clipboardData, elements, board);
    written = true;
  };
  document.addEventListener('copy', copy, true);
  try {
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- Только copy передаёт собственный MIME-тип в обычное событие paste без префикса web.
    return document.execCommand('copy') && written;
  } catch {
    return false;
  } finally {
    document.removeEventListener('copy', copy, true);
  }
}
