import React, { useEffect, useState } from 'react';
import back from './assets/back.svg';
import bag from './assets/shopping-remove-bag.svg';
import check from './assets/shopping-check.svg';
import home from './assets/shopping-remove-home.svg';
import mark from './assets/house-header.svg';
import people from './assets/shopping-remove-people.svg';
import plus from './assets/shopping-plus.svg';
import tasksIcon from './assets/task-navigation.svg';
import { readMembers } from './members.js';
import { createTask, loadTasks } from './tasks.js';
import './tasks.css';

const scopes = [
  ['MINE', 'Minhas tarefas'],
  ['UNASSIGNED', 'Sem responsável'],
  ['HOUSE_PENDING', 'Pendentes da casa'],
];
const formatDate = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', dateStyle: 'short' });
const formatNames = new Intl.ListFormat('pt-BR', { type: 'conjunction' });

export function TaskWorkspace({ house, displayName, csrfToken, revision, memberRevision, syncWarning,
  onHome, onHouseSelection, onShopping, onMembers, onLogout, onExpired }) {
  const [creating, setCreating] = useState(false);
  const [scope, setScope] = useState('HOUSE_PENDING');
  const [tasks, setTasks] = useState(null);
  const [members, setMembers] = useState(null);
  const [taskError, setTaskError] = useState('');
  const [memberError, setMemberError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [memberAttempt, setMemberAttempt] = useState(0);
  const [notice, setNotice] = useState('');
  const initials = displayName.trim().split(/\s+/).slice(0, 2).map(name => name[0]).join('').toUpperCase();

  useEffect(() => {
    const controller = new AbortController();
    loadTasks(house.id, scope, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (result === null) onExpired();
      else {
        setTasks(result);
        setTaskError('');
      }
    }).catch(error => {
      if (!controller.signal.aborted) {
        setTasks(null);
        setTaskError(error.message);
      }
    });
    return () => controller.abort();
  }, [house.id, scope, revision, memberRevision, attempt, onExpired]);

  useEffect(() => {
    const controller = new AbortController();
    readMembers(house.id, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (result === null) onExpired();
      else {
        setMembers(result);
        setMemberError('');
      }
    }).catch(error => {
      if (!controller.signal.aborted) setMemberError(error.message);
    });
    return () => controller.abort();
  }, [house.id, memberRevision, memberAttempt, onExpired]);

  const eligibleMembers = (members ?? []).filter(member => member.role !== 'VISITOR');
  const memberNames = new Map(eligibleMembers.map(member => [member.userId, member.displayName]));

  return <main className={'shopping-page task-page' + (creating && house.canEdit ? ' shopping-editing task-creating' : '')}>
    <aside className="shopping-sidebar">
      <div className="shopping-desktop-brand"><span className="brand-mark"><img src={mark} alt="" /></span>house manager</div>
      <div className="shopping-identity"><span className="brand-mark"><img src={mark} alt="" /></span>
        <div><strong>{house.name}</strong><small>Organização da casa</small></div>
        <button className="shopping-avatar" type="button" aria-label="Sair" onClick={onLogout}>{initials}</button>
      </div>
      <button type="button" className="task-house-selection" onClick={onHouseSelection}>
        <img src={home} width="20" height="20" alt="" /><span><strong>{house.name}</strong><small>Trocar de casa</small></span>
      </button>
      <nav className="shopping-nav" aria-label="Seções da casa">
        <button type="button" onClick={onHome}><img src={home} width="20" height="20" alt="" />Início</button>
        <button type="button" onClick={onShopping}><img src={bag} width="20" height="20" alt="" />Compras</button>
        <button type="button" aria-current="page" onClick={() => setCreating(false)}><img src={tasksIcon} width="20" height="20" alt="" />Tarefas</button>
        <button type="button" onClick={onMembers}><img src={people} width="20" height="20" alt="" />Moradores</button>
      </nav>
      <button className="shopping-account" type="button" onClick={onLogout} aria-label="Sair"><span>{initials}</span>{displayName.split(' ')[0]}</button>
    </aside>
    <div className="shopping-content">
      {creating && house.canEdit ? <TaskForm house={house} csrfToken={csrfToken} members={eligibleMembers}
        loadingMembers={members === null && !memberError} memberError={memberError}
        onRetryMembers={() => setMemberAttempt(count => count + 1)} onExpired={onExpired}
        onCancel={() => setCreating(false)} onSaved={() => {
          if (scope !== 'HOUSE_PENDING') setTasks(null);
          setScope('HOUSE_PENDING');
          setCreating(false);
          setNotice('Tarefa criada.');
          setAttempt(count => count + 1);
        }} /> : <>
        <h1>Tarefas</h1>
        <p className="shopping-intro">Veja o que precisa ser feito e quando.</p>
        <div className="shopping-filters task-filters" role="group" aria-label="Filtrar tarefas">
          {scopes.map(([value, label]) => <button type="button" key={value} aria-pressed={scope === value}
            onClick={() => {
              if (scope === value) return;
              setScope(value);
              setTasks(null);
              setTaskError('');
              setNotice('');
            }}>{label}</button>)}
        </div>
        {notice && <p className="house-notice" role="status">{notice}</p>}
        {syncWarning && <p className="error">{syncWarning}</p>}
        {taskError ? <>
          <p className="error" role="alert">{taskError}</p>
          <button type="button" className="quiet-action" onClick={() => setAttempt(count => count + 1)}>Tentar novamente</button>
        </> : tasks === null ? <p role="status">Carregando tarefas…</p> : tasks.length === 0 ? (
          <p className="shopping-intro">Nenhuma tarefa nesta lista.</p>
        ) : <section className="shopping-group task-list">
          <ul>{tasks.map(task => {
            const names = task.assigneeIds.map(id => memberNames.get(id)).filter(Boolean);
            const assignees = !task.assigneeIds.length ? 'Sem responsável'
              : names.length === task.assigneeIds.length ? formatNames.format(names) : 'Com responsáveis';
            return <li key={task.id}>
              <span className="shopping-status-marker" aria-hidden="true" />
              <div className="shopping-item-text">
                <strong>{task.title}</strong>
                <small>{[task.nextDueOn ? formatDate.format(new Date(task.nextDueOn + 'T00:00:00Z')) : 'Sem prazo',
                  assignees, task.room, task.repeatEveryDays ? 'A cada ' + task.repeatEveryDays + (task.repeatEveryDays === 1 ? ' dia' : ' dias') : null]
                  .filter(Boolean).join(' · ')}</small>
                {task.description && <small>{task.description}</small>}
              </div>
            </li>;
          })}</ul>
        </section>}
        {house.canEdit && <button className="primary shopping-add" type="button" onClick={() => {
          setNotice('');
          setCreating(true);
        }}><img src={plus} width="20" height="20" alt="" />Criar tarefa</button>}
      </>}
    </div>
  </main>;
}

function TaskForm({ house, csrfToken, members, loadingMembers, memberError, onRetryMembers, onExpired, onCancel, onSaved }) {
  const [frequency, setFrequency] = useState('');
  const [showDue, setShowDue] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const fields = new FormData(event.currentTarget);
    const title = fields.get('title').trim();
    if (!title) {
      setError('Informe o nome da tarefa.');
      event.currentTarget.elements.title.focus();
      return;
    }

    const data = { title, assigneeIds: fields.getAll('assigneeIds') };
    for (const key of ['room', 'description', 'dueOn']) {
      const value = fields.get(key)?.trim();
      if (value) data[key] = value;
    }
    if (frequency) data.repeatEveryDays = Number(frequency === 'custom' ? fields.get('repeatEveryDays') : frequency);
    setSaving(true);
    setError('');
    try {
      if (await createTask(house.id, data, csrfToken) === null) onExpired();
      else onSaved();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return <>
    <button type="button" className="shopping-back" onClick={onCancel} disabled={saving}><img src={back} alt="" />
      <span className="shopping-back-mobile">Tarefas</span><span className="shopping-back-desktop">Voltar</span>
    </button>
    <h1>Criar tarefa</h1>
    <p className="shopping-intro">Organize a rotina da {house.name}.</p>
    <form className="shopping-form task-form" onSubmit={submit}>
      <fieldset disabled={saving}>
        <label>Nome da tarefa<input name="title" placeholder="Limpar o fogão" required /></label>
        <div className="task-form-row">
          <label>Ambiente<input name="room" placeholder="Cozinha" /></label>
          <label>Frequência<select value={frequency} onChange={event => setFrequency(event.target.value)}>
            <option value="">Eventual</option>
            <option value="1">Diária</option>
            <option value="7">Semanal</option>
            <option value="custom">Personalizada</option>
          </select></label>
        </div>
        {frequency === 'custom' && <label>Intervalo em dias<input type="number" name="repeatEveryDays"
          min="1" max="2147483647" step="1" required /></label>}
        <div className="task-assignees" role="group" aria-labelledby="task-assignee-label">
          <strong id="task-assignee-label">Responsáveis · opcional</strong>
          {loadingMembers && <p role="status">Carregando moradores…</p>}
          {memberError && <><p className="error" role="alert">{memberError}</p>
            <button type="button" className="quiet-action" onClick={onRetryMembers}>Atualizar moradores</button></>}
          <div className="task-assignee-options">
            {members.map(member => <label key={member.userId}>
              <input type="checkbox" name="assigneeIds" value={member.userId} />
              <span className="task-checkbox"><img src={check} width="17" height="17" alt="" /></span>
              {member.displayName}
            </label>)}
          </div>
          <small>Selecione moradores da casa ou deixe sem responsável.</small>
        </div>
        <label className="task-notes">Observação<input name="description" placeholder="Ex.: limpar também a grade" /></label>
        {showDue ? <label>Prazo · opcional<input type="date" name="dueOn" min="0001-01-01" max="9999-12-31" /></label>
          : <button className="quiet-action task-due" type="button" onClick={() => setShowDue(true)}>Adicionar prazo</button>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary shopping-submit" type="submit" disabled={saving}>
          <img src={plus} width="20" height="20" alt="" />{saving ? 'Criando…' : 'Criar tarefa'}
        </button>
      </fieldset>
    </form>
  </>;
}
