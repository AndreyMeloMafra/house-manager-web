import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test('edita tarefa existente e preserva o rascunho após falha em ' + width + 'px', async ({ page }) => {
    const house = { id: 'casa', name: 'Casa do Ipê', version: 1 };
    const member = { userId: 'owner', displayName: 'André', role: 'CREATOR_RESIDENT' };
    const path = '**/api/v1/houses/casa';
    let item = { id: 'tarefa', title: 'Limpar fogão', room: 'Cozinha', description: 'Grade', version: 1,
      status: 'OPEN', assigneeIds: ['owner'], repeatEveryDays: 5, nextDueOn: '2027-01-15' };
    let attempts = 0;
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.routeWebSocket('**/ws', () => {});
    await page.route('**/api/v1/session', route => route.fulfill({ json: { ...member, csrfToken: 'test' } }));
    await page.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
    await page.route(path, route => route.fulfill({ json: house, headers: { 'X-House-Can-Edit': 'true' } }));
    await page.route(path + '/members', route => route.fulfill({ json: [member] }));
    await page.route(path + '/tasks?scope=*', route => route.fulfill({ json: [item] }));
    await page.route(path + '/tasks/tarefa', route => {
      expect(route.request().method()).toBe('PATCH');
      expect(route.request().headers()['if-match']).toBe('"1"');
      expect(route.request().headers()['x-csrf-token']).toBe('test');
      const input = route.request().postDataJSON();
      expect(input).toEqual({ title: 'Limpar banheiros', assigneeIds: [], room: null, description: 'Grade',
        dueOn: '2027-01-20', repeatEveryDays: null });
      if (++attempts === 1) return route.fulfill({ status: 500, json: { detail: 'Falha ao salvar.' } });
      const { dueOn, ...fields } = input;
      item = { ...item, ...fields, version: 2, nextDueOn: dueOn };
      return route.fulfill({ json: item });
    });

    await page.goto('/');
    await page.getByRole('button', { name: 'Tarefas', exact: true }).click();
    await page.getByRole('button', { name: 'Limpar fogão', exact: true }).click();
    const edit = page.getByRole('button', { name: 'Editar tarefa' });
    await edit.click();
    await expect(page.getByLabel('Nome da tarefa')).toHaveValue('Limpar fogão');
    await expect(page.getByLabel('Ambiente')).toHaveValue('Cozinha');
    await expect(page.getByLabel('Intervalo em dias')).toHaveValue('5');
    await expect(page.getByLabel('Prazo · opcional')).toHaveValue('2027-01-15');
    await expect(page.getByRole('checkbox', { name: 'André' })).toBeChecked();
    await page.getByLabel('Nome da tarefa').fill('Descartar');
    await page.getByRole('button', { name: 'Cancelar edição' }).click();
    expect(attempts).toBe(0);
    await edit.click();
    await expect(page.getByLabel('Nome da tarefa')).toHaveValue('Limpar fogão');
    await page.getByLabel('Nome da tarefa').fill('Limpar banheiros');
    await page.getByLabel('Ambiente').clear();
    await page.getByLabel('Frequência').selectOption('');
    await page.getByLabel('Prazo · opcional').fill('2027-01-20');
    await page.getByRole('checkbox', { name: 'André' }).uncheck();
    const save = page.getByRole('button', { name: 'Salvar alterações' });
    await save.click();
    await expect(page.getByRole('alert')).toHaveText('Falha ao salvar.');
    await expect(page.getByLabel('Nome da tarefa')).toHaveValue('Limpar banheiros');
    await save.click();
    await expect(page.getByText('Tarefa atualizada.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Limpar banheiros', exact: true })).toBeVisible();
    await expect(page.getByRole('listitem')).toHaveCount(1);
  });
}
