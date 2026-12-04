import { expect, test } from '@playwright/test';

const house = { id: '11111111-1111-1111-1111-111111111111', name: 'Casa do Ipê', version: 1 };
const members = [
  { userId: 'owner', displayName: 'André', role: 'CREATOR_RESIDENT' },
  { userId: 'resident', displayName: 'Lia', role: 'RESIDENT' },
  { userId: 'guest', displayName: 'Visita', role: 'VISITOR' },
];

for (const width of [390, 1440]) {
  test('cadastra e consulta tarefas em ' + width + 'px', async ({ page, context }) => {
    const recurring = width === 1440;
    const observer = await context.newPage();
    const sockets = new Set();
    const tasks = [];
    const endpoint = '**/api/v1/houses/' + house.id + '/tasks';
    for (const [client, member] of [[page, members[0]], [observer, members[1]]]) {
      await client.setViewportSize({ width, height: recurring ? 1000 : 844 });
      await client.routeWebSocket('**/ws', socket => {
        socket.onMessage(message => {
          if (message !== 'ping' && JSON.parse(message).type === 'subscribe') {
            sockets.add(socket);
            socket.send(JSON.stringify({ type: 'subscribed', houseId: house.id }));
          }
        });
      });
      await client.route('**/api/v1/session', route => route.fulfill({ json: { ...member, csrfToken: 'teste' } }));
      await client.route('**/api/v1/houses', route => route.fulfill({ json: [house] }));
      await client.route('**/api/v1/houses/' + house.id, route => route.fulfill({
        json: house, headers: { 'X-House-Can-Edit': 'true' },
      }));
      await client.route('**/api/v1/houses/' + house.id + '/members', route => route.fulfill({ json: members }));
      await client.route(endpoint + '?scope=*', route => {
        const scope = new URL(route.request().url()).searchParams.get('scope');
        const assigned = task => scope === 'MINE' ? task.assigneeIds.includes(member.userId)
          : scope === 'UNASSIGNED' ? task.assigneeIds.length === 0 : true;
        return route.fulfill({ json: tasks.filter(assigned) });
      });
      await client.goto('/');
      await client.getByRole('button', { name: 'Tarefas', exact: true }).click();
      await expect(client.getByText('Nenhuma tarefa pendente nesta casa.')).toBeVisible();
    }

    await expect.poll(() => sockets.size).toBe(2);
    const title = recurring ? 'Limpar o fogão' : 'Organizar a despensa';
    const expected = recurring ? {
      title, assigneeIds: ['owner', 'resident'], room: 'Cozinha',
      description: 'Limpar também a grade', repeatEveryDays: 5, dueOn: '2027-01-03',
    } : { title, assigneeIds: [] };
    await page.route(endpoint, route => {
      expect(route.request().method()).toBe('POST');
      expect(route.request().headers()['x-csrf-token']).toBe('teste');
      expect(route.request().postDataJSON()).toEqual(expected);
      const { dueOn, ...data } = expected;
      const result = { ...data, nextDueOn: dueOn, id: 'task-1', version: 1, status: 'OPEN' };
      tasks.push(result);
      for (const socket of sockets) socket.send(JSON.stringify({
        type: 'invalidate', eventId: 'task-1', eventType: 'task.created', houseId: house.id,
      }));
      return route.fulfill({ status: 201, json: result });
    });

    if (recurring) await observer.getByRole('button', { name: 'Minhas tarefas' }).click();
    await page.getByRole('button', { name: 'Criar tarefa', exact: true }).click();
    await page.getByLabel('Nome da tarefa').fill(title);
    await expect(page.getByText('Visita', { exact: true })).toHaveCount(0);
    if (recurring) {
      await page.getByLabel('Ambiente').fill('Cozinha');
      await page.getByLabel('Frequência').selectOption('custom');
      await page.getByLabel('Intervalo em dias').fill('0');
      await page.getByRole('button', { name: 'Criar tarefa', exact: true }).click();
      expect(tasks).toHaveLength(0);
      await page.getByLabel('Intervalo em dias').fill('5');
      await page.getByText('André', { exact: true }).last().click();
      await page.getByText('Lia', { exact: true }).click();
      await page.getByText('Lia', { exact: true }).click();
      await page.getByText('Lia', { exact: true }).click();
      await page.getByLabel('Observação').fill('Limpar também a grade');
      await page.getByRole('button', { name: 'Adicionar prazo' }).click();
      await page.getByLabel('Prazo · opcional').fill('2027-01-03');
    }
    if (process.env.TASK_VISUAL_DIR) {
      await page.screenshot({ path: process.env.TASK_VISUAL_DIR + '/criar-tarefa-' + width + '.png' });
    }
    await page.getByRole('button', { name: 'Criar tarefa', exact: true }).click();
    await expect(page.getByText('Tarefa criada.', { exact: true })).toHaveText('Tarefa criada.');
    await expect(observer.getByText(title, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: recurring ? 'Minhas tarefas' : 'Sem responsável' }).click();
    await expect(page.getByText(title, { exact: true })).toBeVisible();
  });
}
