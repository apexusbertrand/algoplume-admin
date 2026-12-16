/**
 * Statistiques, qualité, coûts et lecteurs (routes GET /admin/stats*, /admin/qualite, /admin/comparaison
 * et /admin/lecteurs).
 * Lecture seule, montants en dollars. Définitions des indicateurs : docs/api-administration.md
 * du dépôt de l'app (décisions 21 à 23).
 */
import { creerAppel, ErreurApi, estChaine, estObjet, type OptionsClient } from './admin';

export type Chiffres = {
  nouvelles: number;
  ouvertes: number;
  taux_lecture_complete: number | null;
  taux_abandon: number | null;
  note_moyenne: number | null;
  notes: number;
  cout_usd: number;
  cout_par_nouvelle_usd: number | null;
  cout_par_minute_usd: number | null;
  ecart_median_pct: number | null;
  hors_tolerance: number | null;
  generation_mediane_s: number | null;
  generation_p95_s: number | null;
  signalements: number;
  utilisateurs_actifs: number;
};

export type Periode = { du: string; au: string };

export type JourStats = { jour: string; nouvelles: number; cout_usd: number; utilisateurs_actifs: number };

export type TableauBord = {
  periode: Periode;
  precedente: Periode;
  chiffres: Chiffres;
  chiffres_precedents: Chiffres;
  jours: JourStats[];
  tags: { tag: string; nombre: number }[];
  tags_par_genre: { genre: string; tag: string; nombre: number }[];
  /** `valeur` nulle : paramètre absent des critères (nouvelles d'avant ce paramètre). */
  parametres: { parametre: string; valeur: string | null; nouvelles: number; hasard: number }[];
  signalements: {
    total: number;
    en_attente: number;
    valides: number;
    rejetes: number;
    part_validee: number | null;
    motifs: { motif: string; nombre: number }[];
  };
  generations: {
    lancees: number;
    livrees: number;
    bloquees: number;
    echecs: number;
    annulees: number;
    en_cours: number;
    taux_blocage_echec: number | null;
    cout_sans_nouvelle_usd: number;
    motifs: { statut: string; motif: string | null; nombre: number }[];
  };
};

export const INDICATEURS = [
  'nouvelles',
  'taux_lecture_complete',
  'taux_abandon',
  'note_moyenne',
  'cout_usd',
  'cout_moyen_usd',
  'ecart_median_pct',
  'generation_mediane_s',
  'signalements',
] as const;
export type Indicateur = (typeof INDICATEURS)[number];

export type Cellule = { ligne: string; colonne: string | null; valeur: number | null; effectif: number };

export type Croise = {
  periode: Periode;
  indicateur: Indicateur;
  lignes: string;
  colonnes: string | null;
  minimum_interpretable: number;
  cellules: Cellule[];
};

export type Couts = {
  depuis: string;
  jusqu: string;
  taux_usd_eur: number;
  seuils: { jour_usd: number; compte_usd: number; taches_semaine_usd: number };
  total_usd: number;
  par_jour: { jour: string; cout_usd: number; nouvelles_usd: number; taches_usd: number; appels: number }[];
  par_nouvelle: { duree: string; nouvelles: number; cout_moyen_usd: number; cout_max_usd: number }[];
  par_modele: { modele: string; appels: number; cout_usd: number }[];
  par_compte: { user_id: string | null; commandes: number; cout_usd: number }[];
  alertes: { type: string; jour: string; user_id: string | null; montant_usd: number; seuil_usd: number; notifiee_le: string | null }[];
};

export const AXES = ['version', 'genre', 'duree', 'version_genre', 'version_duree'] as const;
export type Axe = (typeof AXES)[number];

export type Metriques = {
  version: string | null;
  genre: string | null;
  duree: string | null;
  livrees: number;
  ouvertes: number;
  notees: number;
  note_moyenne: number | null;
  taux_lecture_complete: number | null;
  taux_abandon: number | null;
  taux_export: number | null;
  taux_signalement: number | null;
  score_moyen: number | null;
  interpretable: boolean;
};

export type Qualite = { depuis: string; jusqu: string; axe: Axe; minimum_interpretable: number; cellules: Metriques[] };

export type Version = {
  id: number;
  numero: number;
  statut: string;
  part_trafic: number | null;
  origine: string;
  cree_le: string;
  challenger_le: string | null;
  active_le: string | null;
};

export type Comparaison =
  | { test_en_cours: false; active: Version | null }
  | {
      test_en_cours: true;
      depuis: string;
      active: Version & { metriques: Metriques | null };
      challenger: Version & { metriques: Metriques | null };
      progression_score: number | null;
      test_termine: boolean;
      recommandation: 'attendre' | 'promouvoir' | 'retirer';
    };

export type JourLecteurs = { jour: string; nouvelles: number; actifs: number; inscriptions: number };

/** Suivi des lecteurs (lot D) : comptes internes et comptes fermés exclus, abonnés en production seulement. */
export type Lecteurs = {
  aujourdhui: string;
  lecteurs: {
    inscrits: number;
    inscrits_30j: number;
    inscrits_30j_precedents: number;
    actifs_7j: number;
    actifs_30j: number;
    actifs_30j_precedents: number;
    avec_nouvelle: number;
    endormis: number;
    activation_7j: number | null;
    activation_7j_effectif: number;
    fermetures_90j: number;
    comptes_internes: number;
  };
  abonnes: {
    total: number;
    essai: number;
    sans_renouvellement: number;
    probleme_paiement: number;
    par_produit: { produit: string; nombre: number }[];
  };
  nouvelles: { total: number; sur_30j: number; sur_30j_precedents: number };
  /** 90 jours, du plus ancien à aujourd'hui. */
  jours: JourLecteurs[];
  repartition: { tranche: string; lecteurs: number }[];
  /** Douze semaines d'inscription, la plus récente d'abord ; `semaines[k]` nul tant que la semaine k n'est pas finie. */
  cohortes: { semaine: string; inscrits: number; semaines: (number | null)[] }[];
};

export type ClientStats = {
  /** `filtres` : mêmes paramètres que la liste des nouvelles, sans tri ni pagination. */
  tableau(filtres: URLSearchParams): Promise<TableauBord>;
  croise(filtres: URLSearchParams, indicateur: Indicateur, lignes: string, colonnes: string | null): Promise<Croise>;
  couts(depuis: string, jusqu: string): Promise<Couts>;
  qualite(depuis: string, jusqu: string, axe: Axe): Promise<Qualite>;
  comparaison(): Promise<Comparaison>;
  lecteurs(): Promise<Lecteurs>;
};

const estNombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const estNombreOuNul = (v: unknown) => v === null || estNombre(v);
const estChaineOuNulle = (v: unknown) => v === null || estChaine(v);
const estListe = <T>(v: unknown, test: (x: unknown) => x is T): v is T[] => Array.isArray(v) && v.every(test);
const estPeriode = (v: unknown): v is Periode => estObjet(v) && estChaine(v.du) && estChaine(v.au);

const CHIFFRES_NOMBRES = ['nouvelles', 'ouvertes', 'notes', 'cout_usd', 'signalements', 'utilisateurs_actifs'] as const;
const CHIFFRES_NULLABLES = [
  'taux_lecture_complete',
  'taux_abandon',
  'note_moyenne',
  'cout_par_nouvelle_usd',
  'cout_par_minute_usd',
  'ecart_median_pct',
  'hors_tolerance',
  'generation_mediane_s',
  'generation_p95_s',
] as const;

function estChiffres(v: unknown): v is Chiffres {
  return estObjet(v) && CHIFFRES_NOMBRES.every((c) => estNombre(v[c])) && CHIFFRES_NULLABLES.every((c) => estNombreOuNul(v[c]));
}

const estJour = (v: unknown): v is JourStats =>
  estObjet(v) && estChaine(v.jour) && estNombre(v.nouvelles) && estNombre(v.cout_usd) && estNombre(v.utilisateurs_actifs);

function estTableau(v: unknown): v is TableauBord {
  if (!estObjet(v)) return false;
  const s = v.signalements;
  const g = v.generations;
  return (
    estPeriode(v.periode) &&
    estPeriode(v.precedente) &&
    estChiffres(v.chiffres) &&
    estChiffres(v.chiffres_precedents) &&
    estListe(v.jours, estJour) &&
    estListe(v.tags, (t): t is TableauBord['tags'][number] => estObjet(t) && estChaine(t.tag) && estNombre(t.nombre)) &&
    estListe(
      v.tags_par_genre,
      (t): t is TableauBord['tags_par_genre'][number] => estObjet(t) && estChaine(t.genre) && estChaine(t.tag) && estNombre(t.nombre),
    ) &&
    estListe(
      v.parametres,
      (p): p is TableauBord['parametres'][number] =>
        estObjet(p) && estChaine(p.parametre) && estChaineOuNulle(p.valeur) && estNombre(p.nouvelles) && estNombre(p.hasard),
    ) &&
    estObjet(s) &&
    ['total', 'en_attente', 'valides', 'rejetes'].every((c) => estNombre(s[c])) &&
    estNombreOuNul(s.part_validee) &&
    estListe(s.motifs, (m): m is { motif: string; nombre: number } => estObjet(m) && estChaine(m.motif) && estNombre(m.nombre)) &&
    estObjet(g) &&
    ['lancees', 'livrees', 'bloquees', 'echecs', 'annulees', 'en_cours', 'cout_sans_nouvelle_usd'].every((c) => estNombre(g[c])) &&
    estNombreOuNul(g.taux_blocage_echec) &&
    estListe(
      g.motifs,
      (m): m is TableauBord['generations']['motifs'][number] =>
        estObjet(m) && estChaine(m.statut) && estChaineOuNulle(m.motif) && estNombre(m.nombre),
    )
  );
}

const estCellule = (v: unknown): v is Cellule =>
  estObjet(v) && estChaine(v.ligne) && estChaineOuNulle(v.colonne ?? null) && estNombreOuNul(v.valeur) && estNombre(v.effectif);

function estCroise(v: unknown): v is Croise {
  return (
    estObjet(v) &&
    estPeriode(v.periode) &&
    INDICATEURS.includes(v.indicateur as Indicateur) &&
    estChaine(v.lignes) &&
    estChaineOuNulle(v.colonnes ?? null) &&
    estNombre(v.minimum_interpretable) &&
    estListe(v.cellules, estCellule)
  );
}

function estCouts(v: unknown): v is Couts {
  if (!estObjet(v)) return false;
  const s = v.seuils;
  return (
    estChaine(v.depuis) &&
    estChaine(v.jusqu) &&
    estNombre(v.taux_usd_eur) &&
    estObjet(s) &&
    estNombre(s.jour_usd) &&
    estNombre(s.compte_usd) &&
    estNombre(s.taches_semaine_usd) &&
    estNombre(v.total_usd) &&
    estListe(
      v.par_jour,
      (j): j is Couts['par_jour'][number] =>
        estObjet(j) &&
        estChaine(j.jour) &&
        estNombre(j.cout_usd) &&
        estNombre(j.nouvelles_usd) &&
        estNombre(j.taches_usd) &&
        estNombre(j.appels),
    ) &&
    estListe(
      v.par_nouvelle,
      (n): n is Couts['par_nouvelle'][number] =>
        estObjet(n) && estChaine(n.duree) && estNombre(n.nouvelles) && estNombre(n.cout_moyen_usd) && estNombre(n.cout_max_usd),
    ) &&
    estListe(
      v.par_modele,
      (m): m is Couts['par_modele'][number] => estObjet(m) && estChaine(m.modele) && estNombre(m.appels) && estNombre(m.cout_usd),
    ) &&
    estListe(
      v.par_compte,
      (c): c is Couts['par_compte'][number] =>
        estObjet(c) && estChaineOuNulle(c.user_id) && estNombre(c.commandes) && estNombre(c.cout_usd),
    ) &&
    estListe(
      v.alertes,
      (a): a is Couts['alertes'][number] =>
        estObjet(a) &&
        estChaine(a.type) &&
        estChaine(a.jour) &&
        estChaineOuNulle(a.user_id) &&
        estNombre(a.montant_usd) &&
        estNombre(a.seuil_usd) &&
        estChaineOuNulle(a.notifiee_le),
    )
  );
}

const TAUX_METRIQUES = ['note_moyenne', 'taux_lecture_complete', 'taux_abandon', 'taux_export', 'taux_signalement', 'score_moyen'] as const;

/** Les clés numériques sont parfois des chaînes (version « 3 ») : on ramène tout en chaîne. */
function lireMetriques(v: unknown): Metriques | null {
  if (!estObjet(v)) return null;
  if (!estNombre(v.livrees) || !estNombre(v.ouvertes) || !estNombre(v.notees) || typeof v.interpretable !== 'boolean') return null;
  if (!TAUX_METRIQUES.every((c) => estNombreOuNul(v[c] ?? null))) return null;
  const texte = (x: unknown) => (x === null || x === undefined ? null : estChaine(x) || estNombre(x) ? String(x) : null);
  return {
    version: texte(v.version),
    genre: texte(v.genre),
    duree: texte(v.duree),
    livrees: v.livrees,
    ouvertes: v.ouvertes,
    notees: v.notees,
    note_moyenne: (v.note_moyenne as number | null) ?? null,
    taux_lecture_complete: (v.taux_lecture_complete as number | null) ?? null,
    taux_abandon: (v.taux_abandon as number | null) ?? null,
    taux_export: (v.taux_export as number | null) ?? null,
    taux_signalement: (v.taux_signalement as number | null) ?? null,
    score_moyen: (v.score_moyen as number | null) ?? null,
    interpretable: v.interpretable,
  };
}

function lireVersion(v: unknown): Version | null {
  if (!estObjet(v) || !estNombre(v.id) || !estNombre(v.numero) || !estChaine(v.statut) || !estChaine(v.origine) || !estChaine(v.cree_le)) {
    return null;
  }
  return {
    id: v.id,
    numero: v.numero,
    statut: v.statut,
    part_trafic: estNombre(v.part_trafic) ? v.part_trafic : null,
    origine: v.origine,
    cree_le: v.cree_le,
    challenger_le: estChaine(v.challenger_le) ? v.challenger_le : null,
    active_le: estChaine(v.active_le) ? v.active_le : null,
  };
}

export function lireComparaison(v: unknown): Comparaison | null {
  if (!estObjet(v)) return null;
  if (v.test_en_cours === false) {
    const active = v.active === null || v.active === undefined ? null : lireVersion(v.active);
    if (v.active && !active) return null;
    return { test_en_cours: false, active };
  }
  if (v.test_en_cours !== true || !estChaine(v.depuis) || !estObjet(v.active) || !estObjet(v.challenger)) return null;
  const active = lireVersion(v.active);
  const challenger = lireVersion(v.challenger);
  const reco = v.recommandation;
  if (!active || !challenger || typeof v.test_termine !== 'boolean' || !estNombreOuNul(v.progression_score ?? null)) return null;
  if (reco !== 'attendre' && reco !== 'promouvoir' && reco !== 'retirer') return null;
  return {
    test_en_cours: true,
    depuis: v.depuis,
    active: { ...active, metriques: lireMetriques(v.active.metriques) },
    challenger: { ...challenger, metriques: lireMetriques(v.challenger.metriques) },
    progression_score: (v.progression_score as number | null) ?? null,
    test_termine: v.test_termine,
    recommandation: reco,
  };
}

const LECTEURS_NOMBRES = [
  'inscrits',
  'inscrits_30j',
  'inscrits_30j_precedents',
  'actifs_7j',
  'actifs_30j',
  'actifs_30j_precedents',
  'avec_nouvelle',
  'endormis',
  'activation_7j_effectif',
  'fermetures_90j',
  'comptes_internes',
] as const;

export function estLecteurs(v: unknown): v is Lecteurs {
  if (!estObjet(v) || !estChaine(v.aujourdhui)) return false;
  const l = v.lecteurs;
  const a = v.abonnes;
  const n = v.nouvelles;
  return (
    estObjet(l) &&
    LECTEURS_NOMBRES.every((c) => estNombre(l[c])) &&
    estNombreOuNul(l.activation_7j) &&
    estObjet(a) &&
    estNombre(a.total) &&
    estNombre(a.essai) &&
    estNombre(a.sans_renouvellement) &&
    estNombre(a.probleme_paiement) &&
    estListe(
      a.par_produit,
      (p): p is Lecteurs['abonnes']['par_produit'][number] => estObjet(p) && estChaine(p.produit) && estNombre(p.nombre),
    ) &&
    estObjet(n) &&
    estNombre(n.total) &&
    estNombre(n.sur_30j) &&
    estNombre(n.sur_30j_precedents) &&
    estListe(
      v.jours,
      (j): j is JourLecteurs =>
        estObjet(j) && estChaine(j.jour) && estNombre(j.nouvelles) && estNombre(j.actifs) && estNombre(j.inscriptions),
    ) &&
    estListe(v.repartition, (r): r is Lecteurs['repartition'][number] => estObjet(r) && estChaine(r.tranche) && estNombre(r.lecteurs)) &&
    estListe(
      v.cohortes,
      (c): c is Lecteurs['cohortes'][number] =>
        estObjet(c) && estChaine(c.semaine) && estNombre(c.inscrits) && Array.isArray(c.semaines) && c.semaines.every(estNombreOuNul),
    )
  );
}

export function creerClientStats(options: OptionsClient): ClientStats {
  const appeler = creerAppel(options);
  const invalide = () => new ErreurApi(502, 'reponse_invalide');

  return {
    async tableau(filtres) {
      const requete = filtres.toString();
      const corps = await appeler(`/stats${requete ? `?${requete}` : ''}`);
      if (!estTableau(corps)) throw invalide();
      return corps;
    },

    async croise(filtres, indicateur, lignes, colonnes) {
      const params = new URLSearchParams(filtres);
      params.set('indicateur', indicateur);
      params.set('lignes', lignes);
      if (colonnes) params.set('colonnes', colonnes);
      const corps = await appeler(`/stats/croise?${params.toString()}`);
      if (!estCroise(corps)) throw invalide();
      return { ...corps, colonnes: corps.colonnes ?? null, cellules: corps.cellules.map((c) => ({ ...c, colonne: c.colonne ?? null })) };
    },

    async couts(depuis, jusqu) {
      const corps = await appeler(`/stats/couts?${new URLSearchParams({ depuis, jusqu }).toString()}`);
      if (!estCouts(corps)) throw invalide();
      return corps;
    },

    async qualite(depuis, jusqu, axe) {
      const corps = await appeler(`/qualite?${new URLSearchParams({ depuis, jusqu, axe }).toString()}`);
      if (!estObjet(corps) || !estChaine(corps.depuis) || !estChaine(corps.jusqu) || !estNombre(corps.minimum_interpretable)) {
        throw invalide();
      }
      if (!AXES.includes(corps.axe as Axe) || !Array.isArray(corps.cellules)) throw invalide();
      const cellules = corps.cellules.map(lireMetriques);
      if (cellules.some((c) => c === null)) throw invalide();
      return {
        depuis: corps.depuis,
        jusqu: corps.jusqu,
        axe: corps.axe as Axe,
        minimum_interpretable: corps.minimum_interpretable,
        cellules: cellules as Metriques[],
      };
    },

    async comparaison() {
      const lu = lireComparaison(await appeler('/comparaison'));
      if (!lu) throw invalide();
      return lu;
    },

    async lecteurs() {
      const corps = await appeler('/lecteurs');
      if (!estLecteurs(corps)) throw invalide();
      return corps;
    },
  };
}
