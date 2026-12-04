import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test('organiza a semana no fuso da casa e edita e exclui compromisso próprio em ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.clock.setFixedTime(new Date('2026-12-07T02:00:00Z'));
    const house = { id: 'house', name: 'Casa do Ipê', version: 1 };
    const owner = { userId: 'owner', displayName: 'Lia', role: 'CREATOR_RESIDENT', csrfToken: 'test' };
    const member = { userId: 'member', displayName: 'Caio', role: 'RESIDENT' };
    const path = '**/api/v1/houses/house';
    const otherEvent = { id: 'other', title: 'Almoço', visibility: 'HOUSEHOLD', createdBy: 'member',
      startsAt: '2026-12-06T15:30:00Z', endsAt: '2026-12-06T16:30:00Z', allDay: false };
    let ownEvent;
    let writes = 0;
    const weeks = [];
    await page.routeWebSocket('**/ws', () => {});
    await page.route('**/api/v1/session', route => route.fulfill({ json: owner }));
    await page.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
    await page.route(path, route => route.fulfill({ json: house, headers: { 'X-House-Can-Edit': 'true' } }));
    await page.route(path + '/members', route => route.fulfill({ json: [owner, member] }));
    await page.route(path + '/calendar/events*', route => {
      if (route.request().method() === 'GET') {
        const week = new URL(route.request().url()).searchParams.get('weekStart');
        weeks.push(week);
        return route.fulfill({ json: week === '2026-11-30' ? [otherEvent, ownEvent].filter(Boolean) : [],
          headers: { 'X-House-Time-Zone': 'America/Fortaleza' } });
      }
      expect(route.request().method()).toBe('POST');
      expect(route.request().headers()['x-csrf-token']).toBe('test');
      const data = route.request().postDataJSON();
      expect(data).toEqual({ title: 'Aula de cerâmica', startsAt: '2026-12-06T13:00:00.000Z',
        endsAt: '2026-12-06T14:00:00.000Z', visibility: 'PERSONAL', kind: 'Aula', participantIds: ['member'],
        recurrence: { frequency: 'WEEKLY', until: '2026-12-20' } });
      ownEvent = { ...data, id: 'owned', createdBy: owner.userId, allDay: false, recurrenceFrequency: 'WEEKLY', status: 'SCHEDULED' };
      writes++;
      return route.fulfill({ status: 201, json: ownEvent });
    });
    await page.route(path + '/calendar/events/owned', route => {
      writes++;
      if (route.request().method() === 'DELETE') {
        ownEvent = undefined;
        return route.fulfill({ status: 204 });
      }
      expect(route.request().method()).toBe('PATCH');
      const data = route.request().postDataJSON();
      if (data.status) expect(data).toEqual({ status: 'CANCELLED' });
      else {
        expect(data.title).toBe('Aula de pintura');
        expect(data.visibility).toBe('HOUSEHOLD');
      }
      ownEvent = { ...ownEvent, ...data };
      return route.fulfill({ json: ownEvent });
    });

    await page.goto('/');
    await page.getByRole('button', { name: 'Agenda', exact: true }).click();
    await page.getByRole('button', { name: /Almoço/ }).click();
    await expect(page.getByRole('button', { name: 'Editar compromisso' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Agenda', exact: true }).last().click();
    await page.getByRole('button', { name: 'Próxima semana' }).click();
    await expect(page.getByText('Nenhum compromisso nesta semana.')).toBeVisible();
    await page.getByRole('button', { name: 'Semana anterior' }).click();
    await page.getByRole('button', { name: 'Novo compromisso' }).click();
    await expect(page.getByRole('button', { name: 'Pessoal' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByLabel('Título').fill('Aula de cerâmica');
    await page.getByLabel('Data', { exact: true }).fill('2026-12-06');
    await page.getByLabel('Fim', { exact: true }).fill('09:00');
    await page.getByRole('button', { name: 'Salvar compromisso' }).click();
    await expect(page.getByRole('alert')).toHaveText('O fim deve ser posterior ao início.');
    await page.getByLabel('Fim', { exact: true }).fill('11:00');
    await page.getByLabel('Recorrência').selectOption('WEEKLY');
    await page.getByLabel('Repetir até').fill('2026-12-20');
    await page.getByText('Tipo e participantes · opcionais').click();
    await page.getByLabel('Tipo', { exact: true }).fill('Aula');
    await page.getByLabel('Caio').check();
    if (process.env.AGENDA_VISUAL_DIR) {
      await page.screenshot({ path: process.env.AGENDA_VISUAL_DIR + '/agenda-form-' + width + '.png' });
    }
    await page.getByRole('button', { name: 'Salvar compromisso' }).click();
    await expect(page.getByRole('button', { name: /Aula de cerâmica/ })).toBeVisible();
    if (process.env.AGENDA_VISUAL_DIR) {
      await page.screenshot({ path: process.env.AGENDA_VISUAL_DIR + '/agenda-semana-' + width + '.png' });
    }
    await page.getByRole('button', { name: /Aula de cerâmica/ }).click();
    await page.getByRole('button', { name: 'Editar compromisso' }).click();
    await page.getByLabel('Título').fill('Aula de pintura');
    await page.getByRole('button', { name: 'Compartilhado' }).click();
    await page.getByRole('button', { name: 'Salvar compromisso' }).click();
    await expect(page.getByRole('heading', { name: 'Aula de pintura' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar compromisso' }).click();
    await page.getByRole('button', { name: 'Confirmar cancelamento' }).click();
    await expect(page.getByText('Compromisso cancelado.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancelar compromisso' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Agenda', exact: true }).last().click();
    await page.getByRole('button', { name: /Aula de pintura.*Cancelado/ }).click();
    await page.getByRole('button', { name: 'Excluir compromisso' }).click();
    await page.getByRole('button', { name: 'Confirmar exclusão' }).click();
    await expect(page.getByText('Compromisso excluído.')).toBeVisible();
    await expect(page.getByRole('button', { name: /Aula de pintura/ })).toHaveCount(0);
    expect(weeks).toContain('2026-12-07');
    expect(weeks[0]).toBe('2026-11-30');
    expect(writes).toBe(4);
  });
}
