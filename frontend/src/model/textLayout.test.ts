import { describe, expect, it } from 'vitest';
import { wrapText } from './textLayout';

describe('wrapText', () => {
  it('wraps long words without breaking grapheme clusters', () => {
    const measure = (t: string) => t.length;
    expect(wrapText(measure, 'abcd👩‍💻е́ф', 3)).toEqual(['abc', 'd', '👩‍💻', 'е́ф']);
    expect(wrapText(measure, 'abc', 0)).toEqual(['a', 'b', 'c']);
  });

  it('wraps words to the width and keeps line breaks', () => {
    const measure = (t: string) => t.length * 10;
    expect(wrapText(measure, 'один два три\nчетыре', 80)).toEqual(['один два', 'три', 'четыре']);
  });
});
