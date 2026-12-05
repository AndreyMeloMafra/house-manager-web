import React, { useEffect, useState } from 'react';
import mark from './assets/shopping-remove-mark.svg';
import home from './assets/shopping-remove-home.svg';
import bag from './assets/shopping-remove-bag.svg';
import people from './assets/shopping-remove-people.svg';
import tasks from './assets/task-navigation.svg';
import chevron from './assets/house-chevron.svg';
import './finance.css';
import './calendar.css';
import './dashboard.css';

export function DashboardWorkspace({ house, revision, syncWarning, onExpired, onSelectHouse, onModules,
  onShopping, onTasks, onMembers, onFinance }) {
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

  return <main className="shopping-page shopping-removing finance-page calendar-page dashboard-page">
    <aside className="shopping-sidebar">
      <div className="shopping-identity">
        <span className="brand-mark"><img src={mark} width="20" height="20" alt="" /></span>
        <div><strong>{house.name}</strong><small>House Manager</small></div>
      </div>
      <button type="button" className="shopping-switch-house" onClick={onSelectHouse}>
        <img src={home} width="20" height="20" alt="" />Trocar de casa
      </button>
      <nav className="shopping-nav" aria-label="Seções da casa">
        <button type="button" aria-current="page"><img src={home} width="20" height="20" alt="" />Início</button>
        <button type="button" onClick={onShopping}><img src={bag} width="20" height="20" alt="" />Compras</button>
        <button type="button" onClick={onTasks}><img src={tasks} width="20" height="20" alt="" />Tarefas</button>
        <button type="button" className="finance-desktop-nav" onClick={onMembers}><img src={people} width="20" height="20" alt="" />Moradores</button>
        <button type="button" onClick={onModules}><img src={home} width="20" height="20" alt="" />Módulos</button>
      </nav>
    </aside>
    <div className="shopping-content">
      <p className="shopping-remove-section">Painel</p>
      <h1>Visão da casa</h1>
      <p className="shopping-intro">Pendências da {house.name}</p>
      {syncWarning && <p className="error" role="status">{syncWarning}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {!denied && (showFinance ? <>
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
