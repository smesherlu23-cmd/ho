import type { ShapeSpec } from './shapes';

// Все знаки рисуются в координатах 24 × 24. На доске и в библиотеке
// используется один контур без фоновой плашки и привязок соединителя.
interface Pen {
  line(...points: [number, number][]): void;
  ring(cx: number, cy: number, radius: number): void;
  box(x: number, y: number, width: number, height: number, radius: number): void;
  curve(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): void;
  close(): void;
}

function symbol(label: string, draw: (pen: Pen) => void, closed = false): ShapeSpec {
  return {
    label,
    size: { w: 24, h: 24 },
    fill: 'transparent',
    stroke: 'normal',
    strokeOnly: !closed,
    hull: { type: 'rect' },
    text: 'none',
    textBox: (b) => b,
    outline(sink, b) {
      const dx = b.w / 24;
      const dy = b.h / 24;
      const x = (n: number) => b.x + n * dx;
      const y = (n: number) => b.y + n * dy;
      draw({
        line: (...points) =>
          points.forEach(([u, v], i) => {
            if (i === 0) sink.moveTo(x(u), y(v));
            else sink.lineTo(x(u), y(v));
          }),
        ring: (cx, cy, r) => {
          sink.moveTo(x(cx + r), y(cy));
          sink.ellipse(x(cx), y(cy), r * dx, r * dy, 0, 0, Math.PI * 2);
        },
        box: (u, v, w, h, r) => sink.roundRect(x(u), y(v), w * dx, h * dy, r * Math.min(dx, dy)),
        curve: (a, b, c, d, e, f) => sink.bezierCurveTo(x(a), y(b), x(c), y(d), x(e), y(f)),
        close: () => sink.closePath(),
      });
    },
  };
}

export const UI_SYMBOLS = {
  uiCheck: symbol('Галочка', (p) => p.line([2, 12], [9, 19], [22, 5])),
  uiCross: symbol('Крестик', (p) => {
    p.line([4, 4], [20, 20]);
    p.line([20, 4], [4, 20]);
  }),
  uiPlus: symbol('Плюс', (p) => {
    p.line([2, 12], [22, 12]);
    p.line([12, 2], [12, 22]);
  }),
  uiMinus: symbol('Минус', (p) => p.line([2, 12], [22, 12])),
  uiStar: symbol(
    'Звезда',
    (p) => {
      p.line(
        [12, 1],
        [15.4, 8],
        [23, 9],
        [17.5, 14.4],
        [19, 22],
        [12, 18.5],
        [5, 22],
        [6.5, 14.4],
        [1, 9],
        [8.6, 8],
      );
      p.close();
    },
    true,
  ),
  uiHeart: symbol(
    'Сердце',
    (p) => {
      p.line([12, 21]);
      p.curve(-10, 6, 7, -2, 12, 7);
      p.curve(17, -2, 34, 6, 12, 21);
      p.close();
    },
    true,
  ),
  uiInfo: symbol('Инфо', (p) => {
    p.ring(12, 12, 10);
    p.ring(12, 7, 0.6);
    p.line([10, 11], [12, 11], [12, 17]);
    p.line([10, 17], [14, 17]);
  }),
  uiAlert: symbol('Важно', (p) => {
    p.line([12, 2], [23, 21], [1, 21]);
    p.close();
    p.line([12, 9], [12, 14]);
    p.ring(12, 17.5, 0.5);
  }),
  uiBack: symbol('Назад', (p) => {
    p.line([22, 12], [2, 12]);
    p.line([10, 4], [2, 12], [10, 20]);
  }),
  uiForward: symbol('Вперёд', (p) => {
    p.line([2, 12], [22, 12]);
    p.line([14, 4], [22, 12], [14, 20]);
  }),
  uiChevronRight: symbol('Вправо', (p) => p.line([8, 3], [17, 12], [8, 21])),
  uiChevronDown: symbol('Вниз', (p) => p.line([3, 8], [12, 17], [21, 8])),
  uiHome: symbol(
    'Домой',
    (p) => {
      p.line([2, 10], [12, 2], [22, 10], [22, 22], [15, 22], [15, 14], [9, 14], [9, 22], [2, 22]);
      p.close();
    },
    true,
  ),
  uiMenu: symbol('Меню', (p) => {
    for (const y of [5, 12, 19]) p.line([2, y], [22, y]);
  }),
  uiMore: symbol('Ещё', (p) => {
    for (const x of [4, 12, 20]) p.ring(x, 12, 1.4);
  }),
  uiGrid: symbol(
    'Сетка',
    (p) => {
      for (const x of [2, 14]) for (const y of [2, 14]) p.box(x, y, 8, 8, 1.5);
    },
    true,
  ),
  uiMagnifier: symbol('Лупа', (p) => {
    p.ring(10, 10, 8);
    p.line([16, 16], [22, 22]);
  }),
  uiFilter: symbol(
    'Фильтр',
    (p) => {
      p.line([2, 4], [22, 4], [14, 13], [14, 20], [10, 22], [10, 13]);
      p.close();
    },
    true,
  ),
  uiSort: symbol('Порядок', (p) => {
    p.line([2, 7], [7, 2], [12, 7]);
    p.line([7, 2], [7, 21]);
    p.line([12, 17], [17, 22], [22, 17]);
    p.line([17, 22], [17, 3]);
  }),
  uiTune: symbol('Опции', (p) => {
    for (const [x, y] of [
      [8, 5],
      [16, 12],
      [8, 19],
    ] as const) {
      p.line([2, y], [x - 2.5, y]);
      p.ring(x, y, 2.5);
      p.line([x + 2.5, y], [22, y]);
    }
  }),
  uiPencil: symbol('Правка', (p) => {
    p.line([2, 22], [3, 16], [17, 2], [22, 7], [8, 21]);
    p.close();
    p.line([14, 5], [19, 10]);
  }),
  uiTrash: symbol('Удалить', (p) => {
    p.line([2, 6], [22, 6]);
    p.line([8, 6], [8, 2], [16, 2], [16, 6]);
    p.line([5, 6], [6, 22], [18, 22], [19, 6]);
    p.line([10, 10], [10, 18]);
    p.line([14, 10], [14, 18]);
  }),
  uiCopy: symbol('Копия', (p) => {
    p.box(8, 8, 14, 14, 2);
    p.line([5, 16], [2, 16], [2, 2], [16, 2], [16, 5]);
  }),
  uiDownload: symbol('Скачать', (p) => {
    p.line([12, 2], [12, 16]);
    p.line([6, 10], [12, 16], [18, 10]);
    p.line([2, 16], [2, 22], [22, 22], [22, 16]);
  }),
  uiProfile: symbol('Профиль', (p) => {
    p.ring(12, 7, 5);
    p.line([2, 22]);
    p.curve(2, 11, 22, 11, 22, 22);
  }),
  uiEnvelope: symbol('Письмо', (p) => {
    p.box(1, 4, 22, 16, 2);
    p.line([2, 6], [12, 13], [22, 6]);
  }),
  uiChat: symbol(
    'Чат',
    (p) => {
      p.line([2, 3], [22, 3], [22, 17], [10, 17], [4, 22], [4, 17], [2, 17]);
      p.close();
    },
    true,
  ),
  uiBell: symbol('Звонок', (p) => {
    p.line([2, 18], [22, 18]);
    p.curve(16, 14, 23, 3, 12, 3);
    p.curve(1, 3, 8, 14, 2, 18);
    p.line([10, 21]);
    p.curve(11, 23, 13, 23, 14, 21);
    p.line([12, 1], [12, 3]);
  }),
  uiBox: symbol('Квадрат', (p) => p.box(2, 2, 20, 20, 4), true),
  uiRing: { ...symbol('Круг', (p) => p.ring(12, 12, 10), true), hull: { type: 'ellipse' } },
  uiDivider: { ...symbol('Линия', (p) => p.line([0, 12], [24, 12])), size: { w: 312, h: 8 } },
  uiBar: {
    ...symbol('Полоса', (p) => p.box(0, 0, 24, 24, 12), true),
    size: { w: 144, h: 12 },
    fill: '#94a3b8',
    stroke: 'none',
  },
} satisfies Record<string, ShapeSpec>;

function rows(label: string, mode: NonNullable<ShapeSpec['rows']>, text: string): ShapeSpec {
  return {
    label,
    rows: mode,
    size: { w: 312, h: 108 },
    fill: 'transparent',
    outline: (sink, b) => sink.rect(b.x, b.y, b.w, b.h),
    stroke: mode === 'table' ? 'normal' : 'none',
    hull: { type: 'rect' },
    text: 'center',
    textBox: (b) => b,
    initial: { text, align: 'left' },
  };
}

const items = 'Пункт 1\nПункт 2\nПункт 3';
export const UI_ROWS = {
  uiBullets: rows('Маркеры', 'bullet', items),
  uiNumbers: rows('Нумерация', 'number', items),
  uiChecklist: rows('Чек-лист', 'check', '[x] Пункт 1\n[ ] Пункт 2\n[ ] Пункт 3'),
  uiTable: rows('Таблица', 'table', 'А | 1\nБ | 2\nВ | 3'),
};
