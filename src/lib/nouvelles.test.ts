// @vitest-environment node
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { describe, expect, it, vi } from 'vitest';
import type { FicheNouvelle } from '../api/nouvelles';
import { creerClientNouvelles } from '../api/nouvelles';
import { decouperExtrait } from '../components/Extrait';
import { debutPeriode, ecrireFiltres, filtresVides, lireFiltres, nombreFiltres, requeteApi, triEffectif } from './filtres';
import { creerPdf, nettoyer, nomFichierPdf } from './pdf';

const aller = (adresse: string) => ecrireFiltres(lireFiltres(new URLSearchParams(adresse))).toString();

describe('filtres dans l’adresse', () => {
  it('relit et réécrit une adresse complète sans rien perdre', () => {
    const adresse =
      'q=phare&du=2026-11-01&au=2026-11-30&duree=5-15&genre=polar%2Cromance&enigme=2-4&ton=sombre&hasard=genre%2Cton' +
      '&choisi=cadre&note=3-5&non_notee=1&lecture=entiere%2Ccommencee&signalement=aucun&modele=claude-sonnet-5-5' +
      '&version=v2&ecart_min=-10&ecart_max=10.5&bibliotheque=oui&utilisateur=U-7F3A9C21&supprimee=non&tri=titre&sens=asc&page=3';
    expect(aller(adresse)).toBe(adresse);
  });

  it('ignore ce qui est mal formé au lieu de l’envoyer à l’API', () => {
    expect(aller('genre=polar,inconnu&duree=50-10&enigme=0-9&du=2026-13-45&utilisateur=jean@exemple.fr&tri=pertinence&page=-2&zut=1')).toBe(
      'genre=polar',
    );
  });

  it('remet dans l’ordre des bornes inversées et retire les plages complètes', () => {
    const etat = { ...filtresVides(), du: '2026-12-01', au: '2026-11-01', note: [5, 2] as [number, number] };
    etat.intensites = { enigme: [0, 4], suspense: [3, 1] };
    etat.duree = [3, 45];
    expect(ecrireFiltres(etat).toString()).toBe('du=2026-11-01&au=2026-12-01&suspense=1-3&note=2-5');
  });

  it('lit l’ancienne valeur « autre » comme commencée ou jamais ouverte', () => {
    expect(aller('lecture=autre%2Centiere')).toBe('lecture=commencee%2Cjamais%2Centiere');
  });

  it('accepte les genres Amour et Sensuel', () => {
    expect(aller('genre=amour%2Csensuel')).toBe('genre=amour%2Csensuel');
  });

  it('normalise l’identifiant du lecteur', () => {
    expect(aller('utilisateur=7f3a9c21')).toBe('utilisateur=U-7F3A9C21');
  });

  it('un paramètre ne peut pas être à la fois choisi et tiré au hasard', () => {
    expect(aller('hasard=genre&choisi=genre%2Cton')).toBe('hasard=genre&choisi=ton');
  });

  it('compte les filtres actifs, une période ou un écart comptant pour un', () => {
    expect(
      nombreFiltres(lireFiltres(new URLSearchParams('q=x&du=2026-11-01&au=2026-11-02&genre=polar&ecart_min=1&ecart_max=2&tri=date'))),
    ).toBe(3);
  });

  it('traduit la page en limit et offset pour l’API', () => {
    const etat = lireFiltres(new URLSearchParams('genre=polar&page=3'));
    expect(requeteApi(etat).toString()).toBe('genre=polar&limit=50&offset=100');
    expect(requeteApi(etat, 3, 41).toString()).toBe('genre=polar&limit=3&offset=41');
  });

  it('trie par pertinence pendant une recherche, sinon par date', () => {
    expect(triEffectif(lireFiltres(new URLSearchParams('q=phare')))).toEqual({ tri: 'pertinence', sens: 'desc' });
    expect(triEffectif(filtresVides())).toEqual({ tri: 'date', sens: 'desc' });
    expect(triEffectif(lireFiltres(new URLSearchParams('tri=titre')))).toEqual({ tri: 'titre', sens: 'asc' });
  });

  it('les raccourcis de période comptent en jours de Paris', () => {
    // 22 h 30 UTC : 23 h 30 le 5 à Paris. 23 h 30 UTC : déjà le 6 à Paris.
    expect(debutPeriode(7, new Date('2026-12-05T22:30:00Z'))).toBe('2026-11-29');
    expect(debutPeriode(7, new Date('2026-12-05T23:30:00Z'))).toBe('2026-11-30');
    expect(debutPeriode(30, new Date('2026-03-29T12:00:00Z'))).toBe('2026-02-28');
  });
});

describe('extrait de recherche', () => {
  it('sépare les mots trouvés du reste, sans jamais produire de HTML', () => {
    expect(decouperExtrait('au sommet du ⟦phare⟧, <b>seul</b>')).toEqual([
      { texte: 'au sommet du ', trouve: false },
      { texte: 'phare', trouve: true },
      { texte: ', <b>seul</b>', trouve: false },
    ]);
  });

  it('tolère des repères orphelins', () => {
    expect(decouperExtrait('⟧début ⟦fin')).toEqual([{ texte: 'début fin', trouve: false }]);
  });
});

const FICHE: FicheNouvelle = {
  id: '7f3a9c21-0b4d-4e5f-8a6b-1c2d3e4f5a6b',
  created_at: '2026-12-04T23:30:00+00:00',
  title: 'L’œil du phare : « nuit blanche » à Saint-Malo !',
  hook: 'Une lumière s’éteint au large.',
  body: Array.from({ length: 120 }, (_, i) => `Paragraphe ${i}, avec une espace fine\u202f; et *de l’italique*, puis la fin.`)
    .join('\n\n')
    .concat('\n\n***\n\nDernière ligne ✻ avec un 😀.'),
  word_count: 2000,
  genre: 'polar',
  duration_min: 10,
  criteria: { duration_min: 10, genre: 'polar', intensites: { enigme: 3 }, ton: 'sombre' },
  drawn: ['ton'],
  prompt_version: 'v2',
  model: 'claude-sonnet-5-5',
  user_id: '7f3a9c21-0b4d-4e5f-8a6b-1c2d3e4f5a6b',
  hidden: false,
  deleted_at: null,
  read_at: null,
  bibliotheque: false,
  generation: {
    id: 'g',
    status: 'succeeded',
    criteria_requested: {},
    target_words: 2200,
    ecart_pct: -9.1,
    tokens_in: 1,
    tokens_out: 1,
    cost_usd: 0.05,
    created_at: '2026-12-04T23:30:00+00:00',
    started_at: null,
    finished_at: null,
    duree_s: null,
    adjustments: 0,
    corrections: 0,
    regenerations: 0,
    review: null,
    appels: [],
  },
  rating: null,
  reading: null,
  reports: [],
};

describe('PDF', () => {
  it('nomme le fichier avec la date de Paris, un titre court et l’identifiant', () => {
    expect(nomFichierPdf(FICHE)).toBe('algoplume_2026-12-05_l-oeil-du-phare-nuit-blanche-a-saint_7f3a9c21.pdf');
    expect(nomFichierPdf({ ...FICHE, title: '!!!' })).toBe('algoplume_2026-12-05_nouvelle_7f3a9c21.pdf');
  });

  it('remplace ou retire ce que les polices standard ne savent pas écrire', async () => {
    const doc = await PDFDocument.create();
    const police = await doc.embedFont(StandardFonts.TimesRoman);
    const connus = new Set(police.getCharacterSet());
    expect(nettoyer('« Oui\u202f!\u202f» ✻ 😀 œuf', connus)).toBe('« Oui\u00a0!\u00a0» *  œuf');
  });

  it('produit un PDF de plusieurs pages, avec titre et mention IA dans les métadonnées', async () => {
    const octets = await creerPdf(FICHE);
    expect(new TextDecoder().decode(octets.subarray(0, 5))).toBe('%PDF-');
    const relu = await PDFDocument.load(octets);
    expect(relu.getPageCount()).toBeGreaterThan(1);
    expect(relu.getTitle()).toBe(FICHE.title);
    expect(relu.getSubject()).toBe('Texte généré par intelligence artificielle');
  });
});

describe('PDF avec un thème libre', () => {
  it('écrit un thème de 100 caractères sans déborder ni échouer', async () => {
    const demande = 'phare'.repeat(20);
    const octets = await creerPdf({ ...FICHE, theme: { demande, retenu: 'Un phare', motifs_ecartes: ['alcool'], message: null } });
    expect((await PDFDocument.load(octets)).getPageCount()).toBeGreaterThan(1);
  });
});

describe('PDF d’une nouvelle de 3 et de 45 minutes', () => {
  const phrase = 'Le vent soufflait sur la lande, et la porte du phare grinçait comme une vieille horloge. ';
  for (const minutes of [3, 45]) {
    it(`${minutes} minutes : lisible, paginé, en moins de 2 secondes`, async () => {
      const mots = minutes * 220;
      const paragraphes = Array.from({ length: Math.ceil(mots / 60) }, () => phrase.repeat(4));
      const debut = performance.now();
      const octets = await creerPdf({ ...FICHE, body: paragraphes.join('\n\n'), duration_min: minutes });
      const duree = performance.now() - debut;
      const relu = await PDFDocument.load(octets);
      // Environ 450 mots par page A4 en 11 pt.
      expect(relu.getPageCount()).toBeGreaterThanOrEqual(Math.floor(mots / 600));
      expect(duree).toBeLessThan(2000);
    });
  }
});

describe('client des nouvelles', () => {
  function client(corps: unknown, status = 200) {
    const appel = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(corps), { status }));
    return {
      appel,
      c: creerClientNouvelles({ supabaseUrl: 'https://p.supabase.co', cle: 'sb_publishable_x', jeton: async () => 'j', fetch: appel }),
    };
  }

  it('passe les filtres tels quels à /admin/shorts', async () => {
    const { appel, c } = client({ total: 0, items: [] });
    await c.lister(new URLSearchParams('genre=polar&limit=50&offset=0'));
    expect(appel.mock.calls[0]?.[0]).toBe('https://p.supabase.co/functions/v1/api/admin/shorts?genre=polar&limit=50&offset=0');
  });

  it('refuse une réponse qui n’a pas la forme attendue', async () => {
    const { c } = client({ total: 1, items: [{ id: 'x' }] });
    await expect(c.lister(new URLSearchParams())).rejects.toMatchObject({ code: 'reponse_invalide' });
  });

  it('remonte l’erreur de l’API', async () => {
    const { c } = client({ error: 'double_authentification_requise' }, 403);
    await expect(c.options()).rejects.toMatchObject({ status: 403, code: 'double_authentification_requise' });
  });

  it('lit le thème libre et refuse un thème mal formé', async () => {
    const theme = { demande: 'Un phare', retenu: 'Un phare', motifs_ecartes: [], message: null };
    await expect(client({ ...FICHE, theme }).c.lire(FICHE.id)).resolves.toMatchObject({ theme });
    await expect(client({ ...FICHE, theme: null }).c.lire(FICHE.id)).resolves.toMatchObject({ theme: null });
    const malForme = { ...theme, motifs_ecartes: 'alcool' };
    await expect(client({ ...FICHE, theme: malForme }).c.lire(FICHE.id)).rejects.toMatchObject({ code: 'reponse_invalide' });
  });

  it('ne contacte pas l’API pour un identifiant qui n’est pas un UUID', async () => {
    const { appel, c } = client({});
    await expect(c.lire('../reports')).rejects.toMatchObject({ code: 'nouvelle_introuvable' });
    expect(appel).not.toHaveBeenCalled();
  });
});
