import { expect, test } from '@playwright/test';

const house = { id: '11111111-1111-1111-1111-111111111111', name: 'Casa do Ipê', version: 1 };
const shoppingPath = '**/api/v1/houses/' + house.id + '/shopping-items';

for (const scenario of [
  { width: 390, recurring: false, name: 'Arroz' },
  { width: 1440, recurring: true, name: 'Tomate' },
]) {
  test('adiciona compra ' + (scenario.recurring ? 'recorrente' : 'esporádica'), async ({ page, context }) => {
    const observer = await context.newPage();
    const sockets = new Set();
    const records = [];
    for (const client of [page, observer]) {
      await client.setViewportSize({ width: scenario.width, height: scenario.width === 390 ? 844 : 960 });
      await client.routeWebSocket('**/ws', socket => {
        socket.onMessage(data => {
          if (data === 'ping') return;
          if (JSON.parse(data).type === 'subscribe') {
            sockets.add(socket);
            socket.send(JSON.stringify({ type: 'subscribed', houseId: house.id }));
          }
        });
      });
      await client.route('**/api/v1/session', route => route.fulfill({
        json: { userId: 'user', displayName: 'André Melo', csrfToken: 'teste' },
      }));
      await client.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
      await client.route('**/api/v1/houses/' + house.id, route => route.fulfill({
        json: house, headers: { 'X-House-Can-Edit': String(client === page) },
      }));
      await client.route(shoppingPath + '?status=*', route => route.fulfill({
        json: new URL(route.request().url()).searchParams.get('status') === 'TO_BUY' ? records : [],
      }));
      await client.goto('/');
      await client.getByRole('button', { name: 'Compras', exact: true }).click();
      await expect(client.getByText('Nenhum item a comprar.')).toBeVisible();
    }
    await expect(observer.getByRole('button', { name: 'Adicionar item' })).toHaveCount(0);
    await expect.poll(() => sockets.size).toBe(2);

    const expected = { name: scenario.name, recurring: scenario.recurring };
    if (scenario.recurring) expected.replenishmentDays = 7;
    await page.route(shoppingPath, async route => {
      expect(route.request().method()).toBe('POST');
      expect(route.request().headers()['x-csrf-token']).toBe('teste');
      expect(route.request().postDataJSON()).toEqual(expected);
      const item = { ...expected, id: 'item-1', version: 1, status: 'TO_BUY' };
      records.push(item);
      for (const socket of sockets) socket.send(JSON.stringify({
        type: 'invalidate', houseId: house.id, eventType: 'shopping.item.created', eventId: 'event-1',
      }));
      await route.fulfill({ status: 201, json: item });
    });

    await page.getByRole('button', { name: 'Adicionar item' }).click();
    await page.getByLabel('Nome do item').fill(scenario.name);
    if (scenario.recurring) {
      await page.getByText('Recorrente', { exact: true }).click();
      await page.getByRole('button', { name: 'Adicionar à lista' }).click();
      expect(records).toHaveLength(0);
      await page.getByRole('spinbutton', { name: /Prazo de reposição/ }).fill('7');
    }
    if (process.env.SHOPPING_VISUAL_DIR) {
      await page.screenshot({ path: process.env.SHOPPING_VISUAL_DIR + '/compras-' + scenario.width + '.png' });
    }
    await page.getByRole('button', { name: 'Adicionar à lista' }).click();
    await expect(page.getByRole('status')).toHaveText('Item adicionado à lista.');
    await expect(observer.getByText(scenario.name, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Comprados' }).click();
    await expect(page.getByText('Nenhum item comprado.')).toBeVisible();
    await page.getByRole('button', { name: 'A comprar' }).click();
    await expect(page.getByText(scenario.name, { exact: true })).toBeVisible();
  });
}
