import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test('registra e sincroniza uma manutenção em ' + width + 'px', async ({ page, browser }) => {
    await page.setViewportSize({ width, height: 844 });
    const house = { id: 'house-1', name: 'Casa do Ipê', version: 1 };
    const child = { userId: 'child', displayName: 'Lia', role: 'CHILD_RESIDENT' };
    const guest = { userId: 'guest', displayName: 'Rui', role: 'VISITOR' };
    const path = '**/api/v1/houses/house-1';
    const items = [];
    let guestSocket;
    const guestContext = await browser.newContext();
    const observer = await guestContext.newPage();
    try {
      for (const [tab, actor] of [[page, child], [observer, guest]]) {
        await tab.routeWebSocket('**/ws', socket => {
          if (tab === observer) guestSocket = socket;
        });
        await tab.route('**/api/v1/session', route => route.fulfill({ json: { ...actor, csrfToken: 'teste' } }));
        await tab.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
        await tab.route(path, route => route.fulfill({ json: house }));
        await tab.route(path + '/members', route => route.fulfill({ json: [child, guest] }));
        await tab.route(path + '/maintenance-cases', async route => {
          if (route.request().method() === 'GET') return route.fulfill({ json: items });
          expect(tab).toBe(page);
          expect(route.request().headers()['x-csrf-token']).toBe('teste');
          const data = route.request().postDataJSON();
          expect(data).toEqual(width === 390 ? { title: 'Verificar vazamento' } : {
            title: 'Verificar vazamento', description: 'Gotejamento', location: 'Banheiro',
            plannedOn: '2027-01-11', responsibleId: 'child',
          });
          const item = { ...data, id: 'maintenance-1', status: 'OPEN', createdAt: '2026-12-04T12:00:00Z' };
          items.push(item);
          await route.fulfill({ status: 201, json: item });
          guestSocket.send(JSON.stringify({ type: 'invalidate', eventType: 'maintenance.case.created', eventId: 'event-1', houseId: house.id }));
        });
        await tab.goto('/');
        await tab.getByRole('button', { name: 'Manutenções', exact: true }).click();
        await expect(tab.getByText('Nenhuma manutenção registrada.')).toBeVisible();
      }

      await expect(observer.getByRole('button', { name: 'Registrar manutenção' })).toHaveCount(0);
      await page.getByRole('button', { name: 'Registrar manutenção' }).click();
      const submit = page.getByRole('button', { name: 'Salvar manutenção' });
      await submit.click();
      await expect(page.getByLabel('Título')).toBeFocused();
      expect(items).toHaveLength(0);
      await page.getByLabel('Título').fill('  Verificar vazamento  ');
      if (width === 1440) {
        await page.getByLabel(/Descrição/).fill('Gotejamento');
        await page.getByLabel(/Local/).fill('Banheiro');
        await page.getByLabel(/Data/).fill('2027-01-11');
        await expect(page.getByRole('option', { name: 'Rui' })).toHaveCount(0);
        await page.getByLabel(/Responsável/).selectOption('child');
      }
      if (process.env.MAINTENANCE_VISUAL_DIR) {
        await page.screenshot({ path: process.env.MAINTENANCE_VISUAL_DIR + '/registrar-manutencao-' + width + '.png' });
      }
      await submit.click();
      await expect(page.getByText('Manutenção registrada.')).toBeVisible();
      for (const tab of [page, observer]) {
        await expect(tab.getByText('Verificar vazamento', { exact: true })).toBeVisible();
        await expect(tab.getByText(/^Aberta/)).toBeVisible();
      }
    } finally {
      await guestContext.close();
    }
  });
}
