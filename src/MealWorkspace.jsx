import React, { useEffect, useRef, useState } from 'react';
import mark from './assets/shopping-remove-mark.svg';
import home from './assets/shopping-remove-home.svg';
import bag from './assets/shopping-remove-bag.svg';
import people from './assets/shopping-remove-people.svg';
import tasks from './assets/task-navigation.svg';
import chevron from './assets/house-chevron.svg';
import { dayLabel, localDateTime, monday, shiftDay, weekLabel } from './calendarDates.js';
import './finance.css';
import './calendar.css';
import './meals.css';

const types = { BREAKFAST: 'Café da manhã', LUNCH: 'Almoço', SNACK: 'Lanche', DINNER: 'Jantar', OTHER: 'Outras refeições' };
const orderedTypes = Object.keys(types);
const dateFormat = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });

async function requestMeal(houseId, suffix, options) {
  const response = await fetch('/api/v1/houses/' + encodeURIComponent(houseId) + '/meal-plan' + suffix, options);
  if (response.status === 401) return null;
  const body = await response.json().catch(() => null);
  if (!response.ok || body === null) {
    throw Object.assign(new Error(body?.detail || 'Não foi possível consultar ou salvar o cardápio.'), { status: response.status });
  }
  return { body, zone: response.headers.get('X-House-Time-Zone') };
}

export function MealWorkspace({ house, csrfToken, revision, syncWarning, onExpired, onHome,
  onSelectHouse, onShopping, onTasks, onMembers }) {
  const [zone, setZone] = useState('America/Fortaleza');
  const [weekChoice, setWeekChoice] = useState(null);
  const [loaded, setLoaded] = useState(null);
  const [position, setPosition] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [attempt, reload] = useState(0);
  const listRequest = useRef(null);
  const today = localDateTime(Date.now(), zone).date;
  const currentWeek = monday(today);
  const week = weekChoice ?? currentWeek;
  const days = Array.from({ length: 7 }, (_, index) => shiftDay(week, index));
  const items = loaded?.week === week ? loaded.items : null;

  useEffect(() => {
    const controller = new AbortController();
    listRequest.current = controller;
    requestMeal(house.id, '?weekStart=' + week, { signal: controller.signal }).then(result => {
      if (controller.signal.aborted) return;
      if (!result) return onExpired();
      setZone(result.zone ?? 'America/Fortaleza');
      setLoaded({ week, items: result.body });
      setError('');
    }).catch(failure => {
      if (controller.signal.aborted) return;
      if (failure.status === 403 || failure.status === 404) {
        setLoaded(null);
        setPosition(null);
      }
      setError(failure.message);
    });
    return () => controller.abort();
  }, [house.id, week, revision, attempt, onExpired]);

  function moveWeek(amount) {
    setPosition(null);
    setNotice('');
    setError('');
    setWeekChoice(shiftDay(week, amount));
  }

  async function save(date, type, description) {
    try {
      const result = await requestMeal(house.id, '/' + date + '/' + type, {
        method: 'PUT', headers: { 'X-CSRF-TOKEN': csrfToken, 'Content-Type': 'application/json' },
        body: JSON.stringify({ description }),
      });
      if (!result) return onExpired();
      listRequest.current?.abort();
      setLoaded(current => current?.week === week ? { week, items: [
        ...current.items.filter(item => item.date !== date || item.mealType !== type), result.body,
      ] } : current);
      setPosition(null);
      setNotice(description ? 'Refeição salva.' : 'Refeição em aberto.');
      reload(value => value + 1);
    } catch (failure) {
      if (failure.status === 403 || failure.status === 404) reload(value => value + 1);
      throw failure;
    }
  }

  return <main className="shopping-page shopping-removing finance-page calendar-page meal-page">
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
        <button type="button" aria-current="page" onClick={() => setPosition(null)}><img src={home} width="20" height="20" alt="" />Refeições</button>
      </nav>
    </aside>
    <div className="shopping-content">
      <p className="shopping-remove-section">{position
        ? <button type="button" onClick={() => setPosition(null)}>Refeições</button> : 'Refeições'}</p>
      {syncWarning && <p className="error" role="status">{syncWarning}</p>}
      {notice && <p className="house-notice" role="status">{notice}</p>}
      {error && <>
        <p className="error" role="alert">{error}</p>
        <button type="button" className="quiet-action" onClick={() => reload(value => value + 1)}>Tentar novamente</button>
      </>}
      {position && items && house.canEdit ? <MealEditor position={position} days={days} items={items}
        onSave={save} /> : <>
        <h1>Cardápio semanal</h1>
        <p className="shopping-intro">{weekLabel(week)} · {house.name}</p>
        <div className="calendar-week-controls" role="group" aria-label="Navegação da semana">
          <button type="button" onClick={() => moveWeek(-7)}>Semana anterior</button>
          <button type="button" onClick={() => moveWeek(7)}>Próxima semana</button>
        </div>
        {items ? <MealWeek items={items} days={days} canEdit={house.canEdit} onEdit={item => {
          setNotice('');
          setPosition(item);
        }} /> : !error && <p role="status">Carregando cardápio…</p>}
        {items && house.canEdit && <button className="primary calendar-main-action" type="button"
          onClick={() => { setNotice(''); setPosition({ date: week === currentWeek ? today : week }); }}>
          Editar uma refeição
        </button>}
      </>}
    </div>
  </main>;
}

function MealWeek({ items, days, canEdit, onEdit }) {
  return <section className="calendar-week" aria-label="Refeições da semana">
    <h2>Refeições da semana</h2>
    {!items.length && <p>Nenhuma refeição planejada nesta semana.</p>}
    <div className="calendar-days">
      {days.map(date => {
        const label = dayLabel(date);
        const entries = items.filter(item => item.date === date)
          .sort((left, right) => orderedTypes.indexOf(left.mealType) - orderedTypes.indexOf(right.mealType));
        return <section key={date} className={entries.length ? 'calendar-day occupied' : 'calendar-day'}>
          <h3>{label.weekday.slice(0, 3)}. · {label.day}</h3>
          {entries.map(item => {
            const content = <span>
              <strong><span className="meal-day-prefix">{label.weekday} · </span>{types[item.mealType]}</strong>
              <small>{item.description ?? 'Em aberto'}</small>
            </span>;
            return canEdit ? <button className="meal-entry" type="button" key={item.mealType} onClick={() => onEdit(item)}>
              {content}<img src={chevron} width="20" height="20" alt="" />
            </button> : <div className="meal-entry" key={item.mealType}>{content}</div>;
          })}
        </section>;
      })}
    </div>
  </section>;
}

function MealEditor({ position, days, items, onSave }) {
  const choosing = !position.mealType;
  const [date, setDate] = useState(position.date);
  const [type, setType] = useState(position.mealType ?? 'LUNCH');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const item = items.find(candidate => candidate.date === date && candidate.mealType === type);
  const label = dateFormat.format(new Date(date + 'T00:00:00Z'));

  async function submit(description) {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await onSave(date, type, description?.trim() || null);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return <>
    <h1>Editar {types[type].toLowerCase()}</h1>
    <p className="shopping-intro">{label[0].toUpperCase() + label.slice(1)}</p>
    <form className="finance-form meal-form" onSubmit={event => {
      event.preventDefault();
      void submit(new FormData(event.currentTarget).get('description'));
    }}>
      <fieldset disabled={saving}>
        <div className="meal-editor">
          <div className="meal-editor-fields">
            {choosing && <div className="finance-fields">
              <label>Dia<select value={date} onChange={event => setDate(event.target.value)}>
                {days.map(day => <option key={day} value={day}>{dateFormat.format(new Date(day + 'T00:00:00Z'))}</option>)}
              </select></label>
              <label>Tipo de refeição<select value={type} onChange={event => setType(event.target.value)}>
                {Object.entries(types).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
              </select></label>
            </div>}
            <label>Plano da refeição<input key={date + type} name="description" defaultValue={item?.description ?? ''} /></label>
          </div>
          <aside className="meal-hint">
            <strong>A refeição pode ficar em aberto</strong>
            <p>O cardápio é compartilhado com a casa.</p>
          </aside>
          <div className="calendar-actions">
            {error && <p className="error" role="alert">{error}</p>}
            <button type="submit" className="primary">{saving ? 'Salvando…' : 'Salvar refeição'}</button>
            <button type="button" className="calendar-secondary" onClick={() => submit(null)}>Limpar refeição</button>
          </div>
        </div>
      </fieldset>
    </form>
  </>;
}
