import { expect, test } from '@playwright/test';

test('promove outro morador infantil e atualiza a lista na outra aba', async ({ context }) => {
  const house = { id: '11111111-1111-1111-1111-111111111111', name: 'Casa do Ipê', version: 1 };
  const identity = { userId: 'creator', displayName: 'Criador de teste', csrfToken: 'token' };
  const child = { userId: 'child', displayName: 'Alex Teste', role: 'CHILD_RESIDENT' };
  const guest = { userId: 'visitor', displayName: 'Visitante Teste', role: 'VISITOR' };
  let members = [child, guest];
  let writes = 0;
  const subscribed = new Set();

  await context.routeWebSocket('**/ws', socket => {
    socket.onMessage(data => {
      if (data === 'ping') return;
      if (JSON.parse(data).type === 'subscribe') {
        subscribed.add(socket);
        socket.send(JSON.stringify({ type: 'subscribed', houseId: house.id }));
      }
    });
    socket.onClose(() => subscribed.delete(socket));
  });
  await context.route('**/api/v1/session', route => route.fulfill({ json: identity }));
  await context.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
  await context.route('**/api/v1/houses/' + house.id, route => route.fulfill({
    json: house, headers: { 'X-House-Can-Edit': 'true' },
  }));
  const path = '**/api/v1/houses/' + house.id + '/members';
  await context.route(path, route => route.fulfill({ json: members }));
  await context.route(path + '/' + child.userId + '/role', route => {
    expect(route.request().method()).toBe('PATCH');
    expect(route.request().headers()['x-csrf-token']).toBe('token');
    expect(route.request().postDataJSON()).toEqual({ role: 'RESIDENT' });
    writes += 1;
    if (writes === 1) return route.fulfill({ status: 500, json: { detail: 'Não foi possível salvar.' } });
    const updated = { ...child, role: 'RESIDENT' };
    members = [updated, guest];
    for (const socket of subscribed) socket.send(JSON.stringify({
      type: 'invalidate', eventId: 'member-role', houseId: house.id, eventType: 'house.member.role_changed',
    }));
    return route.fulfill({ json: updated });
  });

  const editor = await context.newPage();
  const observer = await context.newPage();
  await Promise.all([editor.goto('/'), observer.goto('/')]);
  for (const page of [editor, observer]) {
    await page.getByRole('button', { name: 'Moradores', exact: true }).click();
    await expect(page.getByText('Morador infantil', { exact: true })).toBeVisible();
  }
  await expect.poll(() => subscribed.size).toBe(2);
  await expect(editor.getByRole('button', { name: 'Alterar permissões de Visitante Teste' })).toHaveCount(0);

  const edit = editor.getByRole('button', { name: 'Alterar permissões de Alex Teste' });
  await edit.click();
  await expect(editor.getByRole('heading', { name: 'Alterar permissões' })).toBeVisible();
  if (process.env.MEMBER_VISUAL_DIR) {
    await editor.screenshot({ path: process.env.MEMBER_VISUAL_DIR + '/moradores-permissoes.png' });
  }
  await editor.getByRole('button', { name: 'Voltar a moradores' }).click();
  expect(writes).toBe(0);
  await edit.click();
  await editor.getByRole('button', { name: 'Confirmar alteração' }).click();
  await expect(editor.getByRole('alert')).toContainText('Não foi possível salvar');
  await expect(observer.getByText('Morador infantil', { exact: true })).toBeVisible();
  await editor.getByRole('button', { name: 'Confirmar alteração' }).click();
  await expect(editor.getByText('Papel alterado para Morador.')).toBeVisible();
  await expect(observer.getByText('Morador', { exact: true })).toBeVisible();
  await expect(observer.getByText('Morador infantil', { exact: true })).toHaveCount(0);
});
