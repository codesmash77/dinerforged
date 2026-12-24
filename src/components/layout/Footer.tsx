import { useRef, useState, type MouseEvent } from 'react';
import { Github } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { LegalModal } from '../modals/LegalModal';
import { legalTitle, type LegalType } from '../modals/LegalContent';
import './forge-colophon.css';
import { DinerUpdatePanel } from '../pwa/DinerUpdatePanel';
import { useDecorativeVisibility } from '../../hooks/useDecorativeVisibility';
import { useFooterEndFollowing } from '../../hooks/useFooterEndFollowing';

export function Footer() {
  const motion=useDecorativeVisibility<HTMLElement>();
  useFooterEndFollowing(motion,useLocation().pathname);
  const opener = useRef<HTMLAnchorElement | null>(null);
  const [policy, setPolicy] = useState<LegalType | null>(null);

  function openPolicy(event: MouseEvent<HTMLAnchorElement>, type: LegalType) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    opener.current = event.currentTarget;
    setPolicy(type);
  }

  return (
    <footer ref={motion} className="df-colophon" aria-label="DinerForged information">
      <div className="df-colophon-content">
      <div className="df-colophon-inner">
        <div className="df-colophon-identity">
          <svg className="df-forge-seal" viewBox="0 0 64 64" aria-hidden="true">
            <circle cx="32" cy="32" r="27" fill="none" stroke="currentColor" strokeOpacity=".25" />
            <path className="df-seal-orbit" d="M32 5a27 27 0 0 1 26 19M32 59A27 27 0 0 1 6 40" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M32 14 48 32 32 50 16 32Z" fill="none" stroke="currentColor" strokeOpacity=".7" />
            <path d="M24 33c0 6 4 10 8 10s8-4 8-10M21 32h22M29 26c-1-2 1-3 2-4m4 4c-1-2 1-3 2-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <circle className="df-seal-ember" cx="53" cy="15" r="2" fill="currentColor" />
          </svg>
          <div>
            <p className="df-colophon-wordmark">DinerForged</p>
            <p className="df-colophon-note">Plan the meal. Keep the good recipes.</p>
          </div>
        </div>
        <div className="df-colophon-meta">
          <nav className="df-colophon-legal" aria-label="Help and site policies">
            <Link to="/help">Help</Link>
            {(['privacy', 'terms'] as const).map(type => (
              <Link key={type} to={`/legal?type=${type}`} aria-label={legalTitle[type]} aria-haspopup="dialog" onClick={event => openPolicy(event, type)}>
                <span>{type === 'privacy' ? 'Privacy' : 'Terms'}</span>
              </Link>
            ))}
          </nav>
          <div className="df-colophon-service">
            <p className="df-colophon-credit">
              <span>© {new Date().getFullYear()}</span>
              <a href="https://github.com/codesmash77" target="_blank" rel="noopener noreferrer">
                <Github size={15} aria-hidden="true" /> codesmash77
              </a>
            </p>
            <DinerUpdatePanel />
          </div>
        </div>
      </div>
      </div>
      {policy && <LegalModal type={policy} returnFocusTo={opener.current} onClose={() => setPolicy(null)} />}
    </footer>
  );
}
