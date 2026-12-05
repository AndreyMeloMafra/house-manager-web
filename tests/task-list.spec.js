import { expect, test } from '@playwright/test';

const houses = [
  { id: '11111111-1111-1111-1111-111111111111', name: 'Casa do Ipê', version: 1 },
  { id: '22222222-2222-2222-2222-222222222222', name: 'Casa do Mar', version: 1 },
];
const members = [
  { userId: 'owner', displayName: 'André', role: 'CREATOR_RESIDENT' },
  { userId: 'resident', displayName: 'Lia', role: 'RESIDENT' },
];
const task = (id, title, assigneeIds, nextDueOn) => ({ id, title, assigneeIds, nextDueOn, version: 1, status: 'OPEN' });

for (const width of [390, 1440]) {
  test('consulta os filtros, recupera falhas e troca de casa em ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.clock.setFixedTime(new Date('2027-01-02T02:00:00Z'));
    const tasks = [
      task('1', 'Limpar o fogão', ['owner', 'resident'], '2027-01-01'),
      task('2', 'Trocar a roupa de cama', ['resident'], '2027-01-02'),
      task('3', 'Organizar a despensa', []),
    ];
    let socket;
    let fail = false;
    await page.routeWebSocket('**/ws', connection => {
      connection.onMessage(message => {
        if (message === 'ping') return;
        const { type, houseId } = JSON.parse(message);
        if (type !== 'subscribe') return;
        if (houseId === houses[0].id) socket = connection;
        connection.send(JSON.stringify({ type: 'subscribed', houseId }));
      });
    });
    await page.route('**/api/v1/session', route => route.fulfill({ json: { ...members[0], csrfToken: 'teste' } }));
    await page.route('**/api/v1/houses', route => route.fulfill({ json: houses }));
    for (const [i, house] of houses.entries()) {
      const path = '**/api/v1/houses/' + house.id;
      await page.route(path, route => route.fulfill({ json: house, headers: { 'X-House-Can-Edit': 'true' } }));
      await page.route(path + '/members', route => route.fulfill({ json: members }));
      await page.route(path + '/tasks?scope=*', route => {
        if (fail) return route.fulfill({ status: 503 });
        const scope = new URL(route.request().url()).searchParams.get('scope');
        const houseTasks = i === 0 ? tasks : [task('4', 'Varrer varanda', ['resident'])];
        const json = houseTasks.filter(item => scope === 'MINE' ? item.assigneeIds.includes('owner')
          : scope === 'UNASSIGNED' ? !item.assigneeIds.length : true);
        return route.fulfill({ json, headers: { 'X-House-Time-Zone': 'America/Manaus' } });
      });
    }

    await page.goto('/');
    await page.getByRole('button', { name: houses[0].name }).click();
    await page.getByRole('button', { name: 'Tarefas', exact: true }).click();
    await expect(page.getByRole('listitem')).toHaveCount(3);
    await expect(page.getByRole('img', { name: 'Em aberto' })).toHaveCount(3);
    await expect(page.locator('time[datetime="2027-01-01"]')).toHaveText('Hoje');
    await expect(page.getByText('André e Lia', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Minhas tarefas' }).click();
    await expect(page.getByRole('listitem')).toHaveCount(1);
    await expect(page.getByText('Limpar o fogão', { exact: true })).toBeVisible();
    await expect(page.getByText('Trocar a roupa de cama', { exact: true })).toHaveCount(0);
    if (process.env.TASK_VISUAL_DIR) {
      await page.screenshot({ path: process.env.TASK_VISUAL_DIR + '/consultar-tarefas-' + width + '.png' });
    }
    await page.getByRole('button', { name: 'Sem responsável' }).click();
    await expect(page.getByText('Organizar a despensa', { exact: true })).toBeVisible();
    await expect(page.getByRole('listitem')).toHaveCount(1);

    await expect.poll(() => Boolean(socket)).toBe(true);
    fail = true;
    socket.send(JSON.stringify({ type: 'invalidate', eventId: 'changed-task',
      eventType: 'task.created', houseId: houses[0].id }));
    await expect(page.getByRole('alert')).toContainText('lista pode estar desatualizada');
    await expect(page.getByText('Organizar a despensa', { exact: true })).toBeVisible();
    fail = false;
    await page.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(page.getByRole('alert')).toHaveCount(0);

    if (width === 1440) {
      await page.getByRole('button', { name: /Trocar de casa/ }).click();
    } else {
      await page.getByRole('button', { name: 'Módulos' }).click();
      await page.getByRole('button', { name: 'Suas casas' }).click();
    }
    await page.getByRole('button', { name: houses[1].name }).click();
    await page.getByRole('button', { name: 'Tarefas', exact: true }).click();
    await expect(page.getByText('Varrer varanda', { exact: true })).toBeVisible();
    await expect(page.getByText('Limpar o fogão', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Minhas tarefas' }).click();
    await expect(page.getByText('Nenhuma tarefa pendente atribuída a você.')).toBeVisible();
  });
}
