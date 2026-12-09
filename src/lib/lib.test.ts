import { describe, expect, it } from 'vitest';
import { ConfigInvalide, lireConfig } from '../config';
import { dateHeure } from './dates';
import { libelleEtape, libelleGenre, libelleMotifsTheme, libelleTag, parametres, TIRABLES } from './libelles';
import { pseudonyme } from './pseudonyme';
import { decouper } from './texte';

describe('pseudonyme', () => {
  it('garde les 8 premiers caractères en majuscules', () => {
    expect(pseudonyme('7f3a9c21-0b4d-4e5f-8a6b-1c2d3e4f5a6b')).toBe('U-7F3A9C21');
  });
  it('ne renvoie rien d’exploitable pour un identifiant invalide', () => {
    expect(pseudonyme('jean.dupont@exemple.fr')).toBe('U-inconnu');
  });
});

describe('découpage du texte', () => {
  it('reconnaît paragraphes, italique et séparateur de scène', () => {
    expect(decouper('Il pleuvait.\n\n***\n\n— Tu viens ? dit-elle, *sans y croire*.')).toEqual([
      { type: 'paragraphe', segments: [{ texte: 'Il pleuvait.', italique: false }] },
      { type: 'separateur' },
      {
        type: 'paragraphe',
        segments: [
          { texte: '— Tu viens ? dit-elle, ', italique: false },
          { texte: 'sans y croire', italique: true },
          { texte: '.', italique: false },
        ],
      },
    ]);
  });
  it('n’interprète aucun HTML', () => {
    const blocs = decouper('<img src=x onerror=alert(1)>');
    expect(blocs).toEqual([{ type: 'paragraphe', segments: [{ texte: '<img src=x onerror=alert(1)>', italique: false }] }]);
  });
  it('ignore les séparateurs en tête, en fin et répétés', () => {
    expect(decouper('***\nA\n***\n***\nB\n***').map((b) => b.type)).toEqual(['paragraphe', 'separateur', 'paragraphe']);
  });
});

describe('paramètres et origine', () => {
  it('distingue les valeurs choisies des valeurs tirées au hasard', () => {
    const lignes = parametres(
      { duration_min: 12, genre: 'polar', intensites: { enigme: 4, suspense: 1 }, ton: 'sombre', cadre: 'mer' },
      ['genre', 'intensites.suspense', 'cadre'],
    );
    expect(lignes).toEqual([
      { libelle: 'Durée', valeur: '12 min', origine: 'choisi' },
      { libelle: 'Genre', valeur: 'Polar', origine: 'hasard' },
      { libelle: 'Énigme', valeur: 'Très forte', origine: 'choisi' },
      { libelle: 'Suspense', valeur: 'Léger', origine: 'hasard' },
      { libelle: 'Ton', valeur: 'Sombre', origine: 'choisi' },
      { libelle: 'Cadre', valeur: 'Mer', origine: 'hasard' },
    ]);
  });
  it('affiche un code inconnu tel quel', () => {
    expect(parametres({ genre: 'western' }, [])).toEqual([{ libelle: 'Genre', valeur: 'western', origine: 'choisi' }]);
  });
});

describe('libellés', () => {
  it('traduit les tags de notation', () => {
    expect(libelleTag('fin:+')).toBe('Fin : a plu');
    expect(libelleTag('rythme:-')).toBe('Rythme : à améliorer');
    expect(libelleGenre('amour')).toBe('Amour');
    expect(libelleGenre('sensuel')).toBe('Sensuel');
  });
  it('nomme le cadrage du thème et ses motifs', () => {
    expect(libelleEtape('theme')).toBe('Cadrage du thème');
    expect(libelleMotifsTheme(null)).toBe('Non examiné');
    expect(libelleMotifsTheme([])).toBe('Rien');
    expect(libelleMotifsTheme(['alcool', 'consigne', 'inconnu'])).toBe('Alcool, Consigne au modèle, inconnu');
  });
  it('affiche la sensualité sans la proposer parmi les paramètres tirés au hasard', () => {
    expect(parametres({ intensites: { sensualite: 2 } }, [])).toEqual([{ libelle: 'Sensualité', valeur: 'Moyenne', origine: 'choisi' }]);
    expect(TIRABLES.map((t) => t.cle)).not.toContain('intensites.sensualite');
  });
  it('formate les dates à l’heure de Paris', () => {
    expect(dateHeure('2026-12-04T08:12:00Z')).toBe('04/12/2026 09:12');
    expect(dateHeure('pas une date')).toBe('');
  });
});

describe('configuration', () => {
  it('accepte une adresse de projet et une clé publique', () => {
    expect(lireConfig({ VITE_SUPABASE_URL: 'https://abc.supabase.co/', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x' })).toEqual({
      supabaseUrl: 'https://abc.supabase.co',
      supabaseKey: 'sb_publishable_x',
    });
  });
  it('refuse une clé secrète', () => {
    expect(() => lireConfig({ VITE_SUPABASE_URL: 'https://abc.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_x' })).toThrow(
      ConfigInvalide,
    );
    const charge = btoa(JSON.stringify({ role: 'service_role' })).replace(/=+$/, '');
    expect(() =>
      lireConfig({ VITE_SUPABASE_URL: 'https://abc.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: `e30.${charge}.sig` }),
    ).toThrow(ConfigInvalide);
  });
  it('refuse une configuration absente', () => {
    expect(() => lireConfig({})).toThrow(ConfigInvalide);
  });
});
