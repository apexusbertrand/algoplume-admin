/**
 * Formats et libellés des statistiques : montants en dollars, taux, durées, dimensions du
 * tableau croisé. Aucune donnée de lecteur ici : seulement des codes et des nombres.
 */
import type { Indicateur } from '../api/stats';
import { DIMENSIONS, libelleEtape, LISTES, TIRABLES } from './libelles';

const NOMBRE = new Intl.NumberFormat('fr-FR');
const DECIMAL = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const NOTE = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const TIRET = '–';

export function nombre(v: number | null): string {
  return v === null ? TIRET : NOMBRE.format(v);
}

/** Dollars : deux décimales, quatre sous 0,10 $ (coût d'une nouvelle, d'une minute). */
export function dollars(v: number | null): string {
  if (v === null) return TIRET;
  const decimales = Math.abs(v) > 0 && Math.abs(v) < 0.1 ? 4 : 2;
  return `${new Intl.NumberFormat('fr-FR', { minimumFractionDigits: decimales, maximumFractionDigits: decimales }).format(v)} $`;
}

/** 0,6914 devient « 69,1 % ». */
export function pourcent(taux: number | null): string {
  return taux === null ? TIRET : `${DECIMAL.format(taux * 100)} %`;
}

export function note(v: number | null): string {
  return v === null ? TIRET : NOTE.format(v);
}

/** Écart au nombre de mots visé, déjà en % : « +2,5 % », « −3,0 % ». */
export function ecart(v: number | null): string {
  if (v === null) return TIRET;
  const signe = v > 0 ? '+' : v < 0 ? '−' : '';
  return `${signe}${DECIMAL.format(Math.abs(v))} %`;
}

/** 74,5 s devient « 1 min 15 s » ; sous la minute, « 42 s ». */
export function secondes(v: number | null): string {
  if (v === null) return TIRET;
  const s = Math.round(v);
  if (s < 60) return `${s} s`;
  const reste = s % 60;
  return reste === 0 ? `${Math.floor(s / 60)} min` : `${Math.floor(s / 60)} min ${reste} s`;
}

/** 2026-10-01 devient « 01/10/2026 ». */
export function jour(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

/** 2026-10-01 devient « 01/10 », pour les axes. */
export function jourCourt(iso: string): string {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[2]}/${m[1]}` : iso;
}

/** Variation d'un chiffre par rapport à la période précédente, en texte. Null si rien à comparer. */
export function variation(actuel: number | null, avant: number | null, enPoints: boolean): string | null {
  if (actuel === null || avant === null) return null;
  if (enPoints) {
    const ecartPoints = (actuel - avant) * 100;
    if (Math.abs(ecartPoints) < 0.05) return 'stable';
    return `${ecartPoints > 0 ? '+' : '−'}${DECIMAL.format(Math.abs(ecartPoints))} pt`;
  }
  if (avant === 0) return actuel === 0 ? 'stable' : null;
  const relatif = ((actuel - avant) / Math.abs(avant)) * 100;
  if (Math.abs(relatif) < 0.05) return 'stable';
  return `${relatif > 0 ? '+' : '−'}${DECIMAL.format(Math.abs(relatif))} %`;
}

export const INDICATEURS_LIBELLES: Record<Indicateur, { libelle: string; format: (v: number | null) => string; effectif: string }> = {
  nouvelles: { libelle: 'Nouvelles', format: nombre, effectif: 'nouvelles' },
  taux_lecture_complete: { libelle: 'Taux de lecture complète', format: pourcent, effectif: 'nouvelles ouvertes' },
  taux_abandon: { libelle: 'Taux d’abandon', format: pourcent, effectif: 'nouvelles ouvertes' },
  note_moyenne: { libelle: 'Note moyenne', format: note, effectif: 'notes' },
  cout_usd: { libelle: 'Coût total', format: dollars, effectif: 'nouvelles' },
  cout_moyen_usd: { libelle: 'Coût moyen par nouvelle', format: dollars, effectif: 'nouvelles' },
  ecart_median_pct: { libelle: 'Écart médian à la longueur visée', format: ecart, effectif: 'nouvelles' },
  generation_mediane_s: { libelle: 'Temps de génération médian', format: secondes, effectif: 'nouvelles' },
  signalements: { libelle: 'Signalements', format: nombre, effectif: 'nouvelles' },
};

export const TRANCHES_DUREE = ['3-5', '6-10', '11-15', '16-30', '31-45'];

const LISTES_STYLE = LISTES.slice(1);

/** Dimensions du tableau croisé, dans l'ordre du sélecteur. */
export const DIMENSIONS_STATS: { cle: string; libelle: string }[] = [
  { cle: 'genre', libelle: 'Genre' },
  { cle: 'duree', libelle: 'Durée' },
  ...DIMENSIONS.map((d) => ({ cle: `intensites.${d.cle}`, libelle: d.libelle })),
  ...LISTES_STYLE.map((l) => ({ cle: l.cle, libelle: l.libelle })),
  ...TIRABLES.map((t) => ({ cle: `origine.${t.cle}`, libelle: `${t.libelle} : choisi ou hasard` })),
  { cle: 'modele', libelle: 'Modèle' },
  { cle: 'version', libelle: 'Version de la charte' },
  { cle: 'mois', libelle: 'Mois' },
  { cle: 'semaine', libelle: 'Semaine' },
  { cle: 'jour', libelle: 'Jour' },
];

export function libelleDimension(cle: string): string {
  return DIMENSIONS_STATS.find((d) => d.cle === cle)?.libelle ?? cle;
}

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** Libellé d'une valeur de dimension (`polar` en genre, `2` en intensité, `hasard` en origine…). */
export function libelleValeur(dimension: string, valeur: string): string {
  if (dimension === 'duree') return `${valeur} min`;
  if (dimension.startsWith('intensites.')) {
    const d = DIMENSIONS.find((x) => `intensites.${x.cle}` === dimension);
    return d?.niveaux[Number(valeur)] ?? valeur;
  }
  if (dimension.startsWith('origine.')) return valeur === 'hasard' ? 'Au hasard' : valeur === 'choisi' ? 'Choisi' : valeur;
  const liste = LISTES.find((l) => l.cle === dimension);
  if (liste) return liste.valeurs[valeur] ?? valeur;
  if (dimension === 'mois') {
    const m = /^(\d{4})-(\d{2})$/.exec(valeur);
    return m ? `${MOIS[Number(m[2]) - 1] ?? m[2]} ${m[1]}` : valeur;
  }
  if (dimension === 'semaine') {
    const m = /^(\d{4})-S(\d{2})$/.exec(valeur);
    return m ? `S${m[2]} ${m[1]}` : valeur;
  }
  if (dimension === 'jour') return jour(valeur);
  if (dimension === 'version') return `Version ${valeur}`;
  return valeur;
}

/** Ordre naturel des valeurs d'une dimension : celui de l'écran de création, sinon croissant. */
export function ordreValeurs(dimension: string, valeurs: string[]): string[] {
  const uniques = [...new Set(valeurs)];
  let reference: string[] | null = null;
  if (dimension === 'duree') reference = TRANCHES_DUREE;
  else if (dimension.startsWith('intensites.')) reference = ['0', '1', '2', '3', '4'];
  else if (dimension.startsWith('origine.')) reference = ['choisi', 'hasard'];
  else {
    const liste = LISTES.find((l) => l.cle === dimension);
    if (liste) reference = Object.keys(liste.valeurs);
  }
  if (!reference) return uniques.sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
  const ref = reference;
  const rang = (v: string) => {
    const i = ref.indexOf(v);
    return i === -1 ? ref.length : i;
  };
  return uniques.sort((a, b) => rang(a) - rang(b) || a.localeCompare(b, 'fr'));
}

export const STATUTS_GENERATION: Record<string, string> = {
  blocked: 'Bloquée',
  failed: 'Échec',
  cancelled: 'Annulée',
};

const MOTIFS_GENERATION: Record<string, string> = {
  contenu_bloque: 'Contenu bloqué par la relecture',
  delai_depasse: 'Délai dépassé',
  erreur_fournisseur: 'Erreur du fournisseur',
  erreur_serveur: 'Erreur du serveur',
  erreur_interne: 'Erreur interne',
  refus_modele: 'Refus du modèle',
  reponse_invalide: 'Réponse invalide du modèle',
  inconnu: 'Inconnu',
};

/** Code d'erreur d'une génération, à défaut l'étape où elle s'est arrêtée. */
export function libelleMotifGeneration(motif: string | null): string {
  if (!motif) return MOTIFS_GENERATION.inconnu ?? 'Inconnu';
  return MOTIFS_GENERATION[motif] ?? libelleEtape(motif);
}

export const ALERTES: Record<string, string> = {
  jour: 'Coût du jour (tout le service)',
  compte: 'Coût du jour d’un compte',
};

export const RECOMMANDATIONS: Record<string, string> = {
  attendre: 'Attendre : pas encore assez de lectures pour conclure',
  promouvoir: 'Promouvoir la challenger : score en hausse sans plus de signalements',
  retirer: 'Retirer la challenger : pas de progrès suffisant',
};

export const ORIGINES_VERSION: Record<string, string> = {
  depot: 'Dépôt',
  optimiseur: 'Optimiseur',
  admin: 'Administrateur',
};
