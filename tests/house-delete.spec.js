import { expect, test } from '@playwright/test';

test('cancela, preserva após falha e remove a casa das duas abas depois de confirmar', async ({ context }) => {
  const house = { id: '11111111-1111-1111-1111-111111111111', name: 'Casa do Ipê', version: 1 };
  const sockets = new Set();
  let exists = true;
  let requests = 0;
  await context.routeWebSocket('**/ws', socket => {
    sockets.add(socket);
    socket.onMessage(message => {
      if (message === 'ping') return;
      socket.send(JSON.stringify({ type: 'subscribed', houseId: house.id }));
    });
    socket.onClose(() => sockets.delete(socket));
  });
  await context.route('**/api/v1/session', route => route.fulfill({
    json: { userId: '123', displayName: 'Moradora de teste', csrfToken: 'token-teste' },
  }));
  await context.route('**/api/v1/houses', route => route.fulfill({ json: exists ? [house] : [] }));
  await context.route('**/api/v1/houses/' + house.id, async route => {
    if (route.request().method() !== 'DELETE') {
      if (!exists) return route.fulfill({ status: 404 });
      return route.fulfill({
        json: house, headers: { ETag: '"1"', 'X-House-Can-Delete': 'true' },
      });
    }
    expect(route.request().headers()['x-csrf-token']).toBe('token-teste');
    requests += 1;
    if (requests === 1) return route.fulfill({ status: 500, json: { detail: 'Não foi possível excluir.' } });
    exists = false;
    return route.fulfill({ status: 204 });
  });

  const creator = await context.newPage();
  const observer = await context.newPage();
  await Promise.all([creator.goto('/'), observer.goto('/')]);
  await expect(observer.getByRole('heading', { name: house.name })).toBeVisible();
  await expect.poll(() => sockets.size).toBe(2);
  const openDialog = creator.getByRole('button', { name: 'Excluir casa' });
  const dialog = creator.getByRole('dialog', { name: 'Excluir Casa do Ipê?' });

  await openDialog.click();
  await expect(dialog).toContainText('Todos os moradores perderão o acesso');
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toHaveCount(0);
  expect(requests).toBe(0);

  await openDialog.click();
  await dialog.getByRole('button', { name: 'Confirmar exclusão' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Não foi possível excluir');
  await expect(observer.getByRole('heading', { name: house.name })).toBeVisible();
  await dialog.getByRole('button', { name: 'Confirmar exclusão' }).click();
  await expect(creator.getByText('Casa excluída.')).toBeVisible();
  for (const socket of sockets) socket.send(JSON.stringify({
    type: 'invalidate', eventId: 'deletion-test', eventType: 'house.deleted', houseId: house.id,
  }));
  await expect(observer.getByRole('heading', { name: house.name })).toHaveCount(0);
  await expect(observer.getByText('Crie sua primeira casa para começar.')).toBeVisible();
});
