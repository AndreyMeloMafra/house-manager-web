import { HouseNavigation } from './HouseNavigation.jsx';
import { BrandMark } from './BrandMark.jsx';
import React, { useEffect, useRef, useState } from 'react';
import home from './assets/shopping-remove-home.svg';
import chevron from './assets/house-chevron.svg';
import people from './assets/shopping-remove-people.svg';
import { amountInput, cents } from './financeAmount.js';
import { FinanceReceipts, FinanceTools, financeCategories as categories, financeRequest } from './FinanceTools.jsx';
import { FinanceSummary } from './FinanceSummary.jsx';
import { readMembers } from './members.js';
import './finance.css';

const installmentLabel = expense => expense.installmentCount ? `Parcela ${expense.installmentIndex} de ${expense.installmentCount}` : '';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

const monthLabel = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const dates = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', dateStyle: 'short' });
const dateLabel = value => dates.format(new Date(value + 'T00:00:00Z'));
const statusLabel = { NO_DUE_DATE: 'Pendente', DUE: 'Pendente', OVERDUE: 'Vencida', PAID: 'Paga' };

async function requestExpense(houseId, { signal, csrfToken, expenseId, data, payment, month, installments, cancelGroup } = {}) {
  const base = '/api/v1/houses/' + encodeURIComponent(houseId) + '/finance/expenses';
  const path = cancelGroup ? base.replace(/expenses$/, 'planning/installments/') + encodeURIComponent(cancelGroup) + '/pending' : installments ? base.replace(/expenses$/, 'planning/installments') : expenseId ? base + '/' + encodeURIComponent(expenseId) + (payment ? '/payment' : '') : month ? base + '?month=' + encodeURIComponent(month) : base;
  const method = cancelGroup ? 'DELETE' : payment || (data ? (expenseId ? 'PATCH' : 'POST') : 'GET');
  const response = await fetch(path, {
    method, signal,
    headers: csrfToken ? { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });
  if (response.status === 401) return null;
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw Object.assign(new Error(body?.detail || 'Não foi possível acessar as despesas.'), { status: response.status });
  return method === 'GET' ? { items: body, timeZone: response.headers.get('X-House-Time-Zone') || 'America/Fortaleza' } : body;
}

export function FinanceWorkspace({ house, userId, csrfToken, memberRevision, revision, incomeRevisions, initialFilter = 'ALL', onSelectHouse, onExpired, initialCreate = false }) {
  const [expenses, setExpenses] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState('');
  const [filter, setFilter] = useState(initialFilter);
  const listRequest = useRef(null);
  const [members, setMembers] = useState(null);
  const [form, setForm] = useState(initialCreate && house.canEdit ? {} : null);
  const [activeId, setActiveId] = useState(null);
  const [showSummary, setShowSummary] = useState(false);
  const [tools, setTools] = useState(null);
  const [paymentView, setPaymentView] = useState(null);
  const [timeZone, setTimeZone] = useState('America/Fortaleza');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listRequest.current = controller;
    Promise.all([requestExpense(house.id, { signal: controller.signal, month: selectedMonth }), readMembers(house.id, controller.signal)])
      .then(([items, people]) => {
        if (controller.signal.aborted) return;
        if (items === null || people === null) onExpired();
        else {
          setExpenses(items.items);
          setTimeZone(items.timeZone);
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
  }, [house.id, memberRevision, revision, attempt, selectedMonth, onExpired]);

  const names = new Map(members?.map(person => [person.userId, person.displayName]));
  const active = expenses?.find(expense => expense.id === activeId);
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const month = selectedMonth || today.slice(0, 7);
  const visibleExpenses = expenses?.filter(expense => filter === 'ALL'
    || (filter === 'PENDING' ? expense.paymentStatus === 'PENDING' : expense.dueStatus === 'OVERDUE'));
  const monthExpenses = expenses?.filter(expense => expense.dueOn?.startsWith(month)) ?? [];

  function showList() {
    setShowSummary(false);
    setTools(null);
    setForm(null);
    setActiveId(null);
    setPaymentView(null);
  }

  function changeMonth(value) {
    if (value === selectedMonth) return;
    listRequest.current?.abort();
    setExpenses(null);
    setNotice('');
    setSelectedMonth(value);
  }

  function receiveExpense(expense) {
    listRequest.current?.abort();
    if (selectedMonth && !expense.dueOn?.startsWith(selectedMonth)) {
      setExpenses(items => items?.filter(item => item.id !== expense.id) ?? []);
      setActiveId(null);
      setPaymentView(null);
      setAttempt(value => value + 1);
      return;
    }
    setExpenses(items => items?.some(item => item.id === expense.id)
      ? items.map(item => item.id === expense.id ? expense : item) : [expense, ...(items ?? [])]);
    setAttempt(value => value + 1);
  }

  async function changePayment(method, date) {
    const expense = await requestExpense(house.id, { expenseId: active.id, csrfToken, payment: method,
      data: date ? { paidOn: date } : undefined });
    if (!expense) {
      onExpired();
      return;
    }
    receiveExpense(expense);
    setPaymentView(method === 'PUT' ? 'receipt' : null);
    if (method === 'DELETE') setNotice('Marcação de pagamento desfeita.');
  }

  return <main className="shopping-page shopping-removing finance-page">
    <aside className="shopping-sidebar">
      <div className="shopping-identity">
        <BrandMark />
        <div><strong>{house.name}</strong><small>House Manager</small></div>
      </div>
      <button className="shopping-switch-house" type="button" onClick={onSelectHouse}>
        <img src={home} width="20" height="20" alt="" />Trocar de casa
      </button>
      <HouseNavigation current="modules" />
    </aside>
    <div className="shopping-content">
      <p className="shopping-remove-section">{form || active || showSummary || tools ? <button type="button" onClick={showList}>Financeiro</button> : 'Financeiro'}</p>
      {error ? <>
        <p className="error" role="alert">{error}</p>
        <button type="button" className="quiet-action" onClick={() => setAttempt(value => value + 1)}>Tentar novamente</button>
      </> : tools ? <FinanceTools view={tools} houseId={house.id} csrfToken={csrfToken} month={month} names={names}
        onBack={showList} onChanged={() => setAttempt(value => value + 1)} /> : showSummary && names.size > 0 ? (
        <FinanceSummary house={house} initialMonth={month} names={names} userId={userId} csrfToken={csrfToken} revision={revision + attempt} incomeRevisions={incomeRevisions}
          memberRevision={memberRevision} onBack={showList} onExpired={onExpired} />
      ) : form && members ? <ExpenseForm initial={form.expense} members={members} onCancel={() => setForm(null)}
        save={async (data, count, recurrence) => {
          if (recurrence) {
            const { tags, dueOn, ...expense } = data;
            await financeRequest(house.id, 'planning/series', { method: 'POST', csrfToken,
              data: { expense, tags: tags ?? '', startsOn: dueOn, ...recurrence } });
            setForm(null);
            setAttempt(value => value + 1);
            setNotice('Série cadastrada. A primeira ocorrência já está na lista.');
            return;
          }
          const installments = !form.expense && (count > 1 || Boolean(data.tags));
          const { tags, ...fields } = data;
          const result = await requestExpense(house.id, { csrfToken, expenseId: form.expense?.id, installments,
            data: installments ? { expense: fields, count, tags } : data });
          if (!result) return onExpired();
          for (const expense of Array.isArray(result) ? result : [result]) receiveExpense(expense);
          setForm(null);
          setNotice(count > 1 ? `${count} parcelas registradas.` : 'Despesa salva.');
        }} /> : active ? paymentView === 'register' ? (
          <PaymentForm expense={active} today={today} onCancel={() => setPaymentView(null)}
            onSave={date => changePayment('PUT', date)} />
        ) : <ExpenseDetail key={active.id + '-' + paymentView} expense={active} responsible={names.get(active.responsibleId)}
          houseId={house.id} csrfToken={csrfToken} receipt={paymentView === 'receipt' && Boolean(active.paidOn)} notice={notice} onBack={showList}
          onPay={() => { setNotice(''); setPaymentView('register'); }}
          onEdit={() => setForm({ expense: active })} onUndo={() => changePayment('DELETE')}
          onCancelGroup={async () => {
            const result = await requestExpense(house.id, { csrfToken, cancelGroup: active.installmentGroup });
            if (!result) return onExpired();
            setExpenses(items => items?.filter(item => item.installmentGroup !== active.installmentGroup || item.paidOn));
            showList();
            setAttempt(value => value + 1);
            setNotice(result.removed ? 'Parcelas pendentes canceladas.' : 'Nenhuma parcela pendente.');
          }} /> : <>
        <h1>Financeiro</h1>
        <p className="shopping-intro">Resumo da {house.name} · {monthLabel.format(new Date(month + '-01T00:00:00Z'))}</p>
        <div className="finance-list-filters">
          <label className="finance-month">Vencimento no mês<input type="month" aria-label="Vencimento no mês"
            value={selectedMonth} min="0001-01" max="9999-12" onChange={event => {
              if (!event.target.value || event.target.validity.valid) changeMonth(event.target.value);
            }} /></label>
          <label className="finance-month">Situação<select aria-label="Filtrar situação" value={filter} onChange={event => setFilter(event.target.value)}>
            <option value="ALL">Todas</option><option value="PENDING">Pendentes</option><option value="OVERDUE">Vencidas</option>
          </select></label>
          {selectedMonth && <button type="button" className="quiet-action" onClick={() => changeMonth('')}>Mostrar todos os meses</button>}
        </div>
        {notice && <p className="house-notice" role="status">{notice}</p>}
        {expenses === null ? <p role="status">Carregando despesas…</p> : <>
          <div className="finance-payment-counts" aria-label="Situação dos lançamentos no mês do resumo">
            {[['DUE', 'Pendentes'], ['OVERDUE', 'Vencidas'], ['PAID', 'Pagas']].map(([status, label]) => <div key={status}>
              <span>{label}</span><strong>{monthExpenses.filter(expense => expense.dueStatus === status).length}</strong>
            </div>)}
          </div>
          <section className="shopping-group finance-expenses" aria-labelledby="finance-expenses-title">
            <h2 id="finance-expenses-title">Lançamentos da casa</h2>
            {visibleExpenses.length ? <ul>{visibleExpenses.map(expense => <li key={expense.id} className="finance-expense-row">
              <div className="shopping-item-text">
                <button type="button" className="shopping-item-name finance-open-expense" onClick={() => {
                  setNotice('');
                  setActiveId(expense.id);
                }}>{expense.description}</button>
                <small>{[expense.shared ? 'Compartilhada' : 'Individual',
                  names.get(expense.responsibleId) ?? 'Responsável sem vínculo ativo', money.format(expense.amountMinor / 100),
                  expense.category, installmentLabel(expense),
                  expense.dueOn ? 'Vencimento em ' + dateLabel(expense.dueOn) : 'Sem vencimento · fora do resumo do mês'].filter(Boolean).join(' · ')}</small>
                <small className="finance-expense-status" data-status={expense.dueStatus}>{statusLabel[expense.dueStatus]}</small>
              </div>
              <img className="finance-row-chevron" src={chevron} width="20" height="20" alt="" />
            </li>)}</ul> : <p role="status">{selectedMonth ? 'Nenhuma despesa com vencimento no mês selecionado.' : filter === 'ALL' ? 'Nenhuma despesa registrada.' : 'Nenhuma despesa neste filtro.'}</p>}
          </section>
          <button type="button" className="primary finance-save" onClick={() => {
            setNotice('');
            setForm({});
          }}>Nova despesa</button>
          <div className="finance-tool-links">
            <button type="button" className="calendar-secondary" onClick={() => setShowSummary(true)}>Renda e rateio</button>
            <button type="button" className="calendar-secondary" onClick={() => setTools('series')}>Despesas recorrentes</button>
            <button type="button" className="calendar-secondary" onClick={() => setTools('budget')}>Orçamento mensal</button>
            <button type="button" className="calendar-secondary" onClick={() => setTools('evolution')}>Evolução financeira</button>
            <button type="button" className="calendar-secondary" onClick={() => setTools('import')}>Importar custos</button>
          </div>
        </>}
      </>}
    </div>
  </main>;
}

function PaymentForm({ expense, today, onSave, onCancel }) {
  const [date, setDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onSave(date);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="finance-payment-view">
    <h1>Marcar como paga</h1>
    <p className="shopping-intro">{expense.description} · {money.format(expense.amountMinor / 100)}</p>
    <form className="finance-form finance-payment-grid" onSubmit={submit}>
      <div className="finance-payment-actions">
        <label>Data de pagamento<input type="date" value={date} min="0001-01-01" max="9999-12-31"
          required disabled={busy} onChange={event => setDate(event.target.value)} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="primary" disabled={busy}>{busy ? 'Confirmando…' : 'Confirmar pagamento'}</button>
        <button type="button" className="shopping-remove-action" disabled={busy} onClick={onCancel}>Cancelar</button>
      </div>
      <aside className="shopping-remove-warning">
        <strong>Confira a data</strong>
        <p>A data inicial é hoje no fuso da casa. Você pode alterá-la antes de salvar.</p>
      </aside>
    </form>
  </div>;
}

function ExpenseDetail({ expense, responsible, houseId, csrfToken, receipt, notice, onBack, onPay, onEdit, onUndo, onCancelGroup }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const type = expense.shared ? 'Despesa compartilhada' : 'Despesa individual';
  const who = responsible ?? 'Sem vínculo ativo';

  async function cancelGroup() {
    if (busy || !window.confirm('Cancelar todas as parcelas pendentes desta despesa? As parcelas pagas serão mantidas.')) return;
    setBusy(true);
    setError('');
    try {
      await onCancelGroup();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onUndo();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="finance-payment-view">
    <h1>{receipt ? 'Pagamento registrado' : expense.description}</h1>
    <p className="shopping-intro">{receipt ? expense.description + ' · pago em ' + dateLabel(expense.paidOn)
      : type + ' · ' + money.format(expense.amountMinor / 100)}</p>
    {notice && <p className="house-notice" role="status">{notice}</p>}
    <div className="finance-payment-grid">
      <div className="finance-payment-actions">
        {error && <p className="error" role="alert">{error}</p>}
        {expense.paidOn ? <button type="button" className="shopping-remove-action" disabled={busy} onClick={undo}>
          {busy ? 'Desfazendo…' : 'Desfazer marcação'}
        </button> : <button type="button" className="primary" onClick={onPay}>Marcar como paga</button>}
        {receipt ? <button type="button" className="primary" disabled={busy} onClick={onBack}>Voltar ao Financeiro</button>
          : <button type="button" className="shopping-remove-action" disabled={busy} onClick={onEdit}>Editar despesa</button>}
        {!receipt && expense.installmentGroup && <button type="button" className="shopping-remove-action" disabled={busy}
          onClick={cancelGroup}>Cancelar parcelas pendentes</button>}
      </div>
      <aside className="shopping-remove-warning">
        <strong>Situação: {statusLabel[expense.dueStatus]}</strong>
        <p>{receipt ? type : expense.dueOn ? 'Vencimento em ' + dateLabel(expense.dueOn) : 'Sem vencimento'} · responsável: {who}</p>
        <p>{[expense.category, installmentLabel(expense), expense.tags].filter(Boolean).join(' · ')}</p>
        {expense.paidOn && !receipt && <p>Pago em {dateLabel(expense.paidOn)}</p>}
      </aside>
    </div>
    {!receipt && <FinanceReceipts houseId={houseId} expenseId={expense.id} csrfToken={csrfToken} />}
  </div>;
}

function ExpenseForm({ initial, members, save, onCancel }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [count, setCount] = useState(1);
  const [frequency, setFrequency] = useState('');
  const [startsOn, setStartsOn] = useState(initial?.dueOn ?? '');
  const previousResponsible = initial && !members.some(member => member.userId === initial.responsibleId);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    const description = values.get('description').trim();
    const categoryInput = values.get('category').trim();
    const category = categories.find(value => value.localeCompare(categoryInput, 'pt-BR', { sensitivity: 'base' }) === 0) ?? categoryInput;
    const amountMinor = cents(values.get('amount'));
    if (!description || !category || amountMinor === null) {
      setError('Preencha a descrição e a categoria e informe um valor válido, como 168,20.');
      return;
    }
    const data = { description, category, amountMinor, kind: values.get('kind'),
      responsibleId: values.get('responsibleId'), shared: values.get('shared') === 'true' };
    const tags = values.get('tags').trim();
    if (tags || initial?.tags) data.tags = tags;
    if (values.get('dueOn')) data.dueOn = values.get('dueOn');
    else if (initial?.dueOn) data.dueOn = null;
    setBusy(true);
    setError('');
    try {
      const patch = initial ? Object.fromEntries(Object.entries(data).filter(([field, value]) => initial[field] !== value)) : data;
      if (initial && Object.keys(patch).length === 0) onCancel();
      else await save(patch, count, frequency ? { frequency, endsOn: values.get('endsOn') || null } : null);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <h1>Registrar ou editar despesa</h1>
    {initial?.installmentGroup && <p className="shopping-intro">As alterações se aplicam à {installmentLabel(initial).toLowerCase()}.</p>}
    <p className="shopping-intro">Dados do lançamento da casa.</p>
    <form className="finance-form" onSubmit={submit}>
      <fieldset disabled={busy}>
        <label>Descrição<input name="description" placeholder="Energia" defaultValue={initial?.description} required /></label>
        <div className="finance-fields">
          <label>Tipo<select name="kind" defaultValue={initial?.kind ?? 'VARIABLE'}>
            <option value="VARIABLE">Variável</option><option value="FIXED">Fixa</option>
          </select></label>
          <label>Categoria<input name="category" list="expense-categories" placeholder="Moradia" defaultValue={initial?.category} required />
            <datalist id="expense-categories">{categories.map(category => <option key={category} value={category} />)}</datalist></label>
          <label>Valor<input name="amount" inputMode="decimal" placeholder="R$ 168,20"
            defaultValue={initial ? amountInput.format(initial.amountMinor / 100) : ''} required /></label>
          <label>{frequency ? 'Início da série' : count > 1 ? 'Primeiro vencimento' : initial?.installmentGroup ? 'Vencimento' : 'Vencimento · opcional'}<input name="dueOn" type="date" max="9999-12-31" value={startsOn} onChange={event => setStartsOn(event.target.value)} required={Boolean(frequency) || count > 1 || Boolean(initial?.installmentGroup)} /></label>
          {!initial && <label>Frequência<select value={frequency} onChange={event => { setFrequency(event.target.value); setCount(1); }}>
            <option value="">Despesa avulsa ou parcelada</option><option value="WEEKLY">Semanal</option><option value="MONTHLY">Mensal</option>
          </select></label>}
          {frequency && <label>Fim da série · opcional<input name="endsOn" type="date" min={startsOn || undefined} max="9999-12-31" /></label>}
          {!initial && !frequency && <label>Quantidade de parcelas<input name="count" type="number" inputMode="numeric" min="1" max="60" required
            value={count} onChange={event => setCount(event.target.valueAsNumber || '')} /></label>}
          <label>Etiquetas · opcional<input name="tags" maxLength={240} defaultValue={initial?.tags} placeholder="reforma, cozinha" /></label>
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
