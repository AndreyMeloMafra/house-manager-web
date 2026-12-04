import React, { useEffect, useRef, useState } from 'react';
import mark from './assets/shopping-remove-mark.svg';
import home from './assets/shopping-remove-home.svg';
import bag from './assets/shopping-remove-bag.svg';
import people from './assets/shopping-remove-people.svg';
import tasks from './assets/task-navigation.svg';
import chevron from './assets/house-chevron.svg';
import { readMembers } from './members.js';
import { dayLabel, eventDays, instantAt, localDateTime, monday, shiftDay, weekLabel } from './calendarDates.js';
import { CalendarImport } from './CalendarImport.jsx';
import './finance.css';
import './calendar.css';

const visibilityNames = { PERSONAL: 'Pessoal', HOUSEHOLD: 'Compartilhado' };
const recurrenceNames = { DAILY: 'Diária', WEEKLY: 'Semanal', MONTHLY: 'Mensal' };

async function calendarRequest(houseId, suffix, options) {
  const response = await fetch('/api/v1/houses/' + encodeURIComponent(houseId) + '/calendar/events' + suffix, options);
  if (response.status === 401) return null;
  if (response.status === 204) return {};
  const body = await response.json().catch(() => null);
  if (!response.ok || body === null) {
    throw Object.assign(new Error(body?.detail || 'Não foi possível atualizar ou consultar a agenda.'), { status: response.status });
  }
  return { body, zone: response.headers.get('X-House-Time-Zone') };
}

export function CalendarWorkspace({ house, userId, csrfToken, revision, memberRevision, syncWarning,
  onHome, onSelectHouse, onShopping, onTasks, onMembers, onExpired, importReturn }) {
  const [weekChoice, setWeekChoice] = useState(null);
  const [zone, setZone] = useState('America/Fortaleza');
  const [loaded, setLoaded] = useState(null);
  const [members, setMembers] = useState([]);
  const [memberError, setMemberError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [attempt, reload] = useState(0);
  const [form, setForm] = useState(null);
  const [importing, setImporting] = useState(Boolean(importReturn));
  const [returnedProvider, setReturnedProvider] = useState(importReturn);
  const [detailId, setDetailId] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [actionError, setActionError] = useState('');
  const [confirm, setConfirm] = useState(null);
  const request = useRef(null);
  const today = localDateTime(Date.now(), zone).date;
  const week = weekChoice ?? monday(today);
  const events = loaded?.week === week ? loaded.events : null;
  const detail = events?.find(item => item.id === detailId);

  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    calendarRequest(house.id, '?weekStart=' + week, { signal: controller.signal }).then(result => {
      if (controller.signal.aborted) return;
      if (!result) return onExpired();
      const timeZone = result.zone ?? 'America/Fortaleza';
      setZone(timeZone);
      setLoaded({ week, events: result.body });
      setError('');
    }).catch(failure => {
      if (controller.signal.aborted) return;
      if (failure.status === 403 || failure.status === 404) {
        setLoaded(null);
        setForm(null);
        setImporting(false);
        setDetailId(null);
      }
      setError(failure.message);
    });
    return () => controller.abort();
  }, [house.id, week, revision, memberRevision, attempt, onExpired]);

  useEffect(() => {
    if (!house.canEdit) return;
    const controller = new AbortController();
    readMembers(house.id, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (result === null) return onExpired();
      setMembers(result);
      setMemberError('');
    }).catch(failure => {
      if (!controller.signal.aborted) setMemberError(failure.message);
    });
    return () => controller.abort();
  }, [house.id, house.canEdit, memberRevision, attempt, onExpired]);

  function showWeek() {
    setForm(null);
    setImporting(false);
    setReturnedProvider(null);
    setDetailId(null);
    setConfirm(null);
    setActionError('');
  }

  async function write(method, id, data) {
    const saved = await calendarRequest(house.id, id ? '/' + encodeURIComponent(id) : '', {
      method, headers: { 'X-CSRF-TOKEN': csrfToken, 'Content-Type': 'application/json' },
      body: data ? JSON.stringify(data) : undefined,
    });
    if (!saved) return onExpired();
    request.current?.abort();
    if (method === 'DELETE') {
      setLoaded(current => current && { ...current, events: current.events.filter(item => item.id !== id) });
      showWeek();
      setNotice('Compromisso excluído.');
    } else {
      if (method === 'POST') setWeekChoice(monday(eventDays(saved.body, zone).first));
      setForm(null);
      if (method === 'PATCH') {
        setLoaded(current => current && { ...current,
          events: current.events.map(item => item.id === id ? saved.body : item) });
      }
      setNotice(data?.status === 'CANCELLED' ? 'Compromisso cancelado.' : 'Compromisso salvo.');
    }
    reload(value => value + 1);
  }

  async function confirmAction() {
    setConfirming(true);
    setActionError('');
    try {
      if (confirm === 'cancel') await write('PATCH', detail.id, { status: 'CANCELLED' });
      else await write('DELETE', detail.id);
      setConfirm(null);
    } catch (failure) {
      setActionError(failure.message);
    } finally {
      setConfirming(false);
    }
  }

  function ask(action) {
    setActionError('');
    setConfirm(action);
  }

  return <main className="shopping-page shopping-removing finance-page calendar-page">
    <aside className="shopping-sidebar">
      <div className="shopping-identity">
        <span className="brand-mark"><img src={mark} width="20" height="20" alt="" /></span>
        <div><strong>{house.name}</strong><small>House Manager</small></div>
      </div>
      <button type="button" className="shopping-switch-house" onClick={onSelectHouse}>
        <img src={home} width="20" height="20" alt="" />Trocar de casa
      </button>
      <nav className="shopping-nav" aria-label="Seções da casa">
        <button type="button" onClick={onHome}><img src={home} width="20" height="20" alt="" />Início</button>
        <button type="button" onClick={onShopping}><img src={bag} width="20" height="20" alt="" />Compras</button>
        <button type="button" onClick={onTasks}><img src={tasks} width="20" height="20" alt="" />Tarefas</button>
        <button type="button" className="finance-desktop-nav" onClick={onMembers}><img src={people} width="20" height="20" alt="" />Moradores</button>
        <button type="button" aria-current="page" onClick={showWeek}><img src={home} width="20" height="20" alt="" />Agenda</button>
      </nav>
    </aside>
    <div className="shopping-content">
      <p className="shopping-remove-section">{form || detailId || importing
        ? <button type="button" onClick={showWeek}>Agenda</button> : 'Agenda'}</p>
      {syncWarning && <p className="error" role="status">{syncWarning}</p>}
      {notice && <p className="house-notice" role="status">{notice}</p>}
      {error && <>
        <p className="error" role="alert">{error}</p>
        <button type="button" className="quiet-action" onClick={() => reload(value => value + 1)}>Tentar novamente</button>
      </>}
      {importing && house.canEdit ? <CalendarImport houseId={house.id} week={week} zone={zone}
        csrfToken={csrfToken} onExpired={onExpired} importReturn={returnedProvider} onComplete={(selectedWeek, result) => {
          request.current?.abort();
          setWeekChoice(selectedWeek);
          showWeek();
          setNotice(result.imported.length + ' importado(s) · ' + result.alreadyImportedCandidateIds.length + ' já existente(s).');
          reload(value => value + 1);
        }} /> : form && house.canEdit ? <EventForm key={form.event?.id ?? 'new'} event={form.event}
        initialDay={week === monday(today) ? today : week} zone={zone} members={members} memberError={memberError}
        onRetryMembers={() => reload(value => value + 1)} onCancel={() => setForm(null)}
        onSave={data => write(form.event ? 'PATCH' : 'POST', form.event?.id, data)} />
        : detail ? <>
          <h1>{detail.title}</h1>
          <p className="shopping-intro">{visibilityNames[detail.visibility]} · {house.name}
            {detail.status === 'CANCELLED' && <> · <strong className="calendar-cancelled">Cancelado</strong></>}</p>
          <EventDetails event={detail} zone={zone} members={members} />
          {house.canEdit && detail.createdBy === userId && <>
            <div className="calendar-actions">
              <button type="button" className="primary" disabled={confirming}
                onClick={() => { setNotice(''); ask(null); setForm({ event: detail }); }}>Editar compromisso</button>
              {detail.status !== 'CANCELLED' && <button type="button" className="quiet-action" disabled={confirming}
                onClick={() => ask('cancel')}>Cancelar compromisso</button>}
              <button type="button" className="quiet-action" disabled={confirming}
                onClick={() => ask('delete')}>Excluir compromisso</button>
            </div>
            {confirm && <section className="calendar-confirm" aria-label={confirm === 'cancel' ? 'Confirmar cancelamento' : 'Confirmar exclusão'}>
              <p>{confirm === 'cancel' ? 'Cancelar esta ocorrência? Ela continuará visível na agenda.'
                : 'Excluir este compromisso da agenda?'}</p>
              <button type="button" className="danger-button" disabled={confirming} onClick={confirmAction}>
                {confirm === 'cancel' ? 'Confirmar cancelamento' : 'Confirmar exclusão'}
              </button>
              <button type="button" className="quiet-action" disabled={confirming} onClick={() => ask(null)}>Voltar</button>
              {actionError && <p className="error" role="alert">{actionError}</p>}
            </section>}
          </>}
        </> : <>
          <h1>Agenda semanal</h1>
          <p className="shopping-intro">{weekLabel(week)} · {house.name}</p>
          <div className="calendar-week-controls" aria-label="Navegação da semana">
            <button type="button" onClick={() => { setError(''); showWeek(); setWeekChoice(shiftDay(week, -7)); }}>Semana anterior</button>
            <button type="button" onClick={() => { setError(''); showWeek(); setWeekChoice(shiftDay(week, 7)); }}>Próxima semana</button>
          </div>
          {events ? <WeekGrid week={week} zone={zone} events={events}
            onSelect={id => { setNotice(''); setDetailId(id); }} /> : !error && <p role="status">Carregando agenda…</p>}
          {events && house.canEdit && <div className="calendar-actions">
            <button className="primary calendar-main-action" type="button"
              onClick={() => { setNotice(''); setForm({}); }}>Novo compromisso</button>
            <button className="calendar-secondary" type="button"
              onClick={() => { setNotice(''); setImporting(true); }}>Importar compromissos</button>
          </div>}
        </>}
    </div>
  </main>;
}

function WeekGrid({ week, zone, events, onSelect }) {
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = shiftDay(week, index);
    const label = dayLabel(date);
    const items = events.filter(item => {
      const { first, last } = eventDays(item, zone);
      return first <= date && last >= date;
    });
    return { date, label, items };
  });
  return <section className="calendar-week" aria-label="Semana">
    <h2>Semana</h2>
    {!events.length && <p>Nenhum compromisso nesta semana.</p>}
    <div className="calendar-days">
      {days.map(({ date, label, items }) => <section key={date} className={items.length ? 'calendar-day occupied' : 'calendar-day'}>
        <h3><span>{label.weekday.slice(0, 3)}. · {label.day}</span><span>{label.weekday} · {label.day} {label.month}</span></h3>
        {items.map(item => {
          const time = item.allDay ? 'Dia inteiro' : localDateTime(item.startsAt, zone);
          return <button type="button" className="calendar-entry" key={item.id} onClick={() => onSelect(item.id)}>
            <span><time>{typeof time === 'string' ? time : time.date === date ? time.time : 'Em curso'}</time>
              <strong>{item.title}</strong><small>{visibilityNames[item.visibility]}</small>
              {item.status === 'CANCELLED' && <span className="calendar-entry-state calendar-cancelled">Cancelado</span>}</span>
            <img src={chevron} width="20" height="20" alt="" />
          </button>;
        })}
      </section>)}
    </div>
  </section>;
}

function EventDetails({ event, zone, members }) {
  const start = event.allDay ? { date: event.startsOn, time: 'Dia inteiro' } : localDateTime(event.startsAt, zone);
  const end = event.allDay ? { date: shiftDay(event.endsOnExclusive, -1), time: 'Dia inteiro' } : localDateTime(event.endsAt, zone);
  const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'UTC' });
  function label(value) {
    return dateFormat.format(new Date(value.date + 'T00:00:00Z')) + ' · ' + value.time;
  }
  const names = members.filter(member => event.participantIds?.includes(member.userId)).map(member => member.displayName);
  return <dl className="calendar-details">
    <div><dt>Início</dt><dd>{label(start)}</dd></div>
    <div><dt>Fim</dt><dd>{label(end)}</dd></div>
    {event.recurrenceFrequency && <div><dt>Recorrência</dt><dd>{recurrenceNames[event.recurrenceFrequency]}</dd></div>}
    {event.kind && <div><dt>Tipo</dt><dd>{event.kind}</dd></div>}
    {!!names.length && <div><dt>Participantes</dt><dd>{names.join(', ')}</dd></div>}
  </dl>;
}

function EventForm({ event, initialDay, zone, members, memberError, onRetryMembers, onSave, onCancel }) {
  const start = event?.startsAt ? localDateTime(event.startsAt, zone) : null;
  const end = event?.endsAt ? localDateTime(event.endsAt, zone) : null;
  const [date, setDate] = useState(start?.date ?? event?.startsOn ?? initialDay);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [visibility, setVisibility] = useState(event?.visibility ?? 'PERSONAL');
  const [participants, setParticipants] = useState(event?.participantIds ?? []);
  const [frequency, setFrequency] = useState('');

  async function submit(submission) {
    submission.preventDefault();
    if (saving) return;
    const fields = new FormData(submission.currentTarget);
    const title = fields.get('title').trim();
    if (!title) return setError('Informe o título do compromisso.');
    const kind = fields.get('kind').trim();
    const data = { title, visibility, participantIds: participants };
    if (kind) data.kind = kind;
    if (!event && frequency) {
      const until = fields.get('until');
      if (!until || until <= date) return setError('Informe uma data final após a primeira ocorrência.');
      data.recurrence = { frequency, until };
    }
    if (!event?.allDay) {
      data.startsAt = instantAt(date, fields.get('start'), zone, event?.startsAt);
      data.endsAt = instantAt(fields.get('endDate') || date, fields.get('end'), zone, event?.endsAt);
      if (!data.startsAt || !data.endsAt) return setError('Informe horários válidos no fuso da casa.');
      if (data.endsAt <= data.startsAt) return setError('O fim deve ser posterior ao início.');
    }
    setSaving(true);
    setError('');
    try {
      await onSave(data);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return <>
    <h1>{event ? 'Editar compromisso' : 'Novo compromisso'}</h1>
    <p className="shopping-intro">Selecione quando acontece e quem pode vê-lo.</p>
    <form className="finance-form calendar-form" onSubmit={submit}>
      <fieldset disabled={saving}>
        <label>Título<input required name="title" defaultValue={event?.title} placeholder="Aula de cerâmica" /></label>
        {!event?.allDay && <>
          <label>Data<input required type="date" name="date" value={date} min="0001-01-01" max="9999-12-31"
            onChange={change => setDate(change.target.value)} /></label>
          <div className="finance-fields">
            <label>Início<input required type="time" name="start" defaultValue={start?.time || '10:00'} /></label>
            <label>Fim<input required type="time" name="end" defaultValue={end?.time || '11:00'} /></label>
          </div>
          {start && end && start.date !== end.date && <label>Data de fim<input required type="date" name="endDate" defaultValue={end.date} /></label>}
        </>}
        <div>
          <strong id="calendar-visibility">Visibilidade</strong>
          <div className="calendar-visibility" role="group" aria-labelledby="calendar-visibility">
            {Object.entries(visibilityNames).map(([value, label]) => <button key={value} type="button"
              aria-pressed={visibility === value} onClick={() => setVisibility(value)}>{label}</button>)}
          </div>
        </div>
        {!event && <div className="calendar-recurrence">
          <label>Recorrência<select value={frequency} onChange={change => setFrequency(change.target.value)}>
            <option value="">Não se repete</option>
            {Object.entries(recurrenceNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          {frequency && <label>Repetir até<input required type="date" name="until" min={date} max="9999-12-31" /></label>}
        </div>}
        <details open={event?.kind || event?.participantIds?.length ? true : undefined}>
          <summary>Tipo e participantes · opcionais</summary>
          <label>Tipo<input name="kind" defaultValue={event?.kind} /></label>
          <div className="calendar-participants" role="group" aria-label="Participantes">
            {members.map(member => <label key={member.userId}><input type="checkbox"
              checked={participants.includes(member.userId)}
              onChange={change => {
                const checked = change.target.checked;
                setParticipants(current => checked ? [...current, member.userId] : current.filter(id => id !== member.userId));
              }} />{member.displayName}</label>)}
          </div>
          {memberError && <><p className="error" role="status">{memberError}</p>
            <button type="button" className="quiet-action" onClick={onRetryMembers}>Atualizar moradores</button></>}
        </details>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="finance-actions">
          <button type="submit" className="primary calendar-main-action">{saving ? 'Salvando…' : 'Salvar compromisso'}</button>
          <button type="button" className="quiet-action" onClick={onCancel}>Cancelar</button>
        </div>
      </fieldset>
    </form>
  </>;
}
