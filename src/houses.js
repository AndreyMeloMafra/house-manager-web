const path = '/api/v1/houses';

export async function loadHouses(signal) {
  const response = await fetch(path, { credentials: 'same-origin', signal });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error('Não foi possível carregar suas casas.');
  const houses = await response.json();
  if (!Array.isArray(houses)) throw new Error('Não foi possível carregar suas casas.');
  return houses;
}

export async function createHouse(data, csrfToken) {
  const response = await fetch(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
    body: JSON.stringify(data),
  });
  if (response.status === 401) return null;
  if (response.status === 201) return response.json();

  if (response.status === 400 || response.status === 409) {
    const problem = await response.json().catch(() => null);
    if (typeof problem?.detail === 'string') throw new Error(problem.detail);
  }
  throw new Error('Não foi possível salvar a casa. Tente novamente.');
}
