import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test('registra e edita despesa em ' + width + 'px', async ({ page }) => {
    const house = { id: 'house-1', name: 'Casa do Ipê', version: 1 };
    const resident = { userId: 'resident', displayName: 'Lia', role: 'RESIDENT' };
    const actor = { userId: 'owner', displayName: 'André', role: 'CREATOR_RESIDENT' };
    const path = '**/api/v1/houses/house-1';
    let saved;
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.routeWebSocket('**/ws', () => {});
    await page.route('**/api/v1/session', route => route.fulfill({ json: { ...actor, csrfToken: 'teste' } }));
    await page.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
    await page.route(path, route => route.fulfill({ json: house, headers: { 'X-House-Can-Edit': 'true' } }));
    await page.route(path + '/members', route => route.fulfill({ json: [actor, resident] }));
    await page.route(path + '/finance/expenses', route => {
      if (route.request().method() === 'GET') return route.fulfill({ json: saved ? [saved] : [] });
      expect(route.request().headers()['x-csrf-token']).toBe('teste');
      const input = route.request().postDataJSON();
      expect(input).toEqual({ description: 'Energia', kind: 'VARIABLE', category: 'Moradia', amountMinor: 16820,
        responsibleId: 'resident', shared: true, dueOn: '2027-01-14' });
      saved = { ...input, id: 'expense-1', paymentStatus: 'PENDING', dueStatus: 'DUE' };
      return route.fulfill({ status: 201, json: saved });
    });
    await page.route(path + '/finance/expenses/expense-1', route => {
      expect(route.request().method()).toBe('PATCH');
      const updates = route.request().postDataJSON();
      expect(updates.dueOn).toBeNull();
      expect(updates.shared).toBe(false);
      saved = { ...saved, ...updates, dueOn: undefined, dueStatus: 'NO_DUE_DATE' };
      return route.fulfill({ json: saved });
    });

    await page.goto('/');
    await page.getByRole('button', { name: 'Financeiro', exact: true }).click();
    await page.getByRole('button', { name: 'Nova despesa' }).click();
    await page.getByLabel('Descrição').fill('Energia');
    await page.getByLabel('Categoria').fill('Moradia');
    await page.getByLabel('Valor').fill('168,20');
    await page.getByLabel('Vencimento · opcional').fill('2027-01-14');
    await page.getByLabel('Responsável', { exact: true }).selectOption('resident');
    if (process.env.FINANCE_VISUAL_DIR) {
      await page.screenshot({ path: process.env.FINANCE_VISUAL_DIR + '/financeiro-despesa-' + width + '.png' });
    }
    await page.getByRole('button', { name: 'Salvar despesa' }).click();
    await expect(page.getByText('Despesa salva.')).toBeVisible();
    await page.getByRole('button', { name: 'Energia' }).click();
    await page.getByRole('button', { name: 'Editar despesa' }).click();
    await page.getByLabel('Vencimento · opcional').fill('');
    await page.getByText('Individual', { exact: true }).click();
    await page.getByRole('button', { name: 'Salvar despesa' }).click();
    await expect(page.getByText(/Sem vencimento · responsável: Lia/)).toBeVisible();
  });
}

test('registra parcelas mensais com categoria e etiquetas', async ({ page }) => {
  const house = { id: 'house-1', name: 'Casa do Ipê', version: 1 };
  const actor = { userId: 'owner', displayName: 'André', role: 'CREATOR_RESIDENT' };
  const path = '**/api/v1/houses/house-1';
  let expenses = [];
  await page.routeWebSocket('**/ws', () => {});
  await page.route('**/api/v1/session', route => route.fulfill({ json: { ...actor, csrfToken: 'teste' } }));
  await page.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
  await page.route(path, route => route.fulfill({ json: house, headers: { 'X-House-Can-Edit': 'true' } }));
  await page.route(path + '/members', route => route.fulfill({ json: [actor] }));
  await page.route(path + '/finance/expenses', route => route.fulfill({ json: expenses }));
  await page.route(path + '/finance/planning/installments', route => {
    const input = route.request().postDataJSON();
    expect(input).toMatchObject({ count: 3, tags: 'casa', expense: { category: 'Moradia', amountMinor: 10000, dueOn: '2027-01-31' } });
    expenses = ['2027-01-31', '2027-02-28', '2027-03-31'].map((dueOn, index) => ({
      ...input.expense, id: 'part-' + index, dueOn, amountMinor: index === 2 ? 3334 : 3333,
      installmentGroup: 'group-1', installmentIndex: index + 1, installmentCount: 3, dueStatus: 'DUE',
    }));
    return route.fulfill({ json: expenses });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Financeiro', exact: true }).click();
  await page.getByRole('button', { name: 'Nova despesa' }).click();
  await page.getByLabel('Descrição').fill('Armário');
  await page.getByLabel('Categoria').fill('moradia');
  await page.getByLabel('Valor').fill('100,00');
  await page.getByLabel('Quantidade de parcelas').fill('3');
  await page.getByLabel('Primeiro vencimento').fill('2027-01-31');
  await page.getByLabel('Etiquetas').fill('casa');
  await page.getByLabel('Responsável', { exact: true }).selectOption('owner');
  await page.getByRole('button', { name: 'Salvar despesa' }).click();
  await expect(page.getByText('3 parcelas registradas.')).toBeVisible();
  await expect(page.getByText(/R\$\s*33,34.*Parcela 3 de 3/)).toBeVisible();
});
