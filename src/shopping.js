const path = houseId => '/api/v1/houses/' + encodeURIComponent(houseId) + '/shopping-items';

export async function loadShopping(houseId, signal) {
  const response = await fetch(path(houseId), { signal });
  if (response.status === 401) return null;
  if (response.status === 403 || response.status === 404) {
    throw Object.assign(new Error('Esta casa está indisponível ou você perdeu o acesso.'), { unavailable: true });
  }
  if (!response.ok) throw new Error('Não foi possível carregar as compras. A lista pode estar desatualizada.');
  return { items: await response.json(), timeZone: response.headers.get('x-house-time-zone') || 'America/Fortaleza' };
}

export async function addShoppingItem(houseId, data, csrfToken) {
  const response = await fetch(path(houseId), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
    body: JSON.stringify(data),
  });
  if (response.status === 401) return null;
  if (response.status === 201) return response.json();
  const problem = await response.json().catch(() => null);
  throw new Error(problem?.detail || 'Não foi possível adicionar o item.');
}

export async function updateShoppingItem(houseId, item, data, csrfToken) {
  const response = await fetch(path(houseId) + '/' + encodeURIComponent(item.id), {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-TOKEN': csrfToken,
      'If-Match': '"' + item.version + '"',
    },
    body: JSON.stringify(data),
  });
  if (response.status === 401) return null;
  if (response.ok) return response.json();
  const problem = await response.json().catch(() => null);
  const fallback = response.status === 412
    ? 'O item mudou desde a última leitura. Volte à lista para consultar a versão atual.'
    : 'Não foi possível salvar as alterações.';
  throw Object.assign(new Error(problem?.detail || fallback), { status: response.status });
}

export async function deleteShoppingItem(houseId, item, csrfToken) {
  const response = await fetch(path(houseId) + '/' + encodeURIComponent(item.id), {
    method: 'DELETE',
    headers: { 'X-CSRF-TOKEN': csrfToken, 'If-Match': '"' + item.version + '"' },
  });
  if (response.status === 401) return false;
  if (response.status === 204) return true;
  const problem = await response.json().catch(() => null);
  throw Object.assign(new Error(problem?.detail || 'Não foi possível remover o item.'), { status: response.status });
}
