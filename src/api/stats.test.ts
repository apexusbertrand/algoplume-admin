import { describe, expect, it, vi } from 'vitest';
import { creerClientStats, lireComparaison } from './stats';

const CHIFFRES = {
  nouvelles: 412,
  ouvertes: 350,
  taux_lecture_complete: 0.6914,
  taux_abandon: null,
  note_moyenne: 3.94,
  notes: 211,
  cout_usd: 21.4,
  cout_par_nouvelle_usd: 0.0519,
  cout_par_minute_usd: 0.0041,
  ecart_median_pct: -2.5,
  hors_tolerance: 0.0631,
  generation_mediane_s: 74.5,
  generation_p95_s: 151.2,
  signalements: 6,
  utilisateurs_actifs: 38,
};

const TABLEAU = {
  periode: { du: '2026-10-01', au: '2026-10-31' },
  precedente: { du: '2026-08-31', au: '2026-09-30' },
  chiffres: CHIFFRES,
  chiffres_precedents: CHIFFRES,
  jours: [{ jour: '2026-10-01', nouvelles: 14, cout_usd: 0.71, utilisateurs_actifs: 9 }],
  tags: [{ tag: 'fin:+', nombre: 41 }],
  tags_par_genre: [{ genre: 'polar', tag: 'fin:+', nombre: 12 }],
  parametres: [
    { parametre: 'ton', valeur: 'sombre', nouvelles: 120, hasard: 48 },
    { parametre: 'ton', valeur: null, nouvelles: 2, hasard: 0 },
  ],
  signalements: { total: 6, en_attente: 1, valides: 3, rejetes: 2, part_validee: 0.6, motifs: [{ motif: 'choquant', nombre: 3 }] },
  generations: {
    lancees: 430,
    livrees: 412,
    bloquees: 6,
    echecs: 9,
    annulees: 2,
    en_cours: 1,
    taux_blocage_echec: 0.0349,
    cout_sans_nouvelle_usd: 0.62,
    motifs: [{ statut: 'failed', motif: 'delai_depasse', nombre: 5 }],
  },
};

const METRIQUES = {
  version: '3',
  genre: null,
  duree: null,
  livrees: 120,
  ouvertes: 104,
  notees: 61,
  note_moyenne: 3.9,
  taux_lecture_complete: 0.712,
  taux_abandon: 0.087,
  taux_export: 0.05,
  taux_signalement: 0.008,
  score_moyen: 0.684,
  interpretable: true,
};

const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status });

function client(reponse: Response) {
  const appel = vi.fn<typeof fetch>(async () => reponse);
  return { appel, api: creerClientStats({ supabaseUrl: 'https://abc.supabase.co', cle: 'cle', jeton: async () => 'jeton', fetch: appel }) };
}

const url = (appel: ReturnType<typeof vi.fn<typeof fetch>>) => String(appel.mock.calls[0]?.[0] ?? '');

describe('client des statistiques', () => {
  it('tableau de bord : filtres tels quels, réponse vérifiée', async () => {
    const { api, appel } = client(json(TABLEAU));
    const t = await api.tableau(new URLSearchParams('genre=polar&du=2026-10-01'));
    expect(url(appel)).toBe('https://abc.supabase.co/functions/v1/api/admin/stats?genre=polar&du=2026-10-01');
    expect(t.chiffres.nouvelles).toBe(412);
    expect(t.parametres[1]?.valeur).toBeNull();
  });

  it('tableau de bord sans filtre : pas de point d’interrogation', async () => {
    const { api, appel } = client(json(TABLEAU));
    await api.tableau(new URLSearchParams());
    expect(url(appel)).toBe('https://abc.supabase.co/functions/v1/api/admin/stats');
  });

  it('refuse un tableau de bord incomplet', async () => {
    const { api } = client(json({ ...TABLEAU, chiffres: { ...CHIFFRES, nouvelles: '412' } }));
    await expect(api.tableau(new URLSearchParams())).rejects.toMatchObject({ status: 502, code: 'reponse_invalide' });
  });

  it('tableau croisé : indicateur, lignes et colonnes après les filtres', async () => {
    const { api, appel } = client(
      json({
        periode: { du: '2026-10-01', au: '2026-10-31' },
        indicateur: 'note_moyenne',
        lignes: 'genre',
        minimum_interpretable: 30,
        cellules: [{ ligne: 'polar', valeur: 4.12, effectif: 37 }],
      }),
    );
    const c = await api.croise(new URLSearchParams('genre=polar'), 'note_moyenne', 'genre', null);
    expect(url(appel)).toBe('https://abc.supabase.co/functions/v1/api/admin/stats/croise?genre=polar&indicateur=note_moyenne&lignes=genre');
    expect(c.colonnes).toBeNull();
    expect(c.cellules[0]?.colonne).toBeNull();
  });

  it('qualité : version numérique ramenée en texte, cellule mal formée refusée', async () => {
    const { api, appel } = client(
      json({
        depuis: '2026-10-01',
        jusqu: '2026-10-31',
        axe: 'version',
        minimum_interpretable: 30,
        cellules: [{ ...METRIQUES, version: 3 }],
      }),
    );
    const q = await api.qualite('2026-10-01', '2026-10-31', 'version');
    expect(url(appel)).toBe('https://abc.supabase.co/functions/v1/api/admin/qualite?depuis=2026-10-01&jusqu=2026-10-31&axe=version');
    expect(q.cellules[0]?.version).toBe('3');

    const mauvais = client(
      json({ depuis: 'a', jusqu: 'b', axe: 'version', minimum_interpretable: 30, cellules: [{ ...METRIQUES, interpretable: 'oui' }] }),
    );
    await expect(mauvais.api.qualite('a', 'b', 'version')).rejects.toMatchObject({ code: 'reponse_invalide' });
  });

  it('coûts : période en paramètres', async () => {
    const { api, appel } = client(
      json({
        depuis: '2026-10-01',
        jusqu: '2026-10-31',
        taux_usd_eur: 0.92,
        seuils: { jour_usd: 5.43, compte_usd: 1.09, taches_semaine_usd: 5.43 },
        total_usd: 21.4,
        par_jour: [],
        par_nouvelle: [],
        par_modele: [],
        par_compte: [{ user_id: null, commandes: 3, cout_usd: 0.12 }],
        alertes: [],
      }),
    );
    const c = await api.couts('2026-10-01', '2026-10-31');
    expect(url(appel)).toBe('https://abc.supabase.co/functions/v1/api/admin/stats/couts?depuis=2026-10-01&jusqu=2026-10-31');
    expect(c.par_compte[0]?.user_id).toBeNull();
  });
});

describe('comparaison A/B', () => {
  const version = { id: 1, numero: 1, statut: 'active', part_trafic: null, origine: 'depot', cree_le: '2026-11-01T09:00:00Z' };

  it('sans test : la version active, ou aucune', () => {
    expect(lireComparaison({ test_en_cours: false, active: version })).toMatchObject({ test_en_cours: false, active: { numero: 1 } });
    expect(lireComparaison({ test_en_cours: false, active: null })).toEqual({ test_en_cours: false, active: null });
  });

  it('avec test : métriques absentes tolérées, recommandation inconnue refusée', () => {
    const test = {
      test_en_cours: true,
      depuis: '2026-12-01T09:00:00Z',
      active: { ...version, metriques: METRIQUES },
      challenger: { ...version, id: 2, numero: 2, statut: 'challenger', part_trafic: 0.2, metriques: null },
      progression_score: null,
      test_termine: false,
      recommandation: 'attendre',
    };
    const lu = lireComparaison(test);
    expect(lu?.test_en_cours && lu.challenger.metriques).toBeNull();
    expect(lireComparaison({ ...test, recommandation: 'supprimer' })).toBeNull();
  });
});

const LECTEURS = {
  aujourdhui: '2026-12-16',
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
    par_produit: [{ produit: 'algoplume_mensuel', nombre: 22 }],
  },
  nouvelles: { total: 2840, sur_30j: 1210, sur_30j_precedents: 950 },
  jours: [{ jour: '2026-12-16', nouvelles: 12, actifs: 9, inscriptions: 3 }],
  repartition: [{ tranche: '1', lecteurs: 120 }],
  cohortes: [{ semaine: '2026-12-14', inscrits: 18, semaines: [null, null, null, null, null, null, null, null] }],
};

describe('lecteurs', () => {
  it('sans paramètre, réponse vérifiée, activation nulle acceptée', async () => {
    const { api, appel } = client(json({ ...LECTEURS, lecteurs: { ...LECTEURS.lecteurs, activation_7j: null } }));
    const l = await api.lecteurs();
    expect(url(appel)).toBe('https://abc.supabase.co/functions/v1/api/admin/lecteurs');
    expect(l.lecteurs.activation_7j).toBeNull();
    expect(l.cohortes[0]?.semaines).toHaveLength(8);
  });

  it('refuse une réponse incomplète ou mal formée', async () => {
    const mauvaises = [
      { ...LECTEURS, abonnes: { ...LECTEURS.abonnes, total: '31' } },
      { ...LECTEURS, lecteurs: { ...LECTEURS.lecteurs, actifs_30j: undefined } },
      { ...LECTEURS, jours: [{ jour: '2026-12-16', nouvelles: 12, actifs: 9 }] },
      { ...LECTEURS, cohortes: [{ semaine: '2026-12-14', inscrits: 18, semaines: ['10 %'] }] },
      { ...LECTEURS, repartition: null },
    ];
    for (const corps of mauvaises) {
      const { api } = client(json(corps));
      await expect(api.lecteurs()).rejects.toMatchObject({ status: 502, code: 'reponse_invalide' });
    }
  });
});
