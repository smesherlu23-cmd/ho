import { type BoardInfo, fileUrl } from '../api';
import { type IconSymbol, colorById, symbolById } from './symbols';

/**
 * Как выглядит значок доски. Символ рисуется на плитке своего цвета, картинка — как есть,
 * а без значка (или с символом, которого этот браузер не знает) — первая буква названия.
 */
export type IconLook =
  | { kind: 'symbol'; symbol: IconSymbol; color: string }
  | { kind: 'photo'; src: string }
  | { kind: 'letter'; letter: string };

/** Плитка значка — квадрат 32×32, символ 24×24 стоит в ней с отступом 4. */
export const TILE = 32;
export const TILE_RADIUS = 7;
export const SYMBOL_INSET = 4;
export const SYMBOL_STROKE = 2;

export function iconLook(board: Pick<BoardInfo, 'id' | 'name' | 'icon'>): IconLook {
  const { icon } = board;
  if (icon?.kind === 'photo') return { kind: 'photo', src: fileUrl(board.id, icon.file_id) };
  const symbol = icon?.kind === 'symbol' ? symbolById(icon.symbol) : undefined;
  if (icon?.kind === 'symbol' && symbol) {
    return { kind: 'symbol', symbol, color: colorById(icon.color).color };
  }
  return { kind: 'letter', letter: iconLetter(board.name) };
}

const graphemes = new Intl.Segmenter('ru', { granularity: 'grapheme' });

/** Первый знак названия заглавным: «схема» → «С». Эмодзи остаётся целым. */
export function iconLetter(name: string): string {
  const [first] = graphemes.segment(name.trim());
  return first ? first.segment.toLocaleUpperCase('ru') : '?';
}

/** Цвета плитки без значка во вкладке браузера: там нет переменных темы. */
const LETTER_BG = '#6b6b76';
const LETTER_INK = '#ffffff';

const XML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};

function escapeXml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => XML_ESCAPES[char] ?? char);
}

/**
 * Значок вкладки браузера для символа или буквы: SVG в адресе data:. Картинку вкладка
 * берёт по своему адресу (см. useFavicon).
 */
export function faviconUrl(look: Exclude<IconLook, { kind: 'photo' }>): string {
  const content =
    look.kind === 'symbol'
      ? `<rect width="${TILE}" height="${TILE}" rx="${TILE_RADIUS}" fill="${look.color}"/>` +
        `<g transform="translate(${SYMBOL_INSET} ${SYMBOL_INSET})" fill="none" stroke="#fff"` +
        ` stroke-width="${SYMBOL_STROKE}" stroke-linecap="round" stroke-linejoin="round">` +
        look.symbol.paths.map((d) => `<path d="${d}"/>`).join('') +
        '</g>'
      : `<rect width="${TILE}" height="${TILE}" rx="${TILE_RADIUS}" fill="${LETTER_BG}"/>` +
        `<text x="16" y="22" text-anchor="middle" font-family="system-ui, sans-serif"` +
        ` font-size="18" font-weight="700" fill="${LETTER_INK}">${escapeXml(look.letter)}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${TILE} ${TILE}">${content}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
