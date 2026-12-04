import React, { useEffect, useState } from 'react';
import brand from './assets/house-header.svg';
import chevron from './assets/house-chevron.svg';
import home from './assets/member-home.svg';
import people from './assets/member-people.svg';
import { readSentInvitations, resendInvitation } from './members.js';

function stateLabel(invitation) {
  if (invitation.status === 'PENDING') {
    const days = Math.max(1, Math.ceil((Date.parse(invitation.expiresAt) - Date.now()) / 86400000));
    return 'Pendente · expira em ' + days + (days === 1 ? ' dia' : ' dias');
  }
  return {
    EXPIRED: 'Expirado', ACCEPTED: 'Aceito', DECLINED: 'Recusado', SUPERSEDED: 'Substituído',
  }[invitation.status];
}

export function SentInvitations({ house, csrfToken, onExpired, onBack, onHome, onCreate }) {
  const [invitations, setInvitations] = useState(null);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    readSentInvitations(house.id, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (result === null) onExpired();
      else setInvitations(result);
    }).catch(failure => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [house.id, onExpired, attempt]);

  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const replacement = await resendInvitation(house.id, selected.id, csrfToken);
      if (replacement === null) {
        onExpired();
        return;
      }
      const recipientEmail = selected.recipientEmail;
      setInvitations(items => [
        { ...replacement, recipientEmail },
        ...items.map(item => item.id === selected.id ? { ...item, status: 'SUPERSEDED' } : item),
      ]);
      setSelected(null);
      setNotice('Convite reenviado.');
      setAttempt(current => current + 1);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <main className="frame sent-invitations-page">
    <aside className="sent-invitations-sidebar">
      <header className="brand"><span className="brand-mark"><img src={brand} width="20" height="20" alt="" /></span>
        <div className="house-header-name"><strong>{house.name}</strong><small>House Manager</small></div>
      </header>
      <nav className="member-navigation" aria-label="Navegação da casa">
        <button type="button" onClick={onHome} disabled={busy}><img src={home} width="20" height="20" alt="" />Início</button>
        <button type="button" onClick={onBack} disabled={busy} aria-current="page">
          <span className="member-nav-mark"><img src={people} width="20" height="20" alt="" /></span>Moradores
        </button>
      </nav>
    </aside>

    <div className="sent-invitations-content">
      <p className="invite-declined-section">Moradores</p>
      <h1>{selected ? 'Reenviar convite' : 'Convites da casa'}</h1>
      <p className="houses-intro">{selected ? selected.recipientEmail : 'Acompanhe os convites enviados por e-mail.'}</p>

      {selected ? (
        <div className="resend-layout">
          <section className="invite-declined-note">
            <h2>Um novo convite será enviado</h2>
            <p>O convite anterior perde a validade. O novo link vale por 7 dias.</p>
          </section>
          <div className="resend-actions">
            {error && <p role="alert" className="error">{error}</p>}
            <button className="primary" type="button" onClick={confirm} disabled={busy}>
              {busy ? 'Reenviando…' : 'Reenviar convite'}
            </button>
            <button className="primary house-secondary" type="button" disabled={busy} onClick={() => {
              setError('');
              setSelected(null);
              setAttempt(current => current + 1);
            }}>Voltar aos convites</button>
          </div>
        </div>
      ) : (
        <section className="sent-invitations-list" aria-labelledby="sent-invitations-heading">
          <h2 id="sent-invitations-heading">Convites</h2>
          {notice && <p role="status" className="house-notice">{notice}</p>}
          {error ? <>
            <p role="alert" className="error">{error}</p>
            <button className="quiet-action" type="button" onClick={() => {
              setError('');
              setAttempt(current => current + 1);
            }}>Tentar novamente</button>
          </> : invitations === null ? <p className="loading" role="status">Carregando convites…</p>
            : invitations.length === 0 ? <p className="houses-intro">Ainda não há convites enviados.</p> : (
            <ul>
              {invitations.map(invite => {
                const text = <span><strong>{invite.recipientEmail}</strong><small>{stateLabel(invite)}</small></span>;
                const available = invite.status === 'PENDING' || invite.status === 'EXPIRED';
                return <li key={invite.id}>{available ? (
                  <button type="button" className="sent-invitation-row" onClick={() => {
                    setNotice('');
                    setSelected(invite);
                  }}>{text}<img src={chevron} width="20" height="20" alt="" /></button>
                ) : <div className="sent-invitation-row">{text}</div>}</li>;
              })}
            </ul>
          )}
          <button className="primary sent-invite-new" type="button" onClick={onCreate}>Convidar morador</button>
        </section>
      )}
    </div>
  </main>;
}
