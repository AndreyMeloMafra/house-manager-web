import React, { useEffect, useState } from 'react';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const period = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const namesList = new Intl.ListFormat('pt-BR', { type: 'conjunction' });

export function FinanceSummary({ house, initialMonth, names, userId, revision, memberRevision, onBack, onExpired }) {
  const [month, setMonth] = useState(initialMonth);
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!month) return;
    const controller = new AbortController();
    async function load() {
      const path = '/api/v1/houses/' + encodeURIComponent(house.id) + '/finance/summary?month=' + encodeURIComponent(month);
      try {
        const response = await fetch(path, { signal: controller.signal, cache: 'no-store' });
        if (controller.signal.aborted) return;
        if (response.status === 401) return onExpired();
        if (!response.ok) {
          const problem = await response.json().catch(() => null);
          throw new Error(problem?.detail || 'Não foi possível carregar o resumo.');
        }
        const body = await response.json();
        if (!controller.signal.aborted) {
          setSummary(body);
          setError('');
        }
      } catch (failure) {
        if (!controller.signal.aborted) {
          setSummary(null);
          setError(failure.message);
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [house.id, month, revision, memberRevision, attempt, onExpired]);

  return <div className="finance-summary">
    <h1>Renda e rateio</h1>
    <p className="shopping-intro">{month ? period.format(new Date(month + '-01T00:00:00Z')) + ' · ' : ''}{house.name}</p>
    <label className="finance-month">Mês de referência<input type="month" value={month} max="9999-12" onChange={event => {
      setSummary(null);
      setError('');
      setMonth(event.target.value);
    }} /></label>
    {error ? <>
      <p className="error" role="alert">{error}</p>
      <button type="button" className="quiet-action" onClick={() => setAttempt(value => value + 1)}>Tentar novamente</button>
    </> : !month ? <p role="status">Selecione o mês do resumo.</p>
      : summary?.month !== month ? <p role="status">Carregando resumo…</p>
      : <SummaryContent summary={summary} names={names} userId={userId} />}
    <button type="button" className="shopping-remove-action finance-summary-back" onClick={onBack}>Voltar ao Financeiro</button>
  </div>;
}

function SummaryContent({ summary, names, userId }) {
  const label = id => names.get(id) ?? 'Morador';
  const missing = summary.allocations.filter(item => item.incomeMinor === null).map(item => label(item.userId));
  const pending = summary.allocationStatus === 'PENDING';
  return <>
    <dl className="finance-summary-totals">
      {[['Receitas', summary.incomeMinor], ['Despesas', summary.expensesMinor], ['Pagos', summary.paidMinor],
        ['Pendentes', summary.pendingMinor], ['Saldo', summary.balanceMinor]].map(([title, amount]) => <div key={title}>
          <dt>{title}</dt><dd>{money.format(amount / 100)}</dd>
        </div>)}
    </dl>
    <div className="finance-summary-columns">
      <section className="shopping-group finance-incomes" aria-labelledby="finance-income-title">
        <h2 id="finance-income-title">Rendas de referência</h2>
        <ul>{summary.allocations.map(item => <li key={item.userId}>
          <div><strong>{label(item.userId)}{item.userId === userId ? ' · Você' : ''}</strong>
            <small>{item.incomeMinor === null ? 'Não informada' : money.format(item.incomeMinor / 100)}</small></div>
        </li>)}</ul>
      </section>
      {pending && <aside className="shopping-remove-warning finance-summary-pending" role="status">
        <strong>Rateio pendente</strong>
        <p>{summary.allocationPendingReason === 'ZERO_TOTAL_INCOME'
          ? 'A soma das rendas de referência é zero.'
          : 'Renda não informada por ' + namesList.format(missing) + '.'} As parcelas compartilhadas ainda não foram calculadas.</p>
      </aside>}
    </div>
    <section className="finance-allocations" aria-labelledby="finance-allocation-title">
      <h2 id="finance-allocation-title">Rateio por morador</h2>
      <div className="finance-allocation-cards">
        {summary.allocations.map(item => <article key={item.userId}>
          <h3>{label(item.userId)}</h3>
          <dl>
            {!pending && <><dt>Total devido</dt><dd>{money.format(item.owedMinor / 100)}</dd>
              <dt>Parcela compartilhada</dt><dd>{money.format(item.sharedOwedMinor / 100)}</dd></>}
            <dt>Despesas individuais</dt><dd>{money.format(item.individualOwedMinor / 100)}</dd>
            <dt>Responsabilidade de pagamento</dt><dd>{money.format(item.responsibleMinor / 100)}</dd>
          </dl>
        </article>)}
      </div>
    </section>
  </>;
}
