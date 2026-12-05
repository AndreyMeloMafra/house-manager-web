import { HouseNavigation } from './HouseNavigation.jsx';
import { BrandMark } from './BrandMark.jsx';
import React, { useEffect, useState } from 'react';
import home from './assets/shopping-remove-home.svg';
import chevron from './assets/house-chevron.svg';
import './finance.css';
import './calendar.css';
import { DashboardDay, DashboardActivity } from './DashboardDay.jsx';
import './dashboard.css';

const defaultCards = ['shoppingPending', 'tasksOpen', 'financialPending', 'financialOverdue', 'today'];
const names = { shoppingPending: 'Itens a comprar', tasksOpen: 'Tarefas em aberto',
  financialPending: 'Contas pendentes', financialOverdue: 'Contas vencidas', today: 'Compromissos de hoje' };

export function DashboardWorkspace({ house, revision, syncWarning, onExpired, onSelectHouse, onModules,
  onShopping, onTasks, onFinance, onAgenda, calendarRevision, csrfToken, onQuick, canRegisterMaintenance }) {
  const [cardOrder, setCardOrder] = useState(null);
  const [customize, setCustomize] = useState(null);
  const [preferenceError, setPreferenceError] = useState('');
  const [savingOrder, setSavingOrder] = useState(false);
  const preferences = '/api/v1/houses/' + encodeURIComponent(house.id) + '/dashboard/preferences';

  useEffect(() => {
    const controller = new AbortController();
    fetch(preferences, { signal: controller.signal }).then(async response => {
      if (response.ok) {
        const result = await response.json();
        if (!controller.signal.aborted && Array.isArray(result.cardOrder)) setCardOrder(result.cardOrder);
      }
    }).catch(() => {});
    return () => controller.abort();
  }, [preferences]);

  async function savePreferences() {
    setPreferenceError('');
    setSavingOrder(true);
    try {
      const response = await fetch(preferences, { method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
        body: JSON.stringify({ cardOrder: customize }) });
      if (response.status === 401) return onExpired();
      if (!response.ok) throw new Error('Mantenha ao menos um cartão visível e tente novamente.');
      setCardOrder((await response.json()).cardOrder);
      setCustomize(null);
    } catch (failure) {
      setPreferenceError(failure.message);
    } finally {
      setSavingOrder(false);
    }
  }
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [denied, setDenied] = useState(false);
  const [attempt, reload] = useState(0);
  const financeAllowed = house.canEdit && house.canAccessFinance;

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/v1/houses/' + encodeURIComponent(house.id) + '/dashboard', { signal: controller.signal })
      .then(async response => {
        if (controller.signal.aborted) return;
        if (response.status === 401) return onExpired();
        if (!response.ok) {
          setDenied(response.status === 403 || response.status === 404);
          throw new Error('Não foi possível consultar as pendências da casa.');
        }
        const result = await response.json();
        if (controller.signal.aborted) return;
        setData(result);
        setDenied(false);
        setError('');
      }).catch(failure => {
        if (!controller.signal.aborted) {
          setData(null);
          setError(failure.message);
        }
      });
    return () => controller.abort();
  }, [house.id, financeAllowed, revision, attempt, onExpired]);

  function value(key) {
    if (data?.unavailableIndicators?.includes(key) || error) return 'Indisponível';
    return Number.isInteger(data?.[key]) ? data[key] : 'Carregando…';
  }

  const showFinance = financeAllowed && (error || ['financialPending', 'financialOverdue'].some(key =>
    Number.isInteger(data?.[key]) || data?.unavailableIndicators?.includes(key)));
  const shopping = value('shoppingPending');
  const tasksOpen = value('tasksOpen');
  const allowed = defaultCards.filter(key => !key.startsWith('financial') || showFinance);
  const actions = { shoppingPending: onShopping, tasksOpen: onTasks,
    financialPending: () => onFinance('PENDING'), financialOverdue: () => onFinance('OVERDUE') };
  const day = <DashboardDay houseId={house.id} revision={calendarRevision} onAgenda={onAgenda} />;

  return <main className="shopping-page shopping-removing finance-page calendar-page dashboard-page">
    <aside className="shopping-sidebar">
      <div className="shopping-identity">
        <BrandMark />
        <div><strong>{house.name}</strong><small>House Manager</small></div>
      </div>
      <button type="button" className="shopping-switch-house" onClick={onSelectHouse}>
        <img src={home} width="20" height="20" alt="" />Trocar de casa
      </button>
      <HouseNavigation current="home" />
    </aside>
    <div className="shopping-content">
      <p className="shopping-remove-section">Painel</p>
      <h1>Visão da casa</h1>
      <p className="shopping-intro">Pendências da {house.name}</p>
      {syncWarning && <p className="error" role="status">{syncWarning}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {!denied && !customize && <button type="button" className="calendar-secondary dashboard-customize-trigger"
        onClick={() => { setPreferenceError(''); setCustomize(cardOrder ?? defaultCards); }}>Personalizar painel</button>}
      {customize && <section className="dashboard-group dashboard-customize" aria-label="Personalizar cartões">
        <h2>Ordem e visibilidade</h2>
        <div className="dashboard-option-list">{[...customize, ...allowed.filter(key => !customize.includes(key))].filter(key => allowed.includes(key)).map(key => {
          const index = customize.indexOf(key);
          return <div className="dashboard-option" key={key}>
            <label><input type="checkbox" checked={index >= 0} disabled={savingOrder} onChange={event => {
              setCustomize(event.target.checked ? [...customize, key] : customize.filter(item => item !== key));
            }} />{names[key]}</label>
            <button type="button" className="dashboard-move" disabled={savingOrder || index <= 0 || !customize.slice(0, index).some(item => allowed.includes(item))} aria-label={'Subir ' + names[key]}
              onClick={() => {
                const next = [...customize];
                let previous = index - 1;
                while (previous >= 0 && !allowed.includes(next[previous])) previous--;
                if (previous >= 0) {
                  [next[previous], next[index]] = [next[index], next[previous]];
                  setCustomize(next);
                }
              }}><span aria-hidden="true">↑</span></button>
          </div>;
        })}</div>
        <div className="dashboard-customize-actions"><button type="button" className="primary" disabled={savingOrder} onClick={savePreferences}>Salvar preferência</button>
        <button type="button" className="quiet-action" disabled={savingOrder} onClick={() => setCustomize(null)}>Cancelar</button></div>
        {preferenceError && <p role="alert" className="error">{preferenceError}</p>}
      </section>}
      {!denied && cardOrder && <div className="dashboard-group">
        {cardOrder.filter(key => allowed.includes(key)).map(key => key === 'today'
          ? <React.Fragment key={key}>{day}</React.Fragment>
          : <DashboardRow key={key} title={names[key]} detail={value(key)} onClick={actions[key]} />)}
      </div>}
      {!denied && !cardOrder && (showFinance ? <>
        <section className="dashboard-group" aria-label="Pendências">
          <h2>Pendências</h2>
          <DashboardRow title="Itens a comprar" detail={countLabel(shopping, 'item em aberto', 'itens em aberto')} onClick={onShopping} />
          <DashboardRow title="Tarefas em aberto" detail={countLabel(tasksOpen, 'tarefa na casa', 'tarefas na casa')} onClick={onTasks} />
        </section>
        <section className="dashboard-group" aria-label="Financeiro">
          <h2>Financeiro</h2>
          <DashboardRow title="Contas pendentes" detail={countLabel(value('financialPending'), 'conta não paga', 'contas não pagas')}
            onClick={() => onFinance('PENDING')} />
          <DashboardRow title="Contas vencidas" detail={countLabel(value('financialOverdue'), 'conta vencida', 'contas vencidas')}
            onClick={() => onFinance('OVERDUE')} />
        </section>
      </> : <>
        <div className="dashboard-counts" aria-label="Pendências">
          <button type="button" onClick={onShopping}><span>Itens a comprar</span><strong>{shopping}</strong></button>
          <button type="button" onClick={onTasks}><span>Tarefas em aberto</span><strong>{tasksOpen}</strong></button>
        </div>
        <section className="dashboard-group" aria-label="Atalhos">
          <h2>Atalhos</h2>
          <DashboardRow title="Compras" detail="Itens ainda a comprar" onClick={onShopping} />
          <DashboardRow title="Tarefas" detail="Todas as pendências da casa" onClick={onTasks} />
        </section>
      </>)}
      {!denied && !cardOrder && day}
      {!denied && (house.canEdit || canRegisterMaintenance) && <section className="dashboard-group" aria-label="Ações rápidas">
        <h2>Ações rápidas</h2>
        {house.canEdit && <>
          <button type="button" className="calendar-secondary" onClick={() => onQuick('tasks')}>Criar tarefa</button>
          <button type="button" className="calendar-secondary" onClick={() => onQuick('shopping')}>Adicionar compra</button>
        </>}
        {canRegisterMaintenance && <button type="button" className="calendar-secondary" onClick={() => onQuick('maintenance')}>Registrar manutenção</button>}
        {financeAllowed && <button type="button" className="calendar-secondary" onClick={() => onQuick('finance')}>Registrar despesa</button>}
      </section>}
      {!denied && <DashboardActivity houseId={house.id} revision={revision} canFinance={financeAllowed} />}
      {(error || data?.unavailableIndicators?.length > 0) && <button type="button" className="quiet-action"
        onClick={() => reload(value => value + 1)}>Tentar novamente</button>}
      <button type="button" className="calendar-secondary calendar-main-action dashboard-modules" onClick={onModules}>Ver módulos</button>
    </div>
  </main>;
}

function countLabel(count, singular, plural) {
  return typeof count === 'number' ? count + ' ' + (count === 1 ? singular : plural) : count;
}

function DashboardRow({ title, detail, onClick }) {
  return <button type="button" className="dashboard-row" onClick={onClick}>
    <span><strong>{title}</strong><small>{detail}</small></span>
    <img src={chevron} width="20" height="20" alt="" />
  </button>;
}
