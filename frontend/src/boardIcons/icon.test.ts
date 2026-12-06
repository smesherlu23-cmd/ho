import { describe, expect, it } from 'vitest';
import { fileUrl } from '../api';
import { faviconUrl, iconLetter, iconLook } from './icon';
import { DEFAULT_ICON_COLOR, ICON_COLORS, ICON_SYMBOLS, symbolById } from './symbols';

const BOARD = { id: 'b1', name: 'схема сервисов' };

/** SVG из адреса data: значка вкладки. */
function svgOf(url: string): string {
  expect(url.startsWith('data:image/svg+xml,')).toBe(true);
  return decodeURIComponent(url.slice('data:image/svg+xml,'.length));
}

describe('iconLook', () => {
  it('draws a known symbol on its colour', () => {
    const look = iconLook({
      ...BOARD,
      icon: { kind: 'symbol', symbol: 'database', color: 'blue' },
    });
    expect(look).toEqual({ kind: 'symbol', symbol: symbolById('database'), color: '#1971c2' });
  });

  it('takes a photo from the files of the board', () => {
    const look = iconLook({ ...BOARD, icon: { kind: 'photo', file_id: 'f1' } });
    expect(look).toEqual({ kind: 'photo', src: fileUrl('b1', 'f1') });
  });

  it('falls back to the first letter without an icon or with an unknown symbol', () => {
    expect(iconLook({ ...BOARD, icon: null })).toEqual({ kind: 'letter', letter: 'С' });
    const unknown = iconLook({
      ...BOARD,
      icon: { kind: 'symbol', symbol: 'rocket-2', color: 'blue' },
    });
    expect(unknown).toEqual({ kind: 'letter', letter: 'С' });
  });

  it('paints a symbol with an unknown colour graphite', () => {
    const look = iconLook({ ...BOARD, icon: { kind: 'symbol', symbol: 'cloud', color: 'pink' } });
    expect(look).toMatchObject({ kind: 'symbol', color: DEFAULT_ICON_COLOR.color });
  });
});

describe('iconLetter', () => {
  it('is the first character of the trimmed name in upper case', () => {
    expect(iconLetter('  api шлюз')).toBe('A');
    expect(iconLetter('ёлка')).toBe('Ё');
  });

  it('keeps an emoji whole', () => {
    expect(iconLetter('👩‍💻 Команда')).toBe('👩‍💻');
  });

  it('has a placeholder for an empty name', () => {
    expect(iconLetter('   ')).toBe('?');
  });
});

describe('faviconUrl', () => {
  it('draws the symbol in white on its colour', () => {
    const symbol = symbolById('server');
    expect(symbol).toBeDefined();
    if (!symbol) return;
    const svg = svgOf(faviconUrl({ kind: 'symbol', symbol, color: '#2b8a3e' }));
    expect(svg).toContain('fill="#2b8a3e"');
    expect(svg).toContain('stroke="#fff"');
    expect(svg.match(/<path /g)).toHaveLength(symbol.paths.length);
  });

  it('escapes the letter', () => {
    const svg = svgOf(faviconUrl({ kind: 'letter', letter: '<' }));
    expect(svg).toContain('>&lt;</text>');
    expect(svg).not.toContain('><</text>');
  });
});

describe('symbols and colours', () => {
  // Имена хранит сервер, и он принимает только такие.
  const NAME = /^[a-z][a-z0-9-]{0,31}$/;

  it('have unique names the server accepts', () => {
    for (const list of [ICON_SYMBOLS, ICON_COLORS]) {
      const ids = list.map((item) => item.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(id).toMatch(NAME);
    }
  });

  it('fill the grid of the picker', () => {
    expect(ICON_SYMBOLS.length % 6).toBe(0);
    for (const symbol of ICON_SYMBOLS) expect(symbol.paths.length).toBeGreaterThan(0);
  });
});
