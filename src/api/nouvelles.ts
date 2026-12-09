/**
 * Consultation des nouvelles (routes GET /admin/shorts* de l'API d'administration). Lecture seule.
 * L'API exige un compte administrateur et une session en double authentification (aal2).
 */
import { creerAppel, ErreurApi, estChaine, estObjet, estUuid, type OptionsClient, type Relecture, type StatutSignalement } from './admin';

/** Nul : jamais ouverte (avant le 8 décembre 2026 : ni lue en entier ni abandonnée). */
export type Lecture = 'entiere' | 'abandonnee' | 'commencee';

export type LigneNouvelle = {
  id: string;
  created_at: string;
  title: string;
  genre: string;
  duration_min: number;
  word_count: number;
  target_words: number;
  /** Paramètres de génération, comme sur la fiche. Absents d'une API antérieure au 7 décembre 2026. */
  criteria?: Record<string, unknown>;
  /** Paramètres tirés au hasard (`genre`, `intensites.enigme`…). */
  drawn?: string[];
  stars: number | null;
  lecture: Lecture | null;
  signalement: StatutSignalement | null;
  model: string;
  prompt_version: string;
  /** Nul quand le compte du lecteur a été effacé (la nouvelle reste dans la bibliothèque). */
  user_id: string | null;
  hidden: boolean;
  deleted: boolean;
  /** Seulement avec une recherche : mots trouvés entre ⟦ et ⟧, à afficher comme du texte. */
  extrait?: string | null;
};

export type PageNouvelles = { total: number; items: LigneNouvelle[] };

export type OptionsNouvelles = { modeles: string[]; versions: string[] };

export type AppelModele = {
  purpose: string;
  provider: string;
  model: string;
  status: string;
  tokens_in: number | null;
  tokens_out: number | null;
  cost_usd: number | null;
  duree_s: number | null;
};

export type Generation = {
  id: string;
  status: string;
  criteria_requested: Record<string, unknown>;
  target_words: number;
  ecart_pct: number;
  tokens_in: number;
  tokens_out: number;
  cost_usd: number;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  duree_s: number | null;
  adjustments: number;
  corrections: number;
  regenerations: number;
  review: Relecture | null;
  appels: AppelModele[];
};

export type AvisComplet = {
  stars: number | null;
  tags: string[];
  duration_feel: string | null;
  comment: string | null;
  /** Autre point à améliorer, saisi par le lecteur (30 caractères). Absent d'une API antérieure au 9 décembre 2026. */
  improvement?: string | null;
  abandoned_at: string | null;
  abandon_reason: string | null;
  progress: number;
  active_seconds: number | null;
  created_at: string;
  updated_at: string;
};

export type LectureTerminee = { completed_at: string; active_seconds: number; words_per_minute: number };

export type SignalementNouvelle = {
  id: string;
  created_at: string;
  reason: string;
  detail: string | null;
  masked: boolean;
  status: StatutSignalement;
  decision_note: string | null;
  handled_at: string | null;
  reporter_id: string;
};

/**
 * Thème libre saisi par le lecteur et ce que le cadrage en a gardé. `demande` et `retenu` passent à
 * `null` quand le compte est effacé ; `motifs_ecartes` vaut `null` si le thème n'a pas été examiné.
 */
export type ThemeNouvelle = {
  demande: string | null;
  retenu: string | null;
  motifs_ecartes: string[] | null;
  message: string | null;
};

export type FicheNouvelle = {
  id: string;
  created_at: string;
  title: string;
  hook: string;
  body: string;
  word_count: number;
  genre: string;
  duration_min: number;
  criteria: Record<string, unknown>;
  drawn: string[];
  prompt_version: string;
  model: string;
  /** Nul quand le compte du lecteur a été effacé. */
  user_id: string | null;
  hidden: boolean;
  deleted_at: string | null;
  read_at: string | null;
  bibliotheque: boolean;
  generation: Generation;
  rating: AvisComplet | null;
  /** Thème libre, `null` sans thème. Absent d'une API antérieure au lot 9. */
  theme?: ThemeNouvelle | null;
  /** Premier début de lecture envoyé par l'app. Absent d'une API antérieure au 8 décembre 2026. */
  lecture_debut?: string | null;
  reading: LectureTerminee | null;
  reports: SignalementNouvelle[];
};

export type Proche = {
  id: string;
  title: string;
  genre: string;
  duration_min: number;
  created_at: string;
  deleted: boolean;
  similarite: number;
};

export type ClientNouvelles = {
  /** `requete` : paramètres de GET /admin/shorts (filtres, tri, limit, offset). */
  lister(requete: URLSearchParams): Promise<PageNouvelles>;
  options(): Promise<OptionsNouvelles>;
  lire(id: string): Promise<FicheNouvelle>;
  proches(id: string): Promise<Proche[]>;
};

const estNombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const estNombreOuNul = (v: unknown) => v === null || estNombre(v);
const estChaineOuNulle = (v: unknown) => v === null || estChaine(v);
const estStatut = (v: unknown): v is StatutSignalement => v === 'open' || v === 'upheld' || v === 'rejected';

function estLigne(v: unknown): v is LigneNouvelle {
  return (
    estObjet(v) &&
    estChaine(v.id) &&
    estChaine(v.created_at) &&
    estChaine(v.title) &&
    estChaine(v.genre) &&
    estNombre(v.duration_min) &&
    estNombre(v.word_count) &&
    estNombre(v.target_words) &&
    (v.criteria === undefined || estObjet(v.criteria)) &&
    (v.drawn === undefined || (Array.isArray(v.drawn) && v.drawn.every(estChaine))) &&
    estNombreOuNul(v.stars) &&
    (v.lecture === null || v.lecture === 'entiere' || v.lecture === 'abandonnee' || v.lecture === 'commencee') &&
    (v.signalement === null || estStatut(v.signalement)) &&
    estChaine(v.model) &&
    estChaine(v.prompt_version) &&
    estChaineOuNulle(v.user_id) &&
    typeof v.hidden === 'boolean' &&
    typeof v.deleted === 'boolean' &&
    (v.extrait === undefined || estChaineOuNulle(v.extrait))
  );
}

function estTheme(v: unknown): v is ThemeNouvelle {
  return (
    estObjet(v) &&
    estChaineOuNulle(v.demande) &&
    estChaineOuNulle(v.retenu) &&
    (v.motifs_ecartes === null || (Array.isArray(v.motifs_ecartes) && v.motifs_ecartes.every(estChaine))) &&
    estChaineOuNulle(v.message)
  );
}

function estFiche(v: unknown): v is FicheNouvelle {
  if (!estObjet(v)) return false;
  const g = v.generation;
  return (
    estChaine(v.id) &&
    estChaine(v.title) &&
    estChaine(v.hook) &&
    estChaine(v.body) &&
    estNombre(v.word_count) &&
    estChaine(v.genre) &&
    estNombre(v.duration_min) &&
    estObjet(v.criteria) &&
    Array.isArray(v.drawn) &&
    v.drawn.every(estChaine) &&
    estChaine(v.model) &&
    estChaine(v.prompt_version) &&
    estChaineOuNulle(v.user_id) &&
    typeof v.hidden === 'boolean' &&
    typeof v.bibliotheque === 'boolean' &&
    estChaineOuNulle(v.deleted_at) &&
    estObjet(g) &&
    estNombre(g.target_words) &&
    estNombre(g.cost_usd) &&
    Array.isArray(g.appels) &&
    (v.rating === null ||
      (estObjet(v.rating) &&
        Array.isArray(v.rating.tags) &&
        (v.rating.improvement === undefined || estChaineOuNulle(v.rating.improvement)))) &&
    (v.theme === undefined || v.theme === null || estTheme(v.theme)) &&
    (v.lecture_debut === undefined || estChaineOuNulle(v.lecture_debut)) &&
    (v.reading === null || estObjet(v.reading)) &&
    Array.isArray(v.reports) &&
    v.reports.every((r) => estObjet(r) && estChaine(r.id) && estStatut(r.status))
  );
}

function estProche(v: unknown): v is Proche {
  return estObjet(v) && estChaine(v.id) && estChaine(v.title) && estNombre(v.similarite) && typeof v.deleted === 'boolean';
}

export function creerClientNouvelles(options: OptionsClient): ClientNouvelles {
  const appeler = creerAppel(options);
  const verifierId = (id: string) => {
    if (!estUuid(id)) throw new ErreurApi(404, 'nouvelle_introuvable');
    return id;
  };
  const invalide = () => new ErreurApi(502, 'reponse_invalide');

  return {
    async lister(requete) {
      const corps = await appeler(`/shorts?${requete.toString()}`);
      if (!estObjet(corps) || !estNombre(corps.total) || !Array.isArray(corps.items) || !corps.items.every(estLigne)) {
        throw invalide();
      }
      return { total: corps.total, items: corps.items };
    },

    async options() {
      const corps = await appeler('/shorts/options');
      if (
        !estObjet(corps) ||
        !Array.isArray(corps.modeles) ||
        !corps.modeles.every(estChaine) ||
        !Array.isArray(corps.versions) ||
        !corps.versions.every(estChaine)
      ) {
        throw invalide();
      }
      return { modeles: corps.modeles, versions: corps.versions };
    },

    async lire(id) {
      const corps = await appeler(`/shorts/${verifierId(id)}`);
      if (!estFiche(corps)) throw invalide();
      return corps;
    },

    async proches(id) {
      const corps = await appeler(`/shorts/${verifierId(id)}/similar`);
      if (!estObjet(corps) || !Array.isArray(corps.items) || !corps.items.every(estProche)) throw invalide();
      return corps.items;
    },
  };
}
