import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { seDeconnecter } from '../auth/session';
import { IconeMarque } from './Marque';

export function Cadre({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="entete">
        <Link to="/" className="marque">
          <IconeMarque taille={36} />
          <span className="marque-nom">Algoplume</span>
          <span className="visuellement-cache"> · </span>
          <span className="marque-sous-titre">Administration</span>
        </Link>
        <nav aria-label="Navigation principale">
          <Link to="/">Signalements</Link>
          <Link to="/nouvelles">Nouvelles</Link>
          <Link to="/statistiques">Statistiques</Link>
          <Link to="/lecteurs">Lecteurs</Link>
          <Link to="/qualite">Qualité</Link>
          <Link to="/couts">Coûts</Link>
        </nav>
        <button type="button" className="bouton-lien" onClick={() => void seDeconnecter()}>
          Se déconnecter
        </button>
      </header>
      <main className="contenu">{children}</main>
    </>
  );
}
