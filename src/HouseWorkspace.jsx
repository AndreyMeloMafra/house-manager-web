import React, { useCallback, useEffect, useRef, useState } from 'react';
import back from './assets/back.svg';
import brand from './assets/brand-home.svg';
import houseAddress from './assets/house-address.svg';
import houseCard from './assets/house-card.svg';
import houseChevron from './assets/house-chevron.svg';
import houseHeader from './assets/house-header.svg';
import housePlus from './assets/house-plus.svg';
import { createHouse, deleteHouse, loadHouse, loadHouses, updateHouse } from './houses.js';
import { useHouseSync } from './useHouseSync.js';
import { DashboardWorkspace } from './DashboardWorkspace.jsx';
import { MealWorkspace } from './MealWorkspace.jsx';
import { CalendarWorkspace } from './CalendarWorkspace.jsx';
import { MaintenanceWorkspace } from './MaintenanceWorkspace.jsx';
import { FinanceWorkspace } from './FinanceWorkspace.jsx';
import { TaskWorkspace } from './TaskWorkspace.jsx';
import { ShoppingWorkspace } from './ShoppingWorkspace.jsx';
import { MemberWorkspace } from './MemberWorkspace.jsx';

function address(house) {
  return [house.street, house.number, house.complement].filter(Boolean).join(', ');
}

export function HouseWorkspace({ userId, displayName, csrfToken, onExpired, onLogout, loggingOut, sessionError }) {
  const [calendarReturn, setCalendarReturn] = useState(() => {
    const query = new URLSearchParams(location.search);
    const house = query.get('calendarImport');
    const provider = query.get('calendarProvider');
    return house && ['GOOGLE', 'MICROSOFT'].includes(provider)
      ? { house, provider, failed: query.get('calendarAuthorization') !== 'ok' } : null;
  });
  const pendingCalendarReturn = useRef(calendarReturn);
  const [houses, setHouses] = useState(null);
  const [active, setActive] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [selectionError, setSelectionError] = useState('');
  const [selectionAttempt, setSelectionAttempt] = useState(0);

  function selectHouse(id) {
    setActive(null);
    setSelectionError('');
    setSelectedId(id);
    setViewingMembers(false);
    setViewingShopping(false);
    setViewingTasks(false);
    setViewingFinance(false);
    setViewingMaintenance(false);
    setViewingCalendar(false);
    setViewingMeals(false);
    setViewingDashboard(false);
    setFinanceFilter('ALL');
    setCalendarReturn(null);
  }
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [viewingMembers, setViewingMembers] = useState(false);
  const [viewingShopping, setViewingShopping] = useState(false);
  const [viewingDashboard, setViewingDashboard] = useState(false);
  const [financeFilter, setFinanceFilter] = useState('ALL');
  const [viewingMeals, setViewingMeals] = useState(false);
  const [mealRevision, setMealRevision] = useState(0);
  const invalidateMeals = useCallback(() => setMealRevision(value => value + 1), []);
  const [viewingCalendar, setViewingCalendar] = useState(false);
  const [calendarRevision, setCalendarRevision] = useState(0);
  const invalidateCalendar = useCallback(() => setCalendarRevision(value => value + 1), []);
  const [viewingMaintenance, setViewingMaintenance] = useState(false);
  const [maintenanceRevision, setMaintenanceRevision] = useState(0);
  const invalidateMaintenance = useCallback(() => setMaintenanceRevision(revision => revision + 1), []);
  const [viewingFinance, setViewingFinance] = useState(false);
  const [financeRevision, setFinanceRevision] = useState(0);
  const [incomeRevisions, setIncomeRevisions] = useState({});
  const invalidateIncome = useCallback(month => setIncomeRevisions(revisions => ({
    ...revisions, [month]: (revisions[month] ?? 0) + 1,
  })), []);
  const invalidateFinance = useCallback(() => setFinanceRevision(revision => revision + 1), []);
  const [viewingTasks, setViewingTasks] = useState(false);
  const [taskRevision, setTaskRevision] = useState(0);
  const invalidateTasks = useCallback(() => setTaskRevision(revision => revision + 1), []);
  const [shoppingRevision, setShoppingRevision] = useState(0);
  const invalidateShopping = useCallback(() => setShoppingRevision(revision => revision + 1), []);
  const [memberRevision, setMemberRevision] = useState(0);
  const invalidateMembers = useCallback(() => setMemberRevision(revision => revision + 1), []);
  const [deleting, setDeleting] = useState(null);
  const [loadingError, setLoadingError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState('');
  const receiveHouse = useCallback(house => {
    const newest = value => !value || value.version <= house.version ? house : value;
    setActive(current => newest(current));
    setHouses(items => items?.map(item => item.id === house.id ? newest(item) : item));
  }, []);
  const unavailable = useCallback(message => {
    setActive(null);
    setEditing(null);
    setSelectionError(message);
  }, []);
  const removeHouse = useCallback(id => {
    setHouses(items => items?.filter(house => house.id !== id));
    setActive(current => current?.id === id ? null : current);
    setSelectedId(current => current === id ? null : current);
    setEditing(current => current?.id === id ? null : current);
    setDeleting(current => current?.id === id ? null : current);
  }, []);
  const onAccessRevoked = useCallback(id => {
    removeHouse(id);
    setNotice('Seu acesso a uma casa foi encerrado.');
  }, [removeHouse]);
  const onDeleted = useCallback(id => {
    removeHouse(id);
    setNotice('Uma casa foi removida da sua lista.');
  }, [removeHouse]);
  const onResync = useCallback(items => {
    const available = id => items.some(house => house.id === id);
    setHouses(items);
    setActive(current => current && available(current.id) ? current : null);
    setSelectedId(current => available(current) ? current : null);
    setEditing(current => current && available(current.id) ? current : null);
    setDeleting(current => current && available(current.id) ? current : null);
  }, []);
  const syncWarning = useHouseSync(active?.id, houses !== null, receiveHouse, onExpired, unavailable, onDeleted, onResync, invalidateMembers, userId, onAccessRevoked, invalidateShopping, invalidateTasks, invalidateFinance, invalidateIncome, invalidateMaintenance, invalidateCalendar, invalidateMeals);

  useEffect(() => {
    const controller = new AbortController();
    loadHouses(controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (result === null) {
        onExpired();
        return;
      }
      setHouses(result);
      const resume = pendingCalendarReturn.current;
      pendingCalendarReturn.current = null;
      if (resume && result.some(house => house.id === resume.house)) {
        setSelectedId(resume.house);
        setViewingCalendar(true);
      } else if (result.length === 1) selectHouse(result[0].id);
      if (resume) {
        const url = new URL(location.href);
        for (const key of ['calendarImport', 'calendarProvider', 'calendarAuthorization']) url.searchParams.delete(key);
        history.replaceState(history.state, '', url);
      }
    }).catch(error => {
      if (!controller.signal.aborted) setLoadingError(error.message);
    });
    return () => controller.abort();
  }, [attempt, onExpired]);

  useEffect(() => {
    if (selectedId === null) return;
    const controller = new AbortController();
    loadHouse(selectedId, controller.signal).then(house => {
      if (controller.signal.aborted) return;
      if (house === null) onExpired();
      else setActive(house);
    }).catch(error => {
      if (!controller.signal.aborted) setSelectionError(error.message);
    });
    return () => controller.abort();
  }, [selectedId, selectionAttempt, onExpired]);

  if (viewingMeals && active) {
    return <MealWorkspace key={active.id} house={active} csrfToken={csrfToken} revision={mealRevision}
      syncWarning={syncWarning} onExpired={onExpired}
      onHome={() => setViewingMeals(false)} onSelectHouse={() => selectHouse(null)}
      onShopping={() => { setViewingMeals(false); setViewingShopping(true); }}
      onTasks={() => { setViewingMeals(false); setViewingTasks(true); }}
      onMembers={() => { setViewingMeals(false); setViewingMembers(true); }} />;
  }

  if (viewingCalendar && active) {
    return <CalendarWorkspace key={active.id} house={active} userId={userId} csrfToken={csrfToken}
      revision={calendarRevision} memberRevision={memberRevision} syncWarning={syncWarning} importReturn={calendarReturn}
      onHome={() => { setCalendarReturn(null); setViewingCalendar(false); }} onSelectHouse={() => selectHouse(null)} onExpired={onExpired}
      onShopping={() => { setCalendarReturn(null); setViewingCalendar(false); setViewingShopping(true); }}
      onTasks={() => { setCalendarReturn(null); setViewingCalendar(false); setViewingTasks(true); }}
      onMembers={() => { setCalendarReturn(null); setViewingCalendar(false); setViewingMembers(true); }} />;
  }

  if (viewingMaintenance && active) {
    return <MaintenanceWorkspace key={active.id} house={active} userId={userId} csrfToken={csrfToken}
      revision={maintenanceRevision} memberRevision={memberRevision} syncWarning={syncWarning}
      onHome={() => setViewingMaintenance(false)} onSelectHouse={() => selectHouse(null)} onExpired={onExpired}
      onShopping={() => { setViewingMaintenance(false); setViewingShopping(true); }}
      onTasks={() => { setViewingMaintenance(false); setViewingTasks(true); }}
      onMembers={() => { setViewingMaintenance(false); setViewingMembers(true); }} />;
  }

  if (viewingFinance && active?.canEdit && active.canAccessFinance) {
    return <FinanceWorkspace key={active.id} house={active} userId={userId} csrfToken={csrfToken} memberRevision={memberRevision} revision={financeRevision} incomeRevisions={incomeRevisions} initialFilter={financeFilter}
      onHome={() => setViewingFinance(false)} onSelectHouse={() => selectHouse(null)} onExpired={onExpired}
      onShopping={() => { setViewingFinance(false); setViewingShopping(true); }}
      onTasks={() => { setViewingFinance(false); setViewingTasks(true); }}
      onMembers={() => { setViewingFinance(false); setViewingMembers(true); }} />;
  }

  if (viewingTasks && active) {
    return <TaskWorkspace key={active.id} house={active} displayName={displayName} csrfToken={csrfToken}
      revision={taskRevision} memberRevision={memberRevision} syncWarning={syncWarning}
      onHome={() => setViewingTasks(false)} onHouseSelection={() => selectHouse(null)}
      onShopping={() => {
        setViewingTasks(false);
        setViewingShopping(true);
      }} onMembers={() => {
        setViewingTasks(false);
        setViewingMembers(true);
      }} onLogout={onLogout} onExpired={onExpired} />;
  }

  if (viewingShopping && active) {
    return <ShoppingWorkspace key={active.id} house={active} displayName={displayName} csrfToken={csrfToken}
      revision={shoppingRevision} syncWarning={syncWarning} onBack={() => setViewingShopping(false)}
      onHouseSelection={() => selectHouse(null)} onTasks={() => {
        setViewingShopping(false);
        setViewingTasks(true);
      }}
      onMembers={() => {
        setViewingShopping(false);
        setViewingMembers(true);
      }} onLogout={onLogout} onExpired={onExpired} />;
  }

  if (viewingMembers && active) {
    return <MemberWorkspace key={active.id} house={active} userId={userId} displayName={displayName} csrfToken={csrfToken} revision={memberRevision} syncWarning={syncWarning}
      onBack={() => setViewingMembers(false)} onExpired={onExpired} onLeft={() => onAccessRevoked(active.id)} />;
  }

  if (editing) {
    return <HouseForm initial={editing} csrfToken={csrfToken} onExpired={onExpired}
      onCancel={() => {
        setEditing(null);
        setSelectionAttempt(value => value + 1);
      }}
      onSaved={house => {
        receiveHouse(house);
        setEditing(null);
        setNotice('Dados da casa salvos.');
      }} />;
  }

  if (creating) {
    return (
      <HouseForm csrfToken={csrfToken} onExpired={onExpired}
        onCancel={() => setCreating(false)}
        onSaved={house => {
          setHouses([...houses, house]);
          selectHouse(houses.length === 0 ? house.id : null);
          setCreating(false);
          setNotice('Casa criada com sucesso.');
        }} />
    );
  }

  if (viewingDashboard && active) {
    return <DashboardWorkspace key={active.id} house={active} revision={shoppingRevision + taskRevision + financeRevision + memberRevision}
      syncWarning={syncWarning} onExpired={onExpired} onSelectHouse={() => selectHouse(null)}
      onModules={() => setViewingDashboard(false)} onShopping={() => setViewingShopping(true)}
      onTasks={() => setViewingTasks(true)} onMembers={() => setViewingMembers(true)}
      onFinance={filter => { setFinanceFilter(filter); setViewingFinance(true); }} />;
  }

  return (
    <main className={active ? 'frame houses-page house-overview' : 'frame houses-page'}>
      <header className="houses-header">
        <div className="brand">
          <span className="brand-mark">
            <img src={active ? houseHeader : brand} width={active ? 20 : 19} height={active ? 20 : 19} alt="" />
          </span>
          <div className="house-header-name">
            {active ? (
              <><h2>{active.name}</h2><small>Organização da casa</small></>
            ) : 'house manager'}
          </div>
        </div>
        <button className="quiet-action" type="button" onClick={onLogout} disabled={loggingOut} title={displayName}>
          {loggingOut ? 'Saindo…' : 'Sair'}
        </button>
      </header>
      <h1>{active ? 'Visão da casa' : 'Suas casas'}</h1>
      <p className="houses-intro">
        {active ? 'Dados e configurações da casa.' : houses?.length ? 'Escolha uma casa para continuar.' : ''}
      </p>
      {sessionError && <p className="error" role="alert">{sessionError}</p>}
      {notice && <p className="house-notice" role="status">{notice}</p>}
      {syncWarning && <p className="error">{syncWarning}</p>}
      {deleting && <DeleteHouseDialog house={deleting} csrfToken={csrfToken} onExpired={onExpired}
        onCancel={() => setDeleting(null)} onDeleted={() => {
          removeHouse(deleting.id);
          setNotice('Casa excluída.');
        }} />}
      {loadingError ? (
        <div className="house-section">
          <p className="error" role="alert">{loadingError}</p>
          <button className="primary" type="button" onClick={() => {
            setLoadingError('');
            setAttempt(value => value + 1);
          }}>Tentar novamente</button>
        </div>
      ) : houses === null ? (
        <p className="loading" role="status">Carregando suas casas…</p>
      ) : selectedId ? (
        <section className="house-detail">
          {active ? (
            <>
              <div className="house-summary">
                <div>
                  <h2>Endereço da casa</h2>
                  <p>{address(active) || 'Endereço não informado.'}</p>
                </div>
                <span className="house-summary-mark"><img src={houseAddress} width="20" height="20" alt="" /></span>
              </div>
              <button className="primary house-secondary" type="button" onClick={() => setViewingDashboard(true)}>
                Painel
              </button>
              <button className="primary house-secondary" type="button" onClick={() => setViewingMembers(true)}>
                Moradores
              </button>
              <button className="primary house-secondary" type="button" onClick={() => setViewingShopping(true)}>
                Compras
              </button>
              <button className="primary house-secondary" type="button" onClick={() => setViewingTasks(true)}>
                Tarefas
              </button>
              {active.canEdit && active.canAccessFinance && <button className="primary house-secondary" type="button"
                onClick={() => { setFinanceFilter('ALL'); setViewingFinance(true); }}>
                Financeiro
              </button>}
              <button className="primary house-secondary" type="button" onClick={() => setViewingMeals(true)}>
                Refeições
              </button>
              <button className="primary house-secondary" type="button" onClick={() => setViewingCalendar(true)}>
                Agenda
              </button>
              <button className="primary house-secondary" type="button" onClick={() => setViewingMaintenance(true)}>
                Manutenções
              </button>
              {(active.canEdit || active.canDelete) && (
                <section className="house-settings" aria-labelledby="house-settings-heading">
                  <h2 id="house-settings-heading">Configurações</h2>
                  {active.canEdit && (
                    <button className="house-setting" type="button" onClick={() => {
                      setNotice('');
                      setEditing(active);
                    }}>Editar dados da casa<img src={houseChevron} width="20" height="20" alt="" /></button>
                  )}
                  {active.canDelete && (
                    <button className="house-setting danger-action" type="button" onClick={() => {
                      setNotice('');
                      setDeleting(active);
                    }}>Excluir casa</button>
                  )}
                </section>
              )}
            </>
          ) : selectionError ? (
            <>
              <p className="error" role="alert">{selectionError}</p>
              <button className="quiet-action" type="button" onClick={() => {
                setSelectionError('');
                setSelectionAttempt(value => value + 1);
              }}>Tentar novamente</button>
            </>
          ) : <p className="loading" role="status">Carregando dados da casa…</p>}
          <button className="primary house-secondary" type="button" onClick={() => selectHouse(null)}>
            <img src={back} width="20" height="20" alt="" />Suas casas
          </button>
        </section>
      ) : (
        <section className="house-list-section">
          {houses.length === 0 ? <p>Crie sua primeira casa para começar.</p> : (
            <>
              <h2>Casas disponíveis</h2>
              <ul className="house-list">
                {houses.map(house => (
                  <li key={house.id}>
                    <button type="button" onClick={() => selectHouse(house.id)}>
                      <span className="house-card-mark"><img src={houseCard} width="24" height="24" alt="" /></span>
                      <span className="house-card-text">
                        <strong>{house.name}</strong>
                        {address(house) && <span className="house-list-address">{address(house)}</span>}
                      </span>
                      <img src={houseChevron} width="20" height="20" alt="" />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <button className="primary house-secondary" type="button" onClick={() => {
            setNotice('');
            setCreating(true);
          }}>
            <img src={housePlus} width="20" height="20" alt="" />Criar casa
          </button>
        </section>
      )}
    </main>
  );
}

function HouseForm({ initial, csrfToken, onExpired, onCancel, onSaved }) {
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
      const data = { ...fields, name };
      const house = initial ? await updateHouse(initial, data, csrfToken) : await createHouse(data, csrfToken);
      if (house === null) onExpired();
      else onSaved(house);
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
      <h1>{initial ? 'Editar dados da casa' : 'Criar casa'}</h1>
      <p>Só o nome da casa é obrigatório.</p>
      <form className="house-form" onSubmit={submit} noValidate>
        <label>
          Nome da casa
          <input name="name" defaultValue={initial?.name ?? ''} placeholder="Casa do Ipê" required aria-invalid={missingName}
            aria-describedby={missingName ? 'name-error' : undefined}
            onChange={() => setMissingName(false)} />
        </label>
        {missingName && <p className="error" id="name-error" role="alert">Informe o nome da casa.</p>}
        <label>Logradouro · opcional<input name="street" defaultValue={initial?.street ?? ''} placeholder="Rua das Acácias" /></label>
        <div className="house-address-row">
          <label>Nº · opcional<input name="number" defaultValue={initial?.number ?? ''} placeholder="120" /></label>
          <label>Complemento · opcional<input name="complement" defaultValue={initial?.complement ?? ''} placeholder="Apartamento 302" /></label>
        </div>
        <div className="house-form-actions">
          {error && <p className="error" role="alert">{error}</p>}
          <button className="primary" type="submit" disabled={busy}>{busy ? 'Salvando…' : initial ? 'Salvar alterações' : 'Criar casa'}</button>
        </div>
      </form>
    </main>
  );
}

function DeleteHouseDialog({ house, csrfToken, onCancel, onDeleted, onExpired }) {
  const dialog = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    dialog.current.showModal();
  }, []);

  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (await deleteHouse(house.id, csrfToken)) onDeleted();
      else onExpired();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className="house-delete-dialog" aria-labelledby="delete-house-title" onCancel={event => {
      event.preventDefault();
      if (!busy) onCancel();
    }}>
      <h2 id="delete-house-title">Excluir {house.name}?</h2>
      <p>Esta ação é permanente. Todos os moradores perderão o acesso. Os vínculos, convites pendentes e dados da casa serão removidos.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="quiet-action" type="button" onClick={onCancel} disabled={busy} autoFocus>Cancelar</button>
      <button className="primary danger-button" type="button" onClick={confirm} disabled={busy}>
        {busy ? 'Excluindo…' : 'Confirmar exclusão'}
      </button>
    </dialog>
  );
}
