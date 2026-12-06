/**
 * Identifiant court d'un compte : U- suivi des 8 premiers caractères de son identifiant
 * (U-7F3A9C21). Le site n'affiche jamais d'email.
 */
/** À la place du pseudonyme d'un lecteur dont le compte a été effacé. */
export const COMPTE_EFFACE = 'Compte effacé';

export function pseudonyme(id: string): string {
  const hex = id.replace(/-/g, '').slice(0, 8).toUpperCase();
  return /^[0-9A-F]{8}$/.test(hex) ? `U-${hex}` : 'U-inconnu';
}
