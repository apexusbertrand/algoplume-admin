/**
 * Corps d'une nouvelle : markdown restreint de la spec (paragraphes, dialogues, italique,
 * séparateur de scène `***`). Rien d'autre n'est interprété : aucun HTML n'est produit à partir
 * du texte, le rendu passe par des éléments React.
 */

export type Segment = { texte: string; italique: boolean };

export type Bloc = { type: 'paragraphe'; segments: Segment[] } | { type: 'separateur' };

const SEPARATEUR = /^\s*(\*\s*){3,}\s*$/;
const ITALIQUE = /\*([^*\n]+)\*|_([^_\n]+)_/g;

export function decouper(corps: string): Bloc[] {
  const blocs: Bloc[] = [];
  for (const ligne of corps.replace(/\r\n?/g, '\n').split('\n')) {
    if (ligne.trim() === '') continue;
    if (SEPARATEUR.test(ligne)) {
      if (blocs.length > 0 && blocs[blocs.length - 1]?.type !== 'separateur') blocs.push({ type: 'separateur' });
      continue;
    }
    blocs.push({ type: 'paragraphe', segments: segments(ligne.trim()) });
  }
  if (blocs[blocs.length - 1]?.type === 'separateur') blocs.pop();
  return blocs;
}

function segments(ligne: string): Segment[] {
  const resultat: Segment[] = [];
  let position = 0;
  for (const m of ligne.matchAll(ITALIQUE)) {
    const debut = m.index;
    if (debut > position) resultat.push({ texte: ligne.slice(position, debut), italique: false });
    resultat.push({ texte: m[1] ?? m[2] ?? '', italique: true });
    position = debut + m[0].length;
  }
  if (position < ligne.length) resultat.push({ texte: ligne.slice(position), italique: false });
  return resultat;
}
