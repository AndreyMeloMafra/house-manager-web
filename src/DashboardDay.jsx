import React, { useEffect, useState } from 'react';
import { localDateTime } from './calendarDates.js';

export function DashboardDay({ houseId, revision, onAgenda }) {
  const [today, setToday] = useState(null);
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/v1/houses/' + encodeURIComponent(houseId) + '/dashboard/today', { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error();
        return response.json();
      }).then(data => {
        if (!controller.signal.aborted) {
          setToday(data);
          setError(false);
        }
      }).catch(() => {
        if (!controller.signal.aborted) {
          setToday(null);
          setError(true);
        }
      });
    return () => controller.abort();
  }, [houseId, revision, attempt]);

  return <section className="dashboard-group dashboard-today" aria-label="Compromissos de hoje">
    <h2>Compromissos de hoje</h2>
    {error ? <p role="status">Agenda indisponível. <button className="quiet-action" onClick={() => retry(value => value + 1)}>Tentar novamente</button></p>
      : !today ? <p role="status">Carregando compromissos…</p>
        : !today.events.length ? <p>Nenhum compromisso hoje. Veja a agenda para consultar a semana.</p>
          : <ul className="dashboard-event-list">{today.events.map(event => <li key={event.id}>
            {event.allDay ? <span className="dashboard-event-time">Dia todo</span> : <time className="dashboard-event-time" dateTime={event.startsAt}>{localDateTime(event.startsAt, today.timeZone).time}</time>}
            <div><strong>{event.title}</strong>{event.status === 'CANCELLED' && <span className="dashboard-event-cancelled">Cancelado</span>}</div>
          </li>)}</ul>}
    <button type="button" className="calendar-secondary" onClick={() => onAgenda(today?.date)}>Ver agenda</button>
  </section>;
}

export function DashboardActivity({ houseId, revision, canFinance }) {
  const [items, setItems] = useState([]);
  const [before, setBefore] = useState(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const entityNames = { SHOPPING: 'Compra', TASK: 'Tarefa', FINANCE: 'Despesa', MAINTENANCE: 'Manutenção' };
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/v1/houses/' + encodeURIComponent(houseId) + '/dashboard/activity' + (before ? '?before=' + before : ''),
      { signal: controller.signal }).then(response => {
      if (!response.ok) throw new Error();
      return response.json();
    }).then(result => {
      if (controller.signal.aborted) return;
      setItems(current => before ? [...current.filter(item => item.id > before), ...result] : result);
      setMore(result.length === 20);
      setError(false);
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [houseId, revision, before, canFinance, retry]);
  const visible = items.filter(item => canFinance || item.entity !== 'FINANCE');

  return <section className="dashboard-group" aria-label="Atividade recente">
    <h2>Atividade recente</h2>
    {error ? <p role="status">Atividade indisponível. <button className="quiet-action" onClick={() => setRetry(value => value + 1)}>Tentar novamente</button></p>
      : !visible.length ? <p>Nenhuma atividade recente.</p>
        : <ul>{visible.map(item => <li key={item.id}>
          {item.person} · {entityNames[item.entity] ?? item.entity} · {item.action} · {new Date(item.occurredAt).toLocaleString('pt-BR')}
        </li>)}</ul>}
    {more && !!items.length && <button type="button" className="quiet-action" onClick={() => setBefore(items.at(-1).id)}>Ver mais atividades</button>}
  </section>;
}
