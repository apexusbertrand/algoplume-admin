import { decouper } from '../lib/texte';

export function TexteNouvelle({ corps }: { corps: string }) {
  const blocs = decouper(corps);
  return (
    <div className="texte-nouvelle">
      {blocs.map((bloc, i) =>
        bloc.type === 'separateur' ? (
          <p key={i} className="separateur-scene" aria-label="Changement de scène">
            ✻
          </p>
        ) : (
          <p key={i}>
            {bloc.segments.map((s, j) => (s.italique ? <em key={j}>{s.texte}</em> : <span key={j}>{s.texte}</span>))}
          </p>
        ),
      )}
    </div>
  );
}
