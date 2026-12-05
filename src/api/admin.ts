/**
 * Client de l'API d'administration d'Algoplume (routes /admin/* de la fonction `api`).
 * Chaque appel porte la clé publique du projet et le jeton de la session connectée.
 * Le contrôle d'accès est fait par l'API : ce client ne fait que relayer ses réponses.
 */

export type StatutSignalement = 'open' | 'upheld' | 'rejected';
export type FiltreStatut = StatutSignalement | 'all';
export type Decision = 'uphold' | 'reject';

export type NouvelleResume = {
  id: string;
  title: string;
  genre: string;
  duration_min: number;
  word_count: number;
  prompt_version: string;
  model: string;
  hidden: boolean;
  created_at: string;
};

export type Signalement = {
  id: string;
  created_at: string;
  reason: string;
  detail: string | null;
  masked: boolean;
  status: StatutSignalement;
  decision_note: string | null;
  handled_at: string | null;
  handled_by: string | null;
  reporter_id: string;
  short: NouvelleResume;
};

export type Relecture = {
  verdict?: string;
  securite?: { probleme?: boolean; passages?: string[] };
  coherence?: { probleme?: string; passage?: string }[];
  defauts?: { defaut?: string; passage?: string }[];
  langue?: { probleme?: string; passage?: string }[];
};

export type AvisLecteur = {
  stars: number | null;
  tags: string[];
  abandon_reason: string | null;
};

export type SignalementDetail = Signalement & {
  text: {
    hook: string;
    body: string;
    criteria: Record<string, unknown>;
    drawn: string[];
  };
  review: Relecture | null;
  rating: AvisLecteur | null;
  history: { id: string; created_at: string; reason: string; status: StatutSignalement; handled_at: string | null }[];
};

export type ResultatDecision = Signalement & { refunded_minutes?: number };

export type PageSignalements = { total: number; items: Signalement[] };

/** Erreur renvoyée par l'API, avec son code (`acces_reserve`, `signalement_deja_traite`…). */
export class ErreurApi extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`${status} ${code}`);
  }
}

export type ClientAdmin = {
  verifierAcces(): Promise<void>;
  lister(statut: FiltreStatut, limite: number, decalage: number): Promise<PageSignalements>;
  lire(id: string): Promise<SignalementDetail>;
  decider(id: string, decision: Decision, note: string | null): Promise<ResultatDecision>;
};

export type OptionsClient = {
  supabaseUrl: string;
  cle: string;
  /** Jeton d'accès de la session courante, ou null si personne n'est connecté. */
  jeton: () => Promise<string | null>;
  fetch?: typeof fetch;
};

export type Appel = (chemin: string, init?: { method: 'GET' | 'POST'; body?: unknown }) => Promise<unknown>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function estUuid(id: string): boolean {
  return UUID.test(id);
}

/** Appel authentifié à /admin : clé publique et jeton de session, erreurs de l'API en ErreurApi. */
export function creerAppel(options: OptionsClient): Appel {
  const base = `${options.supabaseUrl}/functions/v1/api/admin`;
  const lancer = options.fetch ?? ((entree, init) => fetch(entree, init));

  return async (chemin, init = { method: 'GET' }) => {
    const jeton = await options.jeton();
    if (!jeton) throw new ErreurApi(401, 'non_connecte');
    const entetes: Record<string, string> = {
      apikey: options.cle,
      Authorization: `Bearer ${jeton}`,
    };
    if (init.body !== undefined) entetes['Content-Type'] = 'application/json';
    let reponse: Response;
    try {
      reponse = await lancer(`${base}${chemin}`, {
        method: init.method,
        headers: entetes,
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      });
    } catch {
      throw new ErreurApi(0, 'reseau');
    }
    const corps: unknown = await reponse.json().catch(() => null);
    if (!reponse.ok) {
      const code = estObjet(corps) && typeof corps.error === 'string' ? corps.error : `http_${reponse.status}`;
      throw new ErreurApi(reponse.status, code);
    }
    return corps;
  };
}

export function creerClientAdmin(options: OptionsClient): ClientAdmin {
  const appeler = creerAppel(options);

  function verifierId(id: string): string {
    if (!UUID.test(id)) throw new ErreurApi(404, 'signalement_introuvable');
    return id;
  }

  return {
    async verifierAcces() {
      const corps = await appeler('');
      if (!estObjet(corps) || corps.admin !== true) throw new ErreurApi(403, 'acces_reserve');
    },

    async lister(statut, limite, decalage) {
      const params = new URLSearchParams({ status: statut, limit: String(limite), offset: String(decalage) });
      const corps = await appeler(`/reports?${params.toString()}`);
      if (!estObjet(corps) || typeof corps.total !== 'number' || !Array.isArray(corps.items) || !corps.items.every(estSignalement)) {
        throw new ErreurApi(502, 'reponse_invalide');
      }
      return { total: corps.total, items: corps.items };
    },

    async lire(id) {
      const corps = await appeler(`/reports/${verifierId(id)}`);
      if (!estSignalementDetail(corps)) throw new ErreurApi(502, 'reponse_invalide');
      return corps;
    },

    async decider(id, decision, note) {
      const body = note && note.trim() !== '' ? { note: note.trim() } : {};
      const corps = await appeler(`/reports/${verifierId(id)}/${decision}`, { method: 'POST', body });
      if (!estSignalement(corps)) throw new ErreurApi(502, 'reponse_invalide');
      return corps as ResultatDecision;
    },
  };
}

export function estObjet(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function estChaine(v: unknown): v is string {
  return typeof v === 'string';
}

function estNouvelle(v: unknown): v is NouvelleResume {
  return (
    estObjet(v) &&
    estChaine(v.id) &&
    estChaine(v.title) &&
    estChaine(v.genre) &&
    typeof v.duration_min === 'number' &&
    typeof v.word_count === 'number' &&
    typeof v.hidden === 'boolean' &&
    estChaine(v.created_at)
  );
}

function estSignalement(v: unknown): v is Signalement {
  return (
    estObjet(v) &&
    estChaine(v.id) &&
    estChaine(v.created_at) &&
    estChaine(v.reason) &&
    (v.status === 'open' || v.status === 'upheld' || v.status === 'rejected') &&
    typeof v.masked === 'boolean' &&
    estChaine(v.reporter_id) &&
    estNouvelle(v.short)
  );
}

function estSignalementDetail(v: unknown): v is SignalementDetail {
  if (!estSignalement(v)) return false;
  const d = v as Record<string, unknown>;
  const texte = d.text;
  return (
    estObjet(texte) &&
    estChaine(texte.body) &&
    estChaine(texte.hook) &&
    estObjet(texte.criteria) &&
    Array.isArray(texte.drawn) &&
    texte.drawn.every(estChaine) &&
    (d.review === null || estObjet(d.review)) &&
    (d.rating === null || estObjet(d.rating)) &&
    Array.isArray(d.history)
  );
}
