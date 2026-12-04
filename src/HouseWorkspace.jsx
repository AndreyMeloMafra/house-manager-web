import React, { useEffect, useState } from 'react';
import back from './assets/back.svg';
import { createHouse, loadHouses } from './houses.js';

export function HouseWorkspace({ displayName, csrfToken, onExpired, onLogout, loggingOut, sessionError }) {
  const [houses, setHouses] = useState(null);
  const [active, setActive] = useState(null);
  const [creating, setCreating] = useState(false);
  const [loadingError, setLoadingError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    loadHouses(controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (result === null) {
        onExpired();
        return;
      }
      setHouses(result);
      if (result.length === 1) setActive(result[0]);
    }).catch(error => {
      if (!controller.signal.aborted) setLoadingError(error.message);
    });
    return () => controller.abort();
  }, [attempt, onExpired]);

  if (creating) {
    return (
      <HouseForm csrfToken={csrfToken} onExpired={onExpired}
        onCancel={() => setCreating(false)}
        onCreated={house => {
          setHouses([...houses, house]);
          setActive(houses.length === 0 ? house : null);
          setCreating(false);
          setNotice('Casa criada com sucesso.');
        }} />
    );
  }

  return (
    <main className="frame houses-page">
      <header className="houses-header">
        <span>house manager</span>
        <button className="quiet-action" type="button" onClick={onLogout} disabled={loggingOut}>
          {loggingOut ? 'Saindo…' : 'Sair'}
        </button>
      </header>
      <h1>Olá, {displayName}</h1>
      {sessionError && <p className="error" role="alert">{sessionError}</p>}
      {notice && <p className="house-notice" role="status">{notice}</p>}
      {loadingError ? (
        <>
          <p className="error" role="alert">{loadingError}</p>
          <button className="primary" type="button" onClick={() => {
            setLoadingError('');
            setAttempt(value => value + 1);
          }}>Tentar novamente</button>
        </>
      ) : houses === null ? (
        <p className="loading" role="status">Carregando suas casas…</p>
      ) : (
        <section className="house-section">
          {active ? (
            <>
              <button className="quiet-action" type="button" onClick={() => setActive(null)}>Suas casas</button>
              <h2>{active.name}</h2>
              {[active.street, active.number, active.complement].some(Boolean) &&
                <p>{[active.street, active.number, active.complement].filter(Boolean).join(', ')}</p>}
            </>
          ) : (
            <>
              <h2>Suas casas</h2>
              {houses.length === 0 ? <p>Crie sua primeira casa para começar.</p> : (
                <ul className="house-list">
                  {houses.map(house => (
                    <li key={house.id}><button type="button" onClick={() => setActive(house)}>{house.name}</button></li>
                  ))}
                </ul>
              )}
            </>
          )}
          <button className="primary" type="button" onClick={() => {
            setNotice('');
            setCreating(true);
          }}>Criar casa</button>
        </section>
      )}
    </main>
  );
}

function HouseForm({ csrfToken, onExpired, onCancel, onCreated }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [missingName, setMissingName] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    const name = fields.name.trim();
    if (!name) {
      setMissingName(true);
      setError('');
      form.elements.namedItem('name').focus();
      return;
    }
    setMissingName(false);
    setError('');
    setBusy(true);
    try {
      const house = await createHouse({ ...fields, name }, csrfToken);
      if (house === null) onExpired();
      else onCreated(house);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="frame house-form-page">
      <header className="house-form-header">
        <button type="button" onClick={onCancel} disabled={busy} aria-label="Voltar">
          <img src={back} width="20" height="20" alt="" />
        </button>
        Suas casas
      </header>
      <h1>Criar casa</h1>
      <p>Só o nome da casa é obrigatório.</p>
      <form className="house-form" onSubmit={submit} noValidate>
        <label>
          Nome da casa
          <input name="name" placeholder="Casa do Ipê" required aria-invalid={missingName}
            aria-describedby={missingName ? 'name-error' : undefined}
            onChange={() => setMissingName(false)} />
        </label>
        {missingName && <p className="error" id="name-error" role="alert">Informe o nome da casa.</p>}
        <label>Logradouro · opcional<input name="street" placeholder="Rua das Acácias" /></label>
        <div className="house-address-row">
          <label>Nº · opcional<input name="number" placeholder="120" /></label>
          <label>Complemento · opcional<input name="complement" placeholder="Apartamento 302" /></label>
        </div>
        <div className="house-form-actions">
          {error && <p className="error" role="alert">{error}</p>}
          <button className="primary" type="submit" disabled={busy}>{busy ? 'Salvando…' : 'Criar casa'}</button>
        </div>
      </form>
    </main>
  );
}
