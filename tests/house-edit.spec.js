import { expect, test } from '@playwright/test';

const id = '11111111-1111-1111-1111-111111111111';

test('salva com a ETag e atualiza a outra aba após a notificação', async ({ context }) => {
  let house = { id, name: 'Casa original', street: 'Rua A', complement: 'Ap 2', version: 1 };
  const sockets = new Set();
  await context.routeWebSocket('**/ws', socket => {
    socket.onMessage(message => {
      const request = JSON.parse(message);
      if (request.type === 'subscribe') {
        sockets.add(socket);
        socket.send(JSON.stringify({ type: 'subscribed', houseId: id }));
      }
    });
    socket.onClose(() => sockets.delete(socket));
  });
  await context.route('**/api/v1/session', route => route.fulfill({
    json: { userId: '123', displayName: 'Moradora de teste', csrfToken: 'token-teste' },
  }));
  await context.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
  await context.route('**/api/v1/houses/' + id, async route => {
    if (route.request().method() === 'PATCH') {
      expect(route.request().headers()['if-match']).toBe('"1"');
      expect(route.request().headers()['x-csrf-token']).toBe('token-teste');
      const data = route.request().postDataJSON();
      expect(data.complement).toBe('');
      house = { ...house, ...data, version: 2 };
      for (const socket of sockets) socket.send(JSON.stringify({
        type: 'invalidate', eventId: 'test-event', eventType: 'house.updated', houseId: id,
      }));
    }
    return route.fulfill({
      json: house, headers: { ETag: '"' + house.version + '"', 'X-House-Can-Edit': 'true' },
    });
  });

  const editor = await context.newPage();
  const observer = await context.newPage();
  await Promise.all([editor.goto('/'), observer.goto('/')]);
  await expect(observer.getByRole('heading', { name: 'Casa original' })).toBeVisible();
  await expect.poll(() => sockets.size).toBe(2);
  await editor.getByRole('button', { name: 'Editar dados da casa' }).click();
  await editor.getByRole('textbox', { name: 'Nome da casa' }).fill('Casa atualizada');
  await editor.getByRole('textbox', { name: 'Complemento · opcional' }).fill('');
  await editor.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(editor.getByText('Dados da casa salvos.')).toBeVisible();
  await expect(observer.getByRole('heading', { name: 'Casa atualizada' })).toBeVisible();
});

test('mantém o rascunho se a versão ficou desatualizada', async ({ page }) => {
  const house = { id, name: 'Casa original', version: 1 };
  await page.route('**/api/v1/session', route => route.fulfill({
    json: { userId: '123', displayName: 'Moradora de teste', csrfToken: 'token-teste' },
  }));
  await page.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
  await page.route('**/api/v1/houses/' + id, route => route.request().method() === 'PATCH'
    ? route.fulfill({ status: 412, json: { detail: 'A casa foi alterada em outra sessão.' } })
    : route.fulfill({ json: house, headers: { ETag: '"1"', 'X-House-Can-Edit': 'true' } }),
  );

  await page.goto('/');
  await page.getByRole('button', { name: 'Editar dados da casa' }).click();
  const name = page.getByRole('textbox', { name: 'Nome da casa' });
  await name.fill('Meu rascunho');
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByRole('alert')).toContainText('outra sessão');
  await expect(name).toHaveValue('Meu rascunho');
  await expect(page.getByText('Dados da casa salvos.')).toHaveCount(0);
});
