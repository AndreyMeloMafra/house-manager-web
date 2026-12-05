import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });

test('publica a marca na tela de entrada e os ícones de iOS e Android', async ({ page }) => {
  await page.route('**/api/v1/session', route => route.fulfill({ status: 401 }));
  await page.goto('/');
  await expect(page.locator('.app-brand-mark img')).toBeVisible();
  await expect.poll(() => page.locator('.app-brand-mark img').evaluate(image => image.naturalWidth)).toBe(192);
  const appleIcon = await page.locator('link[rel=apple-touch-icon]').getAttribute('href');
  expect((await page.request.get(appleIcon)).ok()).toBe(true);
  const manifestPath = await page.locator('link[rel=manifest]').getAttribute('href');
  const manifest = await (await page.request.get(manifestPath)).json();
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons.map(icon => icon.sizes)).toEqual(['192x192', '512x512']);
  for (const icon of manifest.icons) expect((await page.request.get(icon.src)).ok()).toBe(true);
  const viewport = await page.locator('meta[name=viewport]').getAttribute('content');
  expect(viewport).toContain('viewport-fit=cover');
  expect(viewport).not.toMatch(/user-scalable|maximum-scale/);
});

test('mantém a barra coerente e controles legíveis ao focar um formulário', async ({ page }) => {
  const house = { id: 'house', name: 'Casa do Ipê', version: 1 };
  const path = '**/api/v1/houses/house';
  await page.routeWebSocket('**/ws', () => {});
  await page.route('**/api/v1/session', route => route.fulfill({ json: { userId: 'owner', displayName: 'Lia', csrfToken: 'test' } }));
  await page.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
  await page.route(path, route => route.fulfill({ json: house, headers: { 'X-House-Can-Edit': 'true' } }));
  await page.route(path + '/members', route => route.fulfill({ json: [] }));
  await page.route(path + '/shopping-items*', route => route.fulfill({ json: [] }));
  await page.route(path + '/tasks*', route => route.fulfill({ json: [] }));
  await page.route(path + '/dashboard', route => route.fulfill({ json: { shoppingPending: 0, tasksOpen: 0 } }));
  await page.route(path + '/calendar/events?*', route => route.fulfill({ json: [] }));

  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Navegação da casa' });
  const labels = ['Início', 'Compras', 'Tarefas', 'Moradores', 'Módulos'];
  await expect(nav.getByRole('button')).toHaveText(labels);
  const modulesIcon = nav.getByRole('button', { name: 'Módulos' }).locator('img');
  await expect(modulesIcon).toHaveAttribute('src', /navigation-modules|data:image\/svg/);
  expect(await modulesIcon.getAttribute('src')).not.toBe(
    await nav.getByRole('button', { name: 'Início' }).locator('img').getAttribute('src'));
  await expect.poll(() => modulesIcon.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
  await expect(nav.getByRole('button', { name: 'Módulos' })).toHaveAttribute('aria-current', 'page');
  await nav.getByRole('button', { name: 'Início' }).click();
  await expect(nav.getByRole('button', { name: 'Início' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { name: 'Visão da casa' })).toBeVisible();
  for (const name of ['Compras', 'Tarefas', 'Moradores']) {
    await nav.getByRole('button', { name, exact: true }).click();
    await expect(nav.getByRole('button')).toHaveText(labels);
    await expect(nav.getByRole('button', { name, exact: true })).toHaveAttribute('aria-current', 'page');
  }

  await nav.getByRole('button', { name: 'Módulos' }).click();
  await page.getByRole('button', { name: 'Agenda', exact: true }).click();
  await expect(nav.getByRole('button', { name: 'Módulos' })).toHaveAttribute('aria-current', 'page');
  await page.getByRole('button', { name: 'Novo compromisso' }).click();
  const title = page.getByLabel('Título');
  const scaleBefore = await page.evaluate(() => visualViewport.scale);
  await title.focus();
  await expect(title).toBeFocused();
  await expect(title).toHaveCSS('font-size', '16px');
  await expect(page.getByLabel('Data', { exact: true })).toHaveCSS('font-size', '16px');
  await expect(page.getByLabel('Início', { exact: true })).toHaveCSS('font-size', '16px');
  expect(await page.evaluate(() => visualViewport.scale)).toBeCloseTo(scaleBefore);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
