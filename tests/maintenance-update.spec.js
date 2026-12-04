import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test('edita, inicia e conclui manutenção em ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const house = { id: 'house-1', name: 'Casa do Ipê', version: 1 };
    const adult = { userId: 'adult', role: 'RESIDENT', displayName: 'Lia', csrfToken: 'test' };
    const path = '**/api/v1/houses/house-1';
    let item = { id: 'lamp', title: 'Trocar a lâmpada', location: 'Corredor', responsibleId: 'adult',
      status: 'OPEN', createdAt: '2026-12-04T14:00:00Z' };
    const expected = [{ location: null }, { status: 'IN_PROGRESS' }, { status: 'COMPLETED' }];
    let writes = 0;
    let socket;
    await page.routeWebSocket('**/ws', current => { socket = current; });
    await page.route('**/api/v1/session', route => route.fulfill({ json: adult }));
    await page.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
    await page.route(path, route => route.fulfill({ json: house, headers: { 'X-House-Can-Edit': 'true' } }));
    await page.route(path + '/members', route => route.fulfill({ json: [adult] }));
    await page.route(path + '/maintenance-cases', route => route.fulfill({ json: [item] }));
    await page.route(path + '/maintenance-cases/lamp', route => {
      expect(route.request().method()).toBe('PATCH');
      expect(route.request().headers()['x-csrf-token']).toBe('test');
      const patch = route.request().postDataJSON();
      expect(patch).toEqual(expected[writes++]);
      item = { ...item, ...patch };
      return route.fulfill({ json: item });
    });

    await page.goto('/');
    await page.getByRole('button', { name: 'Manutenções', exact: true }).click();
    await page.getByRole('button', { name: /Trocar a lâmpada/ }).click();
    await expect(page.getByRole('button', { name: 'Marcar como concluída' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Editar manutenção' }).click();
    await expect(page.getByLabel('Título')).toHaveValue(item.title);
    await page.getByLabel(/Local/).clear();
    await page.getByRole('button', { name: 'Salvar manutenção' }).click();
    await expect(page.getByText('Corredor', { exact: true })).toHaveCount(0);

    await page.getByRole('button', { name: 'Marcar como em andamento' }).click();
    await expect(page.locator('[aria-current=step]')).toHaveText('Em andamento');
    if (process.env.MAINTENANCE_VISUAL_DIR) {
      await page.screenshot({ path: process.env.MAINTENANCE_VISUAL_DIR + '/acompanhar-manutencao-' + width + '.png' });
    }
    await page.getByRole('button', { name: 'Marcar como concluída' }).click();
    await expect(page.locator('[aria-current=step]')).toHaveText('Concluída');
    await expect(page.getByRole('button', { name: /Marcar como/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Manutenções', exact: true }).last().click();
    await expect(page.getByRole('button', { name: /Trocar a lâmpada.*Concluída/ })).toBeVisible();

    item = { ...item, title: 'Lâmpada trocada' };
    socket.send(JSON.stringify({ type: 'invalidate', eventType: 'maintenance.case.updated', eventId: 'updated', houseId: house.id }));
    await expect(page.getByRole('button', { name: /Lâmpada trocada.*Concluída/ })).toBeVisible();
    expect(writes).toBe(3);
  });
}
