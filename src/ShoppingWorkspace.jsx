import { CsvImportScreen } from './CsvImportScreen.jsx';
import { HouseNavigation } from './HouseNavigation.jsx';
import { BrandMark } from './BrandMark.jsx';
import React, { useEffect, useRef, useState } from 'react';
import back from './assets/back.svg';
import home from './assets/member-home.svg';
import plus from './assets/shopping-plus.svg';
import check from './assets/shopping-check.svg';
import removalHome from './assets/shopping-remove-home.svg';
import { addShoppingItem, deleteShoppingItem, loadShopping, updateShoppingItem } from './shopping.js';
import './shopping.css';

export function ShoppingWorkspace({ house, displayName, csrfToken, revision, syncWarning, onHouseSelection, onLogout, onExpired, initialCreate = false }) {
  const [importing, setImporting] = useState(false);
  const [editing, setEditing] = useState(initialCreate && house.canEdit ? { mode: 'create' } : null);
  const [removal, setRemoval] = useState(null);
  const [selectingRemoval, setSelectingRemoval] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removalError, setRemovalError] = useState('');
  const [savingItem, setSavingItem] = useState(null);
  const [writeError, setWriteError] = useState('');
  const [status, setStatus] = useState('TO_BUY');
  const [items, setItems] = useState(null);
  const [timeZone, setTimeZone] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState('');
  const listRequest = useRef(null);
  const removalAction = useRef(null);
  const restoreRemovalFocus = useRef(false);
  const initials = displayName.trim().split(/\s+/).slice(0, 2).map(name => name[0]).join('').toUpperCase();

  useEffect(() => {
    const controller = new AbortController();
    listRequest.current = controller;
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
    setSelectingRemoval(false);
    setNotice('');
  }

  function applyItem(item) {
    setItems(current => current?.some(entry => entry.id === item.id)
      ? current.map(entry => entry.id === item.id && entry.version <= item.version ? item : entry)
      : [item, ...(current ?? [])]);
    setAttempt(value => value + 1);
  }

  async function changeStatus(item) {
    if (savingItem) return;
    const next = item.status === 'TO_BUY' ? 'PURCHASED' : 'TO_BUY';
    setSavingItem(item.id);
    setNotice('');
    setWriteError('');
    try {
      const changed = await updateShoppingItem(house.id, item, { status: next }, csrfToken);
      if (changed === null) onExpired();
      else {
        applyItem(changed);
        setNotice(next === 'PURCHASED' ? 'Item marcado como comprado.' : 'Item devolvido à lista.');
      }
    } catch (failure) {
      setWriteError(failure.message);
      if (failure.status === 412) setAttempt(value => value + 1);
    } finally {
      setSavingItem(null);
    }
  }

  const confirmation = house.canEdit && removal;

  useEffect(() => {
    if (!confirmation && restoreRemovalFocus.current) {
      removalAction.current?.focus();
      restoreRemovalFocus.current = false;
    }
  }, [confirmation]);

  function cancelRemoval() {
    restoreRemovalFocus.current = true;
    setRemoval(null);
  }

  function chooseRemoval(item) {
    setSelectingRemoval(false);
    setRemovalError('');
    setRemoval(item);
  }

  async function confirmRemoval() {
    if (!confirmation || removing) return;
    setRemoving(true);
    setRemovalError('');
    try {
      if (!await deleteShoppingItem(house.id, removal, csrfToken)) {
        onExpired();
        return;
      }
      listRequest.current?.abort();
      setItems(current => current?.filter(item => item.id !== removal.id) ?? null);
      setRemoval(null);
      setNotice('Item removido da lista.');
      setAttempt(value => value + 1);
    } catch (failure) {
      if (failure.status === 412 || failure.status === 404) {
        listRequest.current?.abort();
        setRemoval(null);
        setItems(null);
        setWriteError(failure.status === 412
          ? 'O item mudou em outra sessão. Selecione a versão atual para confirmar novamente.'
          : 'O item está indisponível. A lista será atualizada.');
        setAttempt(value => value + 1);
      } else {
        setRemovalError(failure.message);
      }
    } finally {
      setRemoving(false);
    }
  }

  return <main className={'shopping-page' + (confirmation ? ' shopping-removing' : editing && house.canEdit ? ' shopping-editing' : '')}>
    <aside className="shopping-sidebar">
      <div className="shopping-desktop-brand"><BrandMark />house manager</div>
      <div className="shopping-identity"><BrandMark />
<div><strong>{house.name}</strong><small>{confirmation ? 'House Manager' : 'Organização da casa'}</small></div>
        <button className="shopping-avatar" type="button" aria-label="Sair" onClick={onLogout}>{initials}</button>
      </div>
      {confirmation && <button className="shopping-switch-house" type="button" disabled={removing} onClick={onHouseSelection}>
        <img src={removalHome} width="20" height="20" alt="" />Trocar de casa
      </button>}
      <HouseNavigation current="shopping" disabled={removing} onCurrent={() => { setImporting(false); setEditing(null); setRemoval(null); setSelectingRemoval(false); }} />
      <button className="shopping-account" type="button" onClick={onLogout} aria-label="Sair"><span>{initials}</span>{displayName.split(' ')[0]}</button>
    </aside>
    <div className="shopping-content">
      {importing && house.canEdit ? <div className="finance-tool">
        <CsvImportScreen title="Importar itens"
          introduction="Use um CSV UTF-8 com até 500 linhas. Confira a prévia antes de adicionar os itens à lista."
          help="Use Nome ou Item como cabeçalho. O prazo padrão só se aplica a recorrentes sem prazo na planilha. A reposição de itens já comprados conta a partir da importação."
          extraFields={<label>Prazo padrão para recorrentes · opcional<input type="number" name="defaultDays" min="1" max="2147483647" step="1"
            inputMode="numeric" placeholder="Dias" /></label>}
          request={async (suffix, data) => {
            const response = await fetch('/api/v1/houses/' + encodeURIComponent(house.id) + '/shopping-items/imports' + suffix, {
              method: 'POST', headers: { 'X-CSRF-TOKEN': csrfToken }, body: data,
            });
            if (response.status === 401) onExpired();
            const body = await response.json().catch(() => null);
            if (!response.ok || !body) throw new Error(body?.detail || 'Não foi possível importar os itens.');
            return body;
          }}
          renderItem={row => row.item && <div>{[
            row.item.quantity == null ? null : [row.item.quantity, row.item.unit].filter(Boolean).join(' '),
            row.item.recurring ? 'Reposição em ' + row.item.replenishmentDays + ' dia(s)' : 'Esporádica',
            row.purchaseStatus === 'PURCHASED' ? 'Comprado' : 'A comprar'
          ].filter(Boolean).join(' · ')}</div>}
          onChanged={() => { setStatus('TO_BUY'); setAttempt(value => value + 1); }} />
        <button type="button" className="quiet-action" onClick={() => setImporting(false)}>Voltar a Compras</button>
      </div> : confirmation ? <ShoppingRemoval item={confirmation} busy={removing} error={removalError}
        onCancel={cancelRemoval} onConfirm={confirmRemoval} /> : editing && house.canEdit ? <ShoppingForm initial={editing.item} houseId={house.id} csrfToken={csrfToken} onExpired={onExpired}
        onCancel={() => setEditing(null)} onConflict={() => setAttempt(value => value + 1)} onSaved={item => {
          applyItem(item);
          setStatus(item.status);
          setEditing(null);
          setNotice(editing.item ? 'Alterações salvas.' : 'Item adicionado à lista.');
        }} /> : <>
        <h1>Compras</h1>
        <p className="shopping-intro">{status === 'PURCHASED'
          ? 'Veja o que já foi comprado e quando volta.' : 'Itens pendentes e próximas reposições.'}</p>
        <div className="shopping-filters" aria-label="Status das compras">
          <button type="button" aria-pressed={status === 'TO_BUY'} onClick={() => selectStatus('TO_BUY')}>
            A comprar{pending ? ' · ' + pending.length : ''}
          </button>
          <button type="button" aria-pressed={status === 'PURCHASED'} onClick={() => selectStatus('PURCHASED')}>
            Comprados{purchased ? ' · ' + purchased.length : ''}
          </button>
        </div>
        {notice && <p className="house-notice" role="status">{notice}</p>}
        {selectingRemoval && <p className="house-notice" role="status">Selecione o item que deseja remover.</p>}
        {writeError && <p className="error" role="alert">{writeError}</p>}
        {syncWarning && <p className="error">{syncWarning}</p>}
        {error && <><p className="error" role="alert">{error}</p>
          <button type="button" className="quiet-action" onClick={() => setAttempt(value => value + 1)}>Tentar novamente</button></>}
        {items === null ? !error && <p role="status">Carregando compras…</p> :
          visibleItems.length === 0 ? <p className="shopping-intro">Nenhum item {status === 'TO_BUY' ? 'a comprar' : 'comprado'}.</p> :
          <div className="shopping-groups">{[true, false].map(recurring => {
            const group = visibleItems.filter(item => item.recurring === recurring);
            return group.length > 0 && <section className="shopping-group" key={String(recurring)}>
              <h2>{recurring ? 'Recorrentes' : 'Esporádicas'}</h2>
              <ul>{group.map(item => {
                const done = item.status === 'PURCHASED';
                const action = done ? 'Devolver ' + item.name + ' à lista' : 'Marcar ' + item.name + ' como comprado';
                const icon = done ? <img src={check} width="17" height="17" alt="" /> : null;
                return <li key={item.id}>
                  {house.canEdit ? <button type="button" className="shopping-status-control"
                    aria-label={action} disabled={savingItem !== null || selectingRemoval}
                    onClick={() => void changeStatus(item)}><span data-purchased={done}>{icon}</span></button>
                    : <span className="shopping-status-marker" data-purchased={done} aria-hidden="true">{icon}</span>}
                  <div className="shopping-item-text">
                    {house.canEdit ? <button className="shopping-item-name" type="button" aria-label={(selectingRemoval ? 'Remover ' : 'Editar ') + item.name}
                      disabled={savingItem !== null} onClick={() => selectingRemoval ? chooseRemoval(item) : setEditing({ item })}>{item.name}</button> : <strong>{item.name}</strong>}
                    <small>
                      {item.replenishesAt && dateFormat && <>
                        Volta em <time dateTime={item.replenishesAt}>{dateFormat.format(new Date(item.replenishesAt))}</time>{' · '}
                      </>}
                      {[item.recurring ? (done ? 'Prazo de ' : 'A cada ') + item.replenishmentDays + ' dias'
                        : (done ? 'Compra esporádica' : item.category),
                      [item.quantity, item.unit].filter(value => value != null).join(' ')].filter(Boolean).join(' · ')}
                    </small>
                    {item.notes && <small>{item.notes}</small>}
                  </div>
                </li>;
              })}</ul>
            </section>;
          })}</div>}
        {status === 'PURCHASED' && purchased?.some(item => item.recurring) && <aside className="shopping-replenishment-note">
          <strong>Reposição automática</strong>
          <p>Ao vencer o prazo, o item volta para A comprar.</p>
        </aside>}
        {house.canEdit && (visibleItems?.length > 0 || selectingRemoval) && <button type="button" ref={removalAction}
          className="shopping-remove-action" disabled={savingItem !== null} onClick={() => {
            setNotice('');
            setWriteError('');
            if (!selectingRemoval && visibleItems?.length === 1) chooseRemoval(visibleItems[0]);
            else setSelectingRemoval(current => !current);
          }}>{selectingRemoval ? 'Cancelar seleção' : 'Remover item'}</button>}
        {house.canEdit && <button type="button" className="primary shopping-add" onClick={() => setEditing({ mode: 'create' })}>
          <img src={plus} alt="" />Adicionar item
        </button>}
        {house.canEdit && <button type="button" className="calendar-secondary" onClick={() => setImporting(true)}>Importar itens</button>}
      </>}
    </div>
  </main>;
}

function ShoppingRemoval({ item, busy, error, onCancel, onConfirm }) {
  const title = useRef(null);
  useEffect(() => title.current.focus(), []);

  return <section className="shopping-remove-screen" aria-labelledby="shopping-remove-title" onKeyDown={event => {
    if (event.key === 'Escape' && !busy) onCancel();
  }}>
    <p className="shopping-remove-section">Compras</p>
    <h1 id="shopping-remove-title" ref={title} tabIndex={-1}>Remover {item.name}?</h1>
    <p className="shopping-intro">Confirme para retirar o item da lista.</p>
    <div className="shopping-remove-layout">
      {item.replenishesAt && <aside className="shopping-remove-warning">
        <strong>A reposição também será cancelada</strong>
        <p>O item não voltará para A comprar na data prevista.</p>
      </aside>}
      <div className="shopping-remove-actions">
        {error && <p className="error" role="alert">{error}</p>}
        <button type="button" className="primary" disabled={busy} onClick={onConfirm}>
          {busy ? 'Removendo…' : 'Remover item'}
        </button>
        <button type="button" className="shopping-remove-action" disabled={busy} onClick={onCancel}>Cancelar</button>
      </div>
    </div>
  </section>;
}

function ShoppingForm({ initial, houseId, csrfToken, onCancel, onExpired, onSaved, onConflict }) {
  const [recurring, setRecurring] = useState(initial?.recurring ?? false);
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
      const item = initial
        ? await updateShoppingItem(houseId, initial, data, csrfToken)
        : await addShoppingItem(houseId, data, csrfToken);
      if (item === null) onExpired();
      else onSaved(item);
    } catch (failure) {
      if (failure.status === 412) onConflict();
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button type="button" className="shopping-back" disabled={busy} onClick={onCancel}><img src={back} alt="" />
      <span className="shopping-back-mobile">Compras</span><span className="shopping-back-desktop">Voltar</span>
    </button>
    <h1>{initial ? 'Editar item' : 'Adicionar item'}</h1>
    <p className="shopping-intro">{initial ? 'Atualize o item na lista compartilhada.' : 'O item entra na lista compartilhada.'}</p>
    <div className="shopping-form-layout">
      <form className={'shopping-form' + (recurring ? ' shopping-recurring' : '')} onSubmit={submit}>
        <fieldset disabled={busy}>
          <legend>Tipo de compra</legend>
          <div className="shopping-types">
            <label><input type="radio" name="type" checked={recurring} onChange={() => setRecurring(true)} /><span>Recorrente</span></label>
            <label><input type="radio" name="type" checked={!recurring} onChange={() => setRecurring(false)} /><span>Esporádica</span></label>
          </div>
          {recurring && <label className="shopping-days">Prazo de reposição<span>
            <input name="replenishmentDays" defaultValue={initial?.replenishmentDays} aria-describedby="shopping-days-help" placeholder="7 dias" type="number" min="1" max="2147483647" required />
            <small id="shopping-days-help">O prazo começa após a compra.</small>
          </span></label>}
          <label>Nome do item<input name="name" defaultValue={initial?.name} placeholder={recurring ? 'Tomate' : 'Arroz'} required /></label>
          <div className="shopping-quantity">
            <label>Quantidade<input name="quantity" defaultValue={initial?.quantity} required={initial?.quantity != null} placeholder="6" type="number" min="0" step="any" /></label>
            <label>Unidade<input name="unit" defaultValue={initial?.unit} required={Boolean(initial?.unit)} placeholder="Unidade" /></label>
          </div>
          <label>Categoria<input name="category" defaultValue={initial?.category} required={Boolean(initial?.category)} placeholder={recurring ? 'Hortifruti' : 'Mercearia'} /></label>
          <label>Observação<input name="notes" defaultValue={initial?.notes} required={Boolean(initial?.notes)} className="shopping-notes" placeholder="Ex.: comprar bem maduro" /></label>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" className="primary shopping-submit" disabled={busy}><img src={plus} alt="" />
            {busy ? 'Salvando…' : initial ? 'Salvar alterações' : 'Adicionar à lista'}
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
