/**
 * Символы и цвета значков досок. Сервер хранит только их имена (id), поэтому имена
 * не меняют: доска со старым именем показалась бы без значка. Новые символы и цвета
 * добавляются сюда без изменений сервера.
 *
 * Символ — контуры в квадрате 24×24, которые рисуются линией толщиной 2 с круглыми концами
 * поверх цветной плитки. Простые фигуры собираются функциями ниже, чтобы рисунок читался.
 */

export interface IconSymbol {
  id: string;
  /** Подпись для подсказки и экранного диктора. */
  name: string;
  /** Контуры SVG (атрибут d) в квадрате 24×24. */
  paths: readonly string[];
}

export interface IconColor {
  id: string;
  name: string;
  /** Цвет плитки. Символ на ней белый, поэтому все цвета тёмные: контраст не ниже 4:1. */
  color: string;
}

/** Прямоугольник со скруглёнными углами. */
function rect(x: number, y: number, width: number, height: number, r: number): string {
  return (
    `M${x + r} ${y}h${width - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${height - 2 * r}` +
    `a${r} ${r} 0 0 1 -${r} ${r}h-${width - 2 * r}a${r} ${r} 0 0 1 -${r} -${r}` +
    `v-${height - 2 * r}a${r} ${r} 0 0 1 ${r} -${r}z`
  );
}

function circle(cx: number, cy: number, r: number): string {
  return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 -${2 * r} 0`;
}

function line(x1: number, y1: number, x2: number, y2: number): string {
  return `M${x1} ${y1}L${x2} ${y2}`;
}

/** Точка: отрезок нулевой длины с круглыми концами рисуется кружком толщиной в линию. */
function dot(x: number, y: number): string {
  return `M${x} ${y}h0`;
}

export const ICON_SYMBOLS: readonly IconSymbol[] = [
  {
    id: 'server',
    name: 'Сервер',
    paths: [rect(4, 4, 16, 6, 2), rect(4, 14, 16, 6, 2), dot(8, 7), dot(8, 17)],
  },
  {
    id: 'database',
    name: 'База данных',
    paths: [
      'M4 6a8 3 0 1 0 16 0a8 3 0 1 0 -16 0',
      'M4 6v12a8 3 0 0 0 16 0V6',
      'M4 12a8 3 0 0 0 16 0',
    ],
  },
  {
    id: 'cloud',
    name: 'Облако',
    paths: ['M7 19a4.5 4.5 0 0 1 -.6 -8.96a6 6 0 0 1 11.4 -.9a5 5 0 0 1 -.3 9.86z'],
  },
  {
    id: 'network',
    name: 'Сеть',
    paths: [
      circle(12, 5, 2.5),
      circle(5, 18, 2.5),
      circle(19, 18, 2.5),
      line(10.8, 7.2, 6.2, 15.8),
      line(13.2, 7.2, 17.8, 15.8),
      line(7.5, 18, 16.5, 18),
    ],
  },
  {
    id: 'workflow',
    name: 'Процесс',
    paths: [rect(3, 4, 8, 5, 1.5), rect(13, 15, 8, 5, 1.5), 'M7 9v4.5a2 2 0 0 0 2 2h4'],
  },
  {
    id: 'code',
    name: 'Код',
    paths: ['M8 7l-5 5 5 5', 'M16 7l5 5 -5 5', line(14, 4, 10, 20)],
  },
  {
    id: 'terminal',
    name: 'Терминал',
    paths: [rect(3, 4, 18, 16, 2), 'M7 9l3 3 -3 3', line(12.5, 15, 17, 15)],
  },
  {
    id: 'box',
    name: 'Модуль',
    paths: ['M12 3l8 4.5v9l-8 4.5 -8 -4.5v-9z', 'M4 7.5l8 4.5 8 -4.5', line(12, 12, 12, 21)],
  },
  {
    id: 'chart',
    name: 'Аналитика',
    paths: [line(4, 20, 20, 20), line(7, 16, 7, 12), line(12, 16, 12, 6), line(17, 16, 17, 9)],
  },
  {
    id: 'shield',
    name: 'Безопасность',
    paths: ['M12 3l8 3v6c0 4.5 -3.4 8.2 -8 9c-4.6 -.8 -8 -4.5 -8 -9V6z'],
  },
  {
    id: 'lock',
    name: 'Доступ',
    paths: [rect(5, 11, 14, 10, 2), 'M8 11V7a4 4 0 0 1 8 0v4'],
  },
  {
    id: 'settings',
    name: 'Настройки',
    paths: [
      line(4, 7, 7, 7),
      circle(9, 7, 2),
      line(11, 7, 20, 7),
      line(4, 17, 13, 17),
      circle(15, 17, 2),
      line(17, 17, 20, 17),
    ],
  },
  {
    id: 'user',
    name: 'Пользователь',
    paths: [circle(12, 8, 4), 'M4 20a8 6.5 0 0 1 16 0'],
  },
  {
    id: 'team',
    name: 'Команда',
    paths: [
      circle(9, 8, 3.5),
      'M2.5 20a6.5 5.5 0 0 1 13 0',
      'M15.5 4.6a3.5 3.5 0 0 1 0 6.8',
      'M18 14.6a6.5 5.5 0 0 1 3.5 5.4',
    ],
  },
  {
    id: 'globe',
    name: 'Сайт',
    paths: [circle(12, 12, 9), line(3, 12, 21, 12), 'M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0 -18'],
  },
  {
    id: 'mail',
    name: 'Почта',
    paths: [rect(3, 5, 18, 14, 2), 'M3.5 7l8.5 6 8.5 -6'],
  },
  {
    id: 'cart',
    name: 'Магазин',
    paths: ['M3 4h2l2.4 11h10.2L20 8H6.2', circle(9, 19.5, 1.5), circle(17, 19.5, 1.5)],
  },
  {
    id: 'folder',
    name: 'Папка',
    paths: ['M3 7a2 2 0 0 1 2 -2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2H5a2 2 0 0 1 -2 -2z'],
  },
  {
    id: 'document',
    name: 'Документ',
    paths: [
      'M14 3H7a2 2 0 0 0 -2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2V8z',
      'M14 3v5h5',
      line(9, 13, 15, 13),
      line(9, 17, 13, 17),
    ],
  },
  {
    id: 'calendar',
    name: 'План',
    paths: [rect(3, 5, 18, 16, 2), line(3, 10, 21, 10), line(8, 3, 8, 7), line(16, 3, 16, 7)],
  },
  {
    id: 'flag',
    name: 'Цель',
    paths: [line(5, 21, 5, 4), 'M5 4h11l-2 4 2 4H5'],
  },
  {
    id: 'bolt',
    name: 'Событие',
    paths: ['M13 3L5 13h6l-1 8 8 -10h-6z'],
  },
  {
    id: 'idea',
    name: 'Идея',
    paths: [
      line(9.5, 18, 14.5, 18),
      line(10.5, 21, 13.5, 21),
      'M12 3a6 6 0 0 0 -3.5 10.9c.6 .5 1 1.2 1 2.1h5c0 -.9 .4 -1.6 1 -2.1A6 6 0 0 0 12 3z',
    ],
  },
  {
    id: 'star',
    name: 'Избранное',
    paths: ['M12 3.5l2.6 5.3 5.9 .9 -4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1 -5.8L3.5 9.7l5.9 -.9z'],
  },
];

/** Цвет нового значка и значка с цветом, которого здесь нет. */
export const DEFAULT_ICON_COLOR: IconColor = { id: 'graphite', name: 'Графит', color: '#3a3a42' };

export const ICON_COLORS: readonly IconColor[] = [
  DEFAULT_ICON_COLOR,
  { id: 'gray', name: 'Серый', color: '#6b6b76' },
  { id: 'red', name: 'Красный', color: '#c92a2a' },
  { id: 'orange', name: 'Оранжевый', color: '#c2560c' },
  { id: 'green', name: 'Зелёный', color: '#2b8a3e' },
  { id: 'teal', name: 'Бирюзовый', color: '#0b7285' },
  { id: 'blue', name: 'Синий', color: '#1971c2' },
  { id: 'violet', name: 'Фиолетовый', color: '#6741d9' },
];

export function symbolById(id: string): IconSymbol | undefined {
  return ICON_SYMBOLS.find((symbol) => symbol.id === id);
}

export function colorById(id: string): IconColor {
  return ICON_COLORS.find((color) => color.id === id) ?? DEFAULT_ICON_COLOR;
}
