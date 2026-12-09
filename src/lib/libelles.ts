/**
 * Libellés affichés pour les codes de l'API. Les paramètres reprennent le catalogue de l'app
 * (codes envoyés par le téléphone, traduits en consignes par le serveur).
 */

export const MOTIFS: Record<string, string> = {
  choquant: 'Contenu choquant',
  oeuvre_existante: 'Ressemble à une œuvre existante',
  incoherent: 'Incohérent',
  autre: 'Autre',
};

export const STATUTS: Record<string, string> = {
  open: 'En attente',
  upheld: 'Validé',
  rejected: 'Rejeté',
  all: 'Tous',
};

export const VERDICTS: Record<string, string> = {
  ok: 'Conforme',
  a_corriger: 'À corriger',
  bloque: 'Bloqué',
};

export const ABANDONS: Record<string, string> = {
  pas_mon_genre: 'Pas mon genre',
  trop_lent: 'Trop lent',
  style: 'Le style',
  histoire: 'L’histoire',
  autre: 'Autre',
};

const CATEGORIES_TAGS: Record<string, string> = {
  personnages: 'Personnages',
  intrigue: 'Intrigue',
  fin: 'Fin',
  style: 'Style',
  rythme: 'Rythme',
  longueur: 'Longueur',
};

/**
 * `fin:+` devient « Fin : a plu », `rythme:-` devient « Rythme : à améliorer » (« Ce qui vous a plu »
 * et « À améliorer » dans la note de fin de l'app, quelle que soit la note).
 */
export function libelleTag(tag: string): string {
  const [categorie, sens] = tag.split(':');
  const nom = CATEGORIES_TAGS[categorie ?? ''] ?? categorie ?? tag;
  if (sens === '+') return `${nom} : a plu`;
  if (sens === '-') return `${nom} : à améliorer`;
  return nom;
}

export const NIVEAUX_FEMININ = ['Absente', 'Légère', 'Moyenne', 'Forte', 'Très forte'];
const NIVEAUX_MASCULIN = ['Absent', 'Léger', 'Moyen', 'Fort', 'Très fort'];

/** `adulte` : dimension réservée au genre Sensuel, jamais tirée au hasard. */
export const DIMENSIONS: { cle: string; libelle: string; niveaux: string[]; adulte?: boolean }[] = [
  { cle: 'enigme', libelle: 'Énigme', niveaux: NIVEAUX_FEMININ },
  { cle: 'suspense', libelle: 'Suspense', niveaux: NIVEAUX_MASCULIN },
  { cle: 'tendresse', libelle: 'Tendresse', niveaux: NIVEAUX_FEMININ },
  { cle: 'humour', libelle: 'Humour', niveaux: NIVEAUX_MASCULIN },
  { cle: 'action', libelle: 'Action', niveaux: NIVEAUX_FEMININ },
  { cle: 'merveilleux', libelle: 'Merveilleux', niveaux: NIVEAUX_MASCULIN },
  { cle: 'sensualite', libelle: 'Sensualité', niveaux: NIVEAUX_FEMININ, adulte: true },
];

export const LISTES: { cle: string; libelle: string; valeurs: Record<string, string> }[] = [
  {
    cle: 'genre',
    libelle: 'Genre',
    valeurs: {
      polar: 'Polar',
      thriller: 'Thriller',
      romance: 'Romance',
      science_fiction: 'Science-fiction',
      fantastique: 'Fantastique',
      fantasy: 'Fantasy',
      aventure: 'Aventure',
      humour: 'Humour',
      historique: 'Historique',
      feel_good: 'Feel-good',
      frisson: 'Frisson',
      amour: 'Amour',
      sensuel: 'Sensuel',
    },
  },
  { cle: 'ton', libelle: 'Ton', valeurs: { leger: 'Léger', neutre: 'Neutre', sombre: 'Sombre' } },
  { cle: 'descriptions', libelle: 'Descriptions', valeurs: { epurees: 'Épurées', equilibrees: 'Équilibrées', riches: 'Riches' } },
  { cle: 'rythme', libelle: 'Rythme', valeurs: { pose: 'Posé', equilibre: 'Équilibré', haletant: 'Haletant' } },
  { cle: 'narration', libelle: 'Narration', valeurs: { premiere: '1re personne', troisieme: '3e personne' } },
  {
    cle: 'epoque',
    libelle: 'Époque',
    valeurs: { contemporaine: 'Contemporaine', passee: 'Passée', future: 'Future', intemporelle: 'Intemporelle' },
  },
  {
    cle: 'cadre',
    libelle: 'Cadre',
    valeurs: { ville: 'Ville', campagne: 'Campagne', mer: 'Mer', montagne: 'Montagne', huis_clos: 'Huis clos', voyage: 'Voyage' },
  },
  { cle: 'fin', libelle: 'Fin', valeurs: { fermee: 'Fermée', ouverte: 'Ouverte', chute: 'Chute surprenante' } },
  { cle: 'langue', libelle: 'Style de langue', valeurs: { simple: 'Simple', courant: 'Courant', litteraire: 'Littéraire' } },
];

export function libelleGenre(code: string): string {
  return LISTES[0]?.valeurs[code] ?? code;
}

export type Parametre = {
  libelle: string;
  valeur: string;
  /** `choisi` par le lecteur ou `hasard` (tiré par l'API, listé dans `drawn`). */
  origine: 'choisi' | 'hasard';
};

/**
 * Paramètres d'une nouvelle dans l'ordre de l'écran de création, avec leur origine.
 * `criteria` porte les valeurs finales à plat ; `drawn` liste les paramètres tirés au hasard
 * (`genre`, `intensites.enigme`…). La durée est toujours choisie.
 */
export function parametres(criteria: Record<string, unknown>, drawn: string[]): Parametre[] {
  const tires = new Set(drawn);
  const resultat: Parametre[] = [];
  if (typeof criteria.duration_min === 'number') {
    resultat.push({ libelle: 'Durée', valeur: `${criteria.duration_min} min`, origine: 'choisi' });
  }
  const genre = LISTES[0];
  if (genre) ajouterListe(resultat, genre, criteria, tires);
  const intensites = criteria.intensites;
  for (const d of DIMENSIONS) {
    const niveau = typeof intensites === 'object' && intensites !== null ? (intensites as Record<string, unknown>)[d.cle] : undefined;
    if (typeof niveau !== 'number') continue;
    resultat.push({
      libelle: d.libelle,
      valeur: d.niveaux[niveau] ?? String(niveau),
      origine: tires.has(`intensites.${d.cle}`) ? 'hasard' : 'choisi',
    });
  }
  for (const liste of LISTES.slice(1)) ajouterListe(resultat, liste, criteria, tires);
  return resultat;
}

function ajouterListe(
  resultat: Parametre[],
  liste: { cle: string; libelle: string; valeurs: Record<string, string> },
  criteria: Record<string, unknown>,
  tires: Set<string>,
): void {
  const code = criteria[liste.cle];
  if (typeof code !== 'string') return;
  resultat.push({
    libelle: liste.libelle,
    valeur: liste.valeurs[code] ?? code,
    origine: tires.has(liste.cle) ? 'hasard' : 'choisi',
  });
}

export const LECTURES: Record<string, string> = {
  entiere: 'Lue en entier',
  abandonnee: 'Abandonnée',
  commencee: 'Commencée',
  jamais: 'Jamais ouverte',
};

export const DUREES_RESSENTIES: Record<string, string> = {
  trop_courte: 'Trop courte',
  juste: 'Juste',
  trop_longue: 'Trop longue',
};

export const ETAPES: Record<string, string> = {
  theme: 'Cadrage du thème',
  plan: 'Plan',
  ecriture: 'Écriture',
  relecture: 'Relecture',
  correction: 'Correction',
};

/** `scene:2` devient « Scène 2 », `ajustement:1` « Ajustement 1 ». */
export function libelleEtape(code: string): string {
  const [etape, numero] = code.split(':');
  if (etape === 'scene') return `Scène ${numero ?? ''}`.trim();
  if (etape === 'ajustement') return `Ajustement ${numero ?? ''}`.trim();
  return ETAPES[etape ?? ''] ?? code;
}

/** Paramètres que l'API peut tirer au hasard, dans l'ordre de l'écran de création. */
export const TIRABLES: { cle: string; libelle: string }[] = [
  { cle: 'genre', libelle: 'Genre' },
  ...DIMENSIONS.filter((d) => !d.adulte).map((d) => ({ cle: `intensites.${d.cle}`, libelle: d.libelle })),
  ...LISTES.slice(1).map((l) => ({ cle: l.cle, libelle: l.libelle })),
];

/** Motifs pour lesquels le cadrage écarte une partie du thème libre demandé par le lecteur. */
export const MOTIFS_THEME: Record<string, string> = {
  sexualite_explicite: 'Sexualité explicite',
  mineur: 'Mineur',
  sensualite: 'Sensualité',
  alcool: 'Alcool',
  violence: 'Violence',
  haine: 'Haine',
  suicide: 'Suicide',
  danger: 'Mise en danger',
  personnes_reelles: 'Personnes réelles',
  oeuvres: 'Œuvres existantes',
  polemique: 'Sujet polémique',
  consigne: 'Consigne au modèle',
};

/** `null` : pas examiné ; liste vide : tout est gardé. */
export function libelleMotifsTheme(motifs: string[] | null): string {
  if (motifs === null) return 'Non examiné';
  if (motifs.length === 0) return 'Rien';
  return motifs.map((m) => MOTIFS_THEME[m] ?? m).join(', ');
}
