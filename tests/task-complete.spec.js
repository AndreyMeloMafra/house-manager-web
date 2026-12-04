import { expect, test } from '@playwright/test';

for (const { width, quick } of [{ width: 390 }, { width: 1440 }, { width: 390, quick: true }]) {
  test((quick ? 'conclui pelo checkbox' : 'conclui pelo formulário') + ' e reabre tarefa em ' + width + 'px', async ({ page }) => {
    const weekly = width === 1440;
    const house = { id: '11111111-1111-1111-1111-111111111111', name: 'Casa do Ipê', version: 1 };
    const actor = { userId: 'owner', displayName: 'André', role: 'CREATOR_RESIDENT' };
    const member = { userId: 'resident', displayName: 'Lia', role: 'RESIDENT' };
    const initial = { id: 'task-1', title: 'Limpar o fogão', room: 'Cozinha', status: 'OPEN', version: 1,
      assigneeIds: ['resident'], repeatEveryDays: weekly ? 7 : undefined, nextDueOn: '2027-01-04' };
    let current = initial;
    const endpoint = '**/api/v1/houses/' + house.id;
    const completion = { id: 'completion-1', taskId: initial.id, completedOn: '2027-01-05', completedBy: 'owner',
      nextDueOn: weekly ? '2027-01-12' : undefined };
    await page.clock.setFixedTime(new Date('2027-01-06T02:00:00Z'));
    await page.setViewportSize({ width, height: weekly ? 1000 : 844 });
    await page.routeWebSocket('**/ws', socket => {
      socket.onMessage(message => {
        if (message !== 'ping' && JSON.parse(message).type === 'subscribe') {
          socket.send(JSON.stringify({ type: 'subscribed', houseId: house.id }));
        }
      });
    });
    await page.route('**/api/v1/session', route => route.fulfill({ json: { ...actor, csrfToken: 'teste' } }));
    await page.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
    await page.route(endpoint, route => route.fulfill({ json: house, headers: { 'X-House-Can-Edit': 'true' } }));
    await page.route(endpoint + '/members', route => route.fulfill({ json: [actor, member] }));
    await page.route(endpoint + '/tasks?scope=*', route => route.fulfill({ json: current.status === 'OPEN' ? [current] : [] }));
    let firstKey;
    await page.route(endpoint + '/tasks/task-1/completions', route => {
      expect(route.request().postDataJSON()).toEqual({ completedOn: '2027-01-05' });
      expect(route.request().headers()['x-csrf-token']).toBe('teste');
      expect(route.request().headers()['if-match']).toBe('"1"');
      const key = route.request().headers()['idempotency-key'];
      if (!firstKey) {
        expect(key).toBeTruthy();
        firstKey = key;
        return route.fulfill({ status: 500, json: { detail: 'Falha ao registrar a conclusão.' } });
      }
      expect(key).toBe(firstKey);
      current = { ...current, version: 2, status: weekly ? 'OPEN' : 'COMPLETED', nextDueOn: completion.nextDueOn,
        lastCompletionId: completion.id, lastCompletedOn: completion.completedOn };
      return route.fulfill({ status: 201, json: completion });
    });
    await page.route(endpoint + '/tasks/task-1/completions/completion-1/reopen', route => {
      expect(route.request().method()).toBe('POST');
      current = { ...initial, version: 3 };
      return route.fulfill({ json: current });
    });

    await page.goto('/');
    await page.getByRole('button', { name: 'Tarefas', exact: true }).click();
    const confirm = quick ? page.getByRole('button', { name: 'Concluir ' + initial.title + ' hoje' })
      : page.getByRole('button', { name: 'Confirmar conclusão' });
    if (!quick) {
      await page.getByRole('button', { name: initial.title, exact: true }).click();
      await expect(page.getByText('Lia', { exact: true })).toBeVisible();
      await expect(page.getByLabel('Data da realização')).toHaveValue('2027-01-05');
      if (weekly) await expect(page.locator('time')).toHaveText('12/01/2027');
    }
    await confirm.click();
    await expect(page.getByRole('alert')).toHaveText('Falha ao registrar a conclusão.');
    if (quick) await expect(page.getByRole('button', { name: initial.title, exact: true })).toBeVisible();
    await confirm.click();
    await expect(page.getByRole('heading', { name: 'Conclusão registrada' })).toBeVisible();
    if (weekly) await expect(page.getByText(/12\/01\/2027 · tarefa semanal/)).toBeVisible();
    else await expect(page.getByText('Tarefa eventual, sem nova data prevista.')).toBeVisible();
    if (process.env.TASK_VISUAL_DIR) {
      await page.screenshot({ path: process.env.TASK_VISUAL_DIR + '/conclusao-registrada-' + width + '.png' });
    }
    await page.getByRole('button', { name: 'Desfazer última conclusão' }).click();
    await expect(page.getByText('Conclusão desfeita.')).toBeVisible();
    await expect(page.getByRole('button', { name: initial.title, exact: true })).toBeVisible();
    await expect(page.locator('time[datetime="2027-01-04"]')).toBeVisible();
  });
}
