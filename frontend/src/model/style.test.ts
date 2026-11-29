import { describe, expect, it } from 'vitest';
import {
  BOLD_LINE_WIDTH,
  LINE_WIDTH,
  PATH_WIDTH,
  cssFont,
  dashPattern,
  fontStack,
  headScale,
  lineHeightFor,
  lineOf,
  styleOf,
  stylePatchFor,
  textStyleOf,
} from './style';
import {
  type ArrowElement,
  DEFAULT_FILL,
  DEFAULT_PAGE,
  DEFAULT_STROKE,
  type ShapeElement,
} from './types';

function shape(kind: ShapeElement['kind'], extra: Partial<ShapeElement> = {}): ShapeElement {
  return {
    id: kind,
    kind,
    page: DEFAULT_PAGE,
    x: 0,
    y: 0,
    w: 100,
    h: 60,
    text: '',
    stroke: DEFAULT_STROKE,
    fill: DEFAULT_FILL,
    z: 1,
    ...extra,
  };
}

const arrow: ArrowElement = {
  id: 'a',
  kind: 'arrow',
  page: DEFAULT_PAGE,
  start: { x: 0, y: 0 },
  end: { x: 100, y: 0 },
  text: '',
  route: 'straight',
  startHead: 'none',
  endHead: 'arrow',
  strokeStyle: 'dashed',
  stroke: DEFAULT_STROKE,
  z: 1,
};

describe('styleOf', () => {
  it('gives a shape with text its colours, line and text format with defaults', () => {
    expect(styleOf(shape('rectangle'))).toEqual({
      stroke: DEFAULT_STROKE,
      fill: DEFAULT_FILL,
      strokeStyle: 'solid',
      strokeWidth: LINE_WIDTH,
      textColor: DEFAULT_STROKE,
      fontSize: 16,
      fontFamily: 'sans',
      bold: false,
      italic: false,
      align: 'center',
    });
  });

  it('follows how the kind is drawn: a dashed system boundary, a bold end event', () => {
    expect(styleOf(shape('group'))).toMatchObject({ strokeStyle: 'dashed' });
    expect(styleOf(shape('endEvent'))).toMatchObject({ strokeWidth: BOLD_LINE_WIDTH });
    expect(styleOf(shape('group', { strokeStyle: 'solid' }))).toMatchObject({
      strokeStyle: 'solid',
    });
  });

  it('has no line for a sticky or a text block, and no format for pictures', () => {
    const sticky = styleOf(shape('sticky', { textColor: '#1971c2' }));
    expect(sticky).not.toHaveProperty('stroke');
    expect(sticky).not.toHaveProperty('strokeStyle');
    expect(sticky).toMatchObject({ fill: DEFAULT_FILL, textColor: '#1971c2' });
    expect(styleOf(shape('image'))).toEqual({});
    expect(styleOf(shape('file'))).toEqual({});
  });

  it('has no text format for class sections and container titles', () => {
    expect(styleOf(shape('class'))).not.toHaveProperty('fontSize');
    expect(styleOf(shape('frame'))).not.toHaveProperty('fontSize');
  });

  it('gives a hand-drawn stroke only its line', () => {
    expect(styleOf(shape('path'))).toEqual({
      stroke: DEFAULT_STROKE,
      strokeStyle: 'solid',
      strokeWidth: PATH_WIDTH,
    });
  });

  it('gives an arrow its colour, line, route and heads', () => {
    expect(styleOf(arrow)).toEqual({
      stroke: DEFAULT_STROKE,
      strokeStyle: 'dashed',
      strokeWidth: LINE_WIDTH,
      route: 'straight',
      startHead: 'none',
      endHead: 'arrow',
    });
    expect(lineOf({ ...arrow, strokeWidth: 5 })).toEqual({ strokeStyle: 'dashed', strokeWidth: 5 });
  });
});

describe('stylePatchFor', () => {
  it('keeps only what the element has and what actually changes', () => {
    expect(stylePatchFor(arrow, { fill: '#fff', stroke: '#000', endHead: 'arrow' })).toEqual({
      stroke: '#000',
    });
    expect(stylePatchFor(arrow, { fill: '#fff', endHead: 'arrow' })).toBeNull();
    expect(stylePatchFor(shape('rectangle'), { bold: true, route: 'elbow' })).toEqual({
      bold: true,
    });
  });
});

describe('text style', () => {
  it('uses the stroke colour for text unless the text has its own', () => {
    expect(textStyleOf(shape('rectangle', { stroke: '#c2255c' })).color).toBe('#c2255c');
    expect(textStyleOf(shape('rectangle', { stroke: '#c2255c', textColor: '#1971c2' })).color).toBe(
      '#1971c2',
    );
  });

  it('spaces lines in proportion to the size, keeping 16 → 20', () => {
    expect(lineHeightFor(16)).toBe(20);
    expect(lineHeightFor(32)).toBe(40);
  });

  it('builds the CSS font, the sans family being the interface font', () => {
    const style = textStyleOf(shape('rectangle', { fontSize: 24, bold: true, italic: true }));
    expect(cssFont(style, 'Inter')).toBe('italic 700 24px Inter');
    expect(cssFont({ ...style, bold: false, italic: false, fontFamily: 'mono' }, 'Inter')).toMatch(
      /^24px .*monospace$/,
    );
    expect(fontStack('serif', 'Inter')).toMatch(/serif$/);
  });
});

describe('dashPattern', () => {
  it('draws the four line kinds, growing with the width', () => {
    expect(dashPattern('solid', 1.5)).toEqual([]);
    expect(dashPattern('dashed', 1.5)).toEqual([6, 5]);
    expect(dashPattern('dotted', 1.5)).toEqual([0, 4]);
    expect(dashPattern('dashDot', 1.5)).toEqual([10, 4, 0, 4]);
    expect(dashPattern('dashed', 3)).toEqual([12, 10]);
    // Тоньше обычной линии штрихи не мельчают.
    expect(dashPattern('dashed', 1)).toEqual([6, 5]);
  });

  it('grows arrow heads slower than the line', () => {
    expect(headScale(1.5)).toBe(1);
    expect(headScale(6)).toBe(2);
  });
});
