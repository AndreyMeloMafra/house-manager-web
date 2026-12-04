import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test(`edita, confirma e devolve compras em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    const house = { id: '11111111-1111-1111-1111-111111111111', name: 'Casa do Ipê', version: 1 };
    let item = { id: 'tomate', name: 'Tomate', recurring: true, replenishmentDays: 7, status: 'TO_BUY', version: 1 };
    let rejectPurchase = true;
    const endpoint = '**/api/v1/houses/' + house.id + '/shopping-items';
    await page.routeWebSocket('**/ws', socket => {
      socket.onMessage(message => {
        if (message !== 'ping' && JSON.parse(message).type === 'subscribe') {
          socket.send(JSON.stringify({ type: 'subscribed', houseId: house.id }));
        }
      });
    });
    await page.route('**/api/v1/session', route => route.fulfill({
      json: { userId: 'user', displayName: 'André Melo', csrfToken: 'teste' },
    }));
    await page.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
    await page.route('**/api/v1/houses/' + house.id, route => route.fulfill({
      json: house, headers: { 'X-House-Can-Edit': 'true' },
    }));
    await page.route(endpoint, route => route.fulfill({
      json: [item], headers: { 'X-House-Time-Zone': 'America/Fortaleza' },
    }));
    await page.route(endpoint + '/' + item.id, route => {
      expect(route.request().method()).toBe('PATCH');
      expect(route.request().headers()['if-match']).toBe('"' + item.version + '"');
      expect(route.request().headers()['x-csrf-token']).toBe('teste');
      const data = route.request().postDataJSON();
      if (data.status === 'PURCHASED' && rejectPurchase) {
        rejectPurchase = false;
        return route.fulfill({ status: 500, json: { detail: 'Falha ao salvar.' } });
      }
      item = { ...item, ...data, version: item.version + 1 };
      item.replenishesAt = item.status === 'PURCHASED' ? '2099-01-02T12:00:00Z' : undefined;
      return route.fulfill({ json: item });
    });

    await page.goto('/');
    await page.getByRole('button', { name: 'Compras', exact: true }).click();
    await page.getByRole('button', { name: 'Editar Tomate' }).click();
    await expect(page.getByLabel('Nome do item')).toHaveValue('Tomate');
    await page.getByLabel('Nome do item').fill('Tomate maduro');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByRole('status')).toHaveText('Alterações salvas.');

    const purchase = page.getByRole('button', { name: 'Marcar Tomate maduro como comprado' });
    await purchase.click();
    await expect(page.getByRole('alert')).toHaveText('Falha ao salvar.');
    await expect(purchase).toBeVisible();
    await purchase.click();
    await expect(page.getByRole('status')).toHaveText('Item marcado como comprado.');
    await page.getByRole('button', { name: 'Comprados · 1' }).click();
    await expect(page.locator('time')).toContainText('09:00');
    if (process.env.SHOPPING_VISUAL_DIR) {
      await page.screenshot({ path: process.env.SHOPPING_VISUAL_DIR + '/compras-acompanhar-' + width + '.png' });
    }
    await page.getByRole('button', { name: 'Devolver Tomate maduro à lista' }).click();
    await expect(page.getByText('Nenhum item comprado.')).toBeVisible();
    await page.getByRole('button', { name: 'A comprar · 1' }).click();
    await expect(purchase).toBeVisible();
  });
}
