import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test('consulta dados, mantém concluídas e oculta ocorrências após perder acesso em ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const house = { id: 'house-1', name: 'Casa do Ipê', version: 1 };
    const guest = { userId: 'guest', role: 'VISITOR', displayName: 'Rui', csrfToken: 'test' };
    const completed = { id: 'a', title: 'Consertar a torneira', status: 'COMPLETED', location: 'Cozinha',
      description: 'Trocar vedação', responsibleId: 'owner', plannedOn: '2027-01-11', createdAt: '2026-12-04T14:00:00Z' };
    let status = 200;
    let items = [completed];
    let socket;
    const path = '**/api/v1/houses/house-1';
    await page.routeWebSocket('**/ws', current => { socket = current; });
    await page.route('**/api/v1/session', route => route.fulfill({ json: guest }));
    await page.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
    await page.route(path, route => route.fulfill({ json: house }));
    await page.route(path + '/members', route => route.fulfill({ json: [guest, { userId: 'owner', role: 'CREATOR_RESIDENT', displayName: 'Lia' }] }));
    await page.route(path + '/maintenance-cases', route => route.fulfill({
      status, json: status === 200 ? items : { detail: 'A casa está indisponível.' },
    }));

    await page.goto('/');
    await page.getByRole('button', { name: 'Manutenções', exact: true }).click();
    await page.getByRole('button', { name: /Consertar a torneira.*Concluída/ }).click();
    await expect(page.getByRole('heading', { name: completed.title })).toBeVisible();
    await expect(page.getByText('Trocar vedação')).toBeVisible();
    await expect(page.getByText('Lia', { exact: true })).toBeVisible();
    await expect(page.getByText('11/01/2027', { exact: true })).toBeVisible();
    await expect(page.locator('[aria-current=step]')).toHaveText('Concluída');
    if (process.env.MAINTENANCE_VISUAL_DIR) {
      await page.screenshot({ path: process.env.MAINTENANCE_VISUAL_DIR + '/consultar-manutencao-' + width + '.png' });
    }

    const refresh = eventId => socket.send(JSON.stringify({
      type: 'invalidate', eventType: 'maintenance.case.created', eventId, houseId: house.id,
    }));
    status = 500;
    refresh('one');
    await expect(page.getByRole('alert')).toContainText('A lista pode estar desatualizada');
    await expect(page.getByRole('heading', { name: completed.title })).toBeVisible();
    status = 200;
    await page.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    status = 404;
    refresh('two');
    await expect(page.getByRole('heading', { name: completed.title })).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveText('A casa está indisponível.');
    items = [];
    status = 200;
    await page.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(page.getByText('Nenhuma manutenção registrada.')).toBeVisible();
  });
}
