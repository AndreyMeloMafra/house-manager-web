const taskPath = houseId => '/api/v1/houses/' + encodeURIComponent(houseId) + '/tasks';

async function request(path, options) {
  const response = await fetch(path, options);
  if (response.status === 401) return null;
  if (response.ok) return response.json();
  const problem = await response.json().catch(() => null);
  throw new Error(problem?.detail || 'Não foi possível concluir a operação de tarefas.');
}

export function loadTasks(houseId, scope, signal) {
  return request(taskPath(houseId) + '?scope=' + encodeURIComponent(scope), { signal });
}

export function createTask(houseId, data, csrfToken) {
  return request(taskPath(houseId), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
    body: JSON.stringify(data),
  });
}
