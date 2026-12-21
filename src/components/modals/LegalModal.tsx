import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { LegalContent, legalTitle, type LegalType } from './LegalContent';
import '../layout/forge-colophon.css';

export function LegalModal({ type, onClose, returnFocusTo }: { type: LegalType; onClose: () => void; returnFocusTo?: HTMLElement | null }) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const trigger = returnFocusTo ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
      trigger?.focus({ preventScroll: true });
    };
  }, [returnFocusTo]);

  return (
    <dialog
      ref={ref}
      className="df-legal-dialog"
      aria-labelledby={heading}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <article className="df-legal-sheet">
        <header>
          <button autoFocus type="button" className="df-legal-close" aria-label={`Close ${legalTitle[type]}`} onClick={onClose}>
            <X size={19} aria-hidden="true" />
          </button>
          <p className="df-colophon-kicker">Dinerforged · Site information</p>
          <h2 id={heading}>{legalTitle[type]}</h2>
        </header>
        <LegalContent type={type} heading="h3" />
      </article>
    </dialog>
  );
}
