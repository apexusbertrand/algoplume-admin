import { describe, expect, it, vi } from 'vitest';
import { creerClientAdmin, ErreurApi } from './admin';

const SIGNALEMENT = {
  id: '11111111-1111-4111-8111-111111111111',
  created_at: '2026-12-04T09:12:00+00:00',
  reason: 'choquant',
  detail: 'Scène violente.',
  masked: true,
  status: 'open',
  decision_note: null,
  handled_at: null,
  handled_by: null,
  reporter_id: '7f3a9c21-0b4d-4e5f-8a6b-1c2d3e4f5a6b',
  short: {
    id: '22222222-2222-4222-8222-222222222222',
    title: 'Le cachet effacé',
    genre: 'polar',
    duration_min: 12,
    word_count: 2640,
    prompt_version: 'v1',
    model: 'claude-sonnet-5-5',
    hidden: false,
    created_at: '2026-12-04T08:50:00+00:00',
  },
};

function client(reponse: Response | Error, jeton: string | null = 'jeton-1') {
  const appel = vi.fn<typeof fetch>(async () => {
    if (reponse instanceof Error) throw reponse;
    return reponse;
  });
  return {
    appel,
    api: creerClientAdmin({ supabaseUrl: 'https://abc.supabase.co', cle: 'sb_publishable_x', jeton: async () => jeton, fetch: appel }),
  };
}

const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status });

describe('client de l’API d’administration', () => {
  it('envoie la clé publique et le jeton de session', async () => {
    const { api, appel } = client(json({ total: 1, items: [SIGNALEMENT] }));
    const page = await api.lister('open', 50, 0);
    expect(page.total).toBe(1);
    const [url, init] = appel.mock.calls[0] ?? [];
    expect(url).toBe('https://abc.supabase.co/functions/v1/api/admin/reports?status=open&limit=50&offset=0');
    expect(init?.headers).toEqual({ apikey: 'sb_publishable_x', Authorization: 'Bearer jeton-1' });
  });

  it('remonte le code d’erreur de l’API', async () => {
    const { api } = client(json({ error: 'acces_reserve' }, 403));
    await expect(api.verifierAcces()).rejects.toMatchObject({ status: 403, code: 'acces_reserve' });
  });

  it('signale une coupure réseau', async () => {
    const { api } = client(new TypeError('Failed to fetch'));
    await expect(api.verifierAcces()).rejects.toMatchObject({ status: 0, code: 'reseau' });
  });

  it('n’appelle pas l’API sans session', async () => {
    const { api, appel } = client(json({ admin: true }), null);
    await expect(api.verifierAcces()).rejects.toBeInstanceOf(ErreurApi);
    expect(appel).not.toHaveBeenCalled();
  });

  it('refuse une réponse qui n’a pas la forme attendue', async () => {
    const { api } = client(json({ total: 1, items: [{ id: 'x' }] }));
    await expect(api.lister('all', 50, 0)).rejects.toMatchObject({ code: 'reponse_invalide' });
  });

  it('refuse un identifiant qui n’est pas un UUID sans appeler l’API', async () => {
    const { api, appel } = client(json({}));
    await expect(api.lire('../reports')).rejects.toMatchObject({ code: 'signalement_introuvable' });
    expect(appel).not.toHaveBeenCalled();
  });

  it('envoie la décision avec la note nettoyée', async () => {
    const { api, appel } = client(json({ ...SIGNALEMENT, status: 'upheld', refunded_minutes: 12 }));
    const resultat = await api.decider(SIGNALEMENT.id, 'uphold', '  Violence gratuite.  ');
    expect(resultat.refunded_minutes).toBe(12);
    const [url, init] = appel.mock.calls[0] ?? [];
    expect(url).toBe(`https://abc.supabase.co/functions/v1/api/admin/reports/${SIGNALEMENT.id}/uphold`);
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe(JSON.stringify({ note: 'Violence gratuite.' }));
  });

  it('n’envoie pas de note vide', async () => {
    const { api, appel } = client(json({ ...SIGNALEMENT, status: 'rejected' }));
    await api.decider(SIGNALEMENT.id, 'reject', '   ');
    expect(appel.mock.calls[0]?.[1]?.body).toBe('{}');
  });
});
