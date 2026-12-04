import { expect, test } from '@playwright/test';

const house = { id: '11111111-1111-1111-1111-111111111111', name: 'Casa do Ipê', version: 1 };
const original = { id: '22222222-2222-2222-2222-222222222222', recipientEmail: 'lia@exemplo.test', status: 'EXPIRED' };
const replacement = { ...original, id: '33333333-3333-3333-3333-333333333333', status: 'PENDING',
  expiresAt: new Date(Date.now() + 7 * 86400000).toISOString() };

for (const viewport of [{ width: 390, height: 844 }, { width: 1024, height: 712 }]) {
  test(`confirma e reenvia um convite em ${viewport.width}px`, async ({ page }) => {
    let invitations = [original];
    let requests = 0;
    await page.setViewportSize(viewport);
    await page.routeWebSocket('**/ws', () => {});
    await page.route('**/api/v1/session', route => route.fulfill({
      json: { userId: '123', displayName: 'Moradora de teste', csrfToken: 'csrf-teste' },
    }));
    await page.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
    await page.route('**/api/v1/houses/' + house.id, route => route.fulfill({
      json: house, headers: { 'X-House-Can-Edit': 'true' },
    }));
    await page.route('**/api/v1/houses/' + house.id + '/members', route => route.fulfill({ json: [] }));
    await page.route('**/api/v1/houses/' + house.id + '/invitations', route => route.fulfill({ json: invitations }));
    await page.route('**/api/v1/houses/' + house.id + '/invitations/' + original.id + '/resend', route => {
      expect(route.request().headers()['x-csrf-token']).toBe('csrf-teste');
      requests += 1;
      if (requests === 1) {
        return route.fulfill({ status: 500, json: { detail: 'Não foi possível enviar o convite por e-mail.' } });
      }
      invitations = [replacement, { ...original, status: 'SUPERSEDED' }];
      return route.fulfill({ status: 201, json: { ...replacement, recipientEmail: undefined } });
    });

    await page.goto('/');
    await page.getByRole('button', { name: 'Moradores', exact: true }).click();
    await page.getByRole('button', { name: 'Ver convites enviados' }).click();
    const expired = page.getByRole('button', { name: 'lia@exemplo.test Expirado' });
    await expect(expired).toBeVisible();
    await capture(page, 'convites-lista-' + viewport.width);
    await expired.click();
    await expect(page.getByText('O convite anterior perde a validade. O novo link vale por 7 dias.')).toBeVisible();
    await capture(page, 'convites-reenviar-' + viewport.width);
    await page.getByRole('button', { name: 'Voltar aos convites' }).click();
    expect(requests).toBe(0);
    await expired.click();
    const resend = page.getByRole('button', { name: 'Reenviar convite' });
    await resend.click();
    await expect(page.getByRole('alert')).toContainText('Não foi possível enviar');
    await resend.click();
    await expect(page.getByRole('status')).toContainText('Convite reenviado.');
    await expect(page.getByRole('button', { name: /Expira em 7 dias/i })).toBeVisible();
    await expect(page.getByText('Substituído', { exact: true })).toBeVisible();
  });
}

async function capture(page, name) {
  if (!process.env.MEMBER_VISUAL_DIR) return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: process.env.MEMBER_VISUAL_DIR + '/' + name + '.png' });
}
