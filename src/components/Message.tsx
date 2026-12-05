import type { ReactNode } from 'react';

export function Erreur({ children }: { children: ReactNode }) {
  return (
    <p className="message message-erreur" role="alert">
      {children}
    </p>
  );
}

export function Information({ children }: { children: ReactNode }) {
  return (
    <p className="message message-info" role="status">
      {children}
    </p>
  );
}

export function Attente({ libelle = 'Chargement…' }: { libelle?: string }) {
  return (
    <p className="attente" role="status" aria-live="polite">
      {libelle}
    </p>
  );
}
