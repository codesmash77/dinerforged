import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { BookOpen, Calendar, ShoppingCart, Sparkles, Sun, Moon, WifiOff, UtensilsCrossed, Download, Bookmark, Cloud, Globe } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { useDecorativeVisibility } from '../../hooks/useDecorativeVisibility';
import { CloudSyncModal } from '../modals/CloudSyncModal';
import { ForgeMark } from './ForgeMark';
import './forge-header.css';

export const forgeLinks = [
  { to: '/', label: 'Recipes', icon: UtensilsCrossed },
  { to: '/explore', label: 'Explore', icon: Globe },
  { to: '/planner', label: 'Planner', icon: Calendar },
  { to: '/shopping', label: 'Shopping', icon: ShoppingCart },
  { to: '/techniques', label: 'Techniques', icon: BookOpen },
  { to: '/favorites', label: 'Favorites', icon: Bookmark },
  { to: '/ai-chef', label: 'AI Chef', icon: Sparkles },
];

export const Navbar: React.FC = () => {
  const motion=useDecorativeVisibility<HTMLElement>();
  const { darkMode, toggleDarkMode } = useTheme();
  const isOnline = useOnlineStatus();
  const { isInstallable, installPWA } = usePWAInstall();
  const [isCloudSyncOpen, setIsCloudSyncOpen] = useState(false);

  return (
    <>
      <header className="df-header" ref={motion}>
        <div className="df-header-inner">
          <NavLink to="/" className="df-brand" aria-label="DinerForged home">
            <ForgeMark />
            <span className="df-brand-wordmark">Diner<span>Forged</span></span>
          </NavLink>
          <nav className="df-top-nav" aria-label="Primary">
            {forgeLinks.map(({ to, label, icon: Icon }) => (
              <NavLink to={to} key={to} end={to === '/'}>
                <Icon aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
          <div className="df-header-actions">
            {!isOnline && <span role="status" className="df-offline-marker" title="Offline"><WifiOff aria-hidden="true" /><span className="sr-only">Offline</span></span>}
            {isInstallable && (
              <button type="button" onClick={installPWA} className="df-icon-control df-desktop-install" aria-label="Install DinerForged" title="Install DinerForged">
                <Download aria-hidden="true" />
              </button>
            )}
            <span id="df-mobile-timer-anchor" className="df-mobile-timer-slot" />
            <button type="button" onClick={() => setIsCloudSyncOpen(true)} className="df-icon-control" aria-label="Workspace backup" title="Workspace backup">
              <Cloud aria-hidden="true" />
            </button>
            <button type="button" onClick={toggleDarkMode} className="df-icon-control" aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'} title={darkMode ? 'Light mode' : 'Dark mode'}>
              {darkMode ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
            </button>
          </div>
        </div>
      </header>
      <CloudSyncModal isOpen={isCloudSyncOpen} onClose={() => setIsCloudSyncOpen(false)} />
    </>
  );
};
