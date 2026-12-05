import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test('confirma e desfaz pagamento em ' + width + 'px', async ({ page }) => {
    const house = { id: 'house-1', name: 'Casa do Ipê', version: 1 };
    const actor = { userId: 'owner', displayName: 'André', role: 'CREATOR_RESIDENT' };
    const resident = { userId: 'resident', displayName: 'Lia', role: 'RESIDENT' };
    const path = '**/api/v1/houses/house-1';
    let bill = { id: 'energia', description: 'Energia', category: 'Moradia', kind: 'VARIABLE',
      amountMinor: 16820, responsibleId: 'resident', shared: false, dueOn: '2027-01-01',
      dueStatus: 'OVERDUE', paymentStatus: 'PENDING' };
    const undated = { ...bill, id: 'farmacia', description: 'Farmácia', dueOn: undefined, dueStatus: 'NO_DUE_DATE' };
    let attempts = 0;
    await page.clock.setFixedTime(new Date('2027-01-06T02:00:00Z'));
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.routeWebSocket('**/ws', () => {});
    await page.route('**/api/v1/session', route => route.fulfill({ json: { ...actor, csrfToken: 'teste' } }));
    await page.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
    await page.route(path, route => route.fulfill({ json: house, headers: { 'X-House-Can-Edit': 'true' } }));
    await page.route(path + '/members', route => route.fulfill({ json: [actor, resident] }));
    await page.route(path + '/finance/expenses', route => route.fulfill({
      json: [bill, undated], headers: { 'X-House-Time-Zone': 'America/Manaus' },
    }));
    await page.route(path + '/finance/expenses/energia/payment', route => {
      expect(route.request().headers()['x-csrf-token']).toBe('teste');
      if (route.request().method() === 'PUT') {
        expect(route.request().postDataJSON()).toEqual({ paidOn: '2027-01-04' });
        if (++attempts === 1) return route.fulfill({ status: 500, json: { detail: 'Falha ao salvar pagamento.' } });
        bill = { ...bill, paidOn: '2027-01-04', dueStatus: 'PAID', paymentStatus: 'PAID' };
      } else {
        expect(route.request().method()).toBe('DELETE');
        bill = { ...bill, paidOn: undefined, dueStatus: 'OVERDUE', paymentStatus: 'PENDING' };
      }
      return route.fulfill({ json: bill });
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Financeiro', exact: true }).click();
    await expect(page.getByLabel('Situação dos lançamentos no mês do resumo').getByText('Pendentes', { exact: true }).locator('..')).toHaveText('Pendentes0');
    await page.getByRole('button', { name: 'Energia', exact: true }).click();
    await expect(page.getByText('Situação: Vencida')).toBeVisible();
    await page.getByRole('button', { name: 'Marcar como paga' }).click();
    const date = page.getByLabel('Data de pagamento');
    await expect(date).toHaveValue('2027-01-05');
    await date.fill('2027-01-04');
    if (process.env.FINANCE_VISUAL_DIR) {
      await page.screenshot({ path: process.env.FINANCE_VISUAL_DIR + '/pagamento-' + width + '.png' });
    }
    const confirm = page.getByRole('button', { name: 'Confirmar pagamento' });
    await confirm.click();
    await expect(page.getByRole('alert')).toHaveText('Falha ao salvar pagamento.');
    await expect(date).toHaveValue('2027-01-04');
    await confirm.click();
    await expect(page.getByRole('heading', { name: 'Pagamento registrado' })).toBeVisible();
    await expect(page.getByText(/responsável: Lia/)).toBeVisible();
    await page.getByRole('button', { name: 'Desfazer marcação' }).click();
    await expect(page.getByText('Situação: Vencida')).toBeVisible();
    await expect(page.getByText('Marcação de pagamento desfeita.')).toBeVisible();
  });
}
