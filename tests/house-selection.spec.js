import { expect, test } from '@playwright/test';

test('distingue endereços e só abre os detalhes autorizados da casa escolhida', async ({ page }) => {
  const first = { id: '11111111-1111-1111-1111-111111111111', name: 'Casa de família', street: 'Rua A', version: 1 };
  const second = { id: '22222222-2222-2222-2222-222222222222', name: 'Casa de família', street: 'Rua B', version: 1 };
  let allowSecond = false;
  await page.routeWebSocket('**/ws', () => {});
  await page.route('**/api/v1/session', route => route.fulfill({
    json: { userId: '123', displayName: 'Moradora de teste', csrfToken: 'csrf-teste' },
  }));
  await page.route('**/api/v1/houses', route => route.fulfill({ json: [first, second] }));
  await page.route('**/api/v1/houses/' + first.id, route => route.fulfill({
    json: first, headers: { 'X-House-Can-Edit': 'true', 'X-House-Can-Delete': 'true' },
  }));
  await page.route('**/api/v1/houses/' + second.id, route => route.fulfill(allowSecond
    ? { json: second }
    : { status: 404 },
  ));

  await page.goto('/');
  const firstCard = page.getByRole('button', { name: 'Casa de família Rua A' });
  await expect(firstCard).toBeVisible();
  if (process.env.HOUSE_VISUAL_DIR) await page.screenshot({ path: process.env.HOUSE_VISUAL_DIR + '/houses-list.png' });
  await firstCard.click();
  await expect(page.getByText('Rua A', { exact: true })).toBeVisible();
  if (process.env.HOUSE_VISUAL_DIR) await page.screenshot({ path: process.env.HOUSE_VISUAL_DIR + '/house-overview.png' });
  await expect(page.getByText('Rua B', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Suas casas' }).click();

  await page.getByRole('button', { name: 'Casa de família Rua B' }).click();
  await expect(page.getByRole('alert')).toContainText('Esta casa está indisponível');
  await expect(page.getByText('Rua A', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Rua B', { exact: true })).toHaveCount(0);
  allowSecond = true;
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(page.getByText('Rua B', { exact: true })).toBeVisible();
  await expect(page.getByText('Rua A', { exact: true })).toHaveCount(0);
});
