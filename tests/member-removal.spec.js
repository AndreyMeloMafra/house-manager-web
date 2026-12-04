import { expect, test } from '@playwright/test';

test('cancela, trata falha e revoga o acesso na sessão removida', async ({ context }) => {
  const house = { id: '11111111-1111-1111-1111-111111111111', name: 'Casa do Ipê', version: 1 };
  const admin = { userId: 'owner', displayName: 'Responsável Teste', role: 'CREATOR_RESIDENT' };
  const guest = { userId: 'guest', displayName: 'Alex Teste', role: 'VISITOR' };
  let linked = true;
  let requests = 0;
  const sockets = new Set();

  const owner = await context.newPage();
  const visitor = await context.newPage();
  for (const [page, identity] of [[owner, admin], [visitor, guest]]) {
    const canEdit = identity === admin;
    await page.routeWebSocket('**/ws', socket => {
      socket.onMessage(data => {
        if (data === 'ping') return;
        if (JSON.parse(data).type === 'subscribe') {
          sockets.add(socket);
          socket.send(JSON.stringify({ type: 'subscribed', houseId: house.id }));
        }
      });
      socket.onClose(() => sockets.delete(socket));
    });
    await page.route('**/api/v1/session', route => route.fulfill({ json: { ...identity, csrfToken: 'teste' } }));
    await page.route('**/api/v1/houses', route => route.fulfill({ json: canEdit || linked ? [house] : [] }));
    await page.route('**/api/v1/houses/' + house.id, route => route.fulfill(canEdit || linked
      ? { json: house, headers: { 'X-House-Can-Edit': String(canEdit) } } : { status: 404 }));
    await page.route('**/api/v1/houses/' + house.id + '/members', route => route.fulfill({
      json: linked ? [admin, guest] : [admin],
    }));
  }
  await owner.route('**/api/v1/houses/' + house.id + '/members/' + guest.userId, route => {
    expect(route.request().method()).toBe('DELETE');
    expect(route.request().headers()['x-csrf-token']).toBe('teste');
    requests += 1;
    if (requests === 1) return route.fulfill({ status: 500, json: { detail: 'Não foi possível remover.' } });
    linked = false;
    for (const socket of sockets) socket.send(JSON.stringify({
      type: 'invalidate', eventId: 'member-removed', eventType: 'house.member.removed',
      houseId: house.id, resourceId: guest.userId,
    }));
    return route.fulfill({ status: 204 });
  });

  await Promise.all([owner.goto('/'), visitor.goto('/')]);
  for (const page of [owner, visitor]) {
    await page.getByRole('button', { name: 'Moradores', exact: true }).click();
    await expect(page.getByText('Alex Teste', { exact: true })).toBeVisible();
  }
  await expect.poll(() => sockets.size).toBe(2);
  await expect(visitor.getByRole('button', { name: /^Remover/ })).toHaveCount(0);
  await expect(owner.getByRole('button', { name: 'Remover Responsável Teste' })).toHaveCount(0);
  const remove = owner.getByRole('button', { name: 'Remover Alex Teste' });
  await remove.click();
  await expect(owner.getByRole('heading', { name: 'Remover Alex Teste?' })).toBeVisible();
  if (process.env.MEMBER_VISUAL_DIR) {
    await owner.screenshot({ path: process.env.MEMBER_VISUAL_DIR + '/moradores-remover.png' });
  }
  await owner.getByRole('button', { name: 'Cancelar' }).click();
  expect(requests).toBe(0);
  await remove.click();
  const confirm = owner.getByRole('button', { name: 'Confirmar remoção' });
  await confirm.click();
  await expect(owner.getByRole('alert')).toContainText('Não foi possível remover');
  await expect(visitor.getByRole('heading', { name: 'Moradores' })).toBeVisible();
  await confirm.click();
  await expect(owner.getByText('Acesso do morador encerrado.')).toBeVisible();
  await expect(owner.getByText('Alex Teste', { exact: true })).toHaveCount(0);
  await expect(visitor.getByText('Seu acesso a uma casa foi encerrado.')).toBeVisible();
  await expect(visitor.getByRole('heading', { name: 'Suas casas' })).toBeVisible();
});
