import { describe, expect, it } from 'vitest';
import { fileId } from '../testing/helpers';
import {
  type ArrowElement,
  DEFAULT_FILL,
  DEFAULT_PAGE,
  DEFAULT_STROKE,
  type ShapeElement,
} from '../model/types';
import { clipboardText, decodeClipboard, encodeClipboard } from './clipboard';

const rect: ShapeElement = {
  id: 'r',
  kind: 'rectangle',
  page: DEFAULT_PAGE,
  x: 0,
  y: 0,
  w: 100,
  h: 60,
  text: ' Сервис ',
  stroke: DEFAULT_STROKE,
  fill: DEFAULT_FILL,
  z: 1,
  bold: true,
};
const picture: ShapeElement = {
  ...rect,
  id: 'p',
  kind: 'image',
  text: '',
  file: { id: fileId(1), name: 'схема.png', size: 10, type: 'image/png' },
};
const arrow: ArrowElement = {
  id: 'a',
  kind: 'arrow',
  page: DEFAULT_PAGE,
  start: { x: 0, y: 0, shapeId: 'r' },
  end: { x: 200, y: 0 },
  text: 'вызов',
  route: 'straight',
  startHead: 'none',
  endHead: 'arrow',
  strokeStyle: 'dashDot',
  stroke: DEFAULT_STROKE,
  z: 2,
};

describe('clipboard', () => {
  it('round-trips elements copied on the same board, files included', () => {
    const data = encodeClipboard([rect, picture, arrow], 'board-1');
    expect(decodeClipboard(data, 'board-1')).toEqual([rect, picture, arrow]);
  });

  it('leaves out pictures and attachments on another board: their files stay on the first', () => {
    const data = encodeClipboard([rect, picture, arrow], 'board-1');
    expect(decodeClipboard(data, 'board-2')?.map((el) => el.id)).toEqual(['r', 'a']);
  });

  it('ignores foreign data and drops broken elements', () => {
    expect(decodeClipboard('просто текст', 'b')).toBeNull();
    expect(decodeClipboard(JSON.stringify({ format: 'other', elements: [] }), 'b')).toBeNull();
    expect(
      decodeClipboard(
        JSON.stringify({ format: 'whatever/elements', version: 2, board: 'b', elements: [] }),
        'b',
      ),
    ).toBeNull();
    expect(
      decodeClipboard(
        JSON.stringify({ format: 'whatever/elements', version: 1, board: 'b', elements: 'x' }),
        'b',
      ),
    ).toBeNull();
    const broken = JSON.stringify({
      format: 'whatever/elements',
      version: 1,
      board: 'b',
      elements: [rect, { id: 'x', kind: 'rectangle' }],
    });
    expect(decodeClipboard(broken, 'b')).toEqual([rect]);
  });

  it('gives other programs the text of the elements', () => {
    expect(clipboardText([rect, picture, arrow])).toBe('Сервис\nвызов');
  });
});
