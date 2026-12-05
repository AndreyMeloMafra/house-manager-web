import { HouseNavigation } from './HouseNavigation.jsx';
import { BrandMark } from './BrandMark.jsx';
import React from 'react';
import brand from './assets/house-header.svg';

export function MemberSection({ house, title, subtitle, onMembers, busy, children }) {
  return <main className="frame sent-invitations-page">
    <aside className="sent-invitations-sidebar">
      <header className="brand"><BrandMark />
        <div className="house-header-name"><strong>{house.name}</strong><small>House Manager</small></div>
      </header>
      <HouseNavigation current="members" disabled={busy} onCurrent={onMembers} />
    </aside>
    <div className="sent-invitations-content">
      <p className="invite-declined-section">Moradores</p>
      <h1>{title}</h1>
      <p className="houses-intro">{subtitle}</p>
      {children}
    </div>
  </main>;
}
