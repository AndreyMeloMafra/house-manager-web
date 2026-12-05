import { expect, test } from '@playwright/test';

test('confere e importa uma planilha de mercado com prazo padrão', async ({ page }) => {
  const house = { id: 'house-1', name: 'Casa do Ipê', version: 1 };
  const base = '**/api/v1/houses/' + house.id;
  await page.routeWebSocket('**/ws', () => {});
  await page.route('**/api/v1/session', route => route.fulfill({ json: { userId: 'owner', displayName: 'André', csrfToken: 'teste' } }));
  await page.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
  await page.route(base, route => route.fulfill({ json: house, headers: { 'X-House-Can-Edit': 'true' } }));
  await page.route(base + '/shopping-items', route => route.fulfill({ json: [] }));
  await page.route(base + '/shopping-items/imports', route => {
    expect(route.request().postData()).toMatch(/name="defaultDays"\r\n\r\n7/);
    return route.fulfill({ json: { id: 'preview-1', valid: 1, rejected: 0, ignored: 0, rows: [
      { line: 2, status: 'VÁLIDA', item: { name: 'Café', recurring: true, replenishmentDays: 7 }, purchaseStatus: 'PURCHASED' },
    ] } });
  });
  await page.route(base + '/shopping-items/imports/preview-1/confirm', route =>
    route.fulfill({ json: { imported: 1, rejected: 0, ignored: 0 } }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Compras', exact: true }).click();
  await page.getByRole('button', { name: 'Importar itens' }).click();
  await expect(page.getByRole('button', { name: 'Conferir planilha' })).toBeDisabled();
  await page.getByLabel('Selecionar planilha CSV').setInputFiles({
    name: 'mercado.csv', mimeType: 'text/csv',
    buffer: Buffer.from('Item;Recorrente?;Status de compra\nCafé;Sim;Comprado'),
  });
  await expect(page.getByText('mercado.csv')).toBeVisible();
  await page.getByLabel('Prazo padrão para recorrentes').fill('7');
  await page.getByRole('button', { name: 'Conferir planilha' }).click();
  await expect(page.getByText('Reposição em 7 dia(s) · Comprado')).toBeVisible();
  await page.getByRole('button', { name: 'Importar linhas válidas' }).click();
  await expect(page.getByRole('status')).toContainText('1 importada(s)');
});
