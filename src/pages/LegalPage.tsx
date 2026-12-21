import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { LegalContent, legalTitle } from '../components/modals/LegalContent';
import '../components/layout/forge-colophon.css';

export function LegalPage() {
  const [params] = useSearchParams();
  const type = params.get('type') === 'terms' ? 'terms' : 'privacy';

  return (
    <div className="df-legal-page">
      <Link to="/" className="df-legal-back"><ArrowLeft size={16} aria-hidden="true" /> Back to Dinerforged</Link>
      <article className="df-legal-sheet">
        <header><p className="df-colophon-kicker">Dinerforged · Site information</p><h1>{legalTitle[type]}</h1></header>
        <LegalContent type={type} />
      </article>
    </div>
  );
}
