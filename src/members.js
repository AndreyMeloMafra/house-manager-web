async function request(path, options = {}) {
  const response = await fetch('/api/v1' + path, { credentials: 'same-origin', ...options });
  if (response.status === 401) return null;
  if (response.status === 204) return true;
  if (response.ok) return response.json();
  const problem = await response.json().catch(() => null);
  throw new Error(problem?.detail || 'Não foi possível concluir a operação. Tente novamente.');
}

export function readMembers(houseId, signal) {
  return request('/houses/' + encodeURIComponent(houseId) + '/members', { signal });
}

export function sendInvitation(houseId, recipientEmail, role, csrfToken) {
  return request('/houses/' + encodeURIComponent(houseId) + '/invitations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
    body: JSON.stringify({ recipientEmail, role }),
  });
}

export function readInvitation(id, signal) {
  return request('/invitations/' + encodeURIComponent(id), { signal });
}

export function answerInvitation(id, action, csrfToken) {
  return request('/invitations/' + encodeURIComponent(id) + '/' + action, {
    method: 'POST', headers: { 'X-CSRF-TOKEN': csrfToken },
  });
}

export function readSentInvitations(houseId, signal) {
  return request('/houses/' + encodeURIComponent(houseId) + '/invitations', { signal });
}

export function resendInvitation(houseId, invitationId, csrfToken) {
  return request('/houses/' + encodeURIComponent(houseId) + '/invitations/' + encodeURIComponent(invitationId) + '/resend', {
    method: 'POST', headers: { 'X-CSRF-TOKEN': csrfToken },
  });
}
export function promoteMember(houseId, userId, csrfToken) {
  return request('/houses/' + encodeURIComponent(houseId) + '/members/' + encodeURIComponent(userId) + '/role', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
    body: JSON.stringify({ role: 'RESIDENT' }),
  });
}
export function removeMember(houseId, userId, csrfToken) {
  return request('/houses/' + encodeURIComponent(houseId) + '/members/' + encodeURIComponent(userId), {
    method: 'DELETE', headers: { 'X-CSRF-TOKEN': csrfToken },
  });
}
export function leaveHouse(houseId, csrfToken) {
  return request('/houses/' + encodeURIComponent(houseId) + '/members/me', {
    method: 'DELETE', headers: { 'X-CSRF-TOKEN': csrfToken },
  });
}