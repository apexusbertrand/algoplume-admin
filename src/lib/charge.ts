import { useEffect, useState } from 'react';
import { messageErreur } from './erreurs';

export type Charge<T> = { etat: 'attente' } | { etat: 'erreur'; message: string } | { etat: 'pret'; donnees: T };

/**
 * Charge `appel()` à chaque changement de `cle`. Tant que la réponse de la clé courante n'est pas
 * arrivée, l'état est « attente » : un ancien résultat n'est jamais affiché pour de nouveaux filtres.
 */
export function useCharge<T>(cle: string, appel: () => Promise<T>): Charge<T> {
  const [resultat, setResultat] = useState<{ cle: string; charge: Charge<T> } | null>(null);
  useEffect(() => {
    let actif = true;
    appel().then(
      (donnees) => actif && setResultat({ cle, charge: { etat: 'pret', donnees } }),
      (e: unknown) => actif && setResultat({ cle, charge: { etat: 'erreur', message: messageErreur(e) } }),
    );
    return () => {
      actif = false;
    };
    // `appel` change à chaque rendu : seule la clé décide d'un nouvel appel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle]);
  return resultat?.cle === cle ? resultat.charge : { etat: 'attente' };
}
