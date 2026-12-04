import React, { useEffect, useState } from 'react';
import mark from './assets/shopping-remove-mark.svg';
import home from './assets/shopping-remove-home.svg';
import bag from './assets/shopping-remove-bag.svg';
import people from './assets/shopping-remove-people.svg';
import taskIcon from './assets/task-navigation.svg';
import { readMembers } from './members.js';
import './finance.css';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const amountInput = new Intl.NumberFormat('pt-BR', { useGrouping: false, minimumFractionDigits: 2 });

async function requestExpense(houseId, { signal, csrfToken, expenseId, data } = {}) {
  const path = '/api/v1/houses/' + encodeURIComponent(houseId) + '/finance/expenses';
  const response = await fetch(expenseId ? path + '/' + encodeURIComponent(expenseId) : path, data ? {
    method: expenseId ? 'PATCH' : 'POST', signal,
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
    body: JSON.stringify(data),
  } : { signal });
  if (response.status === 401) return null;
  if (response.ok) return response.json();
  const problem = await response.json().catch(() => null);
  throw new Error(problem?.detail || 'Não foi possível acessar as despesas.');
}

export function FinanceWorkspace({ house, csrfToken, memberRevision, revision, onHome, onSelectHouse, onShopping, onTasks, onMembers, onExpired }) {
  const [expenses, setExpenses] = useState(null);
  const [members, setMembers] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([requestExpense(house.id, { signal: controller.signal }), readMembers(house.id, controller.signal)])
      .then(([items, people]) => {
        if (controller.signal.aborted) return;
        if (items === null || people === null) onExpired();
        else {
          setExpenses(items);
          setMembers(people.filter(person => person.role === 'RESIDENT' || person.role === 'CREATOR_RESIDENT'));
          setError('');
        }
      }).catch(failure => {
        if (!controller.signal.aborted) {
          setExpenses(null);
          setMembers(null);
          setError(failure.message);
        }
      });
    return () => controller.abort();
  }, [house.id, memberRevision, revision, attempt, onExpired]);

  const names = new Map(members?.map(person => [person.userId, person.displayName]));
  return <main className="shopping-page shopping-removing finance-page">
    <aside className="shopping-sidebar">
      <div className="shopping-identity">
        <span className="brand-mark"><img src={mark} width="20" height="20" alt="" /></span>
        <div><strong>{house.name}</strong><small>House Manager</small></div>
      </div>
      <button className="shopping-switch-house" type="button" onClick={onSelectHouse}>
        <img src={home} width="20" height="20" alt="" />Trocar de casa
      </button>
      <nav className="shopping-nav" aria-label="Seções da casa">
        <button type="button" onClick={onHome}><img src={home} width="20" height="20" alt="" />Início</button>
        <button type="button" onClick={onShopping}><img src={bag} width="20" height="20" alt="" />Compras</button>
        <button type="button" onClick={onTasks}><img src={taskIcon} width="20" height="20" alt="" />Tarefas</button>
        <button className="finance-desktop-nav" type="button" onClick={onMembers}><img src={people} width="20" height="20" alt="" />Moradores</button>
        <button type="button" aria-current="page" onClick={() => setForm(null)}><img src={home} width="20" height="20" alt="" />Financeiro</button>
      </nav>
    </aside>
    <div className="shopping-content">
      <p className="shopping-remove-section">{form ? <button type="button" onClick={() => setForm(null)}>Financeiro</button> : 'Financeiro'}</p>
      {error ? <>
        <p className="error" role="alert">{error}</p>
        <button type="button" className="quiet-action" onClick={() => setAttempt(value => value + 1)}>Tentar novamente</button>
      </> : form && members ? <ExpenseForm initial={form.expense} members={members} onCancel={() => setForm(null)}
        save={async data => {
          const expense = await requestExpense(house.id, { data, csrfToken, expenseId: form.expense?.id });
          if (!expense) return onExpired();
          setExpenses(items => items?.some(item => item.id === expense.id) ? items.map(item => item.id === expense.id ? expense : item) : [expense, ...(items ?? [])]);
          setForm(null);
          setNotice('Despesa salva.');
          setAttempt(value => value + 1);
        }} /> : <>
        <h1>Financeiro</h1>
        <p className="shopping-intro">Lançamentos da {house.name}.</p>
        {notice && <p className="house-notice" role="status">{notice}</p>}
        {expenses === null ? <p role="status">Carregando despesas…</p> : <>
          <section className="shopping-group finance-expenses" aria-labelledby="finance-expenses-title">
            <h2 id="finance-expenses-title">Lançamentos da casa</h2>
            {expenses.length ? <ul>{expenses.map(expense => <li key={expense.id}>
              <div className="shopping-item-text">
                <button type="button" className="shopping-item-name" onClick={() => {
                  setNotice('');
                  setForm({ expense });
                }}>{expense.description}</button>
                <small>{[expense.shared ? 'Compartilhada' : 'Individual',
                  names.get(expense.responsibleId) ?? 'Responsável sem vínculo ativo', money.format(expense.amountMinor / 100),
                  expense.dueOn ? null : 'Sem vencimento'].filter(Boolean).join(' · ')}</small>
              </div>
            </li>)}</ul> : <p>Nenhuma despesa registrada.</p>}
          </section>
          <button type="button" className="primary finance-save" onClick={() => {
            setNotice('');
            setForm({});
          }}>Registrar despesa</button>
        </>}
      </>}
    </div>
  </main>;
}

function cents(input) {
  const match = input.trim().replace(/^R\$\s*/, '').match(/^(\d+|\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/);
  if (!match) return null;
  const result = Number(match[1].replaceAll('.', '')) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(result) ? result : null;
}

function ExpenseForm({ initial, members, save, onCancel }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const previousResponsible = initial && !members.some(member => member.userId === initial.responsibleId);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    const description = values.get('description').trim();
    const category = values.get('category').trim();
    const amountMinor = cents(values.get('amount'));
    if (!description || !category || amountMinor === null) {
      setError('Preencha a descrição e a categoria e informe um valor válido, como 168,20.');
      return;
    }
    const data = { description, category, amountMinor, kind: values.get('kind'),
      responsibleId: values.get('responsibleId'), shared: values.get('shared') === 'true' };
    if (values.get('dueOn')) data.dueOn = values.get('dueOn');
    else if (initial?.dueOn) data.dueOn = null;
    setBusy(true);
    setError('');
    try {
      const patch = initial ? Object.fromEntries(Object.entries(data).filter(([field, value]) => initial[field] !== value)) : data;
      if (initial && Object.keys(patch).length === 0) onCancel();
      else await save(patch);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <h1>Registrar ou editar despesa</h1>
    <p className="shopping-intro">Dados do lançamento da casa.</p>
    <form className="finance-form" onSubmit={submit}>
      <fieldset disabled={busy}>
        <label>Descrição<input name="description" placeholder="Energia" defaultValue={initial?.description} required /></label>
        <div className="finance-fields">
          <label>Tipo<select name="kind" defaultValue={initial?.kind ?? 'VARIABLE'}>
            <option value="VARIABLE">Variável</option><option value="FIXED">Fixa</option>
          </select></label>
          <label>Categoria<input name="category" placeholder="Moradia" defaultValue={initial?.category} required /></label>
          <label>Valor<input name="amount" inputMode="decimal" placeholder="R$ 168,20"
            defaultValue={initial ? amountInput.format(initial.amountMinor / 100) : ''} required /></label>
          <label>Vencimento · opcional<input name="dueOn" type="date" max="9999-12-31" defaultValue={initial?.dueOn} /></label>
        </div>
        <label>Responsável<select aria-label="Responsável" name="responsibleId" defaultValue={initial?.responsibleId ?? ''} required>
          <option value="">Selecione</option>
          {previousResponsible && <option value={initial.responsibleId}>Responsável sem vínculo ativo</option>}
          {members.map(person => <option key={person.userId} value={person.userId}>{person.displayName}</option>)}
        </select></label>
        <div role="group" aria-label="Divisão">
          <strong>Divisão</strong>
          <div className="shopping-types">
            <label><input type="radio" name="shared" value="true" defaultChecked={initial?.shared ?? true} /><span>Compartilhada</span></label>
            <label><input type="radio" name="shared" value="false" defaultChecked={initial?.shared === false} /><span>Individual</span></label>
          </div>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="finance-actions">
          <button type="submit" className="primary finance-save">{busy ? 'Salvando…' : 'Salvar despesa'}</button>
          <button type="button" className="quiet-action" onClick={onCancel}>Cancelar</button>
        </div>
      </fieldset>
    </form>
  </>;
}
