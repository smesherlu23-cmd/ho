import type { ShapePreset } from '../editor/Editor';
import { shapeSpec, type ToolKind } from '../model/shapes';

export interface LibraryItem {
  /** Уникален в библиотеке: одна фигура бывает в нескольких наборах под разными именами. */
  id: string;
  kind: ToolKind;
  label: string;
  preset?: ShapePreset;
  keywords?: string;
}

export interface LibraryGroup {
  title: string;
  ui?: boolean;
  items: readonly LibraryItem[];
}

const item = (kind: ToolKind, label: string, preset?: ShapePreset, id: string = kind) => ({
  id,
  kind,
  label,
  ...(preset && { preset }),
});

/**
 * Наборы фигур на панели «Фигуры». Одна фигура может входить в несколько наборов.
 * Остальные виды фигур каталога (UML, ER, BPMN, контейнеры) на панель не выводятся, но доски
 * и шаблоны, где они уже есть, показываются как прежде.
 */
export const SHAPE_LIBRARY: readonly LibraryGroup[] = [
  {
    title: 'Основные',
    items: [
      item('rectangle', 'Прямоугольник'),
      item('rounded', 'Скруглённый прямоугольник'),
      item('ellipse', 'Эллипс'),
      item('diamond', 'Ромб'),
      item('triangle', 'Треугольник'),
      item('sticky', 'Стикер'),
      item('text', 'Текст'),
      item('note', 'Заметка'),
    ],
  },
  {
    title: 'Блок-схема',
    items: [
      item('terminal', 'Начало или конец'),
      item('rectangle', 'Процесс', undefined, 'process'),
      item('diamond', 'Решение', undefined, 'decision'),
      item('data', 'Данные'),
      item('document', 'Документ'),
      item('subprocess', 'Подпроцесс'),
      item('hexagon', 'Подготовка'),
      item('database', 'Хранилище', undefined, 'storage'),
    ],
  },
  {
    title: 'Инфраструктура и C4',
    items: [
      item('person', 'Человек'),
      item('browser', 'Веб-приложение'),
      item('mobile', 'Мобильное приложение'),
      item('server', 'Сервер'),
      item('database', 'База данных'),
      item('queue', 'Очередь'),
      item('cloud', 'Облако'),
      item('rounded', 'Контейнер C4', { text: 'Сервис\n[Технология]' }, 'c4-container'),
    ],
  },
];

function component(kind: ToolKind, keywords: string): LibraryItem {
  return { id: kind, kind, label: shapeSpec(kind).label, keywords };
}

export const UI_LIBRARY: readonly LibraryGroup[] = [
  {
    title: 'Экраны и навигация',
    ui: true,
    items: [
      component('uiPhone', 'экран смартфон мобильный приложение iphone android phone mobile'),
      component('uiBrowser', 'окно сайт веб экран web desktop browser'),
      component('uiCard', 'блок контейнер card'),
      component('uiDialog', 'модальное окно modal dialog popup'),
      component('uiHeader', 'верхняя панель заголовок header toolbar'),
      component('uiNavigation', 'нижнее меню панель вкладки навбар navigation tabs'),
    ],
  },
  {
    title: 'Элементы формы',
    ui: true,
    items: [
      component('uiButton', 'действие button cta'),
      component('uiInput', 'текстовое поле input text field'),
      component('uiSearch', 'строка поиска search'),
      component('uiSelect', 'выпадающий список выбор select dropdown'),
      component('uiCheckbox', 'флажок галочка checkbox'),
      component('uiRadio', 'радио выбор опция radio'),
      component('uiSwitch', 'переключатель switch toggle'),
      component('uiSlider', 'ползунок шкала slider range'),
      component('uiBadge', 'бейдж тег чип badge chip tag'),
    ],
  },
  {
    title: 'Контент',
    ui: true,
    items: [
      component('uiAvatar', 'профиль пользователь avatar profile'),
      component('uiImage', 'изображение фото заглушка плейсхолдер image placeholder'),
      component('uiListItem', 'элемент списка пункт меню list item'),
    ],
  },
];
