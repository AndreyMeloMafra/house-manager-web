import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test('salva somente a própria renda e mantém o mês selecionado em ' + width + 'px', async ({ page }) => {
    const house = { id: 'house-1', name: 'Casa do Ipê', version: 1 };
    const actor = { userId: 'owner', displayName: 'André', role: 'CREATOR_RESIDENT' };
    const resident = { userId: 'resident', displayName: 'Lia', role: 'RESIDENT' };
    const path = '**/api/v1/houses/house-1';
    const values = { '2027-01': null, '2027-02': 50000 };
    let saves = 0;
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.clock.setFixedTime(new Date('2027-01-06T14:00:00Z'));
    await page.routeWebSocket('**/ws', () => {});
    await page.route('**/api/v1/session', route => route.fulfill({ json: { ...actor, csrfToken: 'teste' } }));
    await page.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
    await page.route(path, route => route.fulfill({ json: house, headers: { 'X-House-Can-Edit': 'true' } }));
    await page.route(path + '/members', route => route.fulfill({ json: [actor, resident] }));
    await page.route(path + '/finance/expenses', route => route.fulfill({ json: [] }));
    await page.route(path + '/finance/summary?month=*', route => {
      const month = new URL(route.request().url()).searchParams.get('month');
      const ownIncome = values[month];
      const pending = ownIncome === null;
      return route.fulfill({ json: {
        month, incomeMinor: (ownIncome ?? 0) + 200000, expensesMinor: 0, paidMinor: 0, pendingMinor: 0,
        balanceMinor: (ownIncome ?? 0) + 200000, allocationStatus: pending ? 'PENDING' : 'READY',
        allocationPendingReason: pending ? 'MISSING_INCOME' : undefined,
        allocations: [[actor.userId, ownIncome], [resident.userId, 200000]].map(([userId, incomeMinor]) => ({
          userId, incomeMinor, owedMinor: pending ? null : 0, sharedOwedMinor: pending ? null : 0,
          responsibleMinor: 0, individualOwedMinor: 0,
        })),
      } });
    });
    await page.route(path + '/finance/incomes/2027-01/owner', route => {
      expect(route.request().method()).toBe('PUT');
      expect(route.request().headers()['x-csrf-token']).toBe('teste');
      expect(route.request().postDataJSON()).toEqual({ amountMinor: 0 });
      if (++saves === 1) return route.fulfill({ status: 500, json: { detail: 'Falha ao salvar a renda.' } });
      values['2027-01'] = 0;
      return route.fulfill({ status: 204 });
    });

    await page.goto('/');
    await page.getByRole('button', { name: 'Financeiro', exact: true }).click();
    await page.getByRole('button', { name: 'Renda e rateio' }).click();
    await expect(page.getByText('Não informada', { exact: true })).toBeVisible();
    const own = page.getByRole('button', { name: 'Editar minha renda' });
    await expect(own).toHaveCount(1);
    await own.click();
    const input = page.getByLabel('Minha renda');
    await expect(input).toBeEmpty();
    await input.fill('0,00');
    if (process.env.FINANCE_VISUAL_DIR) await page.screenshot({ path: process.env.FINANCE_VISUAL_DIR + '/editar-renda-' + width + '.png' });
    const save = page.getByRole('button', { name: 'Salvar minha renda' });
    await save.click();
    await expect(page.getByRole('alert')).toHaveText('Falha ao salvar a renda.');
    await expect(input).toHaveValue('0,00');
    await save.click();
    await expect(page.getByText('Renda atualizada.')).toBeVisible();
    await expect(page.getByText('Não informada', { exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Mês de referência')).toHaveValue('2027-01');
    await page.getByLabel('Mês de referência').fill('2027-02');
    await expect(page.getByRole('region', { name: 'Rendas de referência' }).getByText(/500,00/)).toBeVisible();
    await own.click();
    await expect(input).toHaveValue('500,00');
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    expect(saves).toBe(2);
  });
}
