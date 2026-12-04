import React, { useEffect, useRef, useState } from 'react';
import mark from './assets/shopping-remove-mark.svg';
import home from './assets/shopping-remove-home.svg';
import bag from './assets/shopping-remove-bag.svg';
import people from './assets/shopping-remove-people.svg';
import chevron from './assets/house-chevron.svg';
import tasksIcon from './assets/task-navigation.svg';
import { readMembers } from './members.js';
import './finance.css';
import './maintenance.css';

const states = { OPEN: 'Aberta', IN_PROGRESS: 'Em andamento', COMPLETED: 'Concluída' };
const dateFormat = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', dateStyle: 'short' });

async function requestMaintenance(houseId, options, caseId) {
  const response = await fetch('/api/v1/houses/' + encodeURIComponent(houseId) + '/maintenance-cases'
    + (caseId ? '/' + encodeURIComponent(caseId) : ''), options);
  if (response.status === 401) return null;
  const body = await response.json().catch(() => null);
  if (!response.ok || body === null) {
    throw Object.assign(new Error(body?.detail || 'Não foi possível salvar ou consultar as manutenções.'), { status: response.status });
  }
  return body;
}

export function MaintenanceWorkspace({ house, userId, csrfToken, revision, memberRevision, syncWarning, onHome,
  onSelectHouse, onShopping, onTasks, onMembers, onExpired }) {
  const [items, setItems] = useState(null);
  const [members, setMembers] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [editing, setEditing] = useState(null);
  const [changingStatus, setChangingStatus] = useState(false);
  const [updateError, setUpdateError] = useState('');
  const [creating, setCreating] = useState(false);
  const [listError, setListError] = useState('');
  const [memberError, setMemberError] = useState('');
  const [notice, setNotice] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [memberAttempt, setMemberAttempt] = useState(0);
  const listRequest = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    listRequest.current = controller;
    requestMaintenance(house.id, { signal: controller.signal }).then(result => {
      if (controller.signal.aborted) return;
      if (result === null) onExpired();
      else {
        setItems(result);
        setListError('');
      }
    }).catch(failure => {
      if (!controller.signal.aborted) {
        if (failure.status === 403 || failure.status === 404) {
          setItems(null);
          setSelectedId(null);
          setEditing(null);
          setCreating(false);
        }
        setListError(failure.message);
      }
    });
    return () => controller.abort();
  }, [house.id, revision, memberRevision, attempt, onExpired]);

  useEffect(() => {
    const controller = new AbortController();
    readMembers(house.id, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (result === null) onExpired();
      else {
        setMembers(result);
        setMemberError('');
      }
    }).catch(failure => {
      if (!controller.signal.aborted) setMemberError(failure.message);
    });
    return () => controller.abort();
  }, [house.id, memberRevision, memberAttempt, onExpired]);

  const canCreate = house.canEdit || members?.some(person => person.userId === userId && person.role === 'CHILD_RESIDENT');
  const eligible = (members ?? []).filter(person => person.role !== 'VISITOR');
  const names = new Map(eligible.map(person => [person.userId, person.displayName]));

  const selected = items?.find(item => item.id === selectedId);
  function showList() {
    setEditing(null);
    setUpdateError('');
    setNotice('');
    setCreating(false);
    setSelectedId(null);
  }

  async function saveChanges(id, data) {
    try {
      const updated = await requestMaintenance(house.id, {
        method: 'PATCH', headers: { 'X-CSRF-TOKEN': csrfToken, 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }, id);
      if (!updated) return onExpired();
      listRequest.current?.abort();
      setItems(current => current?.map(item => item.id === id ? updated : item) ?? null);
      setNotice('Manutenção atualizada.');
    } finally {
      setAttempt(value => value + 1);
    }
  }

  async function advance(item, status) {
    setChangingStatus(true);
    setUpdateError('');
    setNotice('');
    try {
      await saveChanges(item.id, { status });
    } catch (failure) {
      setUpdateError(failure.message);
    } finally {
      setChangingStatus(false);
    }
  }

  return <main className="shopping-page shopping-removing finance-page maintenance-page">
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
        <button type="button" onClick={onTasks}><img src={tasksIcon} width="20" height="20" alt="" />Tarefas</button>
        <button type="button" className="finance-desktop-nav" onClick={onMembers}><img src={people} width="20" height="20" alt="" />Moradores</button>
        <button type="button" aria-current="page" onClick={showList}>
          <img src={home} width="20" height="20" alt="" />Manutenções
        </button>
      </nav>
    </aside>
    <div className="shopping-content">
      <p className="shopping-remove-section">{creating || selected
        ? <button type="button" onClick={showList}>Manutenções</button> : 'Manutenções'}</p>
      {syncWarning && <p className="error" role="status">{syncWarning}</p>}
      {listError && <>
        <p className="error" role="alert">{items && 'A lista pode estar desatualizada. '}{listError}</p>
        <button type="button" className="quiet-action" onClick={() => setAttempt(value => value + 1)}>Tentar novamente</button>
      </>}
      {notice && <p className="house-notice" role="status">{notice}</p>}
      {editing && house.canEdit && selected ? <MaintenanceForm key={editing.id} item={editing}
        members={eligible} memberError={memberError}
        onRetryMembers={() => setMemberAttempt(value => value + 1)}
        onCancel={() => setEditing(null)} onSave={async data => {
          if (Object.keys(data).length) await saveChanges(editing.id, data);
          setEditing(null);
        }} /> : creating && canCreate ? <MaintenanceForm members={eligible} memberError={memberError}
        onRetryMembers={() => setMemberAttempt(value => value + 1)} onCancel={() => setCreating(false)}
        onSave={async data => {
          const item = await requestMaintenance(house.id, {
            method: 'POST', headers: { 'X-CSRF-TOKEN': csrfToken, 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
          });
          if (!item) return onExpired();
          listRequest.current?.abort();
          setItems(current => [item, ...(current ?? []).filter(record => record.id !== item.id)]);
          setCreating(false);
          setNotice('Manutenção registrada.');
          setAttempt(value => value + 1);
        }} /> : selected ? <MaintenanceDetails item={selected} houseName={house.name}
          responsible={names.get(selected.responsibleId)} canEdit={house.canEdit}
          changingStatus={changingStatus} error={updateError}
          onEdit={() => { setNotice(''); setUpdateError(''); setEditing(selected); }}
          onAdvance={status => advance(selected, status)} /> : <>
        <h1>Manutenções</h1>
        <p className="shopping-intro">Acompanhe as ocorrências da casa.</p>
        {memberError && !house.canEdit && <>
          <p className="error" role="status">Não foi possível conferir seu papel na casa.</p>
          <button type="button" className="quiet-action" onClick={() => setMemberAttempt(value => value + 1)}>Atualizar moradores</button>
        </>}
        {items === null ? !listError && <p role="status">Carregando manutenções…</p> : (
          <section className="shopping-group finance-expenses" aria-labelledby="maintenance-occurrences">
            <h2 id="maintenance-occurrences">Ocorrências</h2>
            {items.length ? <ul>{items.map(item => <li key={item.id} className="maintenance-row">
              <button type="button" onClick={() => { setNotice(''); setSelectedId(item.id); }}>
                <span className="shopping-item-text">
                  <strong>{item.title}</strong>
                  <small>{[states[item.status], item.location, names.get(item.responsibleId)].filter(Boolean).join(' · ')}</small>
                </span>
                <img src={chevron} width="20" height="20" alt="" />
              </button>
            </li>)}</ul> : <p>Nenhuma manutenção registrada.</p>}
          </section>
        )}
        {canCreate && <button type="button" className="primary finance-save" onClick={() => {
          setNotice('');
          setCreating(true);
        }}>Registrar manutenção</button>}
      </>}
    </div>
  </main>;
}

function MaintenanceDetails({ item, houseName, responsible, canEdit, changingStatus, error, onEdit, onAdvance }) {
  const next = { OPEN: 'IN_PROGRESS', IN_PROGRESS: 'COMPLETED' }[item.status];
  const fields = [
    ['Responsável', responsible ?? (item.responsibleId ? 'Nome indisponível' : null)],
    ['Local', item.location],
    ['Descrição', item.description],
    ['Data planejada', item.plannedOn && dateFormat.format(new Date(item.plannedOn + 'T00:00:00Z'))],
    ['Registrada em', dateFormat.format(new Date(item.createdAt))],
  ];
  return <>
    <h1>{item.title}</h1>
    <p className="shopping-intro">{states[item.status]} · {houseName}</p>
    <div className="maintenance-details">
      <section className="shopping-group finance-expenses">
        <h2>Dados</h2>
        <dl>{fields.filter(([, value]) => value).map(([label, value]) => <div key={label}>
          <dt>{label}</dt><dd>{value}</dd>
        </div>)}</dl>
      </section>
      <section className="maintenance-progress">
        <h2>Andamento</h2>
        <ol>{Object.entries(states).map(([status, label]) => <li key={status}
          aria-current={status === item.status ? 'step' : undefined}>{label}</li>)}</ol>
      </section>
      {canEdit && <div className="maintenance-detail-actions">
        {next && <button className="primary finance-save" type="button" disabled={changingStatus}
          onClick={() => onAdvance(next)}>
          {next === 'IN_PROGRESS' ? 'Marcar como em andamento' : 'Marcar como concluída'}
        </button>}
        <button className="maintenance-edit finance-save" type="button" disabled={changingStatus}
          onClick={onEdit}>Editar manutenção</button>
        {error && <p className="error" role="alert">{error}</p>}
      </div>}
    </div>
  </>;
}

function MaintenanceForm({ item, members, memberError, onRetryMembers, onSave, onCancel }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const fields = new FormData(event.currentTarget);
    const title = fields.get('title').trim();
    if (!title) {
      setError('Informe o título da manutenção.');
      event.currentTarget.elements.title.focus();
      return;
    }
    const data = {};
    if (title !== item?.title) data.title = title;
    for (const field of ['description', 'location', 'responsibleId', 'plannedOn']) {
      const value = fields.get(field)?.trim() || null;
      if (item ? value !== (item[field] ?? null) : value !== null) data[field] = value;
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
    <h1>{item ? 'Editar manutenção' : 'Registrar manutenção'}</h1>
    <p className="shopping-intro">{item ? item.title : 'A manutenção começa como Aberta.'}</p>
    <form className="finance-form" onSubmit={submit}>
      <fieldset disabled={saving}>
        <label>Título<input name="title" defaultValue={item?.title} placeholder="Verificar vazamento" required /></label>
        <label>Descrição · opcional<input name="description" defaultValue={item?.description} placeholder="Gotejamento sob a pia" /></label>
        <div className="finance-fields">
          <label>Local · opcional<input name="location" defaultValue={item?.location} placeholder="Banheiro" /></label>
          <label>Data · opcional<input type="date" name="plannedOn" defaultValue={item?.plannedOn} min="0001-01-01" max="9999-12-31" /></label>
        </div>
        <label>Responsável · opcional<select name="responsibleId" aria-label="Responsável · opcional" defaultValue={item?.responsibleId ?? ''}>
          <option value="">Selecionar morador</option>
          {item?.responsibleId && !members.some(person => person.userId === item.responsibleId) &&
            <option value={item.responsibleId}>Responsável atual</option>}
          {members.map(person => <option key={person.userId} value={person.userId}>{person.displayName}</option>)}
        </select></label>
        {memberError && <><p className="error" role="status">{memberError}</p>
          <button type="button" className="quiet-action" onClick={onRetryMembers}>Atualizar moradores</button></>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="finance-actions">
          <button className="primary finance-save" type="submit">{saving ? 'Salvando…' : 'Salvar manutenção'}</button>
          <button className="quiet-action" type="button" onClick={onCancel}>Cancelar</button>
        </div>
      </fieldset>
    </form>
  </>;
}
