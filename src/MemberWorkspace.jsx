import React, { useEffect, useState } from 'react';
import back from './assets/back.svg';
import brand from './assets/brand-home.svg';
import arrow from './assets/arrow.svg';
import house from './assets/house-header.svg';
import mail from './assets/invite-mail.svg';
import chevron from './assets/invite-chevron.svg';
import sentMark from './assets/invite-sent.svg';
import envelope from './assets/invite-envelope.svg';
import acceptMark from './assets/invite-accept.svg';
import add from './assets/member-add.svg';
import home from './assets/member-home.svg';
import people from './assets/member-people.svg';
import { answerInvitation, leaveHouse, promoteMember, readInvitation, readMembers, removeMember, sendInvitation } from './members.js';
import { SentInvitations } from './SentInvitations.jsx';
import { MemberSection } from './MemberSection.jsx';
import './members.css';

const roleNames = {
  CREATOR_RESIDENT: 'Morador criador', RESIDENT: 'Morador', CHILD_RESIDENT: 'Morador infantil', VISITOR: 'Visitante',
};
const initials = name => name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();

function BackHeader({ onBack, busy }) {
  return <header className="house-form-header"><button type="button" onClick={onBack} disabled={busy} aria-label="Voltar">
    <img src={back} width="20" height="20" alt="" />
  </button>Moradores</header>;
}

function GreenPanel({ icon, size }) {
  return <div className="invite-illustration" aria-hidden="true"><span>
    <img src={icon} width={size} height={size} alt="" />
  </span></div>;
}

export function MemberWorkspace({ house: current, userId, displayName, csrfToken, onBack, onExpired, revision, syncWarning, onLeft }) {
  const [view, setView] = useState('list');
  const [recipient, setRecipient] = useState('');
  const [promotion, setPromotion] = useState(null);
  const [removal, setRemoval] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [members, setMembers] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    readMembers(current.id, request.signal).then(result => {
      if (request.signal.aborted) return;
      if (result === null) onExpired();
      else setMembers(result);
    }).catch(failure => {
      if (!request.signal.aborted) setError(failure.message);
    });
    return () => request.abort();
  }, [current.id, onExpired, attempt, revision]);

  const ownMembership = members?.find(member => member.userId === userId);
  const canLeave = ownMembership && ownMembership.role !== 'CREATOR_RESIDENT';

  if (leaving && canLeave) {
    return <EndMembership house={current} csrfToken={csrfToken} onExpired={onExpired}
      onHome={onBack} onCancel={() => setLeaving(false)} onCompleted={onLeft} />;
  }

  if (removal && current.canEdit) {
    return <EndMembership house={current} member={removal} csrfToken={csrfToken} onExpired={onExpired}
      onHome={onBack} onCancel={() => setRemoval(null)} onCompleted={() => {
        setMembers(items => items?.filter(member => member.userId !== removal.userId));
        setRemoval(null);
        setNotice('Acesso do morador encerrado.');
        setAttempt(count => count + 1);
      }} />;
  }

  if (promotion && current.canEdit) {
    return <PromoteMember house={current} member={promotion} csrfToken={csrfToken} onExpired={onExpired}
      onHome={onBack} onCancel={() => setPromotion(null)} onChanged={changed => {
        setMembers(items => items?.map(member => member.userId === changed.userId ? changed : member));
        setPromotion(null);
        setNotice('Papel alterado para Morador.');
        setAttempt(count => count + 1);
      }} />;
  }

  if (view === 'sent-list' && current.canEdit) {
    return <SentInvitations house={current} csrfToken={csrfToken} onExpired={onExpired}
      onBack={() => setView('list')} onHome={onBack} onCreate={() => setView('invite')} />;
  }

  if (view === 'invite') {
    return <InviteForm house={current} csrfToken={csrfToken} onExpired={onExpired} onBack={() => setView('list')}
      onSent={email => { setRecipient(email); setView('sent'); }} />;
  }
  if (view === 'sent') {
    const backToMembers = () => setView('list');
    return <main className="frame invite-page invite-sent">
      <BackHeader onBack={backToMembers} />
      <GreenPanel icon={sentMark} size={44} />
      <h1>Convite enviado</h1>
      <p className="invite-description">{recipient} poderá entrar na {current.name} depois de aceitar o convite.</p>
      <p className="invite-expiry">O convite vale por 7 dias.</p>
      <button className="primary invite-sent-action" type="button" onClick={backToMembers}>
        <img src={arrow} width="20" height="20" alt="" />Voltar a moradores
      </button>
    </main>;
  }

  return <main className="frame members-page">
    <header className="members-header">
      <div className="brand"><span className="brand-mark"><img src={house} width="20" height="20" alt="" /></span>
        <div className="house-header-name"><strong>{current.name}</strong><small>Organização da casa</small></div>
      </div>
      <span className="member-avatar" title={displayName}>{initials(displayName)}</span>
    </header>
    <h1>Moradores</h1>
    <p className="houses-intro">Veja quem participa da {current.name}.</p>
    {syncWarning ? <p className="error">{syncWarning}</p> : notice && <p className="house-notice" role="status">{notice}</p>}
    {error ? <div className="members-rows"><p role="alert" className="error">{error}</p>
      <button type="button" className="quiet-action" onClick={() => { setError(''); setAttempt(n => n + 1); }}>
        Tentar novamente
      </button></div> : members === null ? <p className="loading" role="status">Carregando moradores…</p> : (
      <ul className="members-rows">
        {members.map(member => {
          const details = <>
            <span className="member-avatar" aria-hidden="true">{initials(member.displayName)}</span>
            <span><strong>{member.displayName}</strong><small>{roleNames[member.role]}</small></span>
          </>;
          return <li key={member.userId}>{current.canEdit && member.userId !== userId && member.role === 'CHILD_RESIDENT' ? (
            <button className="member-role-row" type="button" aria-label={'Alterar permissões de ' + member.displayName}
              onClick={() => { setNotice(''); setPromotion(member); }}>
              {details}<img src={chevron} width="18" height="18" alt="" />
            </button>
          ) : details}
            {current.canEdit && member.userId !== userId && member.role !== 'CREATOR_RESIDENT' && (
              <button type="button" className="quiet-action member-remove-action"
                aria-label={'Remover ' + member.displayName}
                onClick={() => { setNotice(''); setRemoval(member); }}>Remover</button>
            )}
          </li>;
        })}
      </ul>
    )}
    {current.canEdit && <button type="button" className="primary member-invite-action" onClick={() => setView('invite')}>
      <img src={add} width="20" height="20" alt="" />Convidar morador
    </button>}
    {current.canEdit && <button type="button" className="primary house-secondary member-sent-action"
      onClick={() => setView('sent-list')}>Ver convites enviados</button>}
    {canLeave ? <button type="button" className="primary house-secondary member-leave-action"
      onClick={() => setLeaving(true)}>Sair da casa</button> : ownMembership && (
      <p className="member-creator-note">O vínculo do morador criador permanece ativo enquanto a casa existir.</p>
    )}
    <nav className="member-navigation" aria-label="Navegação da casa">
      <button type="button" onClick={onBack}><img src={home} width="20" height="20" alt="" />Início</button>
      <span aria-current="page"><span className="member-nav-mark"><img src={people} width="20" height="20" alt="" /></span>Moradores</span>
    </nav>
  </main>;
}

function InviteForm({ house: current, csrfToken, onExpired, onBack, onSent }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const { email, role } = Object.fromEntries(new FormData(form));
    const recipient = email.trim();
    if (!recipient || !form.elements.namedItem('email').validity.valid) {
      setError('Informe um e-mail válido.');
      form.elements.namedItem('email').focus();
      return;
    }
    setError('');
    setBusy(true);
    try {
      const invitation = await sendInvitation(current.id, recipient, role, csrfToken);
      if (invitation === null) onExpired();
      else onSent(recipient);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <main className="frame invite-page invite-compose">
    <BackHeader onBack={onBack} busy={busy} />
    <h1>Convidar<br />morador</h1>
    <p className="invite-description">A pessoa terá acesso à casa após aceitar o convite.</p>
    <form className="house-form invite-form" onSubmit={submit} noValidate>
      <label>E-mail da pessoa<input name="email" type="email" placeholder="lia@exemplo.com" required /></label>
      <label>Papel inicial<span className="invite-select">
        <select name="role" defaultValue="RESIDENT">
          <option value="RESIDENT">Morador</option><option value="CHILD_RESIDENT">Morador infantil</option>
          <option value="VISITOR">Visitante</option>
        </select><img src={chevron} width="18" height="18" alt="" />
      </span></label>
      <div className="invite-house-note"><img src={mail} width="22" height="22" alt="" />
        <span><strong>Convite para {current.name}</strong><small>Confira o e-mail antes de enviar.</small></span>
      </div>
      <div className="invite-form-action">
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" type="submit" disabled={busy}>
          <img src={arrow} width="20" height="20" alt="" />{busy ? 'Enviando…' : 'Enviar convite'}
        </button>
      </div>
    </form>
  </main>;
}

export function InvitationReply({ id, csrfToken, onExpired, onClose, onLogout }) {
  const [invite, setInvite] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [declined, setDeclined] = useState(false);

  useEffect(() => {
    const request = new AbortController();
    readInvitation(id, request.signal).then(result => {
      if (request.signal.aborted) return;
      if (result === null) onExpired();
      else setInvite(result);
    }).catch(failure => {
      if (!request.signal.aborted) setError(failure.message);
    });
    return () => request.abort();
  }, [id, onExpired]);

  async function reply(action) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await answerInvitation(id, action, csrfToken);
      if (result === null) onExpired();
      else if (action === 'accept') onClose();
      else setDeclined(true);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  if (declined) {
    return <main className="frame invite-declined">
      <header className="brand"><span className="brand-mark"><img src={house} width="20" height="20" alt="" /></span>
        <div className="house-header-name"><strong>{invite.houseName}</strong><small>House Manager</small></div>
      </header>
      <p className="invite-declined-section">Moradores</p>
      <h1>Convite recusado</h1>
      <p className="houses-intro">Você não entrou na {invite.houseName}.</p>
      <section className="invite-declined-note">
        <h2>Este convite foi encerrado</h2>
        <p>Você pode voltar para a lista de casas às quais já tem acesso.</p>
      </section>
      <button className="primary" type="button" onClick={onClose}>Voltar às minhas casas</button>
    </main>;
  }

  return <main className="frame invite-page invite-reply">
    <header className="brand"><span className="brand-mark"><img src={brand} width="19" height="19" alt="" /></span>house manager</header>
    <GreenPanel icon={envelope} size={42} />
    <h1>Você recebeu<br />um convite</h1>
    {invite && <p className="invite-description">{invite.senderName} convidou você para participar da {invite.houseName} como {roleNames[invite.role].toLowerCase()}.</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {!invite && error ? (
      <div className="reply-actions">
        <button className="primary" type="button" onClick={onClose}>Voltar ao início</button>
        <button className="primary house-secondary" type="button" onClick={onLogout}>Sair</button>
      </div>
    ) : invite ? (
      <div className="reply-actions">
        <button className="primary" type="button" onClick={() => reply('accept')} disabled={busy}>
          <img src={acceptMark} width="20" height="20" alt="" />Aceitar convite
        </button>
        <button className="primary house-secondary" type="button" onClick={() => reply('decline')} disabled={busy}>Recusar convite</button>
      </div>
    ) : <p className="loading" role="status">Carregando convite…</p>}
  </main>;
}

function PromoteMember({ house, member, csrfToken, onExpired, onHome, onCancel, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const updated = await promoteMember(house.id, member.userId, csrfToken);
      if (updated === null) onExpired();
      else onChanged(updated);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <MemberSection house={house} busy={busy} onHome={onHome} onMembers={onCancel}
    title="Alterar permissões" subtitle={member.displayName}>
    <div className="resend-layout">
      <section className="invite-declined-note">
        <h2>Promover a Morador</h2>
        <p>O papel atual é Morador infantil. Como Morador, esta pessoa poderá convidar moradores e gerenciar permissões.</p>
      </section>
      <div className="resend-actions">
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" type="button" onClick={confirm} disabled={busy}>
          {busy ? 'Salvando…' : 'Confirmar alteração'}
        </button>
        <button className="primary house-secondary" type="button" onClick={onCancel} disabled={busy}>
          Voltar a moradores
        </button>
      </div>
    </div>
  </MemberSection>;
}
function EndMembership({ house, member, csrfToken, onExpired, onHome, onCancel, onCompleted }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = member
        ? await removeMember(house.id, member.userId, csrfToken)
        : await leaveHouse(house.id, csrfToken);
      if (result === null) onExpired();
      else onCompleted();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <MemberSection house={house} busy={busy} onHome={onHome} onMembers={onCancel}
    title={member ? 'Remover ' + member.displayName + '?' : 'Sair da ' + house.name + '?'}
    subtitle={member ? 'O acesso desta pessoa à casa será encerrado.' : 'Seu acesso à casa será encerrado.'}>
    <div className="resend-layout">
      <section className="invite-declined-note">
        <h2>A casa continua disponível</h2>
        <p>Os demais moradores mantêm acesso aos dados. {member
          ? 'Para voltar, esta pessoa precisará aceitar um novo convite.'
          : 'Para voltar, você precisa de um novo convite.'}</p>
      </section>
      <div className="resend-actions">
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" type="button" onClick={confirm} disabled={busy}>
          {member ? (busy ? 'Removendo…' : 'Confirmar remoção') : (busy ? 'Saindo…' : 'Sair da casa')}
        </button>
        <button className="primary house-secondary" type="button" onClick={onCancel} disabled={busy}>Cancelar</button>
      </div>
    </div>
  </MemberSection>;
}