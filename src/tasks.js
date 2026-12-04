const taskPath = houseId => '/api/v1/houses/' + encodeURIComponent(houseId) + '/tasks';

async function request(path, options) {
  const response = await fetch(path, options);
  if (response.status === 401) return null;
  if (response.ok) return response;
  const problem = await response.json().catch(() => null);
  throw Object.assign(new Error(problem?.detail || 'Não foi possível concluir a operação de tarefas.'), { status: response.status });
}

export async function loadTasks(houseId, scope, signal) {
  const response = await request(taskPath(houseId) + '?scope=' + encodeURIComponent(scope) + '&status=ALL', { signal });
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

export async function completeTask(houseId, task, completedOn, key, csrfToken) {
  const response = await request(taskPath(houseId) + '/' + encodeURIComponent(task.id) + '/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken,
      'Idempotency-Key': key, 'If-Match': '"' + task.version + '"',
    },
    body: JSON.stringify({ completedOn }),
  });
  return response ? response.json() : null;
}

export async function reopenTask(houseId, taskId, completionId, csrfToken) {
  const path = taskPath(houseId) + '/' + encodeURIComponent(taskId)
    + '/completions/' + encodeURIComponent(completionId) + '/reopen';
  const response = await request(path, { method: 'POST', headers: { 'X-CSRF-TOKEN': csrfToken } });
  return response ? response.json() : null;
}

export async function updateTask(houseId, task, data, csrfToken) {
  const response = await request(taskPath(houseId) + '/' + encodeURIComponent(task.id), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken, 'If-Match': '"' + task.version + '"' },
    body: JSON.stringify(data),
  });
  return response ? response.json() : null;
}

export async function deleteTask(houseId, task, csrfToken) {
  const response = await request(taskPath(houseId) + '/' + encodeURIComponent(task.id), {
    method: 'DELETE',
    headers: { 'X-CSRF-TOKEN': csrfToken, 'If-Match': '"' + task.version + '"' },
  });
  return response !== null;
}
