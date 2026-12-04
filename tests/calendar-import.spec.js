import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test('confirma somente eventos selecionados com visibilidade individual em ' + width + 'px', async ({ page }) => {
    const house = { id: 'house', name: 'Casa do Ipê', version: 1 };
    const path = '**/api/v1/houses/house';
    const candidates = [
      { id: 'a', title: 'Cerâmica', allDay: true, startsOn: '2026-12-05', endsOnExclusive: '2026-12-06', alreadyImported: false },
      { id: 'b', title: 'Encontro', allDay: true, startsOn: '2026-12-06', endsOnExclusive: '2026-12-07', alreadyImported: false },
      { id: 'c', title: 'Já existente', allDay: true, startsOn: '2026-12-05', endsOnExclusive: '2026-12-06', alreadyImported: true },
    ];
    let events = [];
    let confirms = 0;
    await page.setViewportSize({ width, height: 844 });
    await page.clock.setFixedTime(new Date('2026-12-03T14:00:00Z'));
    await page.routeWebSocket('**/ws', () => {});
    await page.route('**/api/v1/session', route => route.fulfill({ json: { userId: 'owner', displayName: 'Lia', csrfToken: 'test' } }));
    await page.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
    await page.route(path, route => route.fulfill({ json: house, headers: { 'X-House-Can-Edit': 'true' } }));
    await page.route(path + '/members', route => route.fulfill({ json: [] }));
    await page.route(path + '/calendar/events?*', route => route.fulfill({ json: events,
      headers: { 'X-House-Time-Zone': 'America/Fortaleza' } }));
    await page.route(path + '/calendar/imports/previews', route => {
      expect(route.request().headers()['content-type']).toContain('multipart/form-data');
      expect(route.request().headers()['x-csrf-token']).toBe('test');
      expect(route.request().postData()).toContain('2026-11-30');
      return route.fulfill({ status: 201, json: { id: 'preview', source: 'ICAL', weekStart: '2026-11-30', candidates } });
    });
    await page.route(path + '/calendar/imports/previews/preview/confirm', route => {
      expect(route.request().postDataJSON()).toEqual({ selected: [{ candidateId: 'a', visibility: 'HOUSEHOLD' }] });
      confirms++;
      events = [{ ...candidates[0], visibility: 'HOUSEHOLD', createdBy: 'owner' }];
      return route.fulfill({ json: { imported: events, alreadyImportedCandidateIds: [] } });
    });

    await page.goto('/');
    await page.getByRole('button', { name: 'Agenda', exact: true }).click();
    await page.getByRole('button', { name: 'Importar compromissos' }).click();
    await expect(page.getByRole('button', { name: /Google Agenda/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Microsoft Outlook/ })).toBeVisible();
    await page.getByRole('button', { name: /Arquivo .ics/ }).click();
    await page.getByLabel('Arquivo iCalendar').setInputFiles({
      name: 'agenda.ics', mimeType: 'text/calendar', buffer: Buffer.from('BEGIN:VCALENDAR\nEND:VCALENDAR'),
    });
    await page.getByRole('button', { name: 'Conferir compromissos' }).click();
    await expect(page.getByRole('heading', { name: 'Selecionar compromissos' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Salvar 0 compromissos' })).toBeDisabled();
    await expect(page.getByRole('checkbox', { name: /Já existente/ })).toBeDisabled();
    await page.getByRole('checkbox', { name: /Cerâmica/ }).check();
    const visibility = page.getByRole('group', { name: 'Visibilidade de Cerâmica' });
    await expect(visibility.getByRole('button', { name: 'Pessoal' })).toHaveAttribute('aria-pressed', 'true');
    await visibility.getByRole('button', { name: 'Compartilhado' }).click();
    if (process.env.AGENDA_VISUAL_DIR) {
      await page.screenshot({ path: process.env.AGENDA_VISUAL_DIR + '/importar-agenda-' + width + '.png' });
    }
    expect(confirms).toBe(0);
    await page.getByRole('button', { name: 'Salvar 1 compromisso' }).click();
    await expect(page.getByRole('button', { name: /Cerâmica/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Encontro/ })).toHaveCount(0);
    expect(confirms).toBe(1);
  });
}

test('retorna da autorização e consulta o calendário conectado', async ({ page }) => {
  const path = '**/api/v1/houses/house';
  const house = { id: 'house', name: 'Casa do Ipê', version: 1 };
  let disconnected = false;
  await page.routeWebSocket('**/ws', () => {});
  await page.route('**/api/v1/session', route => route.fulfill({ json: { userId: 'owner', displayName: 'Lia', csrfToken: 'test' } }));
  await page.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
  await page.route(path, route => route.fulfill({ json: house, headers: { 'X-House-Can-Edit': 'true' } }));
  await page.route(path + '/members', route => route.fulfill({ json: [] }));
  await page.route(path + '/calendar/events?*', route => route.fulfill({ json: [] }));
  await page.route(path + '/calendar/connections', route => route.fulfill({
    json: [{ id: 'connection', provider: 'GOOGLE', status: 'CONNECTED' }],
  }));
  await page.route(path + '/calendar/connections/connection/calendars', route => route.fulfill({ json: [{ id: 'agenda', title: 'Principal' }] }));
  await page.route(path + '/calendar/connections/connection', route => {
    expect(route.request().method()).toBe('DELETE');
    disconnected = true;
    return route.fulfill({ status: 204 });
  });

  await page.goto('/?calendarImport=house&calendarProvider=GOOGLE&calendarAuthorization=ok');
  await expect(page.getByRole('heading', { name: 'Importar compromissos' })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Principal' })).toBeAttached();
  await page.getByRole('button', { name: 'Desconectar calendário' }).click();
  await expect(page.getByRole('button', { name: 'Conectar com acesso de leitura' })).toBeVisible();
  expect(disconnected).toBe(true);
});
