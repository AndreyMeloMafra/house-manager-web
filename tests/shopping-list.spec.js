import { test, expect } from '@playwright/test';

test('consulta os dois status no fuso da casa e atualiza uma reposição recebida', async ({ page }) => {
  const house = { id: '11111111-1111-1111-1111-111111111111', name: 'Casa do Ipê', version: 1 };
  const other = { id: '22222222-2222-2222-2222-222222222222', name: 'Outra casa', version: 1 };
  const recurring = { id: 'tomate', name: 'Tomate', recurring: true, replenishmentDays: 7,
    status: 'PURCHASED', replenishesAt: '2099-01-02T02:00:00Z' };
  let items = [
    recurring,
    { id: 'arroz', name: 'Arroz', recurring: false, status: 'PURCHASED' },
    { id: 'cafe', name: 'Café', recurring: false, status: 'TO_BUY' },
  ];
  let socket;
  await page.routeWebSocket('**/ws', connection => {
    connection.onMessage(message => {
      if (message !== 'ping' && JSON.parse(message).houseId === house.id) {
        socket = connection;
        connection.send(JSON.stringify({ type: 'subscribed', houseId: house.id }));
      }
    });
  });
  await page.route('**/api/v1/session', route => route.fulfill({
    json: { userId: 'user', displayName: 'André Melo', csrfToken: 'teste' },
  }));
  await page.route('**/api/v1/houses', route => route.fulfill({ json: [house, other] }));
  await page.route('**/api/v1/houses/' + house.id, route => route.fulfill({ json: house }));
  await page.route('**/api/v1/houses/' + house.id + '/shopping-items', route =>
    route.fulfill({ json: items, headers: { 'X-House-Time-Zone': 'America/Manaus' } }));

  await page.goto('/');
  await page.getByRole('button', { name: house.name }).click();
  await page.getByRole('button', { name: 'Compras', exact: true }).click();
  await expect(page.getByText('Café', { exact: true })).toBeVisible();
  await expect(page.getByText('Tomate', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Comprados · 2' }).click();
  await expect(page.getByRole('heading', { name: 'Recorrentes' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Esporádicas' })).toBeVisible();
  await expect(page.locator('time')).toContainText(/01\/01\/2099.*22:00/);
  await expect(page.getByText('Café', { exact: true })).toHaveCount(0);
  if (process.env.SHOPPING_VISUAL_DIR) {
    await page.screenshot({ path: process.env.SHOPPING_VISUAL_DIR + '/compras-consulta.png' });
  }

  await expect.poll(() => Boolean(socket)).toBe(true);
  items = items.map(item => item === recurring
    ? { ...item, status: 'TO_BUY', replenishesAt: undefined } : item);
  socket.send(JSON.stringify({ type: 'invalidate', eventId: 'replenishment-1',
    houseId: house.id, eventType: 'shopping.item.replenished' }));
  await expect(page.getByRole('button', { name: 'Comprados · 1' })).toBeVisible();
  await expect(page.getByText('Tomate', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'A comprar · 2' }).click();
  await expect(page.getByText('Tomate', { exact: true })).toBeVisible();
});
