/**
 * Faux projet Supabase pour les tests de bout en bout : Auth (mot de passe, second facteur TOTP)
 * et API d'administration, servis par interception des requêtes du navigateur. Le contrat de
 * l'API suit docs/api-administration.md du dépôt de l'app.
 */
import type { Page, Route } from '@playwright/test';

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
          return repondre(422, { code: 'mfa_verification_failed', error_code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered' });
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
