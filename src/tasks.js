const taskPath = houseId => '/api/v1/houses/' + encodeURIComponent(houseId) + '/tasks';

async function request(path, options) {
  const response = await fetch(path, options);
  if (response.status === 401) return null;
  if (response.ok) return response;
  const problem = await response.json().catch(() => null);
  throw Object.assign(new Error(problem?.detail || 'Não foi possível concluir a operação de tarefas.'), { status: response.status });
}

export async function loadTasks(houseId, scope, signal) {
  const response = await request(taskPath(houseId) + '?scope=' + encodeURIComponent(scope), { signal });
  if (!response) return null;
  return { items: await response.json(), timeZone: response.headers.get('X-House-Time-Zone') || 'America/Fortaleza' };
}

export async function createTask(houseId, data, csrfToken) {
  const response = await request(taskPath(houseId), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
    body: JSON.stringify(data),
  });
  return response ? response.json() : null;
}
