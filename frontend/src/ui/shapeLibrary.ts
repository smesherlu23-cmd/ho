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
  ui?: 'UI/UX' | 'Блоки';
  compact?: boolean;
  hint?: string;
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
    title: 'Знаки',
    ui: 'UI/UX',
    compact: true,
    items: [
      component('uiCheck', 'галка да готово ок подтверждение check tick done ok'),
      component('uiCross', 'закрыть нет отмена крест close cancel delete x'),
      component('uiPlus', 'добавить создать plus add'),
      component('uiMinus', 'убрать минус minus remove'),
      component('uiStar', 'оценка рейтинг избранное star favorite rating'),
      component('uiHeart', 'лайк избранное like heart'),
      component('uiInfo', 'подсказка информация info'),
      component('uiAlert', 'предупреждение ошибка внимание alert warning error'),
    ],
  },
  {
    title: 'Списки и данные',
    ui: 'UI/UX',
    compact: true,
    hint: 'Одна строка — один пункт. Щёлкните по квадрату в чек-листе, чтобы поставить галочку. В таблице разделяйте столбцы знаком | или вставьте ячейки из Excel.',
    items: [
      component('uiBullets', 'маркированный список данные пункты bullet list'),
      component('uiNumbers', 'нумерованный список данные цифры numbered list'),
      component('uiChecklist', 'чеклист список задач галочки checkbox checklist todo'),
      component('uiTable', 'столбцы строки данные ячейки таблица excel table data grid'),
    ],
  },
  {
    title: 'Основа',
    ui: 'UI/UX',
    compact: true,
    items: [
      component('uiBox', 'рамка квадрат флажок checkbox box'),
      component('uiRing', 'кружок точка радио circle radio dot'),
      component('uiDivider', 'разделитель черта линия граница divider line separator'),
      component('uiBar', 'полоса заглушка текста загрузка скелетон skeleton placeholder bar'),
    ],
  },
  {
    title: 'Навигация',
    ui: 'UI/UX',
    compact: true,
    items: [
      component('uiBack', 'стрелка влево back left arrow'),
      component('uiForward', 'стрелка вправо next right arrow'),
      component('uiChevronRight', 'шеврон уголок стрелка раскрыть chevron right'),
      component('uiChevronDown', 'шеврон уголок стрелка выпадающий список chevron down'),
      component('uiHome', 'главная дом home'),
      component('uiMenu', 'бургер гамбургер hamburger menu'),
      component('uiMore', 'многоточие еще три точки опции more dots'),
      component('uiGrid', 'плитки приложения grid apps'),
    ],
  },
  {
    title: 'Действия',
    ui: 'UI/UX',
    compact: true,
    items: [
      component('uiMagnifier', 'найти поиск search zoom'),
      component('uiFilter', 'воронка filter'),
      component('uiSort', 'сортировка sort'),
      component('uiTune', 'настройки ползунки параметры settings sliders'),
      component('uiPencil', 'карандаш изменить редактировать edit pencil'),
      component('uiTrash', 'корзина удалить trash delete'),
      component('uiCopy', 'копировать дубликат copy'),
      component('uiDownload', 'загрузка скачать download'),
    ],
  },
  {
    title: 'Общение',
    ui: 'UI/UX',
    compact: true,
    items: [
      component('uiProfile', 'аккаунт пользователь человек user profile account'),
      component('uiEnvelope', 'конверт почта email mail'),
      component('uiChat', 'комментарий ответ сообщение chat message'),
      component('uiBell', 'колокол уведомления оповещение bell notifications'),
    ],
  },
];

export const BLOCK_LIBRARY: readonly LibraryGroup[] = [
  {
    title: 'Экраны и навигация',
    ui: 'Блоки',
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
    ui: 'Блоки',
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
    ui: 'Блоки',
    items: [
      component('uiAvatar', 'профиль пользователь avatar profile'),
      component('uiImage', 'изображение фото заглушка плейсхолдер image placeholder'),
      component('uiListItem', 'элемент списка пункт меню list item'),
    ],
  },
];
