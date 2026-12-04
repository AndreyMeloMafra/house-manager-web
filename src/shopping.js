const path = houseId => '/api/v1/houses/' + encodeURIComponent(houseId) + '/shopping-items';

export async function loadShopping(houseId, status, signal) {
  const response = await fetch(path(houseId) + '?status=' + status, { signal });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error('Não foi possível carregar as compras.');
  return response.json();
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
