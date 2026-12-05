import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test('abre os filtros de pendências e diferencia zero de indisponibilidade em ' + width + 'px', async ({ page }) => {
    const house = { id: 'house', name: 'Casa do Ipê', version: 1 };
    const path = '**/api/v1/houses/house';
    let dashboard = { shoppingPending: 0, tasksOpen: 2, financialPending: 2, financialOverdue: 1 };
    const expense = { amountMinor: 1000, responsibleId: 'owner', shared: true };
    await page.setViewportSize({ width, height: 844 });
    await page.routeWebSocket('**/ws', () => {});
    await page.route('**/api/v1/session', route => route.fulfill({ json: { userId: 'owner', displayName: 'Lia', csrfToken: 'test' } }));
    await page.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
    await page.route(path, route => route.fulfill({ json: house, headers: { 'X-House-Can-Edit': 'true', 'X-House-Can-Access-Finance': 'true' } }));
    await page.route(path + '/members', route => route.fulfill({ json: [] }));
    await page.route(path + '/dashboard', route => route.fulfill({ json: dashboard }));
    await page.route(path + '/shopping-items*', route => route.fulfill({ json: [] }));
    await page.route(path + '/tasks*', route => route.fulfill({ json: [] }));
    await page.route(path + '/finance/expenses', route => route.fulfill({ json: [
      { ...expense, id: 'a', description: 'Conta sem vencimento', dueStatus: 'NO_DUE_DATE', paymentStatus: 'PENDING' },
      { ...expense, id: 'b', description: 'Conta vencida de energia', dueStatus: 'OVERDUE', paymentStatus: 'PENDING', dueOn: '2020-01-01' },
      { ...expense, id: 'c', description: 'Conta já paga', dueStatus: 'PAID', paymentStatus: 'PAID' },
    ] }));

    await page.goto('/');
    await page.getByRole('button', { name: 'Painel', exact: true }).click();
    await expect(page.getByRole('button', { name: /Itens a comprar.*0 itens em aberto/ })).toBeVisible();
    if (process.env.DASHBOARD_VISUAL_DIR) await page.screenshot({ path: process.env.DASHBOARD_VISUAL_DIR + '/painel-' + width + '.png' });
    await page.getByRole('button', { name: /Itens a comprar/ }).click();
    await expect(page.getByRole('button', { name: /^A comprar/ })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Início' }).click();
    await page.getByRole('button', { name: /Tarefas em aberto/ }).click();
    await expect(page.getByRole('button', { name: 'Pendentes da casa' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Início' }).click();
    await page.getByRole('button', { name: /Contas pendentes/ }).click();
    await expect(page.getByRole('combobox', { name: 'Filtrar situação' })).toHaveValue('PENDING');
    await expect(page.getByRole('button', { name: 'Conta sem vencimento' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Conta já paga' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Início' }).click();
    await page.getByRole('button', { name: /Contas vencidas/ }).click();
    await expect(page.getByRole('combobox', { name: 'Filtrar situação' })).toHaveValue('OVERDUE');
    await expect(page.getByRole('button', { name: 'Conta vencida de energia' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Conta sem vencimento' })).toHaveCount(0);

    dashboard = { shoppingPending: 0, tasksOpen: 2, unavailableIndicators: ['financialPending', 'financialOverdue'] };
    await page.getByRole('button', { name: 'Início' }).click();
    await expect(page.getByRole('button', { name: /Contas pendentes.*Indisponível/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Itens a comprar.*0 itens em aberto/ })).toBeVisible();
    dashboard = { shoppingPending: 0, tasksOpen: 2, financialPending: 0, financialOverdue: 0 };
    await page.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(page.getByRole('button', { name: /Contas vencidas.*0 contas vencidas/ })).toBeVisible();
  });
}

test('omite cartões financeiros para visitante com vínculo', async ({ page }) => {
  const house = { id: 'house', name: 'Casa do Ipê', version: 1 };
  const path = '**/api/v1/houses/house';
  await page.routeWebSocket('**/ws', () => {});
  await page.route('**/api/v1/session', route => route.fulfill({ json: { userId: 'guest', displayName: 'Rui', csrfToken: 'test' } }));
  await page.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
  await page.route(path, route => route.fulfill({ json: house, headers: { 'X-House-Can-Edit': 'false', 'X-House-Can-Access-Finance': 'false' } }));
  await page.route(path + '/dashboard', route => route.fulfill({ json: { shoppingPending: 0, tasksOpen: 0 } }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Painel', exact: true }).click();
  await expect(page.getByRole('button', { name: /Itens a comprar.*0/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Financeiro' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Contas (pendentes|vencidas)/ })).toHaveCount(0);
});
