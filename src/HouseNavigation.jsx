import React, { createContext, useContext } from 'react';
import home from './assets/shopping-remove-home.svg';
import bag from './assets/shopping-remove-bag.svg';
import tasks from './assets/task-navigation.svg';
import people from './assets/shopping-remove-people.svg';
import modules from './assets/navigation-modules.svg';

export const HouseNavigationContext = createContext(null);

const sections = [
  ['home', 'Início', home],
  ['shopping', 'Compras', bag],
  ['tasks', 'Tarefas', tasks],
  ['members', 'Moradores', people],
  ['modules', 'Módulos', modules],
];

export function HouseNavigation({ current, onCurrent, disabled = false }) {
  const open = useContext(HouseNavigationContext);
  return <nav className="house-navigation" aria-label="Navegação da casa">
    {sections.map(([id, label, icon]) => <button type="button" key={id} disabled={disabled}
      aria-current={id === current ? 'page' : undefined}
      onClick={() => id === current && onCurrent ? onCurrent() : open(id)}>
      <span className="house-navigation-icon"><img src={icon} width="20" height="20" alt="" /></span>
      <span>{label}</span>
    </button>)}
  </nav>;
}
