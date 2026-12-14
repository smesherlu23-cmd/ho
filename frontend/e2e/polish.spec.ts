import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import {
  drawRectangle,
  ink,
  newBoard,
  openAs,
  openBoard,
  serverContent,
  serverElements,
  share,
} from './helpers';

const rect = { x: 300, y: 200, w: 200, h: 120 };

test('a draft survives reload once and an abandoned new block leaves undo alone', async ({
  browser,
}) => {
  const page = await openAs(browser, 'alice');
  const id = await newBoard(page, 'Черновики');
  await openBoard(page, id);
  const canvas = page.getByLabel('Холст доски');
  const input = page.locator('[data-board-text]');
  await drawRectangle(page, rect);
  await page.keyboard.press('KeyT');
  await canvas.click({ position: { x: 650, y: 250 } });
  await input.press('Escape');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('KeyT');
  await canvas.click({ position: { x: 450, y: 200 } });
  await input.fill('Согласовано');
  await page.reload();
  await expect(page.getByRole('button', { name: /^Прямоугольник/ })).toBeVisible();
  await expect
    .poll(() => serverContent(page, id))
    .toMatchObject([{ kind: 'text', text: 'Согласовано' }]);
});

test('menu copy and cut work across tabs and the last menu item fits after scrolling', async ({
  browser,
}) => {
  const source = await openAs(browser, 'alice');
  const id = await newBoard(source, 'Оригинал');
  await openBoard(source, id);
  await drawRectangle(source, rect);
  const target = await source.context().newPage();
  const copy = await newBoard(target, 'Копия');
  await openBoard(target, copy);
  const canvas = source.getByLabel('Холст доски');
  for (const [command, count] of [
    [/Копировать/, 1],
    [/Вырезать/, 2],
  ] as const) {
    await source.bringToFront();
    await canvas.click({ button: 'right', position: { x: 400, y: 260 } });
    await source.getByRole('menuitem', { name: command }).click();
    await target.bringToFront();
    await target.keyboard.press('Control+v');
    await expect.poll(() => serverElements(target, copy)).toBe(count);
  }
  await expect.poll(() => serverElements(source, id)).toBe(0);
  await target.setViewportSize({ width: 740, height: 320 });
  await target.keyboard.press('Shift+Digit1');
  await target.getByLabel('Холст доски').click({ button: 'right' });
  const menu = target.getByRole('menu', { name: 'Действия с выделенным' });
  await expect(menu).toBeInViewport({ ratio: 1 });
  await menu.getByRole('menuitem').last().click();
  await expect(menu).toBeHidden();
});

test('PNG export stops on a broken image and retries after reconnecting', async ({ browser }) => {
  const page = await openAs(browser, 'alice');
  const id = await newBoard(page, 'Изображения');
  await openBoard(page, id);
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 100;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(0, 0, 200, 100);
    return canvas.toDataURL().slice('data:image/png;base64,'.length);
  });
  await page.getByLabel('Картинки и файлы для вставки').setInputFiles({
    name: 'red.png',
    mimeType: 'image/png',
    buffer: Buffer.from(base64, 'base64'),
  });
  await expect.poll(() => serverElements(page, id)).toBe(1);
  const openExport = async () => {
    await page.getByRole('button', { name: 'Экспорт', exact: true }).click();
    await page.getByLabel('Всю страницу').check();
  };
  const save = page.getByRole('button', { name: 'Сохранить PNG' });
  const exportImage = async () => {
    const download = page.waitForEvent('download');
    await save.click();
    return readFile(await (await download).path());
  };
  await openExport();
  const original = await exportImage();
  const route = '**/files/**';
  await page.route(route, (r) => r.abort('failed'));
  const failure = page.waitForEvent('requestfailed', {
    predicate: (r) => r.url().includes('/files/'),
  });
  await page.reload();
  await failure;
  await openExport();
  await save.click();
  await expect(page.getByRole('alert')).toContainText('повторите экспорт');
  await page.unroute(route);
  expect(await exportImage()).toEqual(original);
});

test('a borderless table keeps its text and exports without outer or inner lines', async ({
  browser,
}) => {
  const page = await openAs(browser, 'alice');
  const id = await newBoard(page, 'Таблица без границ');
  await openBoard(page, id);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Фигуры').click();
  const panel = page.getByRole('complementary', { name: 'Фигуры' });
  await panel.getByRole('button', { name: 'UI/UX' }).click();
  await panel.getByRole('button', { name: 'Таблица', exact: true }).click();
  const canvas = page.getByLabel('Холст доски');
  await canvas.click({ position: { x: 640, y: 300 } });
  const sheet = page.getByRole('dialog', { name: 'Таблица' });
  const borders = sheet.getByRole('checkbox', { name: 'Границы ячеек' });
  await expect(borders).toBeChecked();
  await borders.uncheck();
  await sheet.getByRole('textbox', { name: 'A1', exact: true }).fill('План');
  await expect.poll(() => serverElements(page, id)).toBe(0);
  await sheet.getByRole('button', { name: 'Готово' }).click();
  await expect
    .poll(() => serverContent(page, id))
    .toMatchObject([{ kind: 'uiTable', tableBorders: false, text: 'План\t1\nБ\t2\nВ\t3' }]);
  await page.reload();
  await expect(button('Прямоугольник')).toBeVisible();
  await expect(page.getByText('В сети', { exact: true })).toBeVisible();
  await page.keyboard.press('Control+a');
  const toggle = page.getByRole('checkbox', { name: 'Границы ячеек' });
  await expect(toggle).not.toBeChecked();
  const readImage = async () => {
    await button('Экспорт').click();
    await page.getByLabel('Прозрачный').check();
    const download = page.waitForEvent('download');
    await button('Сохранить PNG').click();
    const bytes = await readFile(await (await download).path());
    return page.evaluate(async (data) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + data;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(img, 0, 0);
      // Таблица 312 × 108, поля 32, масштаб экспорта 2×.
      const alpha = (x: number, y: number, w = 1, h = 1) =>
        ctx
          .getImageData(2 * (32 + x), 2 * (32 + y), 2 * w, 2 * h)
          .data.some((n, i) => i % 4 === 3 && n > 0);
      return {
        text: alpha(6, 5, 85, 26),
        outer: alpha(0, 20),
        vertical: alpha(156, 15),
        horizontal: alpha(80, 36),
      };
    }, bytes.toString('base64'));
  };
  expect(await readImage()).toEqual({
    text: true,
    outer: false,
    vertical: false,
    horizontal: false,
  });
  await toggle.check();
  await expect.poll(() => serverContent(page, id)).toMatchObject([{ tableBorders: true }]);
  expect(await readImage()).toEqual({ text: true, outer: true, vertical: true, horizontal: true });
});

test('two editors can check different items in the same list before either saves', async ({
  browser,
}) => {
  const alice = await openAs(browser, 'alice');
  const bob = await openAs(browser, 'bob');
  const id = await newBoard(alice, 'Совместный чек-лист');
  await share(alice, id, 'bob', 'editor');
  await openBoard(alice, id);
  await alice.getByRole('button', { name: 'Фигуры', exact: true }).click();
  const panel = alice.getByRole('complementary', { name: 'Фигуры' });
  await panel.getByRole('button', { name: 'UI/UX' }).click();
  await panel.getByRole('button', { name: 'Чек-лист', exact: true }).click();
  await alice.getByLabel('Холст доски').click();
  const done = { name: 'Готово', exact: true };
  await alice.getByRole('button', done).click();
  await expect.poll(() => serverElements(alice, id)).toBe(1);

  const second = { name: 'Отметить пункт 2' };
  const third = { name: 'Отметить пункт 3' };
  const editors = [alice, bob];
  for (const page of editors) {
    await openBoard(page, id);
    await expect.poll(() => ink(page)).toBeGreaterThan(50);
    await page.getByLabel('Холст доски').dblclick();
    await expect(page.getByRole('checkbox', second)).not.toBeChecked();
    await expect(page.getByRole('checkbox', third)).not.toBeChecked();
  }
  await alice.getByRole('checkbox', second).check();
  await bob.getByRole('checkbox', third).check();
  await alice.getByRole('button', done).click();
  await bob.getByRole('button', done).click();
  await expect
    .poll(
      async () =>
        Object.keys((await serverContent(alice, id))[0] ?? {}).filter((key) =>
          key.startsWith('cell:'),
        ).length,
    )
    .toBe(2);

  for (const page of editors) {
    await page.reload();
    await expect(page.getByText('В сети', { exact: true })).toBeVisible();
    await expect.poll(() => ink(page)).toBeGreaterThan(50);
    await page.getByLabel('Холст доски').dblclick();
    await expect(page.getByRole('checkbox', second)).toBeChecked();
    await expect(page.getByRole('checkbox', third)).toBeChecked();
  }
});
