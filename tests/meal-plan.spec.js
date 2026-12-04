import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test('edita e limpa uma refeição na semana selecionada em ' + width + 'px', async ({ page }) => {
    const house = { id: 'house', name: 'Casa do Ipê', version: 1 };
    const path = '**/api/v1/houses/house';
    let meal = { date: '2026-12-04', mealType: 'LUNCH', description: 'Arroz e feijão' };
    let writes = 0;
    let socket;
    await page.setViewportSize({ width, height: 844 });
    await page.clock.setFixedTime(new Date('2026-12-04T14:00:00Z'));
    await page.routeWebSocket('**/ws', current => { socket = current; });
    await page.route('**/api/v1/session', route => route.fulfill({ json: { userId: 'owner', displayName: 'Lia', csrfToken: 'test' } }));
    await page.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
    await page.route(path, route => route.fulfill({ json: house, headers: { 'X-House-Can-Edit': 'true' } }));
    await page.route(path + '/meal-plan?*', route => {
      const week = new URL(route.request().url()).searchParams.get('weekStart');
      return route.fulfill({ json: week === '2026-11-30' ? [meal] : [], headers: { 'X-House-Time-Zone': 'America/Fortaleza' } });
    });
    await page.route(path + '/meal-plan/2026-12-04/LUNCH', route => {
      expect(route.request().headers()['x-csrf-token']).toBe('test');
      expect(route.request().method()).toBe('PUT');
      const body = route.request().postDataJSON();
      if (++writes === 1) return route.fulfill({ status: 500, json: { detail: 'Falha ao salvar.' } });
      expect(body).toEqual({ description: writes === 2 ? 'Macarrão' : null });
      meal = { ...meal, ...body };
      return route.fulfill({ json: meal });
    });

    await page.goto('/');
    await page.getByRole('button', { name: 'Refeições', exact: true }).click();
    await page.getByRole('button', { name: 'Próxima semana' }).click();
    await expect(page.getByText('Nenhuma refeição planejada nesta semana.')).toBeVisible();
    await page.getByRole('button', { name: 'Semana anterior' }).click();
    await page.getByRole('button', { name: 'Editar uma refeição' }).click();
    await expect(page.getByLabel('Dia')).toHaveValue('2026-12-04');
    await expect(page.getByLabel('Tipo de refeição')).toHaveValue('LUNCH');
    await expect(page.getByLabel('Plano da refeição')).toHaveValue('Arroz e feijão');
    await page.getByLabel('Plano da refeição').fill('Macarrão');
    await page.getByRole('button', { name: 'Salvar refeição' }).click();
    await expect(page.getByRole('alert')).toHaveText('Falha ao salvar.');
    await expect(page.getByLabel('Plano da refeição')).toHaveValue('Macarrão');
    await page.getByRole('button', { name: 'Salvar refeição' }).click();
    await page.getByRole('button', { name: /Almoço.*Macarrão/ }).click();
    await expect(page.getByRole('heading', { name: 'Editar almoço' })).toBeVisible();
    if (process.env.MEALS_VISUAL_DIR) await page.screenshot({ path: process.env.MEALS_VISUAL_DIR + '/editar-refeicao-' + width + '.png' });
    await page.getByRole('button', { name: 'Limpar refeição' }).click();
    await expect(page.getByRole('button', { name: /Almoço.*Em aberto/ })).toBeVisible();
    if (process.env.MEALS_VISUAL_DIR) await page.screenshot({ path: process.env.MEALS_VISUAL_DIR + '/cardapio-' + width + '.png' });
    meal = { ...meal, description: 'Sopa' };
    socket.send(JSON.stringify({ type: 'invalidate', eventType: 'meal.plan.changed', eventId: 'meal', houseId: house.id }));
    await expect(page.getByRole('button', { name: /Almoço.*Sopa/ })).toBeVisible();
    expect(writes).toBe(3);
  });
}
