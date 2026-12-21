import React, { useEffect, useId, useRef } from 'react';
import { NavLink } from 'react-router-dom';
import { X, ShieldCheck, FileText } from 'lucide-react';
import { forgeLinks } from './Navbar';
import { ForgeMark } from './ForgeMark';

interface MobileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MobileDrawer: React.FC<MobileDrawerProps> = ({ isOpen, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const title = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) dialog.showModal();
    else if (!isOpen && dialog.open) dialog.close();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const query = window.matchMedia('(min-width: 768px)');
    const closeOnDesktop = () => { if (query.matches) onClose(); };
    closeOnDesktop();
    query.addEventListener('change', closeOnDesktop);
    return () => query.removeEventListener('change', closeOnDesktop);
  }, [isOpen, onClose]);

  return (
    <dialog
      className="df-drawer"
      ref={dialogRef}
      aria-labelledby={title}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="df-drawer-inner">
        <div className="df-drawer-heading">
          <h2 id={title} className="df-drawer-title"><ForgeMark className="df-drawer-mark" /> Kitchen index</h2>
          <button type="button" onClick={onClose} className="df-icon-control" aria-label="Close menu" autoFocus>
            <X aria-hidden="true" />
          </button>
        </div>
        <nav className="df-drawer-links" aria-label="All kitchen pages">
          {forgeLinks.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} onClick={onClose}>
              <Icon aria-hidden="true" /> {label}
            </NavLink>
          ))}
        </nav>
        <nav className="df-drawer-legal" aria-label="Legal">
          <NavLink to="/legal?type=privacy" onClick={onClose}><ShieldCheck aria-hidden="true" /> Privacy</NavLink>
          <NavLink to="/legal?type=terms" onClick={onClose}><FileText aria-hidden="true" /> Terms &amp; Conditions</NavLink>
        </nav>
      </div>
    </dialog>
  );
};
