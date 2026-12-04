import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test('exclui tarefa após confirmação em ' + width + 'px', async ({ page, context }) => {
    const observer = await context.newPage();
    const done = width === 1440;
    const house = { id: 'house-1', name: 'Casa do Ipê', version: 1 };
    const member = { userId: 'owner', displayName: 'André', role: 'CREATOR_RESIDENT' };
    const path = '**/api/v1/houses/house-1';
    let target = { id: 'remover', title: 'Limpar fogão', version: 2, status: done ? 'COMPLETED' : 'OPEN',
      assigneeIds: [], lastCompletedOn: done ? '2027-01-01' : undefined };
    const retained = { id: 'outra', title: 'Arrumar cozinha', version: 1, status: 'OPEN', assigneeIds: [] };
    let attempts = 0;
    const sockets = new Set();
    for (const client of [page, observer]) {
      await client.setViewportSize({ width, height: 900 });
      await client.routeWebSocket('**/ws', socket => socket.onMessage(message => {
        if (message !== 'ping' && JSON.parse(message).type === 'subscribe') {
          sockets.add(socket);
          socket.send(JSON.stringify({ type: 'subscribed', houseId: house.id }));
        }
      }));
      await client.route('**/api/v1/session', route => route.fulfill({ json: { ...member, csrfToken: 'teste' } }));
      await client.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
      await client.route(path, route => route.fulfill({ json: house, headers: { 'X-House-Can-Edit': 'true' } }));
      await client.route(path + '/members', route => route.fulfill({ json: [member] }));
      await client.route(path + '/tasks?scope=*', route => route.fulfill({ json: [target, retained].filter(Boolean) }));
      await client.goto('/');
      await client.getByRole('button', { name: 'Tarefas', exact: true }).click();
      if (done) await client.getByText('Tarefas concluídas', { exact: true }).click();
      await expect(client.getByRole('button', { name: 'Limpar fogão', exact: true })).toBeVisible();
    }
    await expect.poll(() => sockets.size).toBe(2);
    await page.route(path + '/tasks/remover', route => {
      expect(route.request().method()).toBe('DELETE');
      expect(route.request().headers()['if-match']).toBe('"2"');
      expect(route.request().headers()['x-csrf-token']).toBe('teste');
      if (++attempts === 1) return route.fulfill({ status: 500, json: { detail: 'Não foi possível excluir a tarefa.' } });
      target = null;
      for (const socket of sockets) socket.send(JSON.stringify({
        type: 'invalidate', eventId: 'task-deleted', houseId: house.id, eventType: 'task.updated',
      }));
      return route.fulfill({ status: 204 });
    });
    await page.getByRole('button', { name: 'Limpar fogão', exact: true }).click();
    if (done) await expect(page.getByRole('button', { name: 'Confirmar conclusão' })).toHaveCount(0);
    const remove = page.getByRole('button', { name: 'Excluir tarefa', exact: true });
    await remove.click();
    const dialog = page.getByRole('dialog', { name: 'Excluir Limpar fogão?' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    expect(attempts).toBe(0);
    await remove.click();
    await dialog.getByRole('button', { name: 'Confirmar exclusão' }).click();
    await expect(dialog.getByRole('alert')).toHaveText('Não foi possível excluir a tarefa.');
    await expect(observer.getByRole('button', { name: 'Limpar fogão', exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Confirmar exclusão' }).click();
    await expect(page.getByText('Tarefa excluída.')).toBeVisible();
    await expect(observer.getByRole('button', { name: 'Limpar fogão', exact: true })).toHaveCount(0);
    await expect(observer.getByRole('button', { name: 'Arrumar cozinha', exact: true })).toBeVisible();
  });
}
