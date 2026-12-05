import { useState, type FormEvent } from 'react';
import automate480 from '../assets/automate-480.webp';
import automate768 from '../assets/automate-768.webp';
import automate1024 from '../assets/automate-1024.webp';
import { IconeMarque } from '../components/Marque';
import { Erreur } from '../components/Message';
import { supabase } from '../supabase';

function messageConnexion(code: string | undefined, message: string): string {
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(message)) {
    return 'Email ou mot de passe incorrect.';
  }
  if (code === 'email_not_confirmed') return 'Cet email n’est pas encore vérifié : ouvrez le lien reçu à l’inscription.';
  if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit') {
    return 'Trop de tentatives. Patientez quelques minutes.';
  }
  return 'La connexion a échoué. Réessayez.';
}

export function Connexion() {
  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function soumettre(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    setErreur(null);
    setEnvoi(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: motDePasse });
    setEnvoi(false);
    if (error) setErreur(messageConnexion(error.code, error.message));
  }

  async function avecGoogle() {
    setErreur(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/` },
    });
    if (error) setErreur('La connexion Google n’a pas pu démarrer.');
  }

  return (
    <div className="connexion">
      {/* Illustration décorative : l'automate qui écrit à la plume, à la lueur d'une bougie. */}
      <div className="connexion-visuel">
        <img
          src={automate768}
          srcSet={`${automate480} 480w, ${automate768} 768w, ${automate1024} 1024w`}
          sizes="(min-width: 60rem) 55vw, 100vw"
          width={1024}
          height={1536}
          alt=""
          fetchPriority="high"
        />
      </div>
      <main className="connexion-principal">
        <div className="connexion-carte">
          <IconeMarque taille={56} />
          <h1 className="connexion-titre">
            Algoplume<span className="visuellement-cache"> · </span>
            <span className="connexion-sous-titre">Administration</span>
          </h1>
          <p className="connexion-intro">Connectez-vous avec votre compte Algoplume.</p>
          <form onSubmit={soumettre} className="formulaire">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <label htmlFor="mot-de-passe">Mot de passe</label>
            <input
              id="mot-de-passe"
              type="password"
              autoComplete="current-password"
              required
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
            />
            <button type="submit" className="bouton-principal" disabled={envoi}>
              {envoi ? 'Connexion…' : 'Se connecter'}
            </button>
          </form>
          <p className="separateur-texte">ou</p>
          <button type="button" className="bouton-secondaire" onClick={() => void avecGoogle()}>
            Continuer avec Google
          </button>
          {erreur && <Erreur>{erreur}</Erreur>}
          <p className="note">Mot de passe oublié : réinitialisez-le depuis l’app Algoplume.</p>
        </div>
      </main>
    </div>
  );
}
