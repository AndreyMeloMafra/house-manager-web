import React from 'react';
import brand from './assets/house-header.svg';
import home from './assets/member-home.svg';
import people from './assets/member-people.svg';

export function MemberSection({ house, title, subtitle, onHome, onMembers, busy, children }) {
  return <main className="frame sent-invitations-page">
    <aside className="sent-invitations-sidebar">
      <header className="brand"><span className="brand-mark"><img src={brand} width="20" height="20" alt="" /></span>
        <div className="house-header-name"><strong>{house.name}</strong><small>House Manager</small></div>
      </header>
      <nav className="member-navigation" aria-label="Navegação da casa">
        <button type="button" onClick={onHome} disabled={busy}><img src={home} width="20" height="20" alt="" />Início</button>
        <button type="button" onClick={onMembers} disabled={busy} aria-current="page">
          <span className="member-nav-mark"><img src={people} width="20" height="20" alt="" /></span>Moradores
        </button>
      </nav>
    </aside>
    <div className="sent-invitations-content">
      <p className="invite-declined-section">Moradores</p>
      <h1>{title}</h1>
      <p className="houses-intro">{subtitle}</p>
      {children}
    </div>
  </main>;
}
