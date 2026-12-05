import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from '../supabase';

type EtatSession = { chargement: true } | { chargement: false; session: Session | null };

const ContexteSession = createContext<EtatSession>({ chargement: true });

export function FournisseurSession({ children }: { children: ReactNode }) {
  const [etat, setEtat] = useState<EtatSession>({ chargement: true });

  useEffect(() => {
    let actif = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (actif) setEtat({ chargement: false, session: data.session });
    });
    // Le rappel ne doit appeler aucune autre méthode de supabase.auth : il ne fait que noter la session.
    const { data } = supabase.auth.onAuthStateChange((_evenement, session) => {
      if (actif) setEtat({ chargement: false, session });
    });
    return () => {
      actif = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return <ContexteSession.Provider value={etat}>{children}</ContexteSession.Provider>;
}

export function useSession(): EtatSession {
  return useContext(ContexteSession);
}

export async function seDeconnecter(): Promise<void> {
  await supabase.auth.signOut();
}
