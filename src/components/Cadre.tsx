import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { seDeconnecter } from '../auth/session';

export function Cadre({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="entete">
        <Link to="/" className="marque">
          Algoplume · Administration
        </Link>
        <nav aria-label="Navigation principale">
          <Link to="/">Signalements</Link>
        </nav>
        <button type="button" className="bouton-lien" onClick={() => void seDeconnecter()}>
          Se déconnecter
        </button>
      </header>
      <main className="contenu">{children}</main>
    </>
  );
}
