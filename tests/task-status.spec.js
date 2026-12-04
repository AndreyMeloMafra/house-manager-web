import { expect, test } from '@playwright/test';

test('separa, conta e move tarefas entre as seções após concluir e desfazer', async ({ page }) => {
  const house = { id: 'house-1', name: 'Casa do Ipê', version: 1 };
  const actor = { userId: 'owner', displayName: 'André', role: 'CREATOR_RESIDENT' };
  const path = '**/api/v1/houses/house-1';
  const dueFirst = { id: 'primeira', title: 'Varrer', assigneeIds: [], nextDueOn: '2027-01-03', version: 1, status: 'OPEN' };
  let item = { id: 'tarefa', title: 'Arrumar armário', assigneeIds: [], version: 1, status: 'OPEN' };
  const completion = { id: 'realizacao', taskId: item.id, completedOn: '2027-01-05', completedBy: actor.userId };
  await page.clock.setFixedTime(new Date('2027-01-05T14:00:00Z'));
  await page.routeWebSocket('**/ws', () => {});
  await page.route('**/api/v1/session', route => route.fulfill({ json: { ...actor, csrfToken: 'teste' } }));
  await page.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
  await page.route(path, route => route.fulfill({ json: house, headers: { 'X-House-Can-Edit': 'true' } }));
  await page.route(path + '/members', route => route.fulfill({ json: [actor] }));
  await page.route(path + '/tasks?scope=*', route => {
    const scope = new URL(route.request().url()).searchParams.get('scope');
    return route.fulfill({ json: scope === 'MINE' ? [] : [dueFirst, item] });
  });
  await page.route(path + '/tasks/tarefa/completions', route => {
    item = { ...item, status: 'COMPLETED', version: 2, lastCompletedOn: completion.completedOn, lastCompletionId: completion.id };
    return route.fulfill({ status: 201, json: completion });
  });
  await page.route(path + '/tasks/tarefa/completions/realizacao/reopen', route => {
    item = { ...item, status: 'OPEN', version: 3, lastCompletedOn: undefined, lastCompletionId: undefined };
    return route.fulfill({ json: item });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Tarefas', exact: true }).click();
  const pending = page.getByRole('region', { name: /^Tarefas a fazer/ });
  const done = page.getByRole('region', { name: /^Tarefas concluídas/ });
  await expect(pending.getByRole('heading')).toHaveText('Tarefas a fazer 2');
  await expect(pending.getByRole('listitem').first()).toContainText('Varrer');
  await expect(done.getByRole('heading')).toHaveText('Tarefas concluídas 0');
  await expect(done.getByText('Nenhuma tarefa concluída nesta lista.')).toBeVisible();

  await pending.getByRole('button', { name: 'Concluir Arrumar armário hoje' }).click();
  await page.getByRole('button', { name: 'Voltar às tarefas' }).click();
  await expect(pending.getByRole('heading')).toHaveText('Tarefas a fazer 1');
  await expect(pending.getByText(item.title, { exact: true })).toHaveCount(0);
  await expect(done.getByRole('heading')).toHaveText('Tarefas concluídas 1');
  await done.getByRole('button', { name: item.title, exact: true }).click();
  await page.getByRole('button', { name: 'Desfazer última conclusão' }).click();
  await expect(pending.getByRole('heading')).toHaveText('Tarefas a fazer 2');
  await expect(done.getByRole('heading')).toHaveText('Tarefas concluídas 0');
  await expect(pending.getByRole('listitem').last()).toContainText(item.title);
  await page.getByRole('button', { name: 'Minhas tarefas' }).click();
  await expect(pending.getByText('Nenhuma tarefa pendente atribuída a você.')).toBeVisible();
  await expect(done.getByText('Nenhuma tarefa concluída nesta lista.')).toBeVisible();
});
