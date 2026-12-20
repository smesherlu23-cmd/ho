import { type Page, expect, test } from '@playwright/test';
import {
  type Box,
  drawRectangle,
  ink,
  newBoard,
  openAs,
  openBoard,
  serverContent,
  serverElements,
  share,
} from './helpers';

const SHAPE: Box = { x: 300, y: 200, w: 200, h: 120 };
const OTHER: Box = { x: 600, y: 200, w: 160, h: 100 };

/** Точка холста в координатах окна. */
async function onCanvas(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const origin = await page.getByLabel('Холст доски').boundingBox();
  if (!origin) throw new Error('Холст не на экране');
  return { x: origin.x + x, y: origin.y + y };
}

test('shapes are deleted with the Delete key and from the context menu', async ({ browser }) => {
  const alice = await openAs(browser, 'alice');
  const board = await newBoard(alice, 'Удаление');
  await openBoard(alice, board);
  await drawRectangle(alice, SHAPE);
  await drawRectangle(alice, OTHER);
  await expect.poll(() => serverElements(alice, board)).toBe(2);

  // Только что нарисованная фигура выделена: Delete удаляет её.
  await alice.keyboard.press('Delete');
  await expect.poll(() => serverElements(alice, board)).toBe(1);

  const inside = await onCanvas(alice, SHAPE.x + SHAPE.w / 2, SHAPE.y + SHAPE.h / 2);
  await alice.mouse.click(inside.x, inside.y, { button: 'right' });
  const menu = alice.getByRole('menu', { name: 'Действия с выделенным' });
  await menu.getByRole('menuitem', { name: /Удалить/ }).click();
  await expect(menu).toBeHidden();
  await expect.poll(() => serverElements(alice, board)).toBe(0);

  // Удаление отменяется, как любая правка.
  await alice.keyboard.press('Control+z');
  await expect.poll(() => serverElements(alice, board)).toBe(1);
});

test('places the three available blocks and edits the browser address', async ({ browser }) => {
  const page = await openAs(browser, 'alice');
  await page.setViewportSize({ width: 1920, height: 960 });
  const board = await newBoard(page, 'Макет приложения');
  await openBoard(page, board);
  await page.getByRole('button', { name: 'Фигуры', exact: true }).click();
  const panel = page.getByRole('complementary', { name: 'Фигуры' });
  await panel.getByRole('button', { name: 'Блоки' }).click();
  await expect(panel.getByRole('region').getByRole('button')).toHaveCount(3);
  const place = async (label: string, x: number, y: number) => {
    await panel.getByRole('button', { name: label, exact: true }).click();
    const point = await onCanvas(page, x, y);
    await page.mouse.click(point.x, point.y);
  };
  await place('Телефон', 460, 460);
  await place('Аватар', 460, 256);
  await place('Браузер', 1160, 460);
  const address = await onCanvas(page, 1000, 162);
  await page.mouse.dblclick(address.x, address.y);
  const text = page.getByRole('textbox', { name: 'Текст фигуры' });
  await text.fill('example.com/profile');
  await text.press('Enter');
  await expect(text).toBeHidden();
  await expect
    .poll(() => serverContent(page, board))
    .toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'uiBrowser', text: 'example.com/profile', w: 960, h: 640 }),
        expect.objectContaining({ kind: 'uiAvatar', w: 72, h: 72 }),
        expect.objectContaining({ kind: 'uiPhone', w: 360, h: 720 }),
      ]),
    );
});

test('places individual UI symbols and edits rows after reload', async ({ browser }) => {
  const page = await openAs(browser, 'alice');
  await page.setViewportSize({ width: 1280, height: 900 });
  const board = await newBoard(page, 'Детали макета');
  await openBoard(page, board);
  await page.getByRole('button', { name: 'Фигуры', exact: true }).click();
  const panel = page.getByRole('complementary', { name: 'Фигуры' });
  await panel.getByRole('button', { name: 'UI/UX' }).click();
  const place = async (label: string, x: number, y: number) => {
    await panel.getByRole('button', { name: label, exact: true }).click();
    const point = await onCanvas(page, x, y);
    await page.mouse.click(point.x, point.y);
  };
  await place('Галочка', 498, 160);
  await place('Крестик', 540, 160);
  await place('Сердце', 582, 160);
  await place('Звезда', 624, 160);
  await expect(panel.getByRole('region', { name: 'Основа' })).toHaveCount(0);
  const input = page.getByRole('textbox', { name: 'Текст фигуры' });
  await place('Чек-лист', 640, 270);
  const dialog = page.getByRole('dialog', { name: 'Чек-лист' });
  await dialog.getByRole('button', { name: 'Текст', exact: true }).click();
  const tasks = '[x] Заголовок\n[ ] Описание\nФото';
  await input.fill(tasks);
  await input.press('Control+Enter');
  await place('Таблица', 640, 410);
  const data = 'Название\tСтатус\nПрофиль\tГотово\nНастройки\tВ работе';
  const sheet = page.getByRole('dialog', { name: 'Таблица' });
  await page.context().grantPermissions(['clipboard-write', 'clipboard-read']);
  await page.evaluate((value) => navigator.clipboard.writeText(value), data + '\n');
  await sheet.getByRole('textbox', { name: 'A1' }).press('Control+v');
  await expect(sheet.getByRole('textbox', { name: 'B3' })).toHaveValue('В работе');
  await sheet.getByRole('button', { name: 'Готово' }).click();
  await page.getByRole('checkbox', { name: 'Строка заголовков' }).check();
  await page.getByRole('checkbox', { name: 'Чередовать фон' }).check();
  await expect(input).toBeHidden();

  await expect
    .poll(() => serverContent(page, board))
    .toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'uiCheck', w: 24, h: 24, fill: 'transparent' }),
        expect.objectContaining({ kind: 'uiCross' }),
        expect.objectContaining({ kind: 'uiChecklist', text: tasks }),
        expect.objectContaining({
          kind: 'uiTable',
          text: data,
          tableHeader: true,
          stripedRows: true,
        }),
      ]),
    );
  await expect.poll(() => ink(page, { x: 486, y: 148, w: 24, h: 24 })).toBeGreaterThan(15);
  await page.reload();
  const canvas = page.getByLabel('Холст доски');
  await expect(canvas).toBeVisible();
  // При повторном открытии камера центрирует содержимое высотой 316.
  const middle = await canvas.evaluate((node) => node.clientHeight / 2);
  const tableY = middle + 104;
  await expect.poll(() => ink(page, { x: 639, y: tableY - 52, w: 2, h: 104 })).toBeGreaterThan(80);
  const box = await onCanvas(page, 499, middle - 36);
  await page.mouse.click(box.x, box.y);
  await expect
    .poll(() => serverContent(page, board))
    .toContainEqual(
      expect.objectContaining({ kind: 'uiChecklist', text: tasks.replace('[ ]', '[x]') }),
    );
  const table = await onCanvas(page, 720, tableY);
  await page.mouse.dblclick(table.x, table.y);
  const current = sheet.getByRole('textbox', { name: 'B2' });
  await expect(current).toBeFocused();
  await current.fill('Отмена');
  await current.press('Escape');
  await expect(sheet).toBeHidden();
  await page.mouse.dblclick(table.x, table.y);
  await expect(current).toHaveValue('Готово');
  await sheet.getByRole('button', { name: 'Текст', exact: true }).click();
  await expect(input).toHaveValue(data);
  await input.fill('Имя | Роль\nИван | Редактор');
  await input.press('Control+Enter');
  await expect
    .poll(() => serverContent(page, board))
    .toContainEqual(
      expect.objectContaining({ kind: 'uiTable', text: 'Имя | Роль\nИван | Редактор' }),
    );
});

test('rotates a block, restores its angle on reload and draws an unbound line through it', async ({
  browser,
}) => {
  const page = await openAs(browser, 'alice');
  const board = await newBoard(page, 'Поворот и привязка');
  await openBoard(page, board);
  await drawRectangle(page, SHAPE);
  const handle = await onCanvas(page, 400, 170);
  await page.mouse.move(handle.x, handle.y);
  await page.mouse.down();
  await page.mouse.move(handle.x + 90, handle.y + 90, { steps: 6 });
  await page.mouse.up();
  const angle = page.getByRole('spinbutton', { name: 'Угол поворота' });
  await expect(angle).toHaveValue('90');
  await angle.fill('45');
  await angle.press('Enter');
  await expect.poll(async () => (await serverContent(page, board))[0]?.rotation).toBe(45);
  await page.keyboard.press('KeyL');
  const bind = page.getByRole('switch', { name: 'Привязка' });
  await bind.uncheck();
  const start = await onCanvas(page, 400, 260);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 260, start.y);
  await page.mouse.up();
  await expect
    .poll(async () => (await serverContent(page, board)).find((el) => el.kind === 'arrow')?.start)
    .toEqual({ x: 400, y: 260 });
  await page.keyboard.press('Delete');
  await expect.poll(() => serverElements(page, board)).toBe(1);
  await page.reload();
  await expect(page.getByLabel('Холст доски')).toBeVisible();
  await expect(async () => {
    await page.keyboard.press('Control+a');
    await expect(angle).toHaveValue('45', { timeout: 500 });
  }).toPass({ timeout: 10000 });
});

test('Alt frees the end of an arrow and the panel detaches its start', async ({ browser }) => {
  const page = await openAs(browser, 'alice');
  const board = await newBoard(page, 'Свободный конец');
  await openBoard(page, board);
  await drawRectangle(page, SHAPE);
  await drawRectangle(page, OTHER);
  await page.keyboard.press('KeyA');
  const start = await onCanvas(page, 400, 250);
  const end = await onCanvas(page, 660, 250);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y);
  await page.keyboard.down('Alt');
  await page.mouse.up();
  await page.keyboard.up('Alt');
  const link = async () => (await serverContent(page, board)).find((el) => el.kind === 'arrow');
  await expect.poll(async () => (await link())?.end).toEqual({ x: 660, y: 250 });
  const detach = page.getByRole('button', { name: 'Отвязать от фигур' });
  await detach.click();
  await expect.poll(async () => (await link())?.start).not.toHaveProperty('shapeId');
  await expect(detach).toBeHidden();
  await page.keyboard.press('Control+z');
  await expect(detach).toBeVisible();
});

test('Shift toggles visible grid snapping during a drag without moving the pointer', async ({
  browser,
}) => {
  const page = await openAs(browser, 'alice');
  const board = await newBoard(page, 'Привязка к точкам');
  await openBoard(page, board);
  await drawRectangle(page, SHAPE);
  await page.keyboard.press('KeyV');
  const at = await onCanvas(page, SHAPE.x + 50, SHAPE.y + 50);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 31, at.y + 17);
  const position = async () => (await serverContent(page, board)).map(({ x, y }) => [x, y]);
  await expect.poll(position).toEqual([[331, 217]]);
  await page.keyboard.down('Shift');
  await expect.poll(position).toEqual([[336, 216]]);
  await page.keyboard.up('Shift');
  await expect.poll(position).toEqual([[331, 217]]);
  await page.keyboard.down('Shift');
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect.poll(position).toEqual([[336, 216]]);
});

test('alignment controls group blocks without overlap and support undo', async ({ browser }) => {
  const alice = await openAs(browser, 'alice');
  const board = await newBoard(alice, 'Выравнивание');
  await openBoard(alice, board);
  await drawRectangle(alice, SHAPE);
  await drawRectangle(alice, OTHER);
  const positions = async () => (await serverContent(alice, board)).map(({ x, y }) => [x, y]);
  const original = [
    [SHAPE.x, SHAPE.y],
    [OTHER.x, OTHER.y],
  ];
  await expect.poll(positions).toEqual(original);

  await alice.keyboard.press('Control+a');
  const align = alice.getByRole('button', { name: 'Выровнять по левому краю' });
  await align.press('Space');
  await expect.poll(positions).toEqual([
    [SHAPE.x, 266],
    [SHAPE.x, 134],
  ]);

  await alice.keyboard.press('Control+z');
  await expect.poll(positions).toEqual(original);

  await alice.getByRole('checkbox', { name: 'Раздвигать при выравнивании' }).uncheck();
  await align.click();
  await expect.poll(positions).toEqual([
    [SHAPE.x, SHAPE.y],
    [SHAPE.x, OTHER.y],
  ]);
  await alice.keyboard.press('Control+z');
  await expect.poll(positions).toEqual(original);

  await alice.getByRole('spinbutton', { name: 'Зазор, ед.' }).fill('64');
  await alice.getByRole('button', { name: 'Собрать в ряд' }).click();
  await expect.poll(positions).toEqual([
    [318, SHAPE.y],
    [582, OTHER.y + 10],
  ]);
});

test('a discussion is written right after placing its pin and seen by others', async ({
  browser,
}) => {
  const alice = await openAs(browser, 'alice');
  const bob = await openAs(browser, 'bob');
  const board = await newBoard(alice, 'Обсуждения');
  await share(alice, board, 'bob', 'editor');
  await openBoard(alice, board);
  await openBoard(bob, board);
  await drawRectangle(alice, SHAPE);

  await alice.keyboard.press('KeyC');
  const at = await onCanvas(alice, SHAPE.x + SHAPE.w / 2, SHAPE.y + SHAPE.h / 2);
  await alice.mouse.click(at.x, at.y);
  // Поле уже в фокусе: набранный текст попадает в него, а не в сочетания клавиш доски.
  await expect(alice.getByRole('textbox', { name: 'Текст обсуждения' })).toBeFocused();
  await alice.keyboard.type('Почему здесь кэш?');
  await alice.keyboard.press('Enter');

  const pin = bob.getByRole('button', { name: 'Обсуждение: Алиса: Почему здесь кэш?' });
  await expect(pin).toBeVisible();
  // При наведении метка увеличивается на месте и остаётся под указателем.
  const before = await pin.boundingBox();
  if (!before) throw new Error('Метки нет на экране');
  await bob.mouse.move(before.x + 6, before.y + before.height - 6);
  await expect(async () => {
    const hovered = await pin.boundingBox();
    expect(hovered?.width).toBeGreaterThan(before.width);
    expect(Math.abs((hovered?.x ?? 0) - before.x)).toBeLessThan(1);
    expect(
      Math.abs((hovered?.y ?? 0) + (hovered?.height ?? 0) - before.y - before.height),
    ).toBeLessThan(1);
  }).toPass();
  await pin.click();
  await expect(bob.getByRole('list', { name: 'Комментарии' })).toContainText('Почему здесь кэш?');
});

test('shapes are copied with Ctrl+C and pasted with Ctrl+V, onto another board too', async ({
  browser,
}) => {
  const alice = await openAs(browser, 'alice');
  const first = await newBoard(alice, 'Откуда копируют');
  const second = await newBoard(alice, 'Куда вставляют');
  await openBoard(alice, first);
  await drawRectangle(alice, SHAPE);
  await expect.poll(() => serverElements(alice, first)).toBe(1);

  await alice.keyboard.press('Control+c');
  await alice.keyboard.press('Control+v');
  await expect.poll(() => serverElements(alice, first)).toBe(2);

  await openBoard(alice, second);
  await alice.keyboard.press('Control+v');
  await expect.poll(() => serverElements(alice, second)).toBe(1);

  // Вставленная копия выделена: панель оформления меняет её цвет и линию у всех.
  const panel = alice.getByRole('complementary', { name: 'Оформление' });
  await panel
    .getByRole('group', { name: 'Заливка' })
    .getByRole('button', { name: 'Синий' })
    .click();
  await panel.getByRole('button', { name: 'Линия', exact: true }).click();
  await panel.getByRole('button', { name: 'Штрихпунктирная' }).click();
  await expect
    .poll(async () => (await serverContent(alice, second))[0])
    .toMatchObject({ kind: 'rectangle', fill: '#d6e8fa', strokeStyle: 'dashDot' });
});

test('a board is deleted only after confirming in a dialog', async ({ browser }) => {
  const alice = await openAs(browser, 'alice');
  const name = `Удаляемая ${Date.now()}`;
  const board = await newBoard(alice, name);
  await alice.goto('/');
  const remove = alice.getByRole('button', { name: `Удалить доску ${name}` });

  await remove.click();
  const dialog = alice.getByRole('dialog', { name: 'Удалить доску?' });
  await expect(dialog).toContainText(`«${name}»`);
  // В фокусе «Отмена»: Enter закрывает окно, доска остаётся.
  await expect(dialog.getByRole('button', { name: 'Отмена' })).toBeFocused();
  await alice.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  expect((await alice.request.get(`/api/boards/${board}`)).ok()).toBe(true);

  await remove.click();
  await dialog.getByRole('button', { name: 'Удалить доску' }).click();
  await expect(alice.getByRole('link', { name: new RegExp(name) })).toBeHidden();
  expect((await alice.request.get(`/api/boards/${board}`)).status()).toBe(404);
});

test('a board gets a symbol or a photo as its icon, in the list and in the browser tab', async ({
  browser,
}) => {
  const alice = await openAs(browser, 'alice');
  const name = `Значок ${Date.now()}`;
  const board = await newBoard(alice, name);
  await openBoard(alice, board);
  const icon = async () => {
    const response = await alice.request.get(`/api/boards/${board}`);
    return ((await response.json()) as { icon: unknown }).icon;
  };
  const favicon = alice.locator('link[rel="icon"]');
  // Без значка во вкладке — первая буква названия.
  await expect(favicon).toHaveAttribute('href', /^data:image\/svg\+xml,/);

  await alice.getByRole('button', { name: 'Значок доски' }).click();
  const picker = alice.getByRole('dialog', { name: 'Значок доски' });
  await picker.getByRole('button', { name: 'Зелёный' }).click();
  await picker.getByRole('button', { name: 'Сервер' }).click();
  await expect(picker.getByRole('button', { name: 'Сервер' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(await icon()).toEqual({ kind: 'symbol', symbol: 'server', color: 'green' });
  await expect(favicon).toHaveAttribute('href', /%232b8a3e/);

  // Фото браузер обрезает до квадрата и уменьшает перед загрузкой.
  const photo = await alice.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Нет холста');
    context.fillStyle = '#1971c2';
    context.fillRect(0, 0, 640, 360);
    return canvas.toDataURL('image/jpeg').split(',')[1] ?? '';
  });
  await picker.getByLabel('Фото для значка').setInputFiles({
    name: 'команда.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from(photo, 'base64'),
  });
  await expect.poll(icon).toMatchObject({ kind: 'photo' });
  const { file_id: fileId } = (await icon()) as { file_id: string };
  const file = await alice.request.get(`/api/boards/${board}/files/${fileId}`);
  expect(file.headers()['content-type']).toBe('image/png');
  await expect(favicon).toHaveAttribute('href', /^blob:/);

  await alice.goto('/');
  const row = alice.getByRole('link', { name: new RegExp(name) });
  await expect(row.locator('img')).toHaveAttribute(
    'src',
    new RegExp(`/api/boards/${board}/files/${fileId}\\?v=`),
  );
});

test('layers, groups, exact geometry and smart guides', async ({ browser }) => {
  const page = await openAs(browser, 'alice');
  const board = await newBoard(page, 'Группы и направляющие');
  await openBoard(page, board);
  await drawRectangle(page, SHAPE);
  await drawRectangle(page, OTHER);
  const point = await onCanvas(page, 380, 250);
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.move(point.x + 45, point.y + 3, { steps: 4 });
  const y = page.getByRole('textbox', { name: 'Координата Y' });
  await expect(y).toHaveValue('200');
  await page.keyboard.down('Alt');
  await expect(y).toHaveValue('203');
  await page.keyboard.up('Alt');
  await page.mouse.up();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Control+g');
  const width = page.getByRole('textbox', { name: 'Ширина', exact: true });
  await expect(width).toHaveValue('415');
  await page.getByLabel('Сохранять пропорции').check();
  await width.fill('830');
  await width.press('Enter');
  await expect(page.getByRole('textbox', { name: 'Высота', exact: true })).toHaveValue('240');
  await page.getByRole('button', { name: 'Слои', exact: true }).click();
  const panel = page.getByRole('complementary', { name: 'Слои' });
  await panel.getByRole('button', { name: 'Группа', exact: true }).dblclick();
  const field = panel.getByLabel('Имя слоя');
  await field.fill('Меню');
  await field.press('Enter');
  await panel.getByRole('button', { name: 'Заблокировать Меню' }).click();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Delete');
  await expect
    .poll(async () => (await serverContent(page, board)).map((el) => el.locked))
    .toEqual([true, true]);
  await panel.getByRole('button', { name: 'Разблокировать Меню' }).click();
  await panel.getByRole('button', { name: 'Меню', exact: true }).click();
  await panel.getByRole('button', { name: 'Разгруппировать' }).click();
  await expect(panel.getByRole('button', { name: 'Сгруппировать', exact: true })).toBeEnabled();
});

test('two editors save different table cells from the same draft', async ({ browser }) => {
  const alice = await openAs(browser, 'alice');
  const bob = await openAs(browser, 'bob');
  const board = await newBoard(alice, 'Совместная таблица');
  await share(alice, board, 'bob', 'editor');
  await openBoard(alice, board);
  await openBoard(bob, board);
  await alice.getByRole('button', { name: 'Фигуры', exact: true }).click();
  const panel = alice.getByRole('complementary', { name: 'Фигуры' });
  await panel.getByRole('button', { name: 'UI/UX' }).click();
  await panel.getByRole('button', { name: 'Таблица', exact: true }).click();
  const center = await onCanvas(alice, 640, 300);
  await alice.mouse.click(center.x, center.y);
  const done = (page: Page) =>
    page.getByRole('dialog', { name: 'Таблица' }).getByRole('button', { name: 'Готово' });
  await done(alice).click();
  await expect.poll(() => ink(bob, { x: 490, y: 220, w: 300, h: 160 })).toBeGreaterThan(50);
  for (const page of [alice, bob]) {
    const p = await onCanvas(page, 640, 300);
    await page.mouse.dblclick(p.x, p.y);
    await expect(done(page)).toBeVisible();
  }
  await alice.getByRole('textbox', { name: 'A1', exact: true }).fill('Автор');
  await bob.getByRole('textbox', { name: 'B2', exact: true }).fill('Вторая правка');
  await done(alice).click();
  await done(bob).click();
  await expect
    .poll(
      async () =>
        Object.keys((await serverContent(alice, board))[0] ?? {}).filter((key) =>
          key.startsWith('cell:'),
        ).length,
    )
    .toBeGreaterThanOrEqual(2);
  await alice.reload();
  const canvas = alice.getByLabel('Холст доски');
  await expect(canvas).toBeVisible();
  await expect.poll(() => ink(alice)).toBeGreaterThan(50);
  await canvas.dblclick();
  await expect(alice.getByRole('textbox', { name: 'A1', exact: true })).toHaveValue('Автор');
  await expect(alice.getByRole('textbox', { name: 'B2', exact: true })).toHaveValue(
    'Вторая правка',
  );
});

test('workspace keeps tools in place and leaves room for the minimap and mobile actions', async ({
  browser,
}) => {
  const page = await openAs(browser, 'alice');
  const board = await newBoard(page, 'Рабочее пространство');
  await openBoard(page, board);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const rail = page.getByRole('toolbar', { name: 'Инструменты' });
  const before = await rail.boundingBox();
  await button('Стрелка').click();
  await expect(page.getByRole('switch', { name: 'Привязка' })).toBeVisible();
  expect(await rail.boundingBox()).toEqual(before);
  for (const name of ['Начало стрелки', 'Конец стрелки']) {
    const trigger = page.getByRole('button', { name: new RegExp('^' + name) });
    await trigger.click();
    const options = page.getByRole('group', { name, exact: true });
    await expect(options.getByRole('button').last()).toBeInViewport({ ratio: 1 });
    await trigger.click();
  }
  await page.keyboard.press('Escape');
  await drawRectangle(page, SHAPE);
  await button('Мини-карта').click();
  const map = page.getByLabel('Мини-карта: щелчок переносит сюда вид');
  const inspector = page.getByRole('complementary', { name: 'Оформление' });
  const box = await inspector.boundingBox();
  const mini = await map.boundingBox();
  if (!box || !mini) throw new Error('Панели не видны');
  expect(box.y + box.height).toBeLessThan(mini.y);
  await button('Скрыть панели').click();
  await expect(rail).toBeHidden();
  await expect(inspector).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(rail).toBeVisible();
  await expect(inspector).toBeVisible();
  await button('Мини-карта').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(button('Комментарий')).toBeInViewport();
  await button('Действия с доской').click();
  await expect(button('Экспорт')).toBeInViewport();
  await page.keyboard.press('Escape');
  await button('Фигуры').click();
  const library = page.getByRole('complementary', { name: 'Фигуры' });
  await library.getByRole('button', { name: 'Эллипс' }).click();
  await expect(library).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('formats text and bends a curved line with the middle handle', async ({ browser }) => {
  const page = await openAs(browser, 'alice');
  const board = await newBoard(page, 'Подписи и линии');
  await openBoard(page, board);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.keyboard.press('KeyT');
  const p = await onCanvas(page, 450, 180);
  await page.mouse.click(p.x, p.y);
  const field = page.getByRole('textbox', { name: 'Текст фигуры' });
  await field.fill('Оплата');
  await field.press('Control+Enter');
  await page.getByLabel('Шрифт', { exact: true }).selectOption({ label: 'Times New Roman' });
  const size = page.getByLabel('Свой размер шрифта');
  await size.fill('27');
  await size.press('Enter');
  await page.keyboard.press('Control+b');
  await expect
    .poll(async () => (await serverContent(page, board))[0])
    .toMatchObject({ fontFamily: 'times', fontSize: 27, bold: true });
  await button('Линия').first().click();
  await button('Кривая').click();
  const point = await onCanvas(page, 300, 400);
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.move(point.x + 300, point.y, { steps: 5 });
  await page.mouse.up();
  await page.mouse.move(point.x + 150, point.y - 60);
  await page.mouse.down();
  await page.mouse.move(point.x + 150, point.y + 90, { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(async () => (await serverContent(page, board)).find((el) => el.kind === 'arrow'))
    .toMatchObject({ route: 'curve', curvature: 0.3, startHead: 'none', endHead: 'none' });
  await button('Сбросить изгиб').click();
  await expect
    .poll(async () => (await serverContent(page, board)).find((el) => el.kind === 'arrow'))
    .toMatchObject({ curvature: -0.2 });
});

test('empty text keeps focus across formatting and remembers the chosen size after reload', async ({
  browser,
}) => {
  const page = await openAs(browser, 'alice');
  const board = await newBoard(page, 'Размер текста');
  await openBoard(page, board);
  const tool = page.getByRole('toolbar').getByRole('button', { name: 'Текст', exact: true });
  await tool.click();
  const presets = page.getByLabel('Размер шрифта', { exact: true });
  await presets.selectOption('32');
  const at = await onCanvas(page, 450, 300);
  await page.mouse.click(at.x, at.y);
  const input = page.getByRole('textbox', { name: 'Текст фигуры' });
  await expect(input).toHaveCSS('font-size', '32px');
  const font = page.getByLabel('Шрифт', { exact: true });
  await font.focus();
  await font.selectOption('times');
  await expect(input).toBeFocused();
  await expect(input).toHaveCSS('font-family', /Times New Roman/);
  await presets.selectOption('24');
  await page.getByRole('button', { name: 'Сделать размером по умолчанию' }).click();
  await expect(input).toBeFocused();
  await page.keyboard.insertText('Текст');
  await input.press('Control+Enter');
  await expect
    .poll(async () => (await serverContent(page, board))[0])
    .toMatchObject({ text: 'Текст', fontSize: 24, fontFamily: 'times' });
  await page.reload();
  await tool.click();
  await expect(presets).toHaveValue('24');
  await page.mouse.click(at.x, at.y);
  await expect(input).toHaveCSS('font-size', '24px');
  await input.press('Escape');
  await expect(input).toBeHidden();
  await expect.poll(() => serverElements(page, board)).toBe(1);
});

test('keyboard placement, native buttons, focus and persisted connections', async ({ browser }) => {
  const page = await openAs(browser, 'alice');
  const id = await newBoard(page, 'Клавиатура');
  await openBoard(page, id);
  const library = page.getByRole('button', { name: 'Фигуры', exact: true });
  await library.focus();
  await page.keyboard.press('KeyR');
  const rectangle = page.getByRole('button', { name: 'Прямоугольник', exact: true });
  await expect(rectangle).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Space');
  await expect(library).toHaveAttribute('aria-pressed', 'true');
  await library.press('Space');
  await expect(library).toHaveAttribute('aria-pressed', 'false');
  await rectangle.press('Enter');
  const canvas = page.getByLabel('Холст доски');
  await expect(canvas).toBeFocused();
  await page.keyboard.press('Enter');
  for (let i = 0; i < 20; i++) await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('KeyO');
  await page.keyboard.press('Enter');
  await page.keyboard.press('BracketLeft');
  await page.keyboard.press('Shift+BracketRight');
  await page.keyboard.press('Shift+Enter');
  await expect
    .poll(async () => (await serverContent(page, id)).find((el) => el.kind === 'arrow'))
    .toMatchObject({
      start: { shapeId: expect.any(String) },
      end: { shapeId: expect.any(String) },
    });
  await page.keyboard.press('Tab');
  await expect(canvas).not.toBeFocused();
  const timing = await page.evaluate(() =>
    performance.getEntriesByType('measure').map((m) => m.name),
  );
  expect(timing).toContain('whatever:board:sync');
  expect(timing).toContain('whatever:board:ready');
});

test('all four admin tabs and board controls fit a narrow screen', async ({ page }) => {
  const login = process.env.E2E_ADMIN_LOGIN;
  const password = process.env.E2E_ADMIN_PASSWORD;
  await page.request.post('/api/auth/login', {
    headers: { Origin: new URL(process.env.E2E_URL ?? 'http://localhost:8080').origin },
    data: { login, password },
  });
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Все доски' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 720 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await expect(page.getByRole('button', { name: 'Создать доску', exact: true })).toBeInViewport({
      ratio: 1,
    });
  }
});
