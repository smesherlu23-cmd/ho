import { circle, type PathSink } from './pathSink';
import type { ShapeSpec } from './shapes';
import { DEFAULT_FILL, type Bounds } from './types';

/** У широких полей значки зависят от высоты строки, а не от её длины. */
function unit(b: Bounds): number {
  return Math.min(24, b.h / 2, b.w / 4);
}

function inset(b: Bounds, left: number, right: number): Bounds {
  return { x: b.x + left, y: b.y, w: b.w - left - right, h: b.h };
}

function magnifier(sink: PathSink, x: number, y: number, size: number) {
  circle(sink, x - size * 0.1, y - size * 0.1, size * 0.3);
  sink.moveTo(x + size * 0.12, y + size * 0.12);
  sink.lineTo(x + size * 0.4, y + size * 0.4);
}

function profile(sink: PathSink, x: number, y: number, size: number) {
  circle(sink, x, y - size * 0.2, size * 0.2);
  sink.moveTo(x - size * 0.4, y + size * 0.4);
  sink.bezierCurveTo(x - size * 0.4, y, x + size * 0.4, y, x + size * 0.4, y + size * 0.4);
}

const field: ShapeSpec = {
  label: 'Поле ввода',
  size: { w: 312, h: 48 },
  fill: DEFAULT_FILL,
  outline: (sink, b) => sink.roundRect(b.x, b.y, b.w, b.h, unit(b) / 3),
  stroke: 'normal',
  hull: { type: 'rect' },
  text: 'label',
  textBox: (b) => inset(b, unit(b) / 4, unit(b) / 4),
  initial: { text: 'Введите текст', align: 'left' },
};

const choice: ShapeSpec = {
  ...field,
  label: 'Чекбокс',
  size: { w: 216, h: 36 },
  fill: 'transparent',
  outline: (sink, b) => {
    const s = unit(b);
    sink.roundRect(b.x, b.y + (b.h - s) / 2, s, s, s / 5);
  },
  details: (sink, b, checked) => {
    if (!checked) return;
    const s = unit(b);
    const y = b.y + b.h / 2;
    sink.moveTo(b.x + s * 0.2, y);
    sink.lineTo(b.x + s * 0.43, y + s * 0.22);
    sink.lineTo(b.x + s * 0.8, y - s * 0.23);
  },
  textBox: (b) => inset(b, unit(b), 0),
  initial: { text: 'Запомнить меня', fontSize: 14, align: 'left', checked: true },
};

const bar: ShapeSpec = {
  ...field,
  label: 'Шапка',
  size: { w: 312, h: 56 },
  outline: (sink, b) => sink.rect(b.x, b.y, b.w, b.h),
  details: (sink, b) => {
    const s = unit(b);
    const y = b.y + b.h / 2;
    const x = b.x + s;
    sink.moveTo(x + s * 0.15, y - s * 0.3);
    sink.lineTo(x - s * 0.15, y);
    sink.lineTo(x + s * 0.15, y + s * 0.3);
    for (let i = -1; i <= 1; i++) circle(sink, b.x + b.w - s + i * s * 0.3, y, s * 0.055);
  },
  textBox: (b) => inset(b, unit(b) * 1.5, unit(b) * 1.5),
  initial: { text: 'Профиль', bold: true },
};

export const UI_CONTROLS = {
  uiHeader: bar,
  uiNavigation: {
    ...bar,
    label: 'Навигация',
    text: 'none',
    initial: undefined,
    details: (sink, b) => {
      const s = Math.min(24, b.h / 2, b.w / 6);
      const y = b.y + b.h / 2;
      const x = b.x + b.w / 8;
      sink.moveTo(x - s * 0.4, y - s * 0.06);
      sink.lineTo(x, y - s * 0.42);
      sink.lineTo(x + s * 0.4, y - s * 0.06);
      sink.lineTo(x + s * 0.4, y + s * 0.4);
      sink.lineTo(x - s * 0.4, y + s * 0.4);
      sink.closePath();
      magnifier(sink, x + b.w / 4, y, s);
      const bookmark = x + b.w / 2;
      sink.moveTo(bookmark - s * 0.3, y - s * 0.4);
      sink.lineTo(bookmark + s * 0.3, y - s * 0.4);
      sink.lineTo(bookmark + s * 0.3, y + s * 0.4);
      sink.lineTo(bookmark, y + s * 0.2);
      sink.lineTo(bookmark - s * 0.3, y + s * 0.4);
      sink.closePath();
      profile(sink, x + b.w * 0.75, y, s);
    },
  },
  uiButton: {
    ...field,
    label: 'Кнопка',
    fill: '#2457ce',
    stroke: 'none',
    initial: { text: 'Продолжить', bold: true, textColor: '#fafbff' },
  },
  uiInput: field,
  uiSearch: {
    ...field,
    label: 'Поиск',
    details: (sink, b) => magnifier(sink, b.x + unit(b), b.y + b.h / 2, unit(b)),
    textBox: (b) => inset(b, unit(b) * 1.5, 0),
    initial: { text: 'Поиск', align: 'left' },
  },
  uiSelect: {
    ...field,
    label: 'Список',
    details: (sink, b) => {
      const s = unit(b);
      const x = b.x + b.w - s;
      const y = b.y + b.h / 2;
      sink.moveTo(x - s * 0.3, y - s * 0.15);
      sink.lineTo(x, y + s * 0.15);
      sink.lineTo(x + s * 0.3, y - s * 0.15);
    },
    textBox: (b) => inset(b, unit(b) / 4, unit(b) * 1.5),
    initial: { text: 'Выберите вариант', align: 'left' },
  },
  uiCheckbox: choice,
  uiRadio: {
    ...choice,
    label: 'Радиокнопка',
    outline: (sink, b) => circle(sink, b.x + unit(b) / 2, b.y + b.h / 2, unit(b) / 2),
    details: (sink, b, checked) => {
      if (checked) circle(sink, b.x + unit(b) / 2, b.y + b.h / 2, unit(b) / 4);
    },
    initial: { text: 'Вариант', fontSize: 14, align: 'left', checked: true },
  },
  uiSwitch: {
    ...choice,
    label: 'Тумблер',
    size: { w: 216, h: 44 },
    outline: (sink, b) => {
      const s = unit(b);
      sink.roundRect(b.x, b.y + (b.h - s) / 2, s * 1.85, s, s / 2);
    },
    details: (sink, b, checked) => {
      const s = unit(b);
      circle(sink, b.x + s * (checked ? 1.35 : 0.5), b.y + b.h / 2, s * 0.33);
    },
    textBox: (b) => inset(b, unit(b) * 1.85, 0),
    initial: { text: 'Уведомления', fontSize: 14, align: 'left', checked: true },
  },
  uiSlider: {
    ...field,
    label: 'Слайдер',
    size: { w: 312, h: 32 },
    text: 'none',
    initial: undefined,
    outline: (sink, b) => circle(sink, b.x + b.w * 0.6, b.y + b.h / 2, unit(b) / 2),
    details: (sink, b) => {
      const x = b.x + b.w * 0.6;
      const y = b.y + b.h / 2;
      sink.moveTo(b.x, y);
      sink.lineTo(x - unit(b) / 2, y);
      sink.moveTo(x + unit(b) / 2, y);
      sink.lineTo(b.x + b.w, y);
    },
  },
  uiBadge: {
    ...field,
    label: 'Метка',
    size: { w: 104, h: 32 },
    fill: '#d6e8fa',
    outline: (sink, b) => sink.roundRect(b.x, b.y, b.w, b.h, Math.min(b.w, b.h) / 2),
    stroke: 'none',
    initial: { text: 'Новинка', textColor: '#15468c', fontSize: 14 },
  },
  uiAvatar: {
    ...field,
    label: 'Аватар',
    size: { w: 72, h: 72 },
    hull: { type: 'ellipse' },
    text: 'none',
    initial: undefined,
    outline: (sink, b) =>
      sink.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2, 0, 0, Math.PI * 2),
    details: (sink, b) => profile(sink, b.x + b.w / 2, b.y + b.h / 2, Math.min(b.w, b.h) * 0.75),
  },
  uiImage: {
    ...field,
    label: 'Картинка',
    size: { w: 312, h: 168 },
    text: 'none',
    initial: undefined,
    details: (sink, b) => {
      const s = Math.min(b.w, b.h, 84);
      const x = b.x + b.w / 2;
      const y = b.y + b.h / 2;
      circle(sink, x + s * 0.19, y - s * 0.2, s * 0.09);
      sink.moveTo(x - s * 0.4, y + s * 0.24);
      sink.lineTo(x - s * 0.12, y - s * 0.1);
      sink.lineTo(x + s * 0.1, y + s * 0.14);
      sink.lineTo(x + s * 0.23, y + s * 0.02);
      sink.lineTo(x + s * 0.4, y + s * 0.24);
      sink.closePath();
    },
  },
  uiListItem: {
    ...field,
    label: 'Строка',
    size: { w: 312, h: 56 },
    outline: (sink, b) => sink.rect(b.x, b.y, b.w, b.h),
    details: (sink, b) => {
      const s = unit(b);
      const y = b.y + b.h / 2;
      const x = b.x + b.w - s;
      sink.moveTo(x - s * 0.14, y - s * 0.28);
      sink.lineTo(x + s * 0.14, y);
      sink.lineTo(x - s * 0.14, y + s * 0.28);
    },
    textBox: (b) => inset(b, unit(b) / 4, unit(b) * 1.5),
    initial: { text: 'Настройки', align: 'left' },
  },
} satisfies Record<string, ShapeSpec>;
