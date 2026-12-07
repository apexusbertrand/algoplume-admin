import { describe, expect, it } from 'vitest';
import { graduations, marche, RAMPE } from '../components/Graphiques';
import { lirePeriode } from '../components/Periode';
import { dollars, ecart, libelleMotifGeneration, libelleValeur, ordreValeurs, pourcent, secondes, variation } from './stats';

// Espaces insécables d'Intl ramenées à des espaces simples pour la lisibilité des attentes.
const s = (texte: string) => texte.replace(/[\u00a0\u202f]/g, ' ');

describe('formats des statistiques', () => {
  it('dollars : quatre décimales seulement sous 0,10 $', () => {
    expect(s(dollars(21.4))).toBe('21,40 $');
    expect(s(dollars(0.62))).toBe('0,62 $');
    expect(s(dollars(0.0519))).toBe('0,0519 $');
    expect(s(dollars(0))).toBe('0,00 $');
    expect(s(dollars(1234.5))).toBe('1 234,50 $');
    expect(dollars(null)).toBe('–');
  });

  it('taux, écarts et durées', () => {
    expect(s(pourcent(0.6914))).toBe('69,1 %');
    expect(s(ecart(-2.5))).toBe('−2,5 %');
    expect(s(ecart(3))).toBe('+3,0 %');
    expect(secondes(42.4)).toBe('42 s');
    expect(secondes(74.5)).toBe('1 min 15 s');
    expect(secondes(120)).toBe('2 min');
  });

  it('variation : relative pour un nombre, en points pour un taux', () => {
    expect(s(variation(412, 380, false) ?? '')).toBe('+8,4 %');
    expect(s(variation(0.69, 0.72, true) ?? '')).toBe('−3,0 pt');
    expect(variation(5, 5, false)).toBe('stable');
    expect(variation(3, 0, false)).toBeNull();
    expect(variation(null, 3, false)).toBeNull();
  });

  it('libellés des valeurs de dimension', () => {
    expect(libelleValeur('genre', 'science_fiction')).toBe('Science-fiction');
    expect(libelleValeur('duree', '6-10')).toBe('6-10 min');
    expect(libelleValeur('intensites.suspense', '3')).toBe('Fort');
    expect(libelleValeur('origine.ton', 'hasard')).toBe('Au hasard');
    expect(libelleValeur('mois', '2026-10')).toBe('oct. 2026');
    expect(libelleValeur('semaine', '2026-S41')).toBe('S41 2026');
    expect(libelleValeur('modele', 'claude-sonnet-5-5')).toBe('claude-sonnet-5-5');
  });

  it('ordre des valeurs : celui de l’app, sinon croissant', () => {
    expect(ordreValeurs('duree', ['16-30', '3-5', '11-15'])).toEqual(['3-5', '11-15', '16-30']);
    expect(ordreValeurs('ton', ['sombre', 'leger', 'inconnu'])).toEqual(['leger', 'sombre', 'inconnu']);
    expect(ordreValeurs('version', ['10', '2', '1'])).toEqual(['1', '2', '10']);
  });

  it('motifs des générations : code d’erreur, sinon étape', () => {
    expect(libelleMotifGeneration('delai_depasse')).toBe('Délai dépassé');
    expect(libelleMotifGeneration('scene:2')).toBe('Scène 2');
    expect(libelleMotifGeneration(null)).toBe('Inconnu');
  });
});

describe('graphiques', () => {
  it('graduations rondes en quatre intervalles', () => {
    expect(graduations(17)).toEqual([0, 5, 10, 15, 20]);
    expect(graduations(0.93)).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(graduations(0)).toEqual([0, 1]);
  });

  it('marche de la rampe : du plus clair au plus fort, bornes comprises', () => {
    expect(marche(3, 3, 4)).toBe(0);
    expect(marche(4, 3, 4)).toBe(RAMPE.length - 1);
    expect(marche(3.5, 3, 4)).toBe(2);
    expect(marche(7, 7, 7)).toBe(RAMPE.length - 1);
  });
});

describe('période des pages qualité et coûts', () => {
  const maintenant = new Date('2026-12-07T10:00:00Z');

  it('30 derniers jours par défaut, bornes remises dans l’ordre', () => {
    expect(lirePeriode(new URLSearchParams(), maintenant)).toEqual({ du: '2026-11-08', au: '2026-12-07' });
    expect(lirePeriode(new URLSearchParams('du=2026-12-01&au=2026-11-01'), maintenant)).toEqual({ du: '2026-11-01', au: '2026-12-01' });
    expect(lirePeriode(new URLSearchParams('du=hier'), maintenant)).toEqual({ du: '2026-11-08', au: '2026-12-07' });
  });
});
