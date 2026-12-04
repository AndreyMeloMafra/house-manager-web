import React, { useEffect, useState } from 'react';
import back from './assets/back.svg';
import home from './assets/member-home.svg';
import mark from './assets/house-header.svg';
import people from './assets/member-people.svg';
import plus from './assets/shopping-plus.svg';
import bag from './assets/shopping-bag.svg';
import { addShoppingItem, loadShopping } from './shopping.js';
import './shopping.css';

export function ShoppingWorkspace({ house, displayName, csrfToken, revision, syncWarning, onBack, onMembers, onLogout, onExpired }) {
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState('TO_BUY');
  const [items, setItems] = useState(null);
  const [timeZone, setTimeZone] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState('');
  const initials = displayName.trim().split(/\s+/).slice(0, 2).map(name => name[0]).join('').toUpperCase();

  useEffect(() => {
    const controller = new AbortController();
    loadShopping(house.id, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (result === null) onExpired();
      else {
        setItems(result.items);
        setTimeZone(result.timeZone);
        setError('');
      }
    }).catch(failure => {
      if (controller.signal.aborted) return;
      if (failure.unavailable) setItems(null);
      setError(failure.message);
    });
    return () => controller.abort();
  }, [house.id, revision, attempt, onExpired]);

  useEffect(() => {
    const future = (items ?? []).filter(item => item.replenishesAt)
      .map(item => Date.parse(item.replenishesAt)).filter(Number.isFinite);
    if (future.length === 0) return;
    const delay = Math.min(2147483647, Math.max(5000, Math.min(...future) - Date.now() + 100));
    const timer = setTimeout(() => setAttempt(value => value + 1), delay);
    return () => clearTimeout(timer);
  }, [items, attempt]);

  const pending = items?.filter(item => item.status === 'TO_BUY');
  const purchased = items?.filter(item => item.status === 'PURCHASED');
  const visibleItems = status === 'TO_BUY' ? pending : purchased;
  const dateFormat = timeZone && new Intl.DateTimeFormat('pt-BR', {
    timeZone, dateStyle: 'short', timeStyle: 'short',
  });

  function selectStatus(next) {
    setStatus(next);
    setNotice('');
  }

  return <main className={'shopping-page' + (editing && house.canEdit ? ' shopping-editing' : '')}>
    <aside className="shopping-sidebar">
      <div className="shopping-desktop-brand"><span className="brand-mark"><img src={mark} alt="" /></span>house manager</div>
      <div className="shopping-identity"><span className="brand-mark"><img src={mark} alt="" /></span>
        <div><strong>{house.name}</strong><small>Organização da casa</small></div>
        <button className="shopping-avatar" type="button" aria-label="Sair" onClick={onLogout}>{initials}</button>
      </div>
      <nav className="shopping-nav" aria-label="Seções da casa">
        <button type="button" onClick={onBack}><img src={home} alt="" />Início</button>
        <button type="button" aria-current="page" onClick={() => setEditing(false)}><img src={bag} alt="" />Compras</button>
        <button type="button" onClick={onMembers}><img src={people} alt="" />Moradores</button>
      </nav>
      <button className="shopping-account" type="button" onClick={onLogout} aria-label="Sair"><span>{initials}</span>{displayName.split(' ')[0]}</button>
    </aside>
    <div className="shopping-content">
      {editing && house.canEdit ? <ShoppingForm houseId={house.id} csrfToken={csrfToken} onExpired={onExpired}
        onCancel={() => setEditing(false)} onSaved={item => {
          setStatus('TO_BUY');
          setItems(current => [item, ...(current ?? []).filter(entry => entry.id !== item.id)]);
          setEditing(false);
          setNotice('Item adicionado à lista.');
          setAttempt(value => value + 1);
        }} /> : <>
        <h1>Compras</h1>
        <p className="shopping-intro">Itens pendentes e próximas reposições.</p>
        <div className="shopping-filters" aria-label="Status das compras">
          <button type="button" aria-pressed={status === 'TO_BUY'} onClick={() => selectStatus('TO_BUY')}>
            A comprar{pending ? ' · ' + pending.length : ''}
          </button>
          <button type="button" aria-pressed={status === 'PURCHASED'} onClick={() => selectStatus('PURCHASED')}>
            Comprados{purchased ? ' · ' + purchased.length : ''}
          </button>
        </div>
        {notice && <p className="house-notice" role="status">{notice}</p>}
        {syncWarning && <p className="error">{syncWarning}</p>}
        {error && <><p className="error" role="alert">{error}</p>
          <button type="button" className="quiet-action" onClick={() => setAttempt(value => value + 1)}>Tentar novamente</button></>}
        {items === null ? !error && <p role="status">Carregando compras…</p> :
          visibleItems.length === 0 ? <p className="shopping-intro">Nenhum item {status === 'TO_BUY' ? 'a comprar' : 'comprado'}.</p> :
          [true, false].map(recurring => {
            const group = visibleItems.filter(item => item.recurring === recurring);
            return group.length > 0 && <section className="shopping-group" key={String(recurring)}>
              <h2>{recurring ? 'Recorrentes' : 'Esporádicas'}</h2>
              <ul>{group.map(item => <li key={item.id}>
                <strong>{item.name}</strong>
                <small>{[[item.quantity, item.unit].filter(value => value != null).join(' '), item.category,
                  item.recurring ? 'Reposição em ' + item.replenishmentDays + ' dias após a compra' : null].filter(Boolean).join(' · ')}</small>
                {item.replenishesAt && dateFormat && <small className="shopping-return">
                  Volta em <time dateTime={item.replenishesAt}>{dateFormat.format(new Date(item.replenishesAt))}</time>
                </small>}
                {item.notes && <small>{item.notes}</small>}
              </li>)}</ul>
            </section>;
          })}
        {house.canEdit && <button type="button" className="primary shopping-add" onClick={() => setEditing(true)}>
          <img src={plus} alt="" />Adicionar item
        </button>}
      </>}
    </div>
  </main>;
}

function ShoppingForm({ houseId, csrfToken, onCancel, onExpired, onSaved }) {
  const [recurring, setRecurring] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    const name = values.get('name').trim();
    if (!name) {
      setError('Informe o nome do item.');
      event.currentTarget.elements.name.focus();
      return;
    }
    const data = { name, recurring };
    for (const field of ['unit', 'category', 'notes']) {
      const value = values.get(field).trim();
      if (value) data[field] = value;
    }
    if (values.get('quantity')) data.quantity = Number(values.get('quantity'));
    if (recurring) data.replenishmentDays = Number(values.get('replenishmentDays'));
    setError('');
    setBusy(true);
    try {
      const item = await addShoppingItem(houseId, data, csrfToken);
      if (item === null) onExpired();
      else onSaved(item);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button type="button" className="shopping-back" disabled={busy} onClick={onCancel}><img src={back} alt="" />
      <span className="shopping-back-mobile">Compras</span><span className="shopping-back-desktop">Voltar</span>
    </button>
    <h1>Adicionar item</h1>
    <p className="shopping-intro">O item entra na lista compartilhada.</p>
    <div className="shopping-form-layout">
      <form className={'shopping-form' + (recurring ? ' shopping-recurring' : '')} onSubmit={submit}>
        <fieldset disabled={busy}>
          <legend>Tipo de compra</legend>
          <div className="shopping-types">
            <label><input type="radio" name="type" checked={recurring} onChange={() => setRecurring(true)} /><span>Recorrente</span></label>
            <label><input type="radio" name="type" checked={!recurring} onChange={() => setRecurring(false)} /><span>Esporádica</span></label>
          </div>
          {recurring && <label className="shopping-days">Prazo de reposição<span>
            <input name="replenishmentDays" aria-describedby="shopping-days-help" placeholder="7 dias" type="number" min="1" max="2147483647" required />
            <small id="shopping-days-help">O prazo começa após a compra.</small>
          </span></label>}
          <label>Nome do item<input name="name" placeholder={recurring ? 'Tomate' : 'Arroz'} required /></label>
          <div className="shopping-quantity">
            <label>Quantidade<input name="quantity" placeholder="6" type="number" min="0" step="any" /></label>
            <label>Unidade<input name="unit" placeholder="Unidade" /></label>
          </div>
          <label>Categoria<input name="category" placeholder={recurring ? 'Hortifruti' : 'Mercearia'} /></label>
          <label>Observação<input name="notes" className="shopping-notes" placeholder="Ex.: comprar bem maduro" /></label>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" className="primary shopping-submit" disabled={busy}><img src={plus} alt="" />
            {busy ? 'Adicionando…' : 'Adicionar à lista'}
          </button>
        </fieldset>
      </form>
      <aside className={'shopping-help' + (recurring ? ' recurring' : '')}>
        <strong>{recurring ? 'Reposição automática' : 'Compra esporádica'}</strong>
        <p>{recurring ? 'O item volta a A comprar quando terminar o prazo iniciado na compra.' : 'Depois da compra, o item permanece em Comprados até ser devolvido à lista.'}</p>
      </aside>
    </div>
  </>;
}
