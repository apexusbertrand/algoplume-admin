import type { Relecture } from '../api/admin';
import { VERDICTS } from '../lib/libelles';

/** Relecture automatique faite à la génération : verdict, sécurité, remarques avec leurs passages. */
export function RelectureAuto({ relecture }: { relecture: Relecture | null }) {
  if (!relecture) return null;
  const passagesSecurite = relecture.securite?.passages ?? [];
  const remarques = [
    ...(relecture.coherence ?? []).map((c) => ({ type: 'Cohérence', probleme: c.probleme, passage: c.passage })),
    ...(relecture.defauts ?? []).map((d) => ({ type: 'Défaut', probleme: d.defaut, passage: d.passage })),
    ...(relecture.langue ?? []).map((l) => ({ type: 'Langue', probleme: l.probleme, passage: l.passage })),
  ];
  return (
    <section aria-labelledby="titre-relecture">
      <h2 id="titre-relecture">Relecture automatique à la génération</h2>
      <dl className="proprietes">
        <dt>Verdict</dt>
        <dd>{VERDICTS[relecture.verdict ?? ''] ?? relecture.verdict ?? 'Inconnu'}</dd>
        <dt>Problème de sécurité</dt>
        <dd>{relecture.securite?.probleme ? 'Oui' : 'Non'}</dd>
      </dl>
      {passagesSecurite.length > 0 && (
        <ul className="liste-passages">
          {passagesSecurite.map((p, i) => (
            <li key={i}>« {p} »</li>
          ))}
        </ul>
      )}
      {remarques.length > 0 && (
        <ul className="liste-passages">
          {remarques.map((r, i) => (
            <li key={i}>
              {r.type} : {r.probleme}
              {r.passage ? ` (« ${r.passage} »)` : ''}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
