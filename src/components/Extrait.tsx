/**
 * Extrait renvoyé par la recherche plein texte : les mots trouvés sont entre ⟦ et ⟧.
 * Le texte reste du texte : les repères deviennent des éléments <mark>, rien n'est interprété comme du HTML.
 */
export function decouperExtrait(extrait: string): { texte: string; trouve: boolean }[] {
  const morceaux: { texte: string; trouve: boolean }[] = [];
  let reste = extrait;
  while (reste.length > 0) {
    const debut = reste.indexOf('⟦');
    const fin = debut === -1 ? -1 : reste.indexOf('⟧', debut + 1);
    if (debut === -1 || fin === -1) {
      morceaux.push({ texte: reste.replace(/[⟦⟧]/g, ''), trouve: false });
      break;
    }
    if (debut > 0) morceaux.push({ texte: reste.slice(0, debut).replace(/⟧/g, ''), trouve: false });
    morceaux.push({ texte: reste.slice(debut + 1, fin), trouve: true });
    reste = reste.slice(fin + 1);
  }
  // Le texte cherché est le corps brut : les marques d'italique et de scène (*, ***) n'ont rien à faire dans l'extrait.
  return morceaux.map((m) => ({ ...m, texte: m.texte.replace(/\*+/g, '').replace(/\s+/g, ' ') })).filter((m) => m.texte !== '');
}

export function Extrait({ texte }: { texte: string }) {
  return (
    <p className="extrait">
      {decouperExtrait(texte).map((m, i) => (m.trouve ? <mark key={i}>{m.texte}</mark> : <span key={i}>{m.texte}</span>))}
    </p>
  );
}
