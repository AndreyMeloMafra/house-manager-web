import React, { useEffect, useRef, useState } from 'react';
import back from './assets/back.svg';
import bag from './assets/shopping-remove-bag.svg';
import check from './assets/shopping-check.svg';
import home from './assets/shopping-remove-home.svg';
import mark from './assets/house-header.svg';
import completedIcon from './assets/shopping-check.svg';
import people from './assets/shopping-remove-people.svg';
import plus from './assets/shopping-plus.svg';
import tasksIcon from './assets/task-navigation.svg';
import { TaskCompletion, TaskCompletionReceipt } from './TaskCompletion.jsx';
import { readMembers } from './members.js';
import { completeTask, createTask, deleteTask, loadTasks, updateTask } from './tasks.js';
import './tasks.css';

const scopes = [
  ['MINE', 'Minhas tarefas'],
  ['UNASSIGNED', 'Sem responsável'],
  ['HOUSE_PENDING', 'Pendentes da casa'],
];
const formatDate = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', dateStyle: 'short' });
const formatWeekday = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: 'short' });
const emptyMessages = {
  MINE: 'Nenhuma tarefa pendente atribuída a você.',
  UNASSIGNED: 'Nenhuma tarefa pendente sem responsável.',
  HOUSE_PENDING: 'Nenhuma tarefa pendente nesta casa.',
};
const formatNames = new Intl.ListFormat('pt-BR', { type: 'conjunction' });

function TaskDueDate({ value, today }) {
  if (!value) return 'Sem prazo';
  const date = new Date(value + 'T00:00:00Z');
  const days = (date - new Date(today + 'T00:00:00Z')) / 86400000;
  const absolute = formatDate.format(date);
  const weekday = formatWeekday.format(date);
  const label = days === 0 ? 'Hoje' : days > 0 && days < 7
    ? weekday.charAt(0).toUpperCase() + weekday.slice(1) : absolute;
  return <time dateTime={value} title={absolute}>{label}</time>;
}

export function TaskWorkspace({ house, displayName, csrfToken, revision, memberRevision, syncWarning,
  onHome, onHouseSelection, onShopping, onMembers, onLogout, onExpired }) {
  const [creating, setCreating] = useState(false);
  const [deletingTask, setDeletingTask] = useState(false);
  const [editingTask, setEditingTask] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [completion, setCompletion] = useState(null);
  const [quickTaskId, setQuickTaskId] = useState(null);
  const [quickError, setQuickError] = useState('');
  const quickRequest = useRef(null);
  const [scope, setScope] = useState('HOUSE_PENDING');
  const [tasks, setTasks] = useState(null);
  const [timeZone, setTimeZone] = useState('America/Fortaleza');
  const taskRequest = useRef(null);
  const [members, setMembers] = useState(null);
  const [taskError, setTaskError] = useState('');
  const [memberError, setMemberError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [memberAttempt, setMemberAttempt] = useState(0);
  const [notice, setNotice] = useState('');
  const initials = displayName.trim().split(/\s+/).slice(0, 2).map(name => name[0]).join('').toUpperCase();

  useEffect(() => {
    const controller = new AbortController();
    taskRequest.current = controller;
    loadTasks(house.id, scope, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (result === null) onExpired();
      else {
        setTasks(result.items);
        setTimeZone(result.timeZone);
        setTaskError('');
      }
    }).catch(error => {
      if (!controller.signal.aborted) {
        if (error.status === 403 || error.status === 404) {
          setTasks(null);
          setTaskError('Esta casa está indisponível ou você perdeu o acesso.');
        } else {
          setTaskError('Não foi possível atualizar as tarefas. A lista pode estar desatualizada.');
        }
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
  const houseDate = new Intl.DateTimeFormat('sv-SE', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  });
  const today = houseDate.format(new Date());
  const memberNames = new Map(eligibleMembers.map(member => [member.userId, member.displayName]));

  function assignees(task) {
    const names = task.assigneeIds.map(id => memberNames.get(id)).filter(Boolean);
    return !task.assigneeIds.length ? 'Sem responsável'
      : names.length === task.assigneeIds.length ? formatNames.format(names) : 'Com responsáveis';
  }

  function showList() {
    setDeletingTask(false);
    setEditingTask(false);
    setCreating(false);
    setSelectedTask(null);
    setCompletion(null);
  }

  function taskChanged() {
    taskRequest.current?.abort();
    setAttempt(count => count + 1);
  }

  async function quickComplete(task) {
    if (!house.canEdit || quickTaskId) return;
    const completedOn = houseDate.format(new Date());
    const previous = quickRequest.current;
    const key = previous?.id === task.id && previous.version === task.version && previous.date === completedOn
      ? previous.key : crypto.randomUUID();
    quickRequest.current = { id: task.id, version: task.version, date: completedOn, key };
    setQuickTaskId(task.id);
    setQuickError('');
    setNotice('');
    try {
      const result = await completeTask(house.id, task, completedOn, key, csrfToken);
      if (result === null) {
        onExpired();
        return;
      }
      quickRequest.current = null;
      setSelectedTask(task);
      setCompletion(result);
      taskChanged();
    } catch (failure) {
      setQuickError(failure.message);
      if (failure.status === 409 || failure.status === 404) {
        quickRequest.current = null;
        taskChanged();
      }
    } finally {
      setQuickTaskId(null);
    }
  }

  function taskReopened() {
    showList();
    taskChanged();
    setNotice('Conclusão desfeita.');
  }

  const openTasks = tasks?.filter(task => task.status === 'OPEN') ?? [];
  const completedTasks = tasks?.filter(task => task.status === 'COMPLETED') ?? [];

  function renderTask(task) {
    const completedOn = task.status === 'COMPLETED' ? task.lastCompletedOn : null;
    const due = completedOn ? <>
      Concluída em <time dateTime={completedOn}>{formatDate.format(new Date(completedOn + 'T00:00:00Z'))}</time>
    </> : <TaskDueDate value={task.nextDueOn} today={today} />;
    return <li key={task.id} className="task-list-row">
      {house.canEdit && task.status === 'OPEN' ? (
        <button type="button" className="shopping-status-control task-quick-complete"
          aria-label={'Concluir ' + task.title + ' hoje'} aria-busy={quickTaskId === task.id}
          disabled={quickTaskId !== null} onClick={() => void quickComplete(task)}>
          <span role="img" aria-label="Em aberto" />
        </button>
      ) : <span className={'shopping-status-marker' + (task.status === 'COMPLETED' ? ' task-done-marker' : '')} role="img" aria-label={task.status === 'COMPLETED' ? 'Concluída' : 'Em aberto'}>
        {task.status === 'COMPLETED' && <img src={completedIcon} width="17" height="17" alt="" />}
      </span>}
      <div className="shopping-item-text">
        <button type="button" className="shopping-item-name task-open" disabled={quickTaskId !== null} onClick={() => {
          setNotice('');
          setQuickError('');
          setSelectedTask(task);
        }}>{task.title}</button>
        <small>{due} · {[
          assignees(task), task.room, task.repeatEveryDays ? 'A cada ' + task.repeatEveryDays + (task.repeatEveryDays === 1 ? ' dia' : ' dias') : null]
          .filter(Boolean).join(' · ')}</small>
        {task.description && <small>{task.description}</small>}
      </div>
    </li>;
  }

  const pageMode = completion ? ' task-receipt-page'
    : editingTask ? ' shopping-editing task-creating'
    : selectedTask ? ' shopping-editing task-completing'
    : creating && house.canEdit ? ' shopping-editing task-creating' : '';
  return <main className={'shopping-page task-page' + pageMode}>
    <aside className="shopping-sidebar">
      <div className="shopping-desktop-brand"><span className="brand-mark"><img src={mark} alt="" /></span>house manager</div>
      <div className="shopping-identity"><span className="brand-mark"><img src={mark} alt="" /></span>
        <div><strong>{house.name}</strong><small>{completion ? 'House Manager' : 'Organização da casa'}</small></div>
        <button className="shopping-avatar" type="button" aria-label="Sair" onClick={onLogout}>{initials}</button>
      </div>
      <button type="button" className="task-house-selection" onClick={onHouseSelection}>
        <img src={home} width="20" height="20" alt="" /><span><strong>{house.name}</strong><small>Trocar de casa</small></span>
      </button>
      <nav className="shopping-nav" aria-label="Seções da casa">
        <button type="button" onClick={onHome}><img src={home} width="20" height="20" alt="" />Início</button>
        <button type="button" onClick={onShopping}><img src={bag} width="20" height="20" alt="" />Compras</button>
        <button type="button" aria-current="page" onClick={showList}><img src={tasksIcon} width="20" height="20" alt="" />Tarefas</button>
        <button type="button" onClick={onMembers}><img src={people} width="20" height="20" alt="" />Moradores</button>
      </nav>
      <button className="shopping-account" type="button" onClick={onLogout} aria-label="Sair"><span>{initials}</span>{displayName.split(' ')[0]}</button>
    </aside>
    <div className="shopping-content">
      {deletingTask && house.canEdit && <TaskDeleteDialog task={selectedTask} houseId={house.id} csrfToken={csrfToken}
        onCancel={() => setDeletingTask(false)} onExpired={onExpired} onConflict={() => {
          showList();
          taskChanged();
          setQuickError('A tarefa mudou ou foi removida. Confira a lista antes de tentar novamente.');
        }} onDeleted={() => {
          setTasks(items => items?.filter(item => item.id !== selectedTask.id) ?? null);
          showList();
          taskChanged();
          setNotice('Tarefa excluída.');
        }} />}
      {completion ? <TaskCompletionReceipt house={house} csrfToken={csrfToken} task={selectedTask} completion={completion}
        author={memberNames.get(completion.completedBy) || displayName} canComplete={house.canEdit}
        onBack={showList} onReopened={taskReopened} onExpired={onExpired} /> : selectedTask && !editingTask ? (
        <TaskCompletion key={selectedTask.id} house={house} csrfToken={csrfToken} task={selectedTask} today={today}
          assignees={assignees(selectedTask)} canComplete={house.canEdit} onBack={showList}
          onEdit={() => setEditingTask(true)} onDelete={() => setDeletingTask(true)}
          onExpired={onExpired} onReopened={taskReopened} onCompleted={result => {
            setCompletion(result);
            taskChanged();
          }} />
      ) : (creating || editingTask) && house.canEdit ? <TaskForm initial={editingTask ? selectedTask : null} house={house} csrfToken={csrfToken} members={eligibleMembers}
        loadingMembers={members === null && !memberError} memberError={memberError}
        onRetryMembers={() => setMemberAttempt(count => count + 1)} onExpired={onExpired}
        onCancel={editingTask ? () => setEditingTask(false) : showList} onConflict={taskChanged} onSaved={() => {
          taskRequest.current?.abort();
          if (scope !== 'HOUSE_PENDING') setTasks(null);
          setScope('HOUSE_PENDING');
          showList();
          setNotice(editingTask ? 'Tarefa atualizada.' : 'Tarefa criada.');
          setAttempt(count => count + 1);
        }} /> : <>
        <h1>Tarefas</h1>
        <p className="shopping-intro">Veja o que precisa ser feito e quando.</p>
        <div className="shopping-filters task-filters" role="group" aria-label="Filtrar tarefas">
          {scopes.map(([value, label]) => <button type="button" key={value} aria-pressed={scope === value}
            onClick={() => {
              if (scope === value) return;
              taskRequest.current?.abort();
              setScope(value);
              setTasks(null);
              setTaskError('');
              setNotice('');
            }}>{label}</button>)}
        </div>
        {notice && <p className="house-notice" role="status">{notice}</p>}
        {syncWarning && <p className="error" role="status">{syncWarning}</p>}
        {quickError && <p className="error" role="alert">{quickError}</p>}
        {taskError && <>
          <p className="error" role="alert">{taskError}</p>
          <button type="button" className="quiet-action" onClick={() => setAttempt(count => count + 1)}>Tentar novamente</button>
        </>}
        {memberError && !taskError && <p className="error" role="status">Não foi possível atualizar os nomes dos responsáveis.</p>}
        {tasks === null ? !taskError && <p role="status">Carregando tarefas…</p> : <>
          <div className="task-status-sections">
            <TaskStatusSection id="open-tasks" title="Tarefas a fazer" items={openTasks}
              empty={emptyMessages[scope]} renderTask={renderTask} />
            <TaskStatusSection id="completed-tasks" title="Tarefas concluídas" items={completedTasks}
              empty="Nenhuma tarefa concluída nesta lista." renderTask={renderTask} />
          </div>
        </>}
        {house.canEdit && <button className="primary shopping-add" type="button" disabled={quickTaskId !== null} onClick={() => {
          setNotice('');
          setCreating(true);
        }}><img src={plus} width="20" height="20" alt="" />Criar tarefa</button>}
      </>}
    </div>
  </main>;
}

function TaskStatusSection({ id, title, items, empty, renderTask }) {
  return <section className="shopping-group task-list task-status-section" aria-labelledby={id}>
    <h2 id={id}>{title} <span className="task-status-count">{items.length}</span></h2>
    {items.length ? <ul>{items.map(renderTask)}</ul> : <p className="task-empty">{empty}</p>}
  </section>;
}

function TaskDeleteDialog({ task, houseId, csrfToken, onCancel, onDeleted, onConflict, onExpired }) {
  const dialog = useRef(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    dialog.current.showModal();
  }, []);

  async function confirm() {
    if (deleting) return;
    setDeleting(true);
    setError('');
    try {
      if (await deleteTask(houseId, task, csrfToken)) onDeleted();
      else onExpired();
    } catch (failure) {
      if (failure.status === 412 || failure.status === 404) onConflict();
      else setError(failure.message);
    } finally {
      setDeleting(false);
    }
  }

  return <dialog ref={dialog} className="house-delete-dialog" aria-labelledby="task-delete-title"
    onCancel={event => {
      event.preventDefault();
      if (!deleting) onCancel();
    }}>
    <h2 id="task-delete-title">Excluir {task.title}?</h2>
    <p>A tarefa e seus registros de conclusão serão removidos da casa.</p>
    {error && <p className="error" role="alert">{error}</p>}
    <button className="quiet-action" type="button" onClick={onCancel} disabled={deleting} autoFocus>Cancelar</button>
    <button className="primary danger-button" type="button" onClick={confirm} disabled={deleting}>
      {deleting ? 'Excluindo…' : 'Confirmar exclusão'}
    </button>
  </dialog>;
}

function TaskForm({ initial, house, csrfToken, members, loadingMembers, memberError, onRetryMembers, onExpired, onCancel, onSaved, onConflict }) {
  const days = initial?.repeatEveryDays;
  const [frequency, setFrequency] = useState(days == null ? '' : [1, 7].includes(days) ? String(days) : 'custom');
  const [showDue, setShowDue] = useState(Boolean(initial?.nextDueOn));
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

    const data = { title };
    if (!initial || (!loadingMembers && !memberError)) data.assigneeIds = fields.getAll('assigneeIds');
    for (const key of ['room', 'description', 'dueOn']) {
      const value = fields.get(key)?.trim();
      if (value || initial) data[key] = value || null;
    }
    if (frequency || initial) data.repeatEveryDays = frequency ? Number(frequency === 'custom' ? fields.get('repeatEveryDays') : frequency) : null;
    setSaving(true);
    setError('');
    try {
      const result = initial ? await updateTask(house.id, initial, data, csrfToken)
        : await createTask(house.id, data, csrfToken);
      if (result === null) onExpired();
      else onSaved();
    } catch (failure) {
      if (failure.status === 412) onConflict();
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return <>
    <button type="button" className="shopping-back" onClick={onCancel} disabled={saving} aria-label={initial ? 'Cancelar edição' : undefined}><img src={back} alt="" />
      <span className="shopping-back-mobile">Tarefas</span><span className="shopping-back-desktop">Voltar</span>
    </button>
    <h1>{initial ? 'Editar tarefa' : 'Criar tarefa'}</h1>
    <p className="shopping-intro">Organize a rotina da {house.name}.</p>
    <form className="shopping-form task-form" onSubmit={submit}>
      <fieldset disabled={saving}>
        <label>Nome da tarefa<input name="title" defaultValue={initial?.title} placeholder="Limpar o fogão" required /></label>
        <div className="task-form-row">
          <label>Ambiente<input name="room" defaultValue={initial?.room} placeholder="Cozinha" /></label>
          <label>Frequência<select value={frequency} onChange={event => setFrequency(event.target.value)}>
            <option value="">Eventual</option>
            <option value="1">Diária</option>
            <option value="7">Semanal</option>
            <option value="custom">Personalizada</option>
          </select></label>
        </div>
        {frequency === 'custom' && <label>Intervalo em dias<input type="number" name="repeatEveryDays" defaultValue={days && days !== 1 && days !== 7 ? days : undefined}
          min="1" max="2147483647" step="1" required /></label>}
        <div className="task-assignees" role="group" aria-labelledby="task-assignee-label">
          <strong id="task-assignee-label">Responsáveis · opcional</strong>
          {loadingMembers && <p role="status">Carregando moradores…</p>}
          {memberError && <><p className="error" role="alert">{memberError}</p>
            <button type="button" className="quiet-action" onClick={onRetryMembers}>Atualizar moradores</button></>}
          <div className="task-assignee-options">
            {members.map(member => <label key={member.userId}>
              <input type="checkbox" name="assigneeIds" value={member.userId} defaultChecked={initial?.assigneeIds.includes(member.userId)} />
              <span className="task-checkbox"><img src={check} width="17" height="17" alt="" /></span>
              {member.displayName}
            </label>)}
          </div>
          <small>Selecione moradores da casa ou deixe sem responsável.</small>
        </div>
        <label className="task-notes">Observação<input name="description" defaultValue={initial?.description} placeholder="Ex.: limpar também a grade" /></label>
        {showDue ? <label>Prazo · opcional<input type="date" name="dueOn" defaultValue={initial?.nextDueOn} min="0001-01-01" max="9999-12-31" /></label>
          : <button className="quiet-action task-due" type="button" onClick={() => setShowDue(true)}>Adicionar prazo</button>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary shopping-submit" type="submit" disabled={saving}>
          <img src={plus} width="20" height="20" alt="" />{saving ? 'Salvando…' : initial ? 'Salvar alterações' : 'Criar tarefa'}
        </button>
      </fieldset>
    </form>
  </>;
}
