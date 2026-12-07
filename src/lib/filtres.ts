/**
 * Filtres de la liste des nouvelles. L'adresse de la page porte les mêmes paramètres que
 * GET /admin/shorts (plus `page`), pour qu'une recherche se partage par un simple lien.
 * La lecture de l'adresse est tolérante : une valeur mal formée est ignorée, jamais envoyée.
 */
import { DIMENSIONS, LISTES, TIRABLES } from './libelles';

export type Plage = [number, number];
export type OuiNon = '' | 'oui' | 'non';
export type Sens = 'asc' | 'desc';

export const TRIS = ['date', 'titre', 'genre', 'duree', 'mots', 'note', 'modele', 'version', 'pertinence'] as const;
export type Tri = (typeof TRIS)[number];

export const LECTURES_FILTRE = ['entiere', 'abandonnee', 'commencee', 'jamais'] as const;
export const SIGNALEMENTS_FILTRE = ['aucun', 'open', 'upheld', 'rejected'] as const;
export const NIVEAU_MAX = 4;
export const TAILLE_PAGE = 50;
/** Durées proposées par l'app, en minutes. */
export const DUREE_MIN = 3;
export const DUREE_MAX = 45;

export type EtatFiltres = {
  q: string;
  du: string;
  au: string;
  duree: Plage | null;
  genre: string[];
  /** Plage de niveaux (0 à 4) par dimension : enigme, suspense… */
  intensites: Record<string, Plage>;
  /** Valeurs cochées par liste de style : ton, rythme… */
  listes: Record<string, string[]>;
  hasard: string[];
  choisi: string[];
  toutHasard: boolean;
  note: Plage | null;
  nonNotee: boolean;
  lecture: string[];
  signalement: string[];
  modele: string[];
  version: string[];
  /** Bornes de l'écart au nombre de mots visé, en %, telles que saisies. */
  ecartMin: string;
  ecartMax: string;
  bibliotheque: OuiNon;
  utilisateur: string;
  supprimee: OuiNon;
  tri: Tri | null;
  sens: Sens | null;
  page: number;
};

export function filtresVides(): EtatFiltres {
  return {
    q: '',
    du: '',
    au: '',
    duree: null,
    genre: [],
    intensites: {},
    listes: {},
    hasard: [],
    choisi: [],
    toutHasard: false,
    note: null,
    nonNotee: false,
    lecture: [],
    signalement: [],
    modele: [],
    version: [],
    ecartMin: '',
    ecartMax: '',
    bibliotheque: '',
    utilisateur: '',
    supprimee: '',
    tri: null,
    sens: null,
    page: 1,
  };
}

const LISTES_STYLE = LISTES.slice(1);
const GENRES = Object.keys(LISTES[0]?.valeurs ?? {});
const CLES_TIRABLES = TIRABLES.map((t) => t.cle);

function plage(v: string | null, min: number, max: number): Plage | null {
  const m = v === null ? null : /^(\d{1,3})-(\d{1,3})$/.exec(v);
  if (!m) return null;
  const a = Number(m[1]);
  const b = Number(m[2]);
  return a >= min && b <= max && a <= b ? [a, b] : null;
}

function liste(v: string | null, permises: readonly string[]): string[] {
  if (!v) return [];
  return [...new Set(v.split(','))].filter((i) => permises.includes(i));
}

function listeLibre(v: string | null): string[] {
  if (!v) return [];
  return [...new Set(v.split(','))].filter((i) => /^[\w.:/@+-]{1,100}$/.test(i)).slice(0, 20);
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
function estDate(v: string): boolean {
  if (!DATE.test(v)) return false;
  const jour = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(jour.getTime()) && jour.toISOString().slice(0, 10) === v;
}
const ECART = /^-?\d{1,4}(\.\d{1,2})?$/;
const UTILISATEUR = /^(?:U-)?([0-9a-f]{8})$/i;

function ouiNon(v: string | null): OuiNon {
  return v === 'oui' || v === 'non' ? v : '';
}

/** État des filtres d'après l'adresse de la page. */
export function lireFiltres(params: URLSearchParams): EtatFiltres {
  const p = (cle: string) => params.get(cle);
  const etat = filtresVides();
  const q = (p('q') ?? '').trim();
  if (q.length <= 200) etat.q = q;
  for (const cle of ['du', 'au'] as const) {
    const v = p(cle) ?? '';
    if (estDate(v)) etat[cle] = v;
  }
  etat.duree = plage(p('duree'), 1, 60);
  etat.genre = liste(p('genre'), GENRES);
  for (const d of DIMENSIONS) {
    const lu = plage(p(d.cle), 0, NIVEAU_MAX);
    if (lu) etat.intensites[d.cle] = lu;
  }
  for (const l of LISTES_STYLE) {
    const lu = liste(p(l.cle), Object.keys(l.valeurs));
    if (lu.length > 0) etat.listes[l.cle] = lu;
  }
  etat.hasard = liste(p('hasard'), CLES_TIRABLES);
  etat.choisi = liste(p('choisi'), CLES_TIRABLES).filter((c) => !etat.hasard.includes(c));
  etat.toutHasard = p('tout_hasard') === '1';
  etat.note = plage(p('note'), 1, 5);
  etat.nonNotee = p('non_notee') === '1';
  // « autre », des liens faits avant le 8 décembre 2026 : ni lue en entier ni abandonnée.
  etat.lecture = liste(p('lecture')?.replace(/(^|,)autre(?=,|$)/, '$1commencee,jamais') ?? null, LECTURES_FILTRE);
  etat.signalement = liste(p('signalement'), SIGNALEMENTS_FILTRE);
  etat.modele = listeLibre(p('modele'));
  etat.version = listeLibre(p('version'));
  if (ECART.test(p('ecart_min') ?? '')) etat.ecartMin = p('ecart_min') ?? '';
  if (ECART.test(p('ecart_max') ?? '')) etat.ecartMax = p('ecart_max') ?? '';
  etat.bibliotheque = ouiNon(p('bibliotheque'));
  etat.supprimee = ouiNon(p('supprimee'));
  const utilisateur = UTILISATEUR.exec((p('utilisateur') ?? '').trim());
  if (utilisateur?.[1]) etat.utilisateur = `U-${utilisateur[1].toUpperCase()}`;
  const tri = p('tri');
  if (TRIS.includes(tri as Tri) && (tri !== 'pertinence' || etat.q)) etat.tri = tri as Tri;
  const sens = p('sens');
  if (sens === 'asc' || sens === 'desc') etat.sens = sens;
  const page = Number(p('page'));
  if (Number.isInteger(page) && page >= 1 && page <= 20_000) etat.page = page;
  return etat;
}

const ordonnee = (p: Plage): Plage => (p[0] <= p[1] ? p : [p[1], p[0]]);
const texte = (p: Plage) => `${p[0]}-${p[1]}`;

/** Paramètres de filtre, de tri et de page, dans un ordre stable. Les filtres vides n'apparaissent pas. */
export function ecrireFiltres(etat: EtatFiltres): URLSearchParams {
  const params = new URLSearchParams();
  const ajouter = (cle: string, valeur: string) => {
    if (valeur !== '') params.set(cle, valeur);
  };
  const q = etat.q.trim();
  ajouter('q', q);
  let { du, au } = etat;
  if (du && au && du > au) [du, au] = [au, du];
  ajouter('du', du);
  ajouter('au', au);
  // De 3 à 45 minutes : toutes les durées de l'app, rien à filtrer.
  if (etat.duree && !(Math.min(...etat.duree) <= DUREE_MIN && Math.max(...etat.duree) >= DUREE_MAX)) {
    ajouter('duree', texte(ordonnee(etat.duree)));
  }
  ajouter('genre', etat.genre.join(','));
  for (const d of DIMENSIONS) {
    const p = etat.intensites[d.cle];
    // La plage complète ne filtre rien.
    if (p && !(Math.min(...p) === 0 && Math.max(...p) === NIVEAU_MAX)) ajouter(d.cle, texte(ordonnee(p)));
  }
  for (const l of LISTES_STYLE) ajouter(l.cle, (etat.listes[l.cle] ?? []).join(','));
  ajouter('hasard', etat.hasard.join(','));
  ajouter('choisi', etat.choisi.filter((c) => !etat.hasard.includes(c)).join(','));
  if (etat.toutHasard) params.set('tout_hasard', '1');
  if (etat.note) ajouter('note', texte(ordonnee(etat.note)));
  if (etat.nonNotee) params.set('non_notee', '1');
  ajouter('lecture', etat.lecture.join(','));
  ajouter('signalement', etat.signalement.join(','));
  ajouter('modele', etat.modele.join(','));
  ajouter('version', etat.version.join(','));
  let min = etat.ecartMin.trim();
  let max = etat.ecartMax.trim();
  if (!ECART.test(min)) min = '';
  if (!ECART.test(max)) max = '';
  if (min && max && Number(min) > Number(max)) [min, max] = [max, min];
  ajouter('ecart_min', min);
  ajouter('ecart_max', max);
  ajouter('bibliotheque', etat.bibliotheque);
  const utilisateur = UTILISATEUR.exec(etat.utilisateur.trim());
  if (utilisateur?.[1]) params.set('utilisateur', `U-${utilisateur[1].toUpperCase()}`);
  ajouter('supprimee', etat.supprimee);
  if (etat.tri && (etat.tri !== 'pertinence' || q)) params.set('tri', etat.tri);
  if (etat.sens) params.set('sens', etat.sens);
  if (etat.page > 1) params.set('page', String(etat.page));
  return params;
}

/** Nombre de filtres actifs (hors recherche, tri et page), pour le résumé du panneau. */
export function nombreFiltres(etat: EtatFiltres): number {
  const params = ecrireFiltres({ ...etat, q: '', tri: null, sens: null, page: 1 });
  // Les deux bornes d'une période ou d'un écart comptent pour un filtre.
  let n = [...params.keys()].length;
  if (params.has('du') && params.has('au')) n -= 1;
  if (params.has('ecart_min') && params.has('ecart_max')) n -= 1;
  return n;
}

/**
 * Requête GET /admin/shorts pour cet état : les filtres de l'adresse, sans `page`, avec `limit`
 * et `offset`. `decalage` remplace celui de la page (précédente / suivante depuis une fiche).
 */
export function requeteApi(etat: EtatFiltres, limite = TAILLE_PAGE, decalage?: number): URLSearchParams {
  const params = ecrireFiltres({ ...etat, page: 1 });
  params.set('limit', String(limite));
  params.set('offset', String(decalage ?? (etat.page - 1) * limite));
  return params;
}

/** Tri effectif : celui de l'adresse, sinon la pertinence pendant une recherche, sinon la date. */
export function triEffectif(etat: EtatFiltres): { tri: Tri; sens: Sens } {
  const tri = etat.tri ?? (etat.q.trim() ? 'pertinence' : 'date');
  return { tri, sens: etat.sens ?? sensParDefaut(tri) };
}

export function sensParDefaut(tri: Tri): Sens {
  return tri === 'date' || tri === 'pertinence' || tri === 'note' || tri === 'mots' || tri === 'duree' ? 'desc' : 'asc';
}

/** Date du jour à Paris, au format AAAA-MM-JJ. */
export function aujourdhuiParis(maintenant = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    maintenant,
  );
}

/** Début d'une période des `jours` derniers jours, aujourd'hui compris (heure de Paris). */
export function debutPeriode(jours: number, maintenant = new Date()): string {
  const jour = new Date(`${aujourdhuiParis(maintenant)}T00:00:00Z`);
  jour.setUTCDate(jour.getUTCDate() - (jours - 1));
  return jour.toISOString().slice(0, 10);
}
