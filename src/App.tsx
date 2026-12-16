import { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { ErreurApi } from './api/admin';
import { clientAdmin } from './api/client';
import { seDeconnecter, useSession } from './auth/session';
import { Cadre } from './components/Cadre';
import { Attente, Erreur } from './components/Message';
import { messageErreur } from './lib/erreurs';
import { Connexion } from './pages/Connexion';
import { Couts } from './pages/Couts';
import { DetailSignalement } from './pages/DetailSignalement';
import { DoubleAuthentification } from './pages/DoubleAuthentification';
import { FicheNouvelle } from './pages/FicheNouvelle';
import { FileSignalements } from './pages/FileSignalements';
import { Lecteurs } from './pages/Lecteurs';
import { ListeNouvelles } from './pages/ListeNouvelles';
import { Qualite } from './pages/Qualite';
import { Statistiques } from './pages/Statistiques';
import { supabase } from './supabase';
import './nouvelles.css';
import './statistiques.css';

export function App() {
  const etat = useSession();
  if (etat.chargement) return <Attente />;
  if (!etat.session) return <Connexion />;
  // Une nouvelle session (connexion, second facteur validé) refait tout le contrôle d'accès.
  return <Portail key={etat.session.access_token} compte={etat.session.user.id} />;
}

type Acces =
  | { type: 'verification' }
  | { type: 'refuse' }
  | { type: 'double_authentification' }
  | { type: 'ouvert' }
  | { type: 'erreur'; message: string };

/**
 * Contrôle d'accès, dans cet ordre : l'API dit si le compte est administrateur (un autre compte
 * n'est jamais invité à la double authentification), puis la session doit être de niveau aal2.
 * Le contrôle qui fait foi est celui de l'API ; celui-ci évite seulement d'afficher un écran vide.
 */
function Portail({ compte }: { compte: string }) {
  const [acces, setAcces] = useState<Acces>({ type: 'verification' });

  useEffect(() => {
    let actif = true;
    void (async () => {
      let resultat: Acces;
      try {
        await clientAdmin.verifierAcces();
        resultat = { type: 'ouvert' };
      } catch (e) {
        if (e instanceof ErreurApi && e.code === 'acces_reserve') resultat = { type: 'refuse' };
        else if (e instanceof ErreurApi && e.code === 'double_authentification_requise') resultat = { type: 'double_authentification' };
        else resultat = { type: 'erreur', message: messageErreur(e) };
      }
      if (resultat.type === 'ouvert') {
        const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (error || data.currentLevel !== 'aal2') resultat = { type: 'double_authentification' };
      }
      if (actif) setAcces(resultat);
    })();
    return () => {
      actif = false;
    };
  }, []);

  switch (acces.type) {
    case 'verification':
      return <Attente libelle="Vérification de l’accès…" />;
    case 'refuse':
      return (
        <main className="page-etroite">
          <h1>Accès réservé</h1>
          <p>Ce compte Algoplume n’a pas accès à l’administration.</p>
          <button type="button" className="bouton-secondaire" onClick={() => void seDeconnecter()}>
            Se déconnecter
          </button>
        </main>
      );
    case 'erreur':
      return (
        <main className="page-etroite">
          <h1>Administration indisponible</h1>
          <Erreur>{acces.message}</Erreur>
          <button type="button" className="bouton-secondaire" onClick={() => window.location.reload()}>
            Réessayer
          </button>
          <button type="button" className="bouton-lien" onClick={() => void seDeconnecter()}>
            Se déconnecter
          </button>
        </main>
      );
    case 'double_authentification':
      return <DoubleAuthentification compte={compte} />;
    case 'ouvert':
      return (
        <Cadre>
          <Routes>
            <Route path="/" element={<FileSignalements />} />
            <Route path="/signalements/:id" element={<DetailSignalement />} />
            <Route path="/nouvelles" element={<ListeNouvelles />} />
            <Route path="/nouvelles/:id" element={<FicheNouvelle />} />
            <Route path="/statistiques" element={<Statistiques />} />
            <Route path="/qualite" element={<Qualite />} />
            <Route path="/couts" element={<Couts />} />
            <Route path="/lecteurs" element={<Lecteurs />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Cadre>
      );
  }
}
