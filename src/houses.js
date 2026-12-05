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

export async function loadHouse(houseId, signal) {
  const response = await fetch(path + '/' + encodeURIComponent(houseId), {
    credentials: 'same-origin', signal,
  });
  if (response.status === 401) return null;
  if (response.status === 403 || response.status === 404) {
    throw Object.assign(new Error('Esta casa está indisponível ou você perdeu o acesso.'), { status: response.status });
  }
  if (!response.ok) throw new Error('Não foi possível carregar os dados da casa.');
  const house = await response.json();
  if (house.id !== houseId) throw new Error('Não foi possível carregar os dados da casa.');
  return { ...house, etag: response.headers.get('etag'), canEdit: response.headers.get('x-house-can-edit') === 'true', canDelete: response.headers.get('x-house-can-delete') === 'true', canAccessFinance: response.headers.get('x-house-can-access-finance') !== 'false',
    canRegisterMaintenance: response.headers.get('x-house-can-register-maintenance') === 'true' };
}
export async function updateHouse(house, data, csrfToken) {
  const response = await fetch(path + '/' + encodeURIComponent(house.id), {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'If-Match': house.etag, 'X-CSRF-TOKEN': csrfToken },
    body: JSON.stringify(data),
  });
  if (response.status === 401) return null;
  if (response.ok) {
    return { ...await response.json(), etag: response.headers.get('etag'), canEdit: true, canDelete: house.canDelete, canAccessFinance: house.canAccessFinance };
  }
  const problem = await response.json().catch(() => null);
  throw new Error(problem?.detail || 'Não foi possível salvar os dados da casa.');
}
export async function deleteHouse(houseId, csrfToken) {
  const response = await fetch(path + '/' + encodeURIComponent(houseId), {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: { 'X-CSRF-TOKEN': csrfToken },
  });
  if (response.status === 401) return false;
  if (response.status === 204) return true;
  const problem = await response.json().catch(() => null);
  throw new Error(problem?.detail || 'Não foi possível excluir a casa.');
}
