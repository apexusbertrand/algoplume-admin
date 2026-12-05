import { useEffect, useState, type FormEvent } from 'react';
import { seDeconnecter } from '../auth/session';
import { Attente, Erreur } from '../components/Message';
import { supabase } from '../supabase';

type Etape =
  | { type: 'chargement' }
  | { type: 'verifier'; facteur: string }
  | { type: 'enroler'; facteur: string; qr: string; secret: string }
  | { type: 'erreur' };

/**
 * Une seule préparation par compte, même si l'écran est monté deux fois : deux enrôlements
 * simultanés laisseraient un facteur orphelin.
 */
const preparations = new Map<string, Promise<Etape>>();

async function preparer(): Promise<Etape> {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) return { type: 'erreur' };
  const verifie = data.totp[0];
  if (verifie) return { type: 'verifier', facteur: verifie.id };
  // Un enrôlement commencé puis abandonné bloquerait le suivant : on repart de zéro.
  for (const facteur of data.all) {
    if (facteur.factor_type === 'totp' && facteur.status === 'unverified') {
      await supabase.auth.mfa.unenroll({ factorId: facteur.id });
    }
  }
  const enrolement = await supabase.auth.mfa.enroll({
    factorType: 'totp',
    friendlyName: 'Algoplume administration',
    issuer: 'Algoplume',
  });
  if (enrolement.error) return { type: 'erreur' };
  return {
    type: 'enroler',
    facteur: enrolement.data.id,
    qr: enrolement.data.totp.qr_code,
    secret: enrolement.data.totp.secret,
  };
}

export function DoubleAuthentification({ compte }: { compte: string }) {
  const [etape, setEtape] = useState<Etape>({ type: 'chargement' });
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    let actif = true;
    let preparation = preparations.get(compte);
    if (!preparation) {
      preparation = preparer();
      preparations.set(compte, preparation);
    }
    void preparation.then((resultat) => {
      if (resultat.type === 'erreur') preparations.delete(compte);
      if (actif) setEtape(resultat);
    });
    return () => {
      actif = false;
    };
  }, [compte]);

  async function verifier(evenement: FormEvent<HTMLFormElement>, facteur: string) {
    evenement.preventDefault();
    setErreur(null);
    setEnvoi(true);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: facteur, code: code.trim() });
    setEnvoi(false);
    if (error) {
      setErreur('Code incorrect ou expiré. Saisissez le code affiché en ce moment dans l’application.');
      setCode('');
      return;
    }
    // La session passe au niveau aal2 : l'écran se ferme de lui-même.
    preparations.delete(compte);
  }

  if (etape.type === 'chargement') return <Attente />;

  if (etape.type === 'erreur') {
    return (
      <main className="page-etroite">
        <h1>Double authentification</h1>
        <Erreur>La double authentification n’a pas pu être préparée. Rechargez la page.</Erreur>
        <button type="button" className="bouton-secondaire" onClick={() => void seDeconnecter()}>
          Se déconnecter
        </button>
      </main>
    );
  }

  const facteur = etape.facteur;
  return (
    <main className="page-etroite">
      <h1>Double authentification</h1>
      {etape.type === 'enroler' ? (
        <>
          <p>
            L’administration exige un second facteur. Dans Microsoft Authenticator, touchez «&nbsp;+&nbsp;», choisissez «&nbsp;Autre
            compte (Google, Facebook, etc.)&nbsp;», puis scannez ce code.
          </p>
          <img className="qr" src={etape.qr} width={200} height={200} alt="Code QR à scanner avec Microsoft Authenticator" />
          <p className="note">
            Sans appareil photo, saisissez cette clé à la main : <code className="secret">{etape.secret}</code>
          </p>
          <p>Saisissez ensuite le code à 6 chiffres affiché par l’application.</p>
        </>
      ) : (
        <p>Saisissez le code à 6 chiffres affiché par Microsoft Authenticator pour Algoplume.</p>
      )}
      <form onSubmit={(e) => void verifier(e, facteur)} className="formulaire">
        <label htmlFor="code">Code à 6 chiffres</label>
        <input
          id="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
        />
        <button type="submit" className="bouton-principal" disabled={envoi || code.length !== 6}>
          {envoi ? 'Vérification…' : 'Valider'}
        </button>
      </form>
      {erreur && <Erreur>{erreur}</Erreur>}
      <button type="button" className="bouton-lien" onClick={() => void seDeconnecter()}>
        Se déconnecter
      </button>
    </main>
  );
}
