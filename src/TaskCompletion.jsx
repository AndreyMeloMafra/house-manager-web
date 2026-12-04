import React, { useState } from 'react';
import back from './assets/back.svg';
import check from './assets/task-completion-check.svg';
import clock from './assets/task-completion-clock.svg';
import people from './assets/task-completion-people.svg';
import { completeTask, reopenTask } from './tasks.js';

const fullDate = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', dateStyle: 'short' });
const shortDate = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: '2-digit', month: '2-digit' });
const asDate = value => new Date(value + 'T00:00:00Z');

function frequency(task) {
  const days = task.repeatEveryDays;
  if (!days) return 'Tarefa eventual';
  if (days === 1) return 'Tarefa diária';
  if (days === 7) return 'Tarefa semanal';
  return 'A cada ' + days + ' dias';
}

export function TaskCompletion({ house, csrfToken, task, today, assignees, onBack, onEdit, onDelete, onCompleted, onReopened, onExpired, canComplete }) {
  const [date, setDate] = useState(today);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const next = date && task.repeatEveryDays ? asDate(date) : null;
  if (next) next.setUTCDate(next.getUTCDate() + task.repeatEveryDays);

  async function submit(event) {
    event.preventDefault();
    if (busy || !canComplete || task.status !== 'OPEN') return;
    setBusy(true);
    setError('');
    try {
      const result = await completeTask(house.id, task, date, key, csrfToken);
      if (result === null) onExpired();
      else onCompleted(result);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button type="button" className="shopping-back" onClick={onBack} disabled={busy}><img src={back} alt="" />
      <span className="shopping-back-mobile">Tarefas</span><span className="shopping-back-desktop">Voltar</span>
    </button>
    <h1>{task.title}</h1>
    <p className="shopping-intro">{[task.room, frequency(task)].filter(Boolean).join(' · ')}</p>
    <form className="shopping-form task-completion-form" onSubmit={submit}>
      <fieldset disabled={busy}>
        <div className="task-completion-people">
          <img src={people} width="21" height="21" alt="" />
          <div><small>Responsáveis</small><strong>{assignees}</strong></div>
        </div>
        {task.description && <p className="shopping-intro task-completion-description">{task.description}</p>}
        {task.lastCompletedOn && <p className="shopping-intro task-completion-description">
          Última realização em <time dateTime={task.lastCompletedOn}>{fullDate.format(asDate(task.lastCompletedOn))}</time>
        </p>}
        {canComplete && task.status === 'OPEN' && <>
          <label>Data da realização<input type="date" name="completedOn" value={date}
            min="0001-01-01" max="9999-12-31" required onChange={event => {
              setDate(event.target.value);
              setKey(crypto.randomUUID());
              setError('');
            }} /></label>
          {next && Number.isFinite(next.getTime()) && next.getUTCFullYear() <= 9999 && (
            <aside className="task-completion-next">
              <img src={clock} width="23" height="23" alt="" />
              <div><strong>Próxima realização prevista</strong><time dateTime={next.toISOString().slice(0, 10)}>{fullDate.format(next)}</time></div>
            </aside>
          )}
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" className="primary shopping-submit"><img src={check} width="20" height="20" alt="" />
            {busy ? 'Confirmando…' : 'Confirmar conclusão'}
          </button>
        </>}
      </fieldset>
    </form>
    {canComplete && <button type="button" className="shopping-remove-action task-undo" disabled={busy} onClick={onEdit}>Editar tarefa</button>}
    {canComplete && <button type="button" className="shopping-remove-action task-undo danger-action" disabled={busy} onClick={onDelete}>Excluir tarefa</button>}
    {canComplete && task.lastCompletionId && <UndoTask house={house} csrfToken={csrfToken} task={task} completionId={task.lastCompletionId}
      onReopened={onReopened} onExpired={onExpired} disabled={busy} />}
  </>;
}

function UndoTask({ house, csrfToken, task, completionId, onReopened, onExpired, disabled }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function undo() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await reopenTask(house.id, task.id, completionId, csrfToken);
      if (result === null) onExpired();
      else onReopened();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    {error && <p className="error" role="alert">{error}</p>}
    <button type="button" className="shopping-remove-action task-undo" disabled={busy || disabled} onClick={undo}>
      {busy ? 'Desfazendo…' : 'Desfazer última conclusão'}
    </button>
  </>;
}

export function TaskCompletionReceipt({ house, csrfToken, task, completion, author, onBack, onReopened, onExpired, canComplete }) {
  const completed = shortDate.format(asDate(completion.completedOn));
  return <section className="task-receipt">
    <p className="shopping-remove-section">Tarefas</p>
    <h1>Conclusão registrada</h1>
    <p className="shopping-intro">{task.title} · realizado em {completed}</p>
    <div className="task-receipt-layout">
      <aside className="task-receipt-next">
        <strong>Próxima realização</strong>
        <p>{completion.nextDueOn ? fullDate.format(asDate(completion.nextDueOn)) + ' · ' + frequency(task).toLowerCase()
          : 'Tarefa eventual, sem nova data prevista.'}</p>
      </aside>
      <div className="task-receipt-actions">
        <strong>Realização</strong>
        <div className="task-completion-people task-receipt-author">
          <div><strong>{author}</strong><small>Registrou a conclusão em {completed}</small></div>
        </div>
        {canComplete && <UndoTask house={house} csrfToken={csrfToken} task={task} completionId={completion.id} onReopened={onReopened} onExpired={onExpired} />}
        <button type="button" className="primary task-receipt-back" onClick={onBack}>Voltar às tarefas</button>
      </div>
    </div>
  </section>;
}
