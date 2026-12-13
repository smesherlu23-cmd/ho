import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import {
  drawRectangle,
  newBoard,
  openAs,
  openBoard,
  serverContent,
  serverElements,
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
