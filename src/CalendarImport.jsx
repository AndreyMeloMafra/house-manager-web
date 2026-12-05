import React, { useEffect, useState } from 'react';
import chevron from './assets/house-chevron.svg';
import { dayLabel, localDateTime, weekLabel } from './calendarDates.js';

const maxBytes = 512 * 1024;
const providers = { GOOGLE: 'Google Agenda', MICROSOFT: 'Microsoft Outlook / 365' };

import { FilePicker } from './FilePicker.jsx';

export function CalendarImport({ houseId, week, zone, csrfToken, onExpired, onComplete, importReturn }) {
  const [mode, setMode] = useState(importReturn?.provider ?? 'source');
  const [connection, setConnection] = useState(null);
  const [calendars, setCalendars] = useState(null);
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState(null);
  const [selected, setSelected] = useState({});
  const [error, setError] = useState(importReturn?.failed ? 'A autorização não foi concluída. Você pode tentar novamente.' : '');
  const [busy, setBusy] = useState(false);
  const path = '/api/v1/houses/' + encodeURIComponent(houseId) + '/calendar';
  const cloud = Object.hasOwn(providers, mode);

  useEffect(() => {
    if (!cloud) return;
    const controller = new AbortController();
    setConnection(null);
    setCalendars(null);
    fetch(path + '/connections', { signal: controller.signal }).then(async response => {
      if (response.status === 401) return onExpired();
      if (!response.ok) throw new Error('Não foi possível consultar as conexões.');
      const active = (await response.json()).find(item => item.provider === mode);
      if (controller.signal.aborted) return;
      setConnection(active ?? null);
      if (active?.status === 'CONNECTED') {
        const calendarsResponse = await fetch(path + '/connections/' + encodeURIComponent(active.id) + '/calendars',
          { signal: controller.signal });
        if (calendarsResponse.status === 401) return onExpired();
        if (!calendarsResponse.ok) {
          const problem = await calendarsResponse.json().catch(() => null);
          throw new Error(problem?.detail || 'Não foi possível listar os calendários.');
        }
        const list = await calendarsResponse.json();
        if (!controller.signal.aborted) setCalendars(list);
      }
    }).catch(failure => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [cloud, mode, onExpired, path]);

  async function request(suffix, body, json = false, method = 'POST') {
    const response = await fetch(path + suffix, {
      method,
      headers: { 'X-CSRF-TOKEN': csrfToken, ...(json && { 'Content-Type': 'application/json' }) },
      body: json ? JSON.stringify(body) : body,
    });
    if (response.status === 401) {
      onExpired();
      return null;
    }
    if (response.status === 204) return {};
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) {
      if (result?.code === 'CALENDAR_REAUTH_REQUIRED') setCalendars(null);
      throw new Error(result?.detail || 'Não foi possível importar os compromissos.');
    }
    return result;
  }

  async function run(action) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  function upload(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const file = data.get('file');
    if (!file?.size || file.size > maxBytes) {
      setError('Selecione um arquivo .ics de até 512 KB.');
      return;
    }
    void run(async () => {
      const result = await request('/imports/previews', data);
      if (!result) return;
      setSelected({});
      setPreview(result);
    });
  }

  function confirm() {
    void run(async () => {
      const data = Object.entries(selected).map(([candidateId, visibility]) => ({ candidateId, visibility }));
      const result = await request('/imports/previews/' + encodeURIComponent(preview.id) + '/confirm', { selected: data }, true);
      if (result) onComplete(preview.weekStart, result);
    });
  }

  function authorize() {
    void run(async () => {
      const result = await request('/connections', { provider: mode }, true);
      if (result) location.assign(result.authorizationUrl);
    });
  }

  function disconnect() {
    void run(async () => {
      const result = await request('/connections/' + encodeURIComponent(connection.id), undefined, false, 'DELETE');
      if (result) {
        setConnection(null);
        setCalendars(null);
      }
    });
  }

  function previewCloud(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void run(async () => {
      const result = await request('/imports/previews', { connectionId: connection.id,
        calendarId: fields.get('calendarId'), weekStart: fields.get('weekStart') }, true);
      if (result) {
        setSelected({});
        setPreview(result);
      }
    });
  }

  function showSource(source) {
    setError('');
    setFileName('');
    setMode(source);
  }

  const count = Object.keys(selected).length;
  if (preview) return <>
    <h1>Selecionar compromissos</h1>
    <p className="shopping-intro">Prévia da semana · {weekLabel(preview.weekStart)}</p>
    {preview.skipped > 0 && <p role="status">{preview.skipped} evento(s) fora da prévia por formato inválido ou recorrência sem ocorrências individuais.</p>}
    <section className="shopping-group finance-expenses calendar-import">
      <h2>Seleção</h2>
      {!preview.candidates.length && <p>Nenhum compromisso disponível nesta semana.</p>}
      <ul>{preview.candidates.map(candidate => {
        const checked = Object.hasOwn(selected, candidate.id);
        const starts = candidate.allDay ? { date: candidate.startsOn, time: 'Dia inteiro' }
          : localDateTime(candidate.startsAt, zone);
        const day = dayLabel(starts.date);
        return <li key={candidate.id} className="calendar-import-candidate">
          <label>
            <input type="checkbox" checked={checked} disabled={busy || candidate.alreadyImported}
              onChange={event => {
                const enabled = event.target.checked;
                setSelected(current => {
                  const next = { ...current };
                  if (enabled) next[candidate.id] = 'PERSONAL';
                  else delete next[candidate.id];
                  return next;
                });
              }} />
            <span className="shopping-item-text">
              <strong>{candidate.title}</strong>
              <small>{day.weekday} · {starts.time}{candidate.alreadyImported && ' · Já importado'}
                {checked && ' · ' + (selected[candidate.id] === 'PERSONAL' ? 'Pessoal' : 'Compartilhado')}</small>
            </span>
          </label>
          {checked && <div className="calendar-import-visibility">
            <strong>Visibilidade da cópia</strong>
            <div className="calendar-visibility" role="group" aria-label={'Visibilidade de ' + candidate.title}>
              {[['PERSONAL', 'Pessoal'], ['HOUSEHOLD', 'Compartilhado']].map(([value, label]) => <button type="button"
                key={value} disabled={busy} aria-pressed={selected[candidate.id] === value}
                onClick={() => setSelected(current => ({ ...current, [candidate.id]: value }))}>{label}</button>)}
            </div>
          </div>}
        </li>;
      })}</ul>
    </section>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="calendar-actions">
      <button type="button" className="primary" disabled={busy || !count} onClick={confirm}>
        {busy ? 'Salvando…' : 'Salvar ' + count + (count === 1 ? ' compromisso' : ' compromissos')}
      </button>
      <button type="button" className="quiet-action" disabled={busy} onClick={() => { setError(''); setPreview(null); }}>
        Voltar à importação
      </button>
    </div>
  </>;

  return <>
    <h1>Importar compromissos</h1>
    <p className="shopping-intro">{cloud ? providers[mode] : mode === 'source' ? 'Escolha a origem dos eventos.' : 'Selecione a semana e o arquivo de calendário.'}</p>
    {mode === 'source' ? <section className="shopping-group finance-expenses calendar-import">
      <h2>Origem</h2>
      <ul>{Object.entries(providers).map(([code, title]) => <li key={code}>
        <button type="button" className="calendar-import-source" onClick={() => showSource(code)}>
          <span className="shopping-item-text"><strong>{title}</strong><small>Conectar com acesso de leitura</small></span>
          <img src={chevron} width="20" height="20" alt="" />
        </button>
      </li>)}<li>
        <button type="button" className="calendar-import-source" onClick={() => showSource('file')}>
          <span className="shopping-item-text"><strong>Arquivo .ics</strong><small>Inclui exportação da Apple</small></span>
          <img src={chevron} width="20" height="20" alt="" />
        </button>
      </li></ul>
      <aside><strong>A importação salva cópias locais</strong><p>Os compromissos da origem permanecem como estão.</p></aside>
    </section> : cloud ? <>
      {calendars && <form className="finance-form calendar-import-form" onSubmit={previewCloud}>
        <fieldset disabled={busy}>
          <label>Início da semana<input name="weekStart" type="date" defaultValue={week} required /></label>
          <label>Calendário<select name="calendarId" required defaultValue="">
            <option value="">Selecione um calendário</option>
            {calendars.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select></label>
          <button className="primary calendar-main-action" type="submit" disabled={!calendars.length}>
            {busy ? 'Carregando…' : 'Conferir compromissos'}
          </button>
          {!calendars.length && <p>Nenhum calendário de leitura disponível.</p>}
        </fieldset>
      </form>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="calendar-actions">
        {!calendars && <button type="button" className="primary" disabled={busy} onClick={authorize}>
          {connection ? 'Autorizar novamente' : 'Conectar com acesso de leitura'}
        </button>}
        {connection && <button type="button" className="quiet-action" disabled={busy} onClick={disconnect}>Desconectar calendário</button>}
        <button type="button" className="quiet-action" disabled={busy} onClick={() => showSource('source')}>Voltar</button>
      </div>
    </> : <form className="finance-form calendar-import-form" onSubmit={upload}>
      <fieldset disabled={busy}>
        <label>Início da semana<input name="weekStart" type="date" defaultValue={week} required /></label>
        <FilePicker label="Arquivo iCalendar" hint="Selecione um arquivo .ics" accept=".ics,text/calendar"
          fileName={fileName} onFileChange={setFileName} disabled={busy} />
        {error && <p className="error" role="alert">{error}</p>}
        <div className="finance-actions">
          <button className="primary calendar-main-action" type="submit" disabled={!fileName}>{busy ? 'Carregando…' : 'Conferir compromissos'}</button>
          <button className="quiet-action" type="button" onClick={() => showSource('source')}>Voltar</button>
        </div>
      </fieldset>
    </form>}
  </>;
}
