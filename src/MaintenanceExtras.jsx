import React, { useEffect, useState } from 'react';
import { amountInput, cents } from './financeAmount.js';

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const historyDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const labels = { OPEN: 'Aberta', IN_PROGRESS: 'Em andamento', COMPLETED: 'Concluída' };
const blank = { provider: '', phone: '', totalMinor: '', items: [] };

export function MaintenanceExtras({ houseId, caseId, canEdit, csrfToken, revision }) {
  const [data, setData] = useState(null);
  const [imageName, setImageName] = useState('');
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [writeError, setWriteError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, retry] = useState(0);
  const path = '/api/v1/houses/' + encodeURIComponent(houseId) + '/maintenance-cases/' + encodeURIComponent(caseId);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all(['history', 'quotes', 'images'].map(async suffix => {
      const response = await fetch(path + '/' + suffix, { signal: controller.signal });
      if (!response.ok) throw new Error('Não foi possível consultar os detalhes.');
      return response.json();
    })).then(([history, quotes, images]) => {
      if (controller.signal.aborted) return;
      setData({ history, quotes, images });
      setError('');
    }).catch(failure => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [path, revision, attempt]);

  async function change(suffix, method, body) {
    setBusy(true);
    setWriteError('');
    try {
      const form = body instanceof FormData;
      const response = await fetch(path + '/' + suffix, {
        method, headers: { 'X-CSRF-TOKEN': csrfToken, ...(body && !form && { 'Content-Type': 'application/json' }) },
        body: form ? body : body ? JSON.stringify(body) : undefined,
      });
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.detail || 'Não foi possível salvar a alteração.');
      if (suffix.startsWith('quotes')) setDraft(null);
      retry(value => value + 1);
      return true;
    } catch (failure) {
      setWriteError(failure.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const hasItems = Boolean(draft?.items.length);
  const itemTotal = draft?.items.reduce((sum, item) => sum + (cents(item.amount) ?? 0), 0) ?? 0;

  function saveQuote(event) {
    event.preventDefault();
    const totalMinor = hasItems ? itemTotal : cents(draft.totalMinor);
    const items = draft.items.map(item => ({ name: item.name.trim(), amountMinor: cents(item.amount) }));
    if (!Number.isSafeInteger(totalMinor) || items.some(item => !item.name || item.amountMinor == null)) {
      setWriteError('Preencha os nomes e valores do orçamento.');
      return;
    }
    return change('quotes' + (draft.id ? '/' + draft.id : ''), draft.id ? 'PUT' : 'POST',
      { provider: draft.provider, phone: draft.phone, totalMinor, items });
  }

  return <div className="maintenance-extra">
    {error && <p role="status">{error} <button type="button" className="quiet-action" onClick={() => retry(value => value + 1)}>Tentar novamente</button></p>}
    {data && <>
      <section className="dashboard-group">
        <h2>Histórico de status</h2>
        {data.history.length ? <ol className="maintenance-timeline">{[...data.history].reverse().map((item, index) => <li key={index} aria-current={index === 0 ? 'step' : undefined}>
          <div className="maintenance-timeline-heading">
            <strong>{labels[item.status]}</strong>
            <time dateTime={item.occurredAt}>{historyDate.format(new Date(item.occurredAt))}</time>
          </div>
          {item.reason && <p>{item.reason}</p>}
        </li>)}</ol> : <p className="maintenance-empty">Nenhuma mudança de status registrada.</p>}
      </section>
      <section className="dashboard-group">
        <h2>Orçamentos</h2>
        {!data.quotes.length && <p>Nenhum orçamento registrado.</p>}
        {data.quotes.map(quote => <article className="maintenance-quote" key={quote.id}>
          <header className="maintenance-quote-heading">
            <div><h3>{quote.provider}</h3><span>{quote.phone}</span></div>
            <div className="maintenance-quote-total"><span>Total</span><strong>{currency.format(quote.totalMinor / 100)}</strong></div>
          </header>
          {quote.items.length > 0 && <ul>{quote.items.map((item, index) => <li key={index}>
            <span>{item.name}</span><strong>{currency.format(item.amountMinor / 100)}</strong>
          </li>)}</ul>}
          {canEdit && <div className="maintenance-quote-actions">
            <button type="button" className="quiet-action" disabled={busy} onClick={() => setDraft({ ...quote,
              totalMinor: amountInput.format(quote.totalMinor / 100), items: quote.items.map(item => ({ name: item.name, amount: amountInput.format(item.amountMinor / 100) })) })} aria-label={'Editar orçamento de ' + quote.provider}>Editar</button>
            <button type="button" className="quiet-action maintenance-quote-remove" disabled={busy} onClick={() => change('quotes/' + quote.id, 'DELETE')} aria-label={'Remover orçamento de ' + quote.provider}>Remover</button>
          </div>}
        </article>)}
        {canEdit && !draft && <button type="button" className="calendar-secondary" onClick={() => setDraft(blank)}><span aria-hidden="true">+ </span>Adicionar orçamento</button>}
        {canEdit && draft && <form className="finance-form" onSubmit={saveQuote}>
          <fieldset disabled={busy}>
            <label>Prestador<input required value={draft.provider} onChange={event => setDraft({ ...draft, provider: event.target.value })} /></label>
            <label>Telefone<input type="tel" required value={draft.phone} onChange={event => setDraft({ ...draft, phone: event.target.value })} /></label>
            {hasItems
              ? <label>Valor total dos itens<output aria-live="polite">{currency.format(itemTotal / 100)}</output></label>
              : <label>Valor total<input inputMode="decimal" required value={draft.totalMinor} onChange={event => setDraft({ ...draft, totalMinor: event.target.value })} /></label>}
            {draft.items.map((item, index) => <div className="finance-fields" key={index}>
              <label>Nome do item<input required value={item.name} onChange={event => setDraft({ ...draft,
                items: draft.items.map((entry, i) => i === index ? { ...entry, name: event.target.value } : entry) })} /></label>
              <label>Valor do item<input required inputMode="decimal" value={item.amount} onChange={event => setDraft({ ...draft,
                items: draft.items.map((entry, i) => i === index ? { ...entry, amount: event.target.value } : entry) })} /></label>
              <button type="button" className="quiet-action" onClick={() => setDraft({ ...draft, items: draft.items.filter((_, i) => i !== index) })}>Remover item</button>
            </div>)}
            <button type="button" className="quiet-action" onClick={() => setDraft({ ...draft, items: [...draft.items, { name: '', amount: '' }] })}>Adicionar item do orçamento</button>
            <div className="finance-actions"><button className="primary">Salvar orçamento</button>
              <button type="button" className="quiet-action" onClick={() => setDraft(null)}>Cancelar</button></div>
          </fieldset>
        </form>}
      </section>
      <section className="dashboard-group">
        <h2>Imagens</h2>
        {!data.images.length && <p>Nenhuma imagem anexada.</p>}
        <div className="maintenance-gallery">{data.images.map((id, index) => <div key={id}>
          <a href={path + '/images/' + id} target="_blank" rel="noreferrer">
            <img src={path + '/images/' + id} alt={'Imagem da manutenção ' + (index + 1)} loading="lazy" />
          </a>
          {canEdit && <button type="button" className="quiet-action" disabled={busy} onClick={() => change('images/' + id, 'DELETE')}>Remover imagem</button>}
        </div>)}</div>
        {canEdit && <form className="maintenance-upload" onSubmit={async event => {
          event.preventDefault();
          const form = event.currentTarget;
          if (await change('images', 'POST', new FormData(form))) {
            form.reset();
            setImageName('');
          }
        }}>
          <label className="maintenance-image-picker">
            <input name="file" required type="file" accept="image/jpeg,image/png"
              aria-label="Selecionar imagem" disabled={busy}
              onChange={event => setImageName(event.target.files[0]?.name ?? '')} />
            <strong>{imageName ? 'Trocar imagem' : 'Selecionar imagem'}</strong>
            <span aria-live="polite">{imageName || 'JPG ou PNG de até 5 MB'}</span>
          </label>
          <button type="submit" className="calendar-secondary" disabled={busy || !imageName}>Anexar imagem</button>
        </form>}
      </section>
    </>}
    {writeError && <p role="alert" className="error">{writeError}</p>}
  </div>;
}
