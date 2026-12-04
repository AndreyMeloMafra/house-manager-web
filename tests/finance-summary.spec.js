import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test('consulta o resumo mensal e distingue renda zero de ausente em ' + width + 'px', async ({ page }) => {
    const house = { id: 'house-1', name: 'Casa do Ipê', version: 1 };
    const actor = { userId: 'owner', displayName: 'André', role: 'CREATOR_RESIDENT' };
    const resident = { userId: 'resident', displayName: 'Lia', role: 'RESIDENT' };
    const path = '**/api/v1/houses/house-1';
    const pending = {
      month: '2027-01', incomeMinor: 0, expensesMinor: 10000, paidMinor: 0, pendingMinor: 10000, balanceMinor: -10000,
      allocationStatus: 'PENDING', allocationPendingReason: 'MISSING_INCOME',
      allocations: [{ userId: 'owner', incomeMinor: 0, sharedOwedMinor: null, owedMinor: null, individualOwedMinor: 500, responsibleMinor: 10000 },
        { userId: 'resident', incomeMinor: null, sharedOwedMinor: null, owedMinor: null, individualOwedMinor: 0, responsibleMinor: 0 }],
    };
    const ready = { ...pending, month: '2027-02', incomeMinor: 300000, balanceMinor: 290000, allocationStatus: 'READY',
      allocationPendingReason: undefined,
      allocations: [{ userId: 'owner', incomeMinor: 100000, sharedOwedMinor: 3333, owedMinor: 3333, individualOwedMinor: 0, responsibleMinor: 10000 },
        { userId: 'resident', incomeMinor: 200000, sharedOwedMinor: 6667, owedMinor: 6667, individualOwedMinor: 0, responsibleMinor: 0 }],
    };
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.clock.setFixedTime(new Date('2027-02-01T02:00:00Z'));
    await page.routeWebSocket('**/ws', () => {});
    await page.route('**/api/v1/session', route => route.fulfill({ json: { ...actor, csrfToken: 'teste' } }));
    await page.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
    await page.route(path, route => route.fulfill({ json: house, headers: { 'X-House-Can-Edit': 'true' } }));
    await page.route(path + '/members', route => route.fulfill({ json: [actor, resident] }));
    await page.route(path + '/finance/expenses', route => route.fulfill({
      json: [], headers: { 'X-House-Time-Zone': 'America/Manaus' },
    }));
    await page.route(path + '/finance/summary?month=*', route => {
      const month = new URL(route.request().url()).searchParams.get('month');
      return route.fulfill({ json: month === '2027-01' ? pending : ready });
    });

    await page.goto('/');
    await page.getByRole('button', { name: 'Financeiro', exact: true }).click();
    await page.getByRole('button', { name: 'Renda e rateio' }).click();
    await expect(page.getByLabel('Mês de referência')).toHaveValue('2027-01');
    await expect(page.getByText('Rateio pendente', { exact: true })).toBeVisible();
    await expect(page.getByText('Não informada', { exact: true })).toBeVisible();
    await expect(page.getByText('André · Você')).toBeVisible();
    await expect(page.getByText('Total devido')).toHaveCount(0);
    await page.getByLabel('Mês de referência').fill('2027-02');
    await expect(page.getByRole('article').filter({ hasText: 'Lia' })).toContainText('66,67');
    await expect(page.getByRole('article').filter({ hasText: 'André' })).toContainText('33,33');
    await expect(page.getByText('Rateio pendente', { exact: true })).toHaveCount(0);
    if (process.env.FINANCE_VISUAL_DIR) await page.screenshot({ path: process.env.FINANCE_VISUAL_DIR + '/rateio-' + width + '.png' });
    await page.getByRole('button', { name: 'Voltar ao Financeiro' }).click();
    await expect(page.getByRole('heading', { name: 'Financeiro' })).toBeVisible();
  });
}
