import { expect, test } from '@playwright/test';

const house = { id: '11111111-1111-1111-1111-111111111111', name: 'Casa do Ipê', version: 1 };

for (const width of [390, 1440]) {
  test('cancela, trata conflito e sincroniza a remoção em ' + width + 'px', async ({ page, context }) => {
    const observer = await context.newPage();
    const purchased = width === 390;
    let item = { id: 'tomate', name: 'Tomate', recurring: true, replenishmentDays: 7,
      status: purchased ? 'PURCHASED' : 'TO_BUY', version: 2,
      replenishesAt: purchased ? '2099-01-02T12:00:00Z' : undefined };
    const other = { id: 'cafe', name: 'Café', recurring: false, status: item.status, version: 1 };
    const endpoint = '**/api/v1/houses/' + house.id + '/shopping-items';
    let attempts = 0;
    const sockets = new Set();
    for (const [client, canEdit] of [[page, true], [observer, false]]) {
      await client.setViewportSize({ width, height: purchased ? 844 : 1000 });
      await client.routeWebSocket('**/ws', socket => {
        socket.onMessage(message => {
          if (message !== 'ping' && JSON.parse(message).type === 'subscribe') {
            sockets.add(socket);
            socket.send(JSON.stringify({ type: 'subscribed', houseId: house.id }));
          }
        });
      });
      await client.route('**/api/v1/session', route => route.fulfill({
        json: { userId: canEdit ? 'owner' : 'visitor', displayName: 'André Melo', csrfToken: 'teste' },
      }));
      await client.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
      await client.route('**/api/v1/houses/' + house.id, route => route.fulfill({
        json: house, headers: { 'X-House-Can-Edit': String(canEdit) },
      }));
      await client.route(endpoint, route => route.fulfill({ json: [item, other].filter(Boolean) }));
      await client.goto('/');
      await client.getByRole('button', { name: 'Compras', exact: true }).click();
      if (purchased) await client.getByRole('button', { name: 'Comprados · 2' }).click();
      await expect(client.getByText('Tomate', { exact: true })).toBeVisible();
    }
    await expect(observer.getByRole('button', { name: 'Remover item' })).toHaveCount(0);
    await expect.poll(() => sockets.size).toBe(2);

    await page.route(endpoint + '/tomate', route => {
      expect(route.request().method()).toBe('DELETE');
      expect(route.request().headers()['if-match']).toBe(attempts === 0 ? '"2"' : '"3"');
      expect(route.request().headers()['x-csrf-token']).toBe('teste');
      attempts++;
      if (attempts === 1) {
        item = { ...item, name: 'Tomate maduro', version: 3 };
        return route.fulfill({ status: 412 });
      }
      if (attempts === 2) return route.fulfill({ status: 500, json: { detail: 'Falha ao remover.' } });
      item = null;
      for (const socket of sockets) socket.send(JSON.stringify({
        type: 'invalidate', eventId: 'remocao', eventType: 'shopping.item.deleted', houseId: house.id,
      }));
      return route.fulfill({ status: 204 });
    });

    async function openRemoval(name) {
      await page.getByRole('button', { name: 'Remover item', exact: true }).click();
      await page.getByRole('button', { name: 'Remover ' + name, exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Remover ' + name + '?' })).toBeFocused();
    }

    await openRemoval('Tomate');
    if (purchased) await expect(page.getByText('A reposição também será cancelada')).toBeVisible();
    if (process.env.SHOPPING_VISUAL_DIR) {
      await page.screenshot({ path: process.env.SHOPPING_VISUAL_DIR + '/compras-remover-' + width + '.png' });
    }
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    expect(attempts).toBe(0);
    await expect(page.getByText('Tomate', { exact: true })).toBeVisible();
    await openRemoval('Tomate');
    await page.getByRole('button', { name: 'Remover item', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('O item mudou em outra sessão');
    await expect(page.getByText('Tomate maduro', { exact: true })).toBeVisible();
    await openRemoval('Tomate maduro');
    await page.getByRole('button', { name: 'Remover item', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText('Falha ao remover.');
    await expect(page.getByRole('heading', { name: 'Remover Tomate maduro?' })).toBeVisible();
    await page.getByRole('button', { name: 'Remover item', exact: true }).click();
    await expect(page.getByRole('status')).toHaveText('Item removido da lista.');
    await expect(observer.getByText('Tomate', { exact: true })).toHaveCount(0);
    await expect(observer.getByText('Café', { exact: true })).toBeVisible();
  });
}
