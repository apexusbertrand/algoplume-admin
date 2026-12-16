/**
 * Faux projet Supabase pour les tests de bout en bout : Auth (mot de passe, second facteur TOTP)
 * et API d'administration, servis par interception des requêtes du navigateur. Le contrat de
 * l'API suit docs/api-administration.md du dépôt de l'app.
 */
import type { Page, Route } from '@playwright/test';
import { comparaisonFaux, coutsFaux, croiseFaux, lecteursFaux, qualiteFaux, tableauFaux } from './faux-stats';

export const URL_SUPABASE = 'http://supabase.test';
export const CODE_VALIDE = '123456';

const ADMIN_ID = 'aaaaaaaa-0000-4000-8000-000000000001';
const LECTEUR_ID = '7f3a9c21-0b4d-4e5f-8a6b-1c2d3e4f5a6b';
export const SIGNALEMENT_ID = '11111111-1111-4111-8111-111111111111';

type Facteur = { id: string; status: 'verified' | 'unverified' };

export type Scenario = {
  /** Le compte est-il administrateur pour l'API ? */
  admin: boolean;
  /** L'API exige-t-elle déjà le niveau aal2 (après la PR côté app) ? */
  apiExigeAal2: boolean;
  /** Facteurs déjà enrôlés sur le compte. */
  facteurs: Facteur[];
};

export type Journal = {
  appelsApi: { methode: string; chemin: string; apikey: string | null; jeton: string | null; corps: string | null }[];
  enrolements: number;
  suppressionsFacteur: string[];
};

function base64url(texte: string): string {
  return Buffer.from(texte).toString('base64url');
}

function jeton(aal: 'aal1' | 'aal2'): string {
  const maintenant = Math.floor(Date.now() / 1000);
  const charge = {
    sub: ADMIN_ID,
    aud: 'authenticated',
    role: 'authenticated',
    iss: `${URL_SUPABASE}/auth/v1`,
    iat: maintenant,
    exp: maintenant + 3600,
    aal,
    amr: aal === 'aal2' ? [{ method: 'totp', timestamp: maintenant }, { method: 'password', timestamp: maintenant }] : [{ method: 'password', timestamp: maintenant }],
    session_id: 'session-1',
    is_anonymous: false,
  };
  return `${base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT', kid: 'test' }))}.${base64url(JSON.stringify(charge))}.c2lnbmF0dXJl`;
}

function utilisateur(facteurs: Facteur[]) {
  return {
    id: ADMIN_ID,
    aud: 'authenticated',
    role: 'authenticated',
    email: 'admin@exemple.test',
    email_confirmed_at: '2026-12-01T10:00:00Z',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    factors: facteurs.map((f) => ({
      id: f.id,
      friendly_name: 'Algoplume administration',
      factor_type: 'totp',
      status: f.status,
      created_at: '2026-12-01T10:00:00Z',
      updated_at: '2026-12-01T10:00:00Z',
    })),
  };
}

function session(aal: 'aal1' | 'aal2', facteurs: Facteur[]) {
  return {
    access_token: jeton(aal),
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: `rafraichissement-${aal}`,
    user: utilisateur(facteurs),
  };
}

const NOUVELLE = {
  id: '22222222-2222-4222-8222-222222222222',
  title: 'Le cachet effacé',
  genre: 'polar',
  duration_min: 12,
  word_count: 2640,
  prompt_version: 'v1',
  model: 'claude-sonnet-5-5',
  hidden: false,
  created_at: '2026-12-04T08:50:00+00:00',
};

function signalementOuvert() {
  return {
    id: SIGNALEMENT_ID,
    created_at: '2026-12-04T09:12:00+00:00',
    reason: 'choquant',
    detail: 'Scène <b>violente</b>.',
    masked: true,
    status: 'open' as 'open' | 'upheld' | 'rejected',
    decision_note: null as string | null,
    handled_at: null as string | null,
    handled_by: null as string | null,
    reporter_id: LECTEUR_ID,
    short: { ...NOUVELLE },
  };
}


// --- Nouvelles (lot B) : 120 nouvelles générées, de la plus récente à la plus ancienne. ---

export const NOMBRE_NOUVELLES = 120;
const AUTRE_LECTEUR = 'b0b0b0b0-1111-4222-8333-444455556666';
const GENRES = ['polar', 'romance', 'science_fiction', 'fantastique', 'humour'];
export const TITRE_PIEGE = '<img src=x onerror=alert(1)> Le phare';

export function idNouvelle(i: number): string {
  return `33333333-3333-4333-8333-${String(i).padStart(12, '0')}`;
}

/** Identifiant de la génération (job) de la nouvelle i. */
export function idGeneration(i: number): string {
  return `55555555-5555-4555-8555-${String(i).padStart(12, '0')}`;
}

type LigneFausse = {
  id: string;
  created_at: string;
  title: string;
  genre: string;
  duration_min: number;
  word_count: number;
  target_words: number;
  stars: number | null;
  lecture: 'entiere' | 'abandonnee' | 'commencee' | null;
  signalement: 'open' | 'upheld' | 'rejected' | null;
  model: string;
  prompt_version: string;
  /** Nul : compte du lecteur effacé (nouvelle 5). */
  user_id: string | null;
  hidden: boolean;
  deleted: boolean;
  body: string;
};

function titre(i: number): string {
  if (i === 0) return 'Le gardien des brumes';
  if (i === 1) return TITRE_PIEGE;
  if (i === 2) return 'La lettre effacée';
  return `Nouvelle numéro ${i}`;
}

function nouvelles(): LigneFausse[] {
  return Array.from({ length: NOMBRE_NOUVELLES }, (_, i) => {
    const duree = 3 + (i % 10);
    return {
      id: idNouvelle(i),
      created_at: new Date(Date.UTC(2026, 11, 4, 12) - i * 3_600_000).toISOString(),
      title: titre(i),
      genre: GENRES[i % GENRES.length] ?? 'polar',
      duration_min: duree,
      word_count: duree * 220 + (i % 7) * 10 - 30,
      target_words: duree * 220,
      stars: i % 5 === 0 ? null : i % 5,
      lecture: i % 4 === 0 ? 'entiere' : i % 4 === 1 ? 'abandonnee' : i % 4 === 2 ? 'commencee' : null,
      signalement: i === 3 ? 'open' : null,
      model: i % 2 === 0 ? 'claude-sonnet-5-5' : 'mistral-large-3',
      prompt_version: i < 60 ? 'v2' : 'v1',
      user_id: i === 5 ? null : i % 3 === 0 ? LECTEUR_ID : AUTRE_LECTEUR,
      hidden: false,
      deleted: i === 2,
      body:
        i === 0
          ? 'Le gardien monta au sommet du phare.\n\n***\n\nIl attendit *l’aube*, seul face aux brumes.'
          : `Texte de la nouvelle ${i}. Une histoire sans phare.`,
    };
  });
}

const sansAccents = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function extrait(n: LigneFausse, q: string): string | null {
  const source = `${n.title} ${n.body}`;
  const index = sansAccents(source).indexOf(sansAccents(q));
  if (index < 0) return null;
  const debut = Math.max(0, index - 20);
  return `${source.slice(debut, index)}⟦${source.slice(index, index + q.length)}⟧${source.slice(index + q.length, index + q.length + 25)}`;
}

/** Sous-ensemble des filtres de GET /admin/shorts, assez pour que la liste réagisse. */
function listerNouvelles(toutes: LigneFausse[], p: URLSearchParams) {
  let items = toutes;
  const q = p.get('q');
  if (q) items = items.filter((n) => extrait(n, q) !== null);
  const genre = p.get('genre');
  if (genre) items = items.filter((n) => genre.split(',').includes(n.genre));
  const lecture = p.get('lecture');
  if (lecture) {
    const etats = lecture.split(',');
    items = items.filter(
      (n) => etats.includes(n.lecture ?? 'jamais') || (etats.includes('autre') && (n.lecture === 'commencee' || n.lecture === null)),
    );
  }
  const utilisateur = p.get('utilisateur');
  if (utilisateur)
    items = items.filter((n) => (n.user_id ?? '').replace(/-/g, '').slice(0, 8) === utilisateur.replace(/^U-/, '').toLowerCase());
  const supprimee = p.get('supprimee');
  if (supprimee) items = items.filter((n) => n.deleted === (supprimee === 'oui'));
  const tri = p.get('tri') ?? (q ? 'pertinence' : 'date');
  const sens = p.get('sens') ?? (tri === 'titre' ? 'asc' : 'desc');
  if (tri === 'titre') {
    items = [...items].sort((a, b) => a.title.localeCompare(b.title, 'fr') * (sens === 'asc' ? 1 : -1));
  } else if (sens === 'asc') {
    items = [...items].reverse();
  }
  const limite = Number(p.get('limit') ?? 50);
  const decalage = Number(p.get('offset') ?? 0);
  return {
    total: items.length,
    items: items.slice(decalage, decalage + limite).map((n) => {
      const ligne: Partial<LigneFausse> & { extrait?: string | null } = { ...n, ...parametresFaux(n) };
      delete ligne.body;
      if (q) ligne.extrait = extrait(n, q);
      return ligne;
    }),
  };
}

/** Paramètres de génération, les mêmes sur la ligne de la liste et sur la fiche. */
function parametresFaux(n: LigneFausse) {
  return {
    criteria: {
      duration_min: n.duration_min,
      genre: n.genre,
      intensites: { enigme: 3, suspense: 2, tendresse: 0, humour: 1, action: 1, merveilleux: 0 },
      ton: 'sombre',
      descriptions: 'epurees',
      rythme: 'haletant',
      narration: 'troisieme',
      epoque: 'contemporaine',
      cadre: 'mer',
      fin: 'chute',
      langue: 'courant',
    },
    drawn: ['genre', 'ton', 'cadre', 'intensites.suspense'],
  };
}

function ficheNouvelle(n: LigneFausse) {
  const { body, deleted, ...ligne } = n;
  return {
    ...ligne,
    hook: 'Une lumière s’éteint au large.',
    body,
    ...parametresFaux(n),
    deleted_at: deleted ? '2026-12-04T11:00:00+00:00' : null,
    read_at: null,
    bibliotheque: true,
    generation: {
      id: idGeneration(Number(n.id.slice(-12))),
      status: 'succeeded',
      criteria_requested: { duration_min: n.duration_min, intensites: { enigme: 3 } },
      target_words: n.target_words,
      ecart_pct: Math.round(((n.word_count - n.target_words) * 1000) / n.target_words) / 10,
      tokens_in: 5200,
      tokens_out: 4100,
      cost_usd: 0.0771,
      created_at: n.created_at,
      started_at: n.created_at,
      finished_at: n.created_at,
      duree_s: 74.2,
      adjustments: 1,
      corrections: 0,
      regenerations: 0,
      review: { verdict: 'ok', securite: { probleme: false, passages: [] }, coherence: [], defauts: [], langue: [] },
      appels: [
        {
          purpose: 'theme',
          provider: 'anthropic',
          model: 'modele-cadrage',
          status: 'succeeded',
          tokens_in: 300,
          tokens_out: 80,
          cost_usd: 0.0007,
          duree_s: 1.4,
        },
        {
          purpose: 'plan',
          provider: 'anthropic',
          model: n.model,
          status: 'succeeded',
          tokens_in: 900,
          tokens_out: 520,
          cost_usd: 0.0119,
          duree_s: 9.1,
        },
        {
          purpose: 'scene:1',
          provider: 'anthropic',
          model: n.model,
          status: 'succeeded',
          tokens_in: 4000,
          tokens_out: 3500,
          cost_usd: 0.0645,
          duree_s: 61.5,
        },
      ],
    },
    rating:
      n.stars === null && n.lecture === null
        ? null
        : {
            stars: n.stars,
            tags: ['fin:+'],
            duration_feel: 'juste',
            comment: 'Très <i>beau</i>.',
            improvement: 'Les <b>dialogues</b>',
            abandoned_at: null,
            abandon_reason: null,
            progress: 1,
            active_seconds: 600,
            created_at: n.created_at,
            updated_at: n.created_at,
          },
    theme: {
      demande: 'Un phare <b>hanté</b> et une bouteille de rhum',
      retenu: 'Un phare hanté',
      motifs_ecartes: ['alcool'],
      message: 'On a gardé le phare hanté, sans l’alcool.',
    },
    lecture_debut: n.lecture === null ? null : n.created_at,
    reading: n.lecture === 'entiere' ? { completed_at: n.created_at, active_seconds: 615, words_per_minute: 231.4 } : null,
    reports: [],
  };
}

function lireAal(entete: string | undefined): string | null {
  const charge = entete?.replace(/^Bearer /, '').split('.')[1];
  if (!charge) return null;
  const json = JSON.parse(Buffer.from(charge, 'base64url').toString()) as { aal?: string };
  return json.aal ?? null;
}

export async function installerFauxSupabase(page: Page, scenario: Scenario): Promise<Journal> {
  const journal: Journal = { appelsApi: [], enrolements: 0, suppressionsFacteur: [] };
  const facteurs: Facteur[] = scenario.facteurs.map((f) => ({ ...f }));
  const signalement = signalementOuvert();
  const toutes = nouvelles();

  await page.route(`${URL_SUPABASE}/**`, async (route: Route) => {
    const requete = route.request();
    const url = new URL(requete.url());
    const chemin = url.pathname;
    const methode = requete.method();
    const entetesCors = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'access-control-allow-headers': (await requete.headerValue('access-control-request-headers')) ?? '*',
    };
    const repondre = (status: number, corps?: unknown) =>
      route.fulfill({
        status,
        headers: { ...entetesCors, 'content-type': 'application/json' },
        body: corps === undefined ? '' : JSON.stringify(corps),
      });

    if (methode === 'OPTIONS') return route.fulfill({ status: 204, headers: entetesCors });

    // --- Auth ---
    if (chemin === '/auth/v1/token' && url.searchParams.get('grant_type') === 'password') {
      const corps = requete.postDataJSON() as { password?: string };
      if (corps.password !== 'bon-mot-de-passe') {
        return repondre(400, { code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
      }
      return repondre(200, session('aal1', facteurs));
    }
    if (chemin === '/auth/v1/user' && methode === 'GET') return repondre(200, utilisateur(facteurs));
    if (chemin === '/auth/v1/logout') return repondre(204);
    if (chemin === '/auth/v1/factors' && methode === 'POST') {
      journal.enrolements += 1;
      const id = `facteur-${journal.enrolements}`;
      facteurs.push({ id, status: 'unverified' });
      return repondre(200, {
        id,
        type: 'totp',
        friendly_name: 'Algoplume administration',
        totp: {
          qr_code: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>',
          secret: 'JBSWY3DPEHPK3PXP',
          uri: 'otpauth://totp/Algoplume:admin?secret=JBSWY3DPEHPK3PXP&issuer=Algoplume',
        },
      });
    }
    const facteur = /^\/auth\/v1\/factors\/([^/]+)(?:\/(challenge|verify))?$/.exec(chemin);
    if (facteur) {
      const [, id, action] = facteur;
      if (!action && methode === 'DELETE') {
        journal.suppressionsFacteur.push(id ?? '');
        const index = facteurs.findIndex((f) => f.id === id);
        if (index >= 0) facteurs.splice(index, 1);
        return repondre(200, { id });
      }
      if (action === 'challenge') {
        return repondre(200, { id: 'defi-1', type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 });
      }
      if (action === 'verify') {
        const corps = requete.postDataJSON() as { code?: string };
        if (corps.code !== CODE_VALIDE) {
          return repondre(422, {
            code: 'mfa_verification_failed',
            error_code: 'mfa_verification_failed',
            msg: 'Invalid TOTP code entered',
          });
        }
        const f = facteurs.find((x) => x.id === id);
        if (f) f.status = 'verified';
        return repondre(200, session('aal2', facteurs));
      }
    }

    // --- API d'administration ---
    const api = /^\/functions\/v1\/api(\/admin.*)$/.exec(chemin);
    if (api) {
      const autorisation = await requete.headerValue('authorization');
      const sousChemin = api[1] ?? '';
      journal.appelsApi.push({
        methode,
        chemin: `${sousChemin}${url.search}`,
        apikey: await requete.headerValue('apikey'),
        jeton: autorisation,
        corps: requete.postData(),
      });
      if (!autorisation) return repondre(401, { error: 'non_authentifie' });
      if (!scenario.admin) return repondre(403, { error: 'acces_reserve' });
      if (scenario.apiExigeAal2 && lireAal(autorisation) !== 'aal2') {
        return repondre(403, { error: 'double_authentification_requise' });
      }
      if (sousChemin === '/admin') return repondre(200, { admin: true });
      if (sousChemin.startsWith('/admin/shorts')) {
        // Comme l'API : la consultation des nouvelles exige toujours une session aal2.
        if (lireAal(autorisation) !== 'aal2') return repondre(403, { error: 'double_authentification_requise' });
        if (sousChemin === '/admin/shorts') return repondre(200, listerNouvelles(toutes, url.searchParams));
        if (sousChemin === '/admin/shorts/options') {
          return repondre(200, { modeles: ['claude-sonnet-5-5', 'mistral-large-3'], versions: ['v2', 'v1'] });
        }
        const fiche = /^\/admin\/shorts\/([^/]+)(\/similar)?$/.exec(sousChemin);
        // Comme l'API : la fiche se retrouve par l'identifiant de la nouvelle ou de sa génération.
        const n = toutes.find((x) => x.id === fiche?.[1] || (!fiche?.[2] && idGeneration(Number(x.id.slice(-12))) === fiche?.[1]));
        if (!n) return repondre(404, { error: 'nouvelle_introuvable' });
        if (fiche?.[2]) {
          const proches = toutes.filter((x) => x.id !== n.id).slice(0, 2);
          return repondre(200, {
            items: proches.map((x, i) => ({
              id: x.id,
              title: x.title,
              genre: x.genre,
              duration_min: x.duration_min,
              created_at: x.created_at,
              deleted: x.deleted,
              similarite: 0.42 - i * 0.1,
            })),
          });
        }
        return repondre(200, ficheNouvelle(n));
      }

      // Lot C : statistiques, qualité, coûts (session aal2, comme toute route /admin).
      if (sousChemin.startsWith('/admin/stats') || sousChemin === '/admin/qualite' || sousChemin === '/admin/comparaison') {
        if (lireAal(autorisation) !== 'aal2') return repondre(403, { error: 'double_authentification_requise' });
        if (sousChemin === '/admin/stats') return repondre(200, tableauFaux(url.searchParams));
        if (sousChemin === '/admin/stats/croise') return repondre(200, croiseFaux(url.searchParams));
        if (sousChemin === '/admin/stats/couts') return repondre(200, coutsFaux(url.searchParams));
        if (sousChemin === '/admin/qualite') return repondre(200, qualiteFaux(url.searchParams));
        return repondre(200, comparaisonFaux());
      }

      // Lot D : suivi des lecteurs, sans paramètre.
      if (sousChemin === '/admin/lecteurs') {
        if (lireAal(autorisation) !== 'aal2') return repondre(403, { error: 'double_authentification_requise' });
        const inconnu = [...url.searchParams.keys()][0];
        if (inconnu) return repondre(422, { error: 'filtre_inconnu', detail: inconnu });
        return repondre(200, lecteursFaux());
      }

      if (sousChemin === '/admin/reports') {
        const statut = url.searchParams.get('status') ?? 'open';
        const items = statut === 'all' || statut === signalement.status ? [signalement] : [];
        return repondre(200, { total: items.length, items });
      }
      if (sousChemin === `/admin/reports/${SIGNALEMENT_ID}`) {
        return repondre(200, {
          ...signalement,
          text: {
            hook: 'Un tampon disparaît la veille d’un procès.',
            body: 'Le commissaire relut la lettre.\n\n***\n\nIl murmura : *trop tard*.',
            criteria: { duration_min: 12, genre: 'polar', intensites: { enigme: 4, suspense: 1 }, ton: 'sombre', cadre: 'mer' },
            drawn: ['genre', 'intensites.suspense', 'cadre'],
          },
          review: { verdict: 'ok', securite: { probleme: false, passages: [] }, coherence: [], defauts: [], langue: [] },
          rating: { stars: 2, tags: ['rythme:-'], abandon_reason: null },
          history: [],
        });
      }
      const decision = /^\/admin\/reports\/([^/]+)\/(uphold|reject)$/.exec(sousChemin);
      if (decision && methode === 'POST') {
        if (signalement.status !== 'open') return repondre(409, { error: 'signalement_deja_traite' });
        const note = (requete.postDataJSON() as { note?: string }).note ?? null;
        signalement.status = decision[2] === 'uphold' ? 'upheld' : 'rejected';
        signalement.decision_note = note;
        signalement.handled_at = '2026-12-04T10:00:00+00:00';
        signalement.handled_by = ADMIN_ID;
        if (decision[2] === 'uphold') signalement.short.hidden = true;
        return repondre(200, { ...signalement, ...(decision[2] === 'uphold' ? { refunded_minutes: 12 } : {}) });
      }
      return repondre(404, { error: 'route_inconnue' });
    }

    return repondre(404, { error: 'route_inconnue_du_faux_supabase', chemin });
  });

  return journal;
}
