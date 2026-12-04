import { expect, test } from '@playwright/test';

const house = { id: '11111111-1111-1111-1111-111111111111', name: 'Casa do Ipê', version: 1 };
const invitation = '22222222-2222-2222-2222-222222222222';
const identity = { userId: '123', displayName: 'Alex Teste', csrfToken: 'csrf-convite' };

async function visual(page, name) {
  if (process.env.MEMBER_VISUAL_DIR) {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: process.env.MEMBER_VISUAL_DIR + '/' + name + '.png' });
  }
}

test('envia convite no papel selecionado e volta à lista de moradores', async ({ page }) => {
  let sent = 0;
  await page.routeWebSocket('**/ws', () => {});
  await page.route('**/api/v1/session', route => route.fulfill({ json: identity }));
  await page.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
  await page.route('**/api/v1/houses/' + house.id, route => route.fulfill({
    json: house, headers: { 'X-House-Can-Edit': 'true' },
  }));
  await page.route('**/api/v1/houses/' + house.id + '/members', route => route.fulfill({
    json: [{ userId: identity.userId, displayName: identity.displayName, role: 'CREATOR_RESIDENT' }],
  }));
  await page.route('**/api/v1/houses/' + house.id + '/invitations', route => {
    expect(route.request().headers()['x-csrf-token']).toBe(identity.csrfToken);
    expect(route.request().postDataJSON()).toEqual({ recipientEmail: 'lia@example.test', role: 'VISITOR' });
    sent += 1;
    return route.fulfill({ status: 201, json: { id: invitation, status: 'PENDING' } });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Moradores', exact: true }).click();
  await expect(page.getByText('Alex Teste', { exact: true })).toBeVisible();
  await visual(page, 'moradores-lista');
  await page.getByRole('button', { name: 'Convidar morador' }).click();
  await expect(page.getByRole('heading', { name: 'Convidar morador' })).toBeVisible();
  await visual(page, 'moradores-convidar');
  await page.getByRole('button', { name: 'Enviar convite' }).click();
  await expect(page.getByRole('alert')).toContainText('Informe um e-mail válido');
  expect(sent).toBe(0);
  await page.getByLabel('E-mail da pessoa').fill('lia@example.test');
  await page.getByLabel('Papel inicial').selectOption('VISITOR');
  await page.getByRole('button', { name: 'Enviar convite' }).click();
  await expect(page.getByRole('heading', { name: 'Convite enviado' })).toBeVisible();
  await visual(page, 'moradores-enviado');
  await page.getByRole('button', { name: 'Voltar a moradores' }).click();
  await expect(page.getByRole('heading', { name: 'Moradores' })).toBeVisible();
  expect(sent).toBe(1);
});

for (const action of ['accept', 'decline']) {
  test(`preserva o link durante o login e responde ao convite: ${action}`, async ({ page }) => {
    let authenticated = false;
    await page.routeWebSocket('**/ws', () => {});
    await page.route('**/api/v1/session', route => route.fulfill(authenticated ? { json: identity } : { status: 401 }));
    await page.route('**/oauth2/authorization/house-manager', route => {
      authenticated = true;
      return route.fulfill({ status: 302, headers: { location: '/' } });
    });
    await page.route('**/api/v1/houses', route => route.fulfill({ json: [] }));
    await page.route('**/api/v1/invitations/' + invitation, route => route.fulfill({
      json: { houseName: house.name, senderName: 'Alex', role: 'RESIDENT' },
    }));
    await page.route('**/api/v1/invitations/' + invitation + '/' + action, route => {
      expect(route.request().headers()['x-csrf-token']).toBe(identity.csrfToken);
      return route.fulfill(action === 'accept' ? { json: { role: 'RESIDENT' } } : { status: 204 });
    });

    await page.goto('/?invite=' + invitation);
    await page.getByRole('link', { name: 'Entrar' }).click();
    await expect(page.getByRole('heading', { name: 'Você recebeu um convite' })).toBeVisible();
    if (action === 'accept') await visual(page, 'moradores-aceitar');
    await page.getByRole('button', { name: action === 'accept' ? 'Aceitar convite' : 'Recusar convite' }).click();
    if (action === 'decline') {
      await expect(page.getByRole('heading', { name: 'Convite recusado' })).toBeVisible();
      await visual(page, 'moradores-recusado');
      await page.getByRole('button', { name: 'Voltar às minhas casas' }).click();
    }
    await expect(page.getByRole('heading', { name: 'Suas casas' })).toBeVisible();
  });
}
