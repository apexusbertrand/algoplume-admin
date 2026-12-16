/**
 * Réponses factices des statistiques (GET /admin/stats*, /admin/qualite, /admin/comparaison, /admin/lecteurs),
 * à la forme décrite dans docs/api-administration.md du dépôt de l'app. Données fixes, sauf la
 * période et le nombre de nouvelles, qui suivent les paramètres pour vérifier ce que le site envoie.
 */

export const LECTEUR_COUTEUX = '7f3a9c21-0b4d-4e5f-8a6b-1c2d3e4f5a6b';

function jourParis(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

function decaler(jour: string, n: number): string {
  const d = new Date(`${jour}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function jours(du: string, au: string): string[] {
  const liste: string[] = [];
  for (let j = du; j <= au && liste.length < 800; j = decaler(j, 1)) liste.push(j);
  return liste;
}

function periode(p: URLSearchParams, cleDu = 'du', cleAu = 'au') {
  const au = p.get(cleAu) ?? jourParis();
  const du = p.get(cleDu) ?? decaler(au, -29);
  return { du, au };
}

function chiffres(nouvelles: number, facteur: number) {
  return {
    nouvelles,
    ouvertes: Math.round(nouvelles * 0.85),
    taux_lecture_complete: 0.6914 * facteur,
    taux_abandon: 0.0857,
    note_moyenne: 3.94,
    notes: 211,
    cout_usd: 21.4 * facteur,
    cout_par_nouvelle_usd: 0.0519,
    cout_par_minute_usd: 0.0041,
    ecart_median_pct: -2.5,
    hors_tolerance: 0.0631,
    generation_mediane_s: 74.5,
    generation_p95_s: 151.2,
    signalements: 6,
    utilisateurs_actifs: 38,
  };
}

export function tableauFaux(p: URLSearchParams) {
  const { du, au } = periode(p);
  const duree = jours(du, au).length;
  const precedente = { du: decaler(du, -duree), au: decaler(du, -1) };
  const genres = p.get('genre')?.split(',').length ?? 0;
  const nouvelles = genres > 0 ? 37 * genres : 412;
  return {
    periode: { du, au },
    precedente,
    chiffres: chiffres(nouvelles, 1),
    chiffres_precedents: chiffres(380, 0.95),
    jours: jours(du, au).map((jour, i) => ({
      jour,
      nouvelles: 10 + (i % 7),
      cout_usd: 0.5 + (i % 5) / 10,
      utilisateurs_actifs: 5 + (i % 4),
    })),
    tags: [
      { tag: 'fin:+', nombre: 41 },
      { tag: 'personnages:+', nombre: 33 },
      { tag: 'rythme:-', nombre: 12 },
    ],
    tags_par_genre: [
      { genre: 'polar', tag: 'fin:+', nombre: 12 },
      { genre: 'romance', tag: 'personnages:+', nombre: 9 },
      { genre: 'polar', tag: 'rythme:-', nombre: 4 },
    ],
    parametres: [
      { parametre: 'genre', valeur: 'polar', nouvelles: 120, hasard: 48 },
      { parametre: 'genre', valeur: 'romance', nouvelles: 80, hasard: 20 },
      { parametre: 'intensites.enigme', valeur: '4', nouvelles: 60, hasard: 10 },
      { parametre: 'ton', valeur: 'sombre', nouvelles: 120, hasard: 48 },
      { parametre: 'ton', valeur: null, nouvelles: 3, hasard: 0 },
    ],
    signalements: {
      total: 6,
      en_attente: 1,
      valides: 3,
      rejetes: 2,
      part_validee: 0.6,
      motifs: [
        { motif: 'choquant', nombre: 3 },
        { motif: 'incoherent', nombre: 2 },
      ],
    },
    generations: {
      lancees: 430,
      livrees: 412,
      bloquees: 6,
      echecs: 9,
      annulees: 2,
      en_cours: 1,
      taux_blocage_echec: 0.0349,
      cout_sans_nouvelle_usd: 0.62,
      motifs: [
        { statut: 'failed', motif: 'delai_depasse', nombre: 5 },
        { statut: 'blocked', motif: 'contenu_bloque', nombre: 6 },
      ],
    },
  };
}

function valeursDimension(dimension: string): string[] {
  if (dimension === 'genre') return ['polar', 'romance', 'fantasy'];
  if (dimension === 'duree') return ['3-5', '6-10', '11-15'];
  if (dimension.startsWith('intensites.')) return ['0', '2', '4'];
  if (dimension.startsWith('origine.')) return ['choisi', 'hasard'];
  if (dimension === 'mois') return ['2026-11', '2026-12'];
  if (dimension === 'version') return ['1', '2'];
  if (dimension === 'modele') return ['claude-sonnet-5-5'];
  if (dimension === 'ton') return ['leger', 'sombre'];
  return ['a', 'b'];
}

export function croiseFaux(p: URLSearchParams) {
  const indicateur = p.get('indicateur') ?? 'nouvelles';
  const lignes = p.get('lignes') ?? 'genre';
  const colonnes = p.get('colonnes');
  const cellules: { ligne: string; colonne: string | null; valeur: number | null; effectif: number }[] = [];
  valeursDimension(lignes).forEach((ligne, i) => {
    const cols = colonnes ? valeursDimension(colonnes) : [null];
    cols.forEach((colonne, j) => {
      // Une case manque (aucune nouvelle), une autre est sous le minimum.
      if (i === 2 && j === 2) return;
      const effectif = i === 1 && j === 0 ? 12 : 40 + 10 * i + j;
      const valeur =
        indicateur === 'note_moyenne' ? 3 + i * 0.4 + j * 0.1 : indicateur.startsWith('taux') ? 0.5 + i * 0.1 + j * 0.05 : effectif;
      cellules.push({ ligne, colonne, valeur: Number(valeur.toFixed(4)), effectif });
    });
  });
  return { periode: periode(p), indicateur, lignes, colonnes, minimum_interpretable: 30, cellules };
}

export function coutsFaux(p: URLSearchParams) {
  const { du, au } = periode(p, 'depuis', 'jusqu');
  const par_jour = jours(du, au).map((jour, i) => ({
    jour,
    cout_usd: 0.8 + (i % 3) / 10,
    nouvelles_usd: 0.7 + (i % 3) / 10,
    taches_usd: 0.1,
    appels: 30 + i,
  }));
  return {
    depuis: du,
    jusqu: au,
    taux_usd_eur: 0.92,
    seuils: { jour_usd: 5.43, compte_usd: 1.09, taches_semaine_usd: 5.43 },
    total_usd: Number(par_jour.reduce((s, j) => s + j.cout_usd, 0).toFixed(2)),
    par_jour,
    par_nouvelle: [
      { duree: '3-5', nouvelles: 120, cout_moyen_usd: 0.021, cout_max_usd: 0.04 },
      { duree: '11-15', nouvelles: 80, cout_moyen_usd: 0.061, cout_max_usd: 0.12 },
    ],
    par_modele: [
      { modele: 'claude-sonnet-5-5', appels: 900, cout_usd: 19.1 },
      { modele: 'claude-haiku-5-5', appels: 400, cout_usd: 2.3 },
    ],
    par_compte: [
      { user_id: LECTEUR_COUTEUX, commandes: 41, cout_usd: 2.15 },
      { user_id: null, commandes: 3, cout_usd: 0.12 },
    ],
    alertes: [
      { type: 'compte', jour: au, user_id: LECTEUR_COUTEUX, montant_usd: 1.2, seuil_usd: 1.09, notifiee_le: `${au}T09:00:00+00:00` },
    ],
  };
}

function metriques(version: string | null, genre: string | null, duree: string | null, ouvertes: number) {
  return {
    version,
    genre,
    duree,
    livrees: ouvertes + 10,
    ouvertes,
    notees: Math.round(ouvertes / 2),
    note_moyenne: 3.9,
    taux_lecture_complete: 0.712,
    taux_abandon: 0.087,
    taux_export: 0.05,
    taux_signalement: 0.008,
    score_moyen: ouvertes > 50 ? 0.684 : 0.61,
    interpretable: ouvertes >= 30,
  };
}

export function qualiteFaux(p: URLSearchParams) {
  const axe = p.get('axe') ?? 'version';
  const cellules =
    axe === 'genre'
      ? [metriques(null, 'polar', null, 104), metriques(null, 'romance', null, 12)]
      : axe === 'duree'
        ? [metriques(null, null, '3-5', 80)]
        : axe === 'version_genre'
          ? [metriques('1', 'polar', null, 60), metriques('2', 'polar', null, 40), metriques('2', 'romance', null, 8)]
          : axe === 'version_duree'
            ? [metriques('1', null, '3-5', 60)]
            : [metriques('2', null, null, 120), metriques('1', null, null, 20)];
  return { depuis: p.get('depuis'), jusqu: p.get('jusqu'), axe, minimum_interpretable: 30, cellules };
}

const VERSION = {
  parent_id: null,
  securite: 'reussie',
  longueur: 4210,
  retiree_le: null,
};

export function comparaisonFaux() {
  return {
    test_en_cours: true,
    depuis: '2026-12-01T09:00:00Z',
    active: {
      ...VERSION,
      id: 1,
      numero: 1,
      statut: 'active',
      part_trafic: null,
      origine: 'depot',
      cree_le: '2026-11-01T09:00:00Z',
      challenger_le: null,
      active_le: '2026-11-01T09:00:00Z',
      metriques: metriques('1', null, null, 60),
    },
    challenger: {
      ...VERSION,
      id: 2,
      numero: 2,
      statut: 'challenger',
      part_trafic: 0.2,
      origine: 'optimiseur',
      cree_le: '2026-11-30T09:00:00Z',
      challenger_le: '2026-12-01T09:00:00Z',
      active_le: null,
      metriques: metriques('2', null, null, 40),
    },
    progression_score: 0.042,
    test_termine: false,
    recommandation: 'attendre',
  };
}

/** Lundi de la semaine (Paris) qui contient `jour`. */
function lundi(jour: string): string {
  const d = new Date(`${jour}T00:00:00Z`);
  return decaler(jour, -((d.getUTCDay() + 6) % 7));
}

/** GET /admin/lecteurs : 90 jours, douze cohortes ; la semaine en cours n'est pas finie. */
export function lecteursFaux() {
  const aujourdhui = jourParis();
  const debut = decaler(aujourdhui, -89);
  const semaineCourante = lundi(aujourdhui);
  return {
    aujourdhui,
    lecteurs: {
      inscrits: 412,
      inscrits_30j: 96,
      inscrits_30j_precedents: 71,
      actifs_7j: 88,
      actifs_30j: 203,
      actifs_30j_precedents: 160,
      avec_nouvelle: 351,
      endormis: 148,
      activation_7j: 0.7143,
      activation_7j_effectif: 210,
      fermetures_90j: 6,
      comptes_internes: 4,
    },
    abonnes: {
      total: 31,
      essai: 9,
      sans_renouvellement: 4,
      probleme_paiement: 1,
      par_produit: [
        { produit: 'algoplume_mensuel', nombre: 22 },
        { produit: 'algoplume_annuel', nombre: 9 },
      ],
    },
    nouvelles: { total: 2840, sur_30j: 1210, sur_30j_precedents: 950 },
    jours: jours(debut, aujourdhui).map((jour, i) => ({
      jour,
      nouvelles: 10 + Math.round(i / 3) + (i % 7 === 5 ? 12 : 0),
      actifs: 7 + Math.round(i / 5),
      inscriptions: 1 + (i % 4),
    })),
    repartition: [
      { tranche: '1', lecteurs: 120 },
      { tranche: '2-3', lecteurs: 98 },
      { tranche: '4-10', lecteurs: 90 },
      { tranche: '11+', lecteurs: 43 },
    ],
    cohortes: Array.from({ length: 12 }, (_, i) => {
      const semaine = decaler(semaineCourante, -7 * i);
      const inscrits = i === 3 ? 6 : 18 + i * 2;
      return {
        semaine,
        inscrits,
        semaines: Array.from({ length: 8 }, (_, k) => (k >= i ? null : Number((0.82 - 0.07 * k - 0.01 * i).toFixed(4)))),
      };
    }),
  };
}
