import { FilePicker } from './FilePicker.jsx';
import React, { useEffect, useState } from 'react';
import { cents } from './financeAmount.js';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const money = minor => brl.format(Number(minor) / 100);
const monthLabel = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const date = value => value?.split('-').reverse().join('/');
export const financeCategories = ['Moradia', 'Alimentação', 'Transporte', 'Saúde', 'Educação', 'Lazer', 'Outros'];

export async function financeRequest(houseId, path, { method = 'GET', csrfToken, data, signal } = {}) {
  const multipart = data instanceof FormData;
  const response = await fetch('/api/v1/houses/' + encodeURIComponent(houseId) + '/finance/' + path, {
    method, signal,
    headers: { ...(data && !multipart && { 'Content-Type': 'application/json' }), ...(csrfToken && { 'X-CSRF-TOKEN': csrfToken }) },
    body: data ? multipart ? data : JSON.stringify(data) : undefined,
  });
  if (response.status === 204) return null;
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.detail || 'Não foi possível concluir a operação.');
  return body;
}

function useFinanceAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(action) {
    setError('');
    setBusy(true);
    try {
      await action();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

export function FinanceTools({ view, houseId, csrfToken, month, names, onBack, onChanged }) {
  const common = { houseId, csrfToken, month, names, onChanged };
  return <div className="finance-tool">
    {view === 'series' ? <Series {...common} /> : view === 'import' ? <ImportCosts {...common} />
      : <Reports key={view} {...common} budgetOnly={view === 'budget'} />}
    <button type="button" className="quiet-action" onClick={onBack}>Voltar ao Financeiro</button>
  </div>;
}

function Series({ houseId, csrfToken, onChanged }) {
  const { busy, error, run } = useFinanceAction();
  const [series, setSeries] = useState(null);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void run(async () => {
      try {
        setSeries(await financeRequest(houseId, 'planning/series', { signal: controller.signal }));
      } catch (failure) {
        if (!controller.signal.aborted) throw failure;
      }
    });
    return () => controller.abort();
  }, [houseId]);

  return <>
    <h1>Despesas recorrentes</h1>
    <p className="shopping-intro">Para cadastrar uma série, selecione a frequência em Nova despesa.</p>
    {error && <p className="error" role="alert">{error}</p>}
    {notice && <p className="house-notice" role="status">{notice}</p>}
    {series?.length === 0 && <p>Nenhuma série cadastrada.</p>}
    {series?.map(item => <section key={item.id} className="finance-tool-card">
      <h2>{item.description}</h2>
      <p>{item.frequency === 'MONTHLY' ? 'Mensal' : 'Semanal'} · Desde {date(item.startsOn)}{item.endsOn && ' · Até ' + date(item.endsOn)}</p>
      <form className="finance-form" onSubmit={event => {
        event.preventDefault();
        const until = new FormData(event.currentTarget).get('until');
        void run(async () => {
          const result = await financeRequest(houseId, 'planning/series/' + item.id + '/generate?until=' + encodeURIComponent(until),
            { method: 'POST', csrfToken });
          setNotice(result.created ? result.created + ' ocorrência(s) gerada(s).' : 'Nenhuma ocorrência nova no período.');
          onChanged();
        });
      }}>
        <label>Gerar ocorrências até<input type="date" name="until" min={item.startsOn} max={item.endsOn} required /></label>
        <button className="calendar-secondary" disabled={busy}>Gerar ocorrências</button>
      </form>
    </section>)}
  </>;
}

function Reports({ houseId, csrfToken, month, names, budgetOnly }) {
  const { busy, error, run } = useFinanceAction();
  const [filters, setFilters] = useState({ from: month, to: month, category: '', kind: '' });
  const [report, setReport] = useState([]);
  const [notice, setNotice] = useState('');
  const [validation, setValidation] = useState('');
  async function load(options, signal) {
    const params = new URLSearchParams(options);
    setReport(await financeRequest(houseId, 'planning/evolution?' + params, { signal }));
  }
  useEffect(() => {
    const controller = new AbortController();
    void run(async () => {
      try { await load({ from: month, to: month, category: '', kind: '' }, controller.signal); }
      catch (failure) { if (!controller.signal.aborted) throw failure; }
    });
    return () => controller.abort();
  }, [houseId, month]);

  const field = key => ({ value: filters[key], onChange: event => setFilters({ ...filters, [key]: event.target.value }) });
  return <>
    <h1>{budgetOnly ? 'Orçamento mensal' : 'Evolução financeira'}</h1>
    {error && <p className="error" role="alert">{error}</p>}
    {notice && <p className="house-notice" role="status">{notice}</p>}
    <form className="finance-form finance-tool-card" onSubmit={event => {
      event.preventDefault();
      setNotice('');
      void run(() => load(budgetOnly ? { ...filters, to: filters.from } : filters));
    }}>
      <div className="finance-fields">
        <label>{budgetOnly ? 'Mês' : 'De'}<input type="month" required {...field('from')} /></label>
        {!budgetOnly && <>
          <label>Até<input type="month" min={filters.from} required {...field('to')} /></label>
          <label>Categoria<input list="report-categories" placeholder="Todas" {...field('category')} /></label>
          <label>Tipo<select {...field('kind')}><option value="">Todos</option><option value="FIXED">Fixa</option><option value="VARIABLE">Variável</option></select></label>
        </>}
      </div>
      <button className="calendar-secondary" disabled={busy}>Consultar</button>
    </form>
    <datalist id="report-categories">{financeCategories.map(category => <option key={category} value={category} />)}</datalist>
    {budgetOnly && <form className="finance-form finance-tool-card" onSubmit={event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const limitMinor = cents(fields.get('limit'));
      setValidation('');
      setNotice('');
      if (limitMinor == null || !Number.isSafeInteger(limitMinor)) {
        setValidation('Informe um limite válido.');
        return;
      }
      const category = fields.get('category').trim();
      const canonical = financeCategories.find(value => value.localeCompare(category, 'pt-BR', { sensitivity: 'base' }) === 0) ?? category;
      void run(async () => {
        await financeRequest(houseId, 'planning/budget/' + filters.from, { method: 'PUT', csrfToken, data: { category: canonical, limitMinor } });
        await load({ from: filters.from, to: filters.from });
        setNotice('Limite salvo.');
      });
    }}>
      <h2>Definir limite</h2>
      <label>Categoria · opcional<input name="category" list="report-categories" maxLength={120} placeholder="Orçamento geral" /></label>
      <label>Valor do limite<input name="limit" inputMode="decimal" required placeholder="R$ 1.000,00" /></label>
      {validation && <p className="error" role="alert">{validation}</p>}
      <button className="primary" disabled={busy}>Salvar limite</button>
    </form>}
    {report.map(item => <section className="finance-tool-card" key={item.month}>
      <h2>{monthLabel.format(new Date(item.month + '-01T00:00:00Z'))}</h2>
      {!budgetOnly && <>
        <dl className="finance-tool-metrics">
          <div><dt>Despesas</dt><dd>{money(item.expensesMinor)}</dd></div>
          <div><dt>Pagamentos</dt><dd>{money(item.paidMinor)}</dd></div>
        </dl>
        <h3>Rateio do mês</h3>
        {item.allocationStatus === 'PENDING' ? <p role="status">Rateio pendente{item.allocationPendingReason ? item.allocationPendingReason === 'ZERO_TOTAL_INCOME' ? ' · Renda total igual a zero' : ' · Há rendas ainda não informadas' : ''}</p> :
          item.allocations?.length ? <ul className="finance-tool-list">{item.allocations.map(allocation => <li key={allocation.userId}>
            <span>{names.get(allocation.userId) ?? 'Morador'}</span><strong>{allocation.owedMinor == null ? '—' : money(allocation.owedMinor)}</strong>
          </li>)}</ul> : <p>Sem lançamentos para rateio.</p>}
      </>}
      <h3>Limites do mês</h3>
      {!item.budgets.length && <p>Nenhum limite definido para esta consulta.</p>}
      {item.budgets.map(limit => <div className="finance-tool-limit" key={limit.category}>
        <strong>{limit.category || 'Geral'}</strong>
        <dl className="finance-tool-metrics">
          <div><dt>Limite</dt><dd>{money(limit.limitMinor)}</dd></div>
          <div><dt>Realizado</dt><dd>{money(limit.realizedMinor)}</dd></div>
          <div><dt>Comprometido</dt><dd>{money(limit.committedMinor)}</dd></div>
          <div><dt>Saldo</dt><dd className={Number(limit.remainingMinor) < 0 ? 'error' : ''}>{money(limit.remainingMinor)}</dd></div>
        </dl>
      </div>)}
    </section>)}
  </>;
}

function ImportCosts({ houseId, csrfToken, onChanged }) {
  const { busy, error, run } = useFinanceAction();
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  return <>
    <h1>Importar custos</h1>
    <p className="shopping-intro">Use um CSV UTF-8 com até 500 linhas. Informe o nome ou ID do morador responsável.</p>
    <form className="finance-form finance-tool-card" onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      setResult(null);
      setPreview(null);
      void run(async () => setPreview(await financeRequest(houseId, 'imports', { method: 'POST', csrfToken, data })));
    }}>
      <FilePicker label="Selecionar planilha CSV" hint="CSV em UTF-8 de até 512 KB" accept=".csv,text/csv"
        fileName={fileName} disabled={busy} onFileChange={name => { setFileName(name); setPreview(null); setResult(null); }} />
      <p className="finance-tool-help">Colunas obrigatórias: descrição, tipo, categoria, valor, vencimento, compartilhada e responsável. Os lançamentos são importados como pendentes.</p>
      <button className="calendar-secondary" disabled={busy || !fileName}>Conferir planilha</button>
    </form>
    {error && <p className="error" role="alert">{error}</p>}
    {result && <p className="house-notice" role="status">{result.imported} importada(s) · {result.rejected} rejeitada(s) · {result.ignored} ignorada(s)</p>}
    {preview && <section className="finance-tool-card">
      <h2>Prévia da importação</h2>
      <p>{preview.valid} válida(s) · {preview.rejected} rejeitada(s) · {preview.ignored} ignorada(s)</p>
      <ul className="finance-tool-list finance-import-rows">{preview.rows.map(row => <li key={row.line}>
        <div><strong>Linha {row.line}</strong><div>{row.draft?.description || row.field}</div>
          {row.reason && <small>{row.reason}</small>}</div>
        <div>{row.status}{row.draft && <div>{money(row.draft.amountMinor)}</div>}</div>
      </li>)}</ul>
      <button type="button" className="primary" disabled={busy || !preview.valid || Boolean(result)} onClick={() => void run(async () => {
        setResult(await financeRequest(houseId, 'imports/' + preview.id + '/confirm', { method: 'POST', csrfToken }));
        onChanged();
      })}>Importar linhas válidas</button>
    </section>}
  </>;
}

export function FinanceReceipts({ houseId, expenseId, csrfToken }) {
  const { busy, error, run } = useFinanceAction();
  const [receipts, setReceipts] = useState(null);
  const [selected, setSelected] = useState('');
  const path = 'expenses/' + encodeURIComponent(expenseId) + '/receipts';
  useEffect(() => {
    const controller = new AbortController();
    void run(async () => {
      try { setReceipts(await financeRequest(houseId, path, { signal: controller.signal })); }
      catch (failure) { if (!controller.signal.aborted) throw failure; }
    });
    return () => controller.abort();
  }, [houseId, path]);

  return <section className="finance-tool-card finance-receipts">
    <h2>Comprovantes</h2>
    {error && <p className="error" role="alert">{error}</p>}
    {receipts?.length === 0 && <p>Nenhum comprovante anexado.</p>}
    {Boolean(receipts?.length) && <ul className="finance-tool-list">{receipts.map((item, index) => <li key={item.id}>
      <a href={'/api/v1/houses/' + encodeURIComponent(houseId) + '/finance/' + path + '/' + item.id}>
        Baixar comprovante {index + 1} ({item.mime.split('/')[1].toUpperCase()})
      </a>
      <button type="button" className="quiet-action" disabled={busy} onClick={() => {
        if (!window.confirm('Remover este comprovante?')) return;
        void run(async () => {
          await financeRequest(houseId, path + '/' + item.id, { method: 'DELETE', csrfToken });
          setReceipts(items => items.filter(receipt => receipt.id !== item.id));
        });
      }}>Remover</button>
    </li>)}</ul>}
    <form className="finance-form" onSubmit={event => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      void run(async () => {
        if (data.get('file').size > 5 * 1024 * 1024) throw new Error('Selecione um arquivo de até 5 MB.');
        const receipt = await financeRequest(houseId, path, { method: 'POST', csrfToken, data });
        setReceipts(items => [...(items ?? []), receipt]);
        form.reset();
        setSelected('');
      });
    }}>
      <FilePicker label="Selecionar comprovante" hint="PDF, JPG ou PNG de até 5 MB"
        accept="image/jpeg,image/png,application/pdf" fileName={selected} onFileChange={setSelected} disabled={busy} />
      <button className="calendar-secondary" disabled={busy || !selected}>Anexar comprovante</button>
    </form>
  </section>;
}
