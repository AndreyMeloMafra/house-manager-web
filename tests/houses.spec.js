import { expect, test } from '@playwright/test';

const identity = {
  userId: '3e0a6c03-877f-4694-9359-0c3bca649e07',
  displayName: 'Moradora de teste',
  csrfToken: 'csrf-teste',
};

test('cria a primeira casa só com o nome e abre a casa ativa', async ({ page }) => {
  let houses = [];
  await page.route('**/api/v1/session', route => route.fulfill({ json: identity }));
  await page.route('**/api/v1/houses', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: houses });
    expect(route.request().headers()['x-csrf-token']).toBe(identity.csrfToken);
    const fields = route.request().postDataJSON();
    expect(fields).toEqual({ name: 'Casa do Ipê', street: '', number: '', complement: '' });
    const house = { id: 'e161d6a9-13e4-4ead-92a5-54bf97089a18', name: fields.name, version: 1 };
    houses = [house];
    return route.fulfill({ status: 201, json: house });
  });

  await page.route('**/api/v1/houses/*', route => route.fulfill({ json: houses[0] }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Criar casa' }).click();
  const name = page.getByRole('textbox', { name: 'Nome da casa' });
  await expect(name).toBeVisible();
  if (process.env.HOUSE_SCREENSHOT) await page.screenshot({ path: process.env.HOUSE_SCREENSHOT });
  await page.getByRole('button', { name: 'Criar casa' }).click();
  await expect(page.getByRole('alert')).toContainText('Informe o nome da casa');
  await expect(name).toBeFocused();
  await name.fill('Casa do Ipê');
  await page.getByRole('button', { name: 'Criar casa' }).click();
  await expect(page.getByText('Casa criada com sucesso.', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Casa do Ipê' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Casa do Ipê' })).toBeVisible();
});

for (const status of [409, 500]) {
  test(`mantém o formulário e informa a falha de cadastro ${status}`, async ({ page }) => {
    const message = status === 409 ? 'Já existe uma casa acessível com esse endereço.'
      : 'Não foi possível salvar a casa.';
    await page.route('**/api/v1/session', route => route.fulfill({ json: identity }));
    await page.route('**/api/v1/houses', route => route.request().method() === 'GET'
      ? route.fulfill({ json: [] })
      : route.fulfill({ status, json: { detail: message } }),
    );
    await page.goto('/');
    await page.getByRole('button', { name: 'Criar casa' }).click();
    const name = page.getByRole('textbox', { name: 'Nome da casa' });
    await name.fill('Casa do Ipê');
    await page.getByRole('button', { name: 'Criar casa' }).click();
    await expect(page.getByRole('alert')).toContainText(message);
    await expect(name).toHaveValue('Casa do Ipê');
    await expect(page.getByText('Casa criada com sucesso.')).toHaveCount(0);
  });
}
