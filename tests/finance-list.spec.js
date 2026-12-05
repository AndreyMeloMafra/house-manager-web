import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test('consulta as despesas de todos os moradores sem misturar meses ou casas em ' + width + 'px', async ({ page }) => {
    const houses = [{ id: 'casa-1', name: 'Casa do Ipê', version: 1 }, { id: 'casa-2', name: 'Casa do Mar', version: 1 }];
    const owner = { userId: 'owner', displayName: 'André', role: 'CREATOR_RESIDENT' };
    const resident = { userId: 'resident', displayName: 'Lia', role: 'RESIDENT' };
    const source = { category: 'Moradia', kind: 'VARIABLE', amountMinor: 16820, responsibleId: 'resident', paymentStatus: 'PENDING' };
    const examples = [
      { ...source, id: 'energia', description: 'Energia', shared: true, dueOn: '2027-01-13', dueStatus: 'DUE' },
      { ...source, id: 'internet', description: 'Internet', shared: false, dueOn: '2027-02-12', dueStatus: 'DUE' },
      { ...source, id: 'farmacia', description: 'Farmácia', shared: false, dueStatus: 'NO_DUE_DATE' },
    ];
    const months = [];
    await page.clock.setFixedTime(new Date('2027-01-06T15:00:00Z'));
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.routeWebSocket('**/ws', route => route.onMessage(message => {
      if (message !== 'ping' && JSON.parse(message).type === 'subscribe') {
        route.send(JSON.stringify({ type: 'subscribed', houseId: JSON.parse(message).houseId }));
      }
    }));
    await page.route('**/api/v1/session', route => route.fulfill({ json: { ...owner, csrfToken: 'teste' } }));
    await page.route('**/api/v1/houses', route => route.fulfill({ json: houses }));
    for (const house of houses) {
      const path = '**/api/v1/houses/' + house.id;
      await page.route(path, route => route.fulfill({ json: house, headers: { 'X-House-Can-Edit': 'true' } }));
      await page.route(path + '/members', route => route.fulfill({ json: [owner, resident] }));
      await page.route(url => url.pathname === '/api/v1/houses/' + house.id + '/finance/expenses', route => {
        expect(route.request().method()).toBe('GET');
        const month = new URL(route.request().url()).searchParams.get('month');
        months.push(month);
        const items = house === houses[0] ? examples : [{ ...examples[0], id: 'agua', description: 'Água' }];
        return route.fulfill({ json: month ? items.filter(item => item.dueOn?.startsWith(month)) : items });
      });
    }

    await page.goto('/');
    await page.getByRole('button', { name: 'Casa do Ipê' }).click();
    await page.getByRole('button', { name: 'Financeiro', exact: true }).click();
    const list = page.getByRole('region', { name: 'Lançamentos da casa' });
    await expect(list.getByRole('listitem')).toHaveCount(3);
    await expect(list.getByText(/Individual · Lia/)).toHaveCount(2);
    await expect(list.getByText(/Compartilhada · Lia/)).toBeVisible();
    await expect(list.getByText(/Sem vencimento · fora do resumo do mês/)).toBeVisible();
    const filter = page.getByLabel('Vencimento no mês');
    await filter.fill('2027-02');
    await expect(list.getByRole('listitem')).toHaveCount(1);
    await expect(list.getByRole('button', { name: 'Internet' })).toBeVisible();
    await expect(list.getByRole('button', { name: 'Farmácia' })).toHaveCount(0);
    expect(months).toContain('2027-02');
    await filter.fill('2027-04');
    await expect(list.getByText('Nenhuma despesa com vencimento no mês selecionado.')).toBeVisible();
    await page.getByRole('button', { name: 'Mostrar todos os meses' }).click();
    await expect(list.getByRole('listitem')).toHaveCount(3);
    if (process.env.FINANCE_VISUAL_DIR) await page.screenshot({ path: process.env.FINANCE_VISUAL_DIR + '/financeiro-lista-' + width + '.png' });
    if (width === 1440) await page.getByRole('button', { name: 'Trocar de casa' }).click();
    else {
      await page.getByRole('button', { name: 'Módulos', exact: true }).click();
      await page.getByRole('button', { name: 'Suas casas' }).click();
    }
    await page.getByRole('button', { name: 'Casa do Mar' }).click();
    await page.getByRole('button', { name: 'Financeiro', exact: true }).click();
    await expect(list.getByRole('button', { name: 'Água' })).toBeVisible();
    await expect(list.getByRole('button', { name: 'Energia' })).toHaveCount(0);
    await expect(filter).toHaveValue('');
  });
}
