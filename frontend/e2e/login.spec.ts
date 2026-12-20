import { expect, test } from '@playwright/test';
import { users } from './users';

test('wrong password is refused, the right one opens the board list', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Логин').fill(users.alice.login);
  await page.getByLabel('Пароль').fill('не тот пароль');
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.getByRole('alert')).toContainText('Неверный логин или пароль');

  await page.getByLabel('Пароль').fill(users.alice.password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.getByRole('button', { name: users.alice.name })).toBeVisible();
});

test('the private app has a usable login and static metadata', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('main').getByLabel('Логин')).toBeVisible();
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex');
  await expect(page.locator('meta[name=description]')).toHaveAttribute('content', /Whatever/);
  const scripts = await page.evaluate(() =>
    performance.getEntriesByType('resource').map((e) => e.name),
  );
  expect(scripts.some((name) => /\/(BoardPage|yjs)-/.test(name))).toBe(false);
  for (const [path, type] of [
    ['/robots.txt', 'text/plain'],
    ['/favicon.ico', 'image/svg+xml'],
  ] as const) {
    const response = await page.request.get(path);
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain(type);
  }
});
