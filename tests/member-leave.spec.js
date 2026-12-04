import { expect, test } from '@playwright/test';

const house = { id: '11111111-1111-1111-1111-111111111111', name: 'Casa do Ipê', version: 1 };
const owner = { userId: 'owner', displayName: 'Responsável Teste', role: 'CREATOR_RESIDENT' };
const resident = { userId: 'resident', displayName: 'Alex Teste', role: 'RESIDENT' };

for (const viewport of [{ width: 390, height: 844 }, { width: 1024, height: 712 }]) {
  test(`sai da própria casa e atualiza a lista dos moradores em ${viewport.width}px`, async ({ context }) => {
    const actor = await context.newPage();
    const observer = await context.newPage();
    const sockets = new Set();
    let linked = true;
    let requests = 0;
    for (const [page, identity] of [[actor, resident], [observer, owner]]) {
      await page.setViewportSize(viewport);
      await page.routeWebSocket('**/ws', socket => {
        socket.onMessage(data => {
          if (data !== 'ping' && JSON.parse(data).type === 'subscribe') {
            sockets.add(socket);
            socket.send(JSON.stringify({ type: 'subscribed', houseId: house.id }));
          }
        });
        socket.onClose(() => sockets.delete(socket));
      });
      const allowed = () => linked || identity === owner;
      await page.route('**/api/v1/session', route => route.fulfill({ json: { ...identity, csrfToken: 'teste' } }));
      await page.route('**/api/v1/houses', route => route.fulfill({ json: allowed() ? [house] : [] }));
      await page.route('**/api/v1/houses/' + house.id, route => route.fulfill(allowed()
        ? { json: house, headers: { 'X-House-Can-Edit': 'true' } } : { status: 404 }));
      await page.route('**/api/v1/houses/' + house.id + '/members', route => route.fulfill({
        json: linked ? [owner, resident] : [owner],
      }));
    }
    await actor.route('**/api/v1/houses/' + house.id + '/members/me', route => {
      expect(route.request().method()).toBe('DELETE');
      expect(route.request().headers()['x-csrf-token']).toBe('teste');
      requests += 1;
      if (requests === 1) return route.fulfill({ status: 500, json: { detail: 'Não foi possível encerrar o vínculo.' } });
      linked = false;
      for (const socket of sockets) socket.send(JSON.stringify({
        type: 'invalidate', eventId: 'member-left', eventType: 'house.member.removed',
        houseId: house.id, resourceId: resident.userId,
      }));
      return route.fulfill({ status: 204 });
    });

    await Promise.all([actor.goto('/'), observer.goto('/')]);
    for (const page of [actor, observer]) {
      await page.getByRole('button', { name: 'Moradores', exact: true }).click();
      await expect(page.getByText('Alex Teste', { exact: true })).toBeVisible();
    }
    await expect(observer.getByText(/vínculo do morador criador permanece/)).toBeVisible();
    await expect(observer.getByRole('button', { name: 'Sair da casa' })).toHaveCount(0);
    await expect.poll(() => sockets.size).toBe(2);

    const leave = actor.getByRole('button', { name: 'Sair da casa', exact: true });
    await leave.click();
    await expect(actor.getByRole('heading', { name: 'Sair da Casa do Ipê?' })).toBeVisible();
    if (process.env.MEMBER_VISUAL_DIR) {
      await actor.screenshot({ path: process.env.MEMBER_VISUAL_DIR + '/moradores-sair-' + viewport.width + '.png' });
    }
    await actor.getByRole('button', { name: 'Cancelar' }).click();
    expect(requests).toBe(0);
    await leave.click();
    await leave.click();
    await expect(actor.getByRole('alert')).toContainText('Não foi possível encerrar');
    await expect(observer.getByText('Alex Teste', { exact: true })).toBeVisible();
    await leave.click();
    await expect(actor.getByRole('heading', { name: 'Suas casas' })).toBeVisible();
    await expect(observer.getByText('Alex Teste', { exact: true })).toHaveCount(0);
    await expect(observer.getByText('Responsável Teste', { exact: true })).toBeVisible();
  });
}
