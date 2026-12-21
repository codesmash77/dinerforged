import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { UtensilsCrossed, Calendar, ShoppingCart, Globe, Menu, Download } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { MobileDrawer } from './MobileDrawer';
import './forge-colophon.css';

const links = [
  { to: '/', label: 'Recipes', icon: UtensilsCrossed },
  { to: '/planner', label: 'Planner', icon: Calendar },
  { to: '/shopping', label: 'Shopping', icon: ShoppingCart },
  { to: '/explore', label: 'Explore', accessible: 'Explore global recipes', icon: Globe },
];

export function MobileNav() {
  const { isInstallable, installPWA } = usePWAInstall();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  return (
    <>
      <nav className="df-ember-dock" aria-label="Mobile navigation">
        {links.map(({ to, label, accessible, icon: Icon }) => (
          <NavLink className="df-ember-tab" key={to} to={to} end={to === '/'} aria-label={accessible}>
            <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
        <button type="button" className="df-ember-tab" aria-expanded={isDrawerOpen} onClick={() => setIsDrawerOpen(true)}>
          <Menu size={20} strokeWidth={1.8} aria-hidden="true" />
          <span>Menu</span>
        </button>
        {isInstallable && (
          <button type="button" className="df-ember-tab" aria-label="Install app" onClick={installPWA}>
            <Download size={20} strokeWidth={1.8} aria-hidden="true" />
            <span>Install</span>
          </button>
        )}
      </nav>
      <MobileDrawer isOpen={isDrawerOpen} onClose={() => setIsDrawerOpen(false)} />
    </>
  );
}
