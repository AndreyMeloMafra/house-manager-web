import { BrandMark } from './BrandMark.jsx';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import { endSession, readSession } from './session.js';
import arrow from './assets/arrow.svg';
import brand from './assets/brand-home.svg';
import home from './assets/hero-home.svg';
import lock from './assets/lock.svg';
import { HouseWorkspace } from './HouseWorkspace.jsx';
import { InvitationReply } from './MemberWorkspace.jsx';
import './styles.css';
import './mobile.css';

const INVITE_KEY = 'house-manager:invitation';

function pendingInvite() {
  const url = new URL(window.location.href);
  const id = url.searchParams.get('invite');
  if (id && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    sessionStorage.setItem(INVITE_KEY, id);
    return id;
  }
  return sessionStorage.getItem(INVITE_KEY);
}

function App() {
  const [inviteId, setInviteId] = useState(pendingInvite);

  function clearInvite() {
    sessionStorage.removeItem(INVITE_KEY);
    const url = new URL(window.location.href);
    url.searchParams.delete('invite');
    window.history.replaceState(null, '', url);
    setInviteId(null);
  }
  const [session, setSession] = useState(undefined);
  const [error, setError] = useState(() =>
    new URLSearchParams(window.location.search).has('loginError')
      ? 'Não foi possível entrar. Tente novamente.'
      : '',
  );
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  const request = useRef(null);
  const signingOut = useRef(false);
  const onExpired = useCallback(() => {
    setSession(null);
    setChecking(false);
  }, []);

  async function refresh(clearError = false) {
    if (signingOut.current) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setChecking(true);
    if (clearError) setError('');
    try {
      const current = await readSession(controller.signal);
      if (!controller.signal.aborted) setSession(current);
    } catch {
      if (!controller.signal.aborted) {
        setSession(undefined);
        setError('Não foi possível consultar a sessão. Tente novamente.');
      }
    } finally {
      if (!controller.signal.aborted) setChecking(false);
    }
  }

  useEffect(() => {
    function onReturn() {
      if (document.visibilityState === 'visible') void refresh();
    }
    if (new URLSearchParams(window.location.search).has('loginError')) {
      window.history.replaceState(null, '', '/');
    }
    void refresh();
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('pageshow', onReturn);
    return () => {
      request.current?.abort();
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('pageshow', onReturn);
    };
  }, []);

  async function logout() {
    if (!session || signingOut.current) return;
    signingOut.current = true;
    request.current?.abort();
    setChecking(false);
    setBusy(true);
    setError('');
    try {
      // A sessão pode ter mudado em outra aba.
      const current = await readSession();
      if (current) await endSession(current.csrfToken);
      setSession(null);
    } catch (cause) {
      setError(cause.message || 'Não foi possível sair. Tente novamente.');
    } finally {
      signingOut.current = false;
      setBusy(false);
    }
  }

  if (session && inviteId) {
    return <InvitationReply id={inviteId} csrfToken={session.csrfToken} onExpired={onExpired}
      onClose={clearInvite} onLogout={logout} />;
  }
  if (session) {
    return <HouseWorkspace key={session.userId} userId={session.userId} displayName={session.displayName} csrfToken={session.csrfToken}
      onExpired={onExpired} onLogout={logout} loggingOut={busy} sessionError={error} />;
  }

  return (
    <main className="frame">
      <header className="brand">
        <BrandMark />
        house manager
      </header>
      <div className="illustration" aria-hidden="true">
        <span className="orbit" /><span className="sun" /><span className="hill" />
        <span className="garden" /><span className="peach" /><span className="cutout" />
        <span className="horizon" /><img className="hero-logo" src="/assets/house-manager-192.png" width="54" height="54" alt="" />
      </div>
      <section className="intro" aria-labelledby="title">
        <p className="eyebrow">Organização da casa</p>
        <h1 id="title">Sua casa, em dia</h1>
        <p>Compartilhe compras e tarefas com quem mora com você.</p>
      </section>
      <div className="actions">
        {error && <p className="error" role="alert">{error}</p>}
        {checking ? (
          <p className="loading" role="status">Verificando sessão…</p>
        ) : session === undefined ? (
          <button className="primary" type="button" onClick={() => refresh(true)}>Tentar novamente</button>
        ) : (
          <a className="primary" href="/oauth2/authorization/house-manager">
            <img src={arrow} width="20" height="20" alt="" />
            Entrar
          </a>
        )}
        <p className="security"><img src={lock} width="16" height="16" alt="" />Acesso seguro pelo provedor de identidade.</p>
      </div>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
