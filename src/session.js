const path = '/api/v1/session';

export async function readSession(signal) {
  const response = await fetch(path, { credentials: 'same-origin', signal });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error('Não foi possível consultar a sessão.');

  const session = await response.json();
  if (!session || !['userId', 'displayName', 'csrfToken'].every(
    key => typeof session[key] === 'string' && session[key].trim(),
  )) {
    throw new Error('A resposta da sessão está incompleta.');
  }
  return session;
}

export async function endSession(csrfToken) {
  const response = await fetch(path + '/logout', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'X-CSRF-TOKEN': csrfToken },
  });
  if (response.status === 204 || response.status === 401) return;
  throw new Error('Não foi possível sair. Atualize a sessão e tente de novo.');
}
