import type { TemplateBuilder } from './builder';
import type { ToolKind } from '../model/shapes';

const navy = '#152b48';
const blue = '#2359a6',
  teal = '#007669',
  purple = '#6941a5',
  amber = '#9b4b12';
const width = 1824;
type Row = [string, string, string, string, string, string, string];

// Одна строка — один маршрут. Каждый узел и каждая привязка редактируются на доске.
export function whatever(t: TemplateBuilder) {
  function box(
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    fill: string,
    stroke: string,
    size = 19,
    bold = false,
    kind: ToolKind = 'rounded',
  ) {
    const node = t.shape(kind, x, y, text, { w, h, fill });
    t.board.update(node.id, {
      stroke,
      textColor: bold ? '#ffffff' : navy,
      fontSize: size,
      bold,
      strokeWidth: 1.5,
    });
    return node;
  }
  function title(page: string, text: string, subtitle: string) {
    t.page(page);
    box(0, 0, width, 86, text, navy, navy, 34, true);
    box(0, 98, width, 50, subtitle, '#e6edf6', '#e6edf6', 20);
  }
  function row(
    y: number,
    color: string,
    fill: string,
    [a, ab, b, bc, c, cd, d]: Row,
    both = false,
  ) {
    const nodes = [a, b, c, d].map((s, i) => box(i * 490, y, 354, 126, s, fill, color));
    [ab, bc, cd].forEach((text, i) => {
      const start = nodes[i],
        end = nodes[i + 1];
      if (!start || !end) return;
      const edge = t.arrow(start, end, {
        text,
        ...(both && i < 2 ? { startHead: 'open' as const } : {}),
      });
      t.board.update(edge.id, {
        stroke: color,
        strokeWidth: 2,
        textColor: color,
        fontSize: 16,
        bold: true,
      });
    });
  }
  function band(y: number, text: string, color: string) {
    box(0, y, width, 46, text, color, color, 19, true);
  }
  title(
    '01 · Развёртывание',
    'Whatever    /    Архитектура и инфраструктура                                      01   /   02',
    'Один сервер   •   Docker Compose   •   5 сервисов   •   2 постоянных тома   •   наружу опубликован только frontend',
  );
  const columns: [ToolKind, string, string][] = [
    ['tech_react', 'Браузер   /   React + TypeScript', blue],
    ['tech_nginx', 'frontend   /   nginx  :8080', teal],
    ['tech_fastapi', 'backend   /   FastAPI  :8000', purple],
    ['tech_postgresql', 'Данные   /   PostgreSQL 16', amber],
  ];
  columns.forEach(([kind, label, color], i) =>
    box(i * 490, 172, 354, 116, label, '#ffffff', color, 18, false, kind),
  );
  row(
    320,
    blue,
    '#edf5ff',
    [
      '01    Интерфейс и доступ\nVite SPA  ·  React DOM\nДоски, папки, участники',
      'HTTP(S)',
      'Статика и REST\n/  →  index.html  ·  /assets/\n/api/  →  backend',
      'HTTP',
      'API и права доступа\nСессии  ·  роли  ·  ссылки\nSQLAlchemy AsyncSession',
      'SQL',
      'postgres  :5432\nusers  ·  sessions  ·  boards\nboard_members  ·  share_links',
    ],
    true,
  );
  row(
    474,
    teal,
    '#e5f7f3',
    [
      '02    Совместная работа\nCanvas 2D  ·  Y.Doc\ny-websocket  ·  IndexedDB',
      'WS(S)',
      '/ws/boards/{id}\nПереход на WebSocket\nДолгое соединение',
      'Upgrade',
      'RoomManager  ·  pycrdt\nОдна комната на доску\nСостояние в памяти процесса',
      'пакеты',
      'Том postgres-data\nboard_updates  ·  дельты\nboard_versions  ·  снимки',
    ],
    true,
  );
  row(
    628,
    purple,
    '#f3edff',
    [
      '03    Изображения и файлы\nВставка, загрузка, чтение\nСсылка по ID файла',
      'HTTP(S)',
      '/api/boards/{id}/files\nПотоковая передача\nтела запроса',
      'HTTP',
      'Файловый API\nПроверка прав и размера\nМетаданные → board_files',
      'байты',
      'Том files-data\n/var/lib/whatever/files\nКартинки и вложения',
    ],
    true,
  );
  band(
    784,
    '04     Порядок запуска сервисов Docker Compose     /     migrate выполняется один раз при запуске',
    navy,
  );
  row(850, blue, '#edf5ff', [
    'postgres\nПроверка pg_isready\nкаждые 5 секунд',
    'готов',
    'migrate\nОбраз backend\nalembic upgrade head',
    'код 0',
    'backend\nОдин процесс Uvicorn\nGET /api/health проверяет БД',
    'HTTP 200',
    'frontend\nGET /nginx-health\nTLS на внешнем прокси при наличии',
  ]);
  band(
    1006,
    '05     Резервное копирование     /     отдельный сервис backup читает базу и том файлов',
    amber,
  );
  row(1072, amber, '#fff3e5', [
    'postgres + files-data\nПодключение к БД по сети\nТом файлов только для чтения',
    'чтение',
    'backup  ·  postgres:16-alpine\nops/backup.sh  ·  ежедневно\nПо умолчанию в 00:00 UTC',
    'выгрузка',
    'Парные архивы\npg_dump -Fc  +  tar.gz\nОбщая отметка времени',
    'запись',
    'Каталог хоста ./backups\nХранение по умолчанию 14 дней\nВосстановление ops/restore.sh',
  ]);
  band(
    1228,
    'Наблюдаемость     /     /api/metrics  ·  формат Prometheus с токеном      •      X-Request-ID      •      Docker json-file  ·  5 × 10 МБ на сервис',
    navy,
  );

  title(
    '02 · Данные и синхронизация',
    'Whatever    /    Жизненный цикл данных                                                02   /   02',
    'Клиент хранит локальное состояние доски. Сервер объединяет изменения, рассылает их участникам и записывает в PostgreSQL.',
  );
  const flows: [string, string, string, Row][] = [
    [
      '01    Открытие доски и подключение к комнате',
      blue,
      '#edf5ff',
      [
        'Браузер  ·  /b/{id}\nВосстановление Y.Doc\nиз локальной IndexedDB',
        'WebSocket',
        '/ws/boards/{id}\nПроверка сессии и доступа\nРедактор или зритель',
        'доступ',
        'RoomManager\nПоиск активной комнаты\nили загрузка board_updates',
        'sync',
        'Сверка векторов состояния\nОбмен недостающими данными\nКлиент готов к работе',
      ],
    ],
    [
      '02    Изменение фигуры и доставка другим участникам',
      teal,
      '#e5f7f3',
      [
        'Editor  ·  Canvas 2D\nЖест → изменение модели\nUndoManager  ·  отмена',
        'транзакция',
        'BoardDocument  ·  Yjs\nСтраницы и элементы\nY.Map с полями фигуры',
        'дельта',
        'Комната  ·  pycrdt\nПроверка права на запись\nПрименение обновления',
        'рассылка',
        'Другие участники\nОбновление локальных Y.Doc\nПерерисовка холста',
      ],
    ],
    [
      '03    Долговременное хранение и история',
      purple,
      '#f3edff',
      [
        'Изменения комнаты\nПакет за 0,5 секунды\nmerge_updates',
        'SQL',
        'board_updates\nПоследовательность дельт\nпо ID доски',
        '> 50 дельт',
        'Сжатие журнала\nОдин снимок вместо дельт\nСохраняется состояние CRDT',
        'чтение',
        'Повторное открытие\nСнимок и последующие дельты\nприменяются по порядку',
      ],
    ],
    [
      '04    Авторство и восстановление версии',
      blue,
      '#edf5ff',
      [
        'Участники правки\nКомната и таблица\nboard_pending_editors',
        'авторы',
        'Сохранение версии\nВручную или автоматически\nИнтервал по умолчанию 60 мин',
        'запись',
        'board_versions\nСнимок состояния и авторы\nboard_version_editors',
        'выбор',
        'История доски\nПросмотр и восстановление\nРассылка участникам',
      ],
    ],
    [
      '05    Обсуждения и уведомления вне Y.Doc',
      amber,
      '#fff3e5',
      [
        'Комментарий на доске\nПозиция ветки на странице\nОтветы и упоминания',
        'REST',
        'API обсуждений\ncomment_threads  ·  comments\ncomment_mentions',
        'событие',
        'Сигнал в WebSocket\nКлиенты перечитывают ветки\nчерез HTTP',
        'отдельно',
        'notifications\nОпрос через API раз в минуту\nпри активной вкладке',
      ],
    ],
    [
      '06    Работа без сети и повторная синхронизация',
      teal,
      '#e5f7f3',
      [
        'Разрыв связи\nЛокальные правки в Y.Doc\nКэш пользователя и доски',
        'сеть',
        'Повторное подключение\ny-websocket  ·  проверка прав\nНачало синхронизации',
        'sync',
        'Объединение изменений\nРазные поля сохраняются\nКонфликт поля → одно значение',
        'awareness',
        'Присутствие в комнате\nКурсоры и выделения\nНе входят в историю доски',
      ],
    ],
  ];
  flows.forEach(([label, color, fill, data], i) => {
    const y = 172 + i * 216;
    band(y, label, color);
    row(y + 62, color, fill, data);
  });
  band(
    1474,
    'Граница отказоустойчивости     /     комнаты живут в одном процессе. Для нескольких реплик потребуется координация между процессами.',
    navy,
  );
}
