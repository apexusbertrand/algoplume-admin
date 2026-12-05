import { ErreurApi } from '../api/admin';

const MESSAGES: Record<string, string> = {
  reseau: 'Le serveur ne répond pas. Vérifiez la connexion puis réessayez.',
  non_connecte: 'La session a expiré. Reconnectez-vous.',
  acces_reserve: 'Ce compte n’a pas accès à l’administration.',
  double_authentification_requise: 'La double authentification est requise.',
  signalement_introuvable: 'Ce signalement n’existe pas.',
  nouvelle_introuvable: 'Cette nouvelle n’existe pas.',
  filtre_invalide: 'Un filtre n’est pas valide. Corrigez-le ou réinitialisez les filtres.',
  filtre_inconnu: 'L’adresse contient un filtre inconnu. Réinitialisez les filtres.',
  signalement_deja_traite: 'Ce signalement a déjà été traité.',
  note_trop_longue: 'La note dépasse 500 caractères.',
  note_invalide: 'La note n’est pas valide.',
  reponse_invalide: 'Le serveur a renvoyé une réponse inattendue.',
};

/** Message affichable pour une erreur, sans jamais montrer de détail technique au-delà du code. */
export function messageErreur(erreur: unknown): string {
  if (erreur instanceof ErreurApi) {
    if (erreur.status === 401) return MESSAGES.non_connecte ?? '';
    return MESSAGES[erreur.code] ?? `Erreur du serveur (${erreur.code}).`;
  }
  return 'Une erreur inattendue est survenue.';
}
