import { expect, test } from '@playwright/test';

const identity = {
  userId: '3e0a6c03-877f-4694-9359-0c3bca649e07',
  displayName: 'Moradora de teste',
  csrfToken: 'token-de-teste',
};

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/houses', route => route.fulfill({ json: [] }));
});

test('entra pelo OIDC e encerra a sessão com CSRF', async ({ page }) => {
  let authenticated = false;
  await page.route('**/api/v1/session', route => route.fulfill(authenticated
    ? { json: identity }
    : { status: 401 },
  ));
  await page.route('**/oauth2/authorization/house-manager', route => {
    authenticated = true;
    return route.fulfill({ status: 302, headers: { location: '/' } });
  });
  await page.route('**/api/v1/session/logout', route => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().headers()['x-csrf-token']).toBe(identity.csrfToken);
    authenticated = false;
    return route.fulfill({ status: 204 });
  });

  await page.goto('/');
  const signIn = page.getByRole('link', { name: 'Entrar' });
  await expect(signIn).toBeVisible();
  if (process.env.LOGIN_SCREENSHOT) await page.screenshot({ path: process.env.LOGIN_SCREENSHOT });
  await signIn.click();
  await expect(page.getByRole('heading', { name: 'Olá, Moradora de teste' })).toBeVisible();
  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(signIn).toBeVisible();
  await page.reload();
  await expect(signIn).toBeVisible();
});

test('permite repetir a consulta quando a API fica indisponível', async ({ page }) => {
  let available = false;
  await page.route('**/api/v1/session', route => route.fulfill({ status: available ? 401 : 503 }));

  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Não foi possível consultar');
  available = true;
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(page.getByRole('link', { name: 'Entrar' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('recarregar após a expiração volta para a tela Entrar', async ({ page }) => {
  let authenticated = true;
  await page.route('**/api/v1/session', route => route.fulfill(authenticated
    ? { json: identity }
    : { status: 401 },
  ));

  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Sair' })).toBeVisible();
  authenticated = false;
  await page.reload();
  await expect(page.getByRole('link', { name: 'Entrar' })).toBeVisible();
});
