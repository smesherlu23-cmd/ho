import { DEFAULT_FILL, DEFAULT_STICKY_FILL, DEFAULT_STROKE } from '../model/types';

/** Цвет на панели оформления: значение для документа и название для подсказки. */
export interface Swatch {
  color: string;
  name: string;
}

/** Нет заливки: фигура прозрачна, под ней видно сетку и то, что лежит ниже. */
export const NO_FILL = 'transparent';

/**
 * Цвета линий и текста. Первый — цвет по умолчанию: он хранится одним значением, а на экране
 * свой в каждой теме (тёмно-серый в светлой, светлый в тёмной). Остальные — приглушённые
 * оттенки, которые читаются на обоих фонах и не спорят с серым интерфейсом.
 */
export const STROKE_SWATCHES: readonly Swatch[] = [
  { color: DEFAULT_STROKE, name: 'Основной' },
  { color: '#8a8a93', name: 'Серый' },
  { color: '#d9480f', name: 'Красный' },
  { color: '#e8890c', name: 'Оранжевый' },
  { color: '#2b8a3e', name: 'Зелёный' },
  { color: '#1971c2', name: 'Синий' },
  { color: '#6741d9', name: 'Фиолетовый' },
  { color: '#c2255c', name: 'Малиновый' },
];

/** Заливки: светлые оттенки тех же цветов, чтобы тёмный текст на них читался. */
export const FILL_SWATCHES: readonly Swatch[] = [
  { color: NO_FILL, name: 'Без заливки' },
  { color: DEFAULT_FILL, name: 'Основной' },
  { color: '#e9e9ec', name: 'Серый' },
  { color: '#ffe3d6', name: 'Красный' },
  { color: DEFAULT_STICKY_FILL, name: 'Жёлтый' },
  { color: '#d3f0d9', name: 'Зелёный' },
  { color: '#d6e8fa', name: 'Синий' },
  { color: '#e6ddfb', name: 'Фиолетовый' },
];

/** Цвет образца на экране: цвета по умолчанию берутся из темы, как на холсте. */
export function swatchColor(color: string): string {
  if (color === DEFAULT_STROKE) return 'var(--shape-stroke)';
  if (color === DEFAULT_FILL) return 'var(--shape-fill)';
  if (color === DEFAULT_STICKY_FILL) return 'var(--sticky-fill)';
  return color;
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export function customHex(color: unknown): string | null {
  return typeof color === 'string' && HEX_COLOR.test(color) ? color.toLowerCase() : null;
}

/**
 * Значение для поля выбора своего цвета: оно понимает только #rrggbb. Для прозрачной заливки
 * и разных цветов у выделенного поле открывается на белом.
 */
export function pickerValue(color: string | null): string {
  return customHex(color) ?? '#ffffff';
}
