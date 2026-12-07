import { useSearchParams } from 'react-router';
import { AXES, type Axe, type Comparaison, type Metriques, type Qualite as DonneesQualite } from '../api/stats';
import { clientStats } from '../api/client';
import { Barres, Carte, type CaseCarte } from '../components/Graphiques';
import { Attente, Erreur } from '../components/Message';
import { BarrePeriode, lirePeriode } from '../components/Periode';
import { useCharge } from '../lib/charge';
import { dateHeure } from '../lib/dates';
import { jour, libelleValeur, nombre, note, ordreValeurs, ORIGINES_VERSION, pourcent, RECOMMANDATIONS } from '../lib/stats';

const LIBELLES_AXES: Record<Axe, string> = {
  version: 'Version de la charte',
  genre: 'Genre',
  duree: 'Durée',
  version_genre: 'Version et genre',
  version_duree: 'Version et durée',
};

/** Score : 0,5 × note ramenée à 0-1 + 0,4 × lecture complète + 0,1 × export PDF. */
const score = (v: number | null) => note(v);

export function Qualite() {
  const [params, setParams] = useSearchParams();
  const { du, au } = lirePeriode(params);
  const lu = params.get('axe');
  const axe: Axe = AXES.includes(lu as Axe) ? (lu as Axe) : 'version';
  const qualite = useCharge(`${du}|${au}|${axe}`, () => clientStats.qualite(du, au, axe));
  const comparaison = useCharge('comparaison', () => clientStats.comparaison());

  const naviguer = (d: string, a: string, x: Axe) => {
    const suivant = new URLSearchParams({ du: d, au: a });
    if (x !== 'version') suivant.set('axe', x);
    setParams(suivant);
  };

  return (
    <>
      <h1>Qualité</h1>

      <section className="section-stats" aria-label="Test A/B">
        <h2>Test A/B de la charte d’écriture</h2>
        {comparaison.etat === 'attente' && <Attente />}
        {comparaison.etat === 'erreur' && <Erreur>{comparaison.message}</Erreur>}
        {comparaison.etat === 'pret' && <TestAB c={comparaison.donnees} />}
      </section>

      <section className="section-stats" aria-label="Qualité par cellule">
        <h2>Qualité des nouvelles écrites dans la période</h2>
        <BarrePeriode du={du} au={au} changer={(d, a) => naviguer(d, a, axe)} />
        <div className="filtres" role="group" aria-label="Regrouper par">
          {AXES.map((x) => (
            <button
              key={x}
              type="button"
              className={x === axe ? 'filtre filtre-actif' : 'filtre'}
              aria-pressed={x === axe}
              onClick={() => naviguer(du, au, x)}
            >
              {LIBELLES_AXES[x]}
            </button>
          ))}
        </div>
        {qualite.etat === 'attente' && <Attente />}
        {qualite.etat === 'erreur' && <Erreur>{qualite.message}</Erreur>}
        {qualite.etat === 'pret' && <Cellules q={qualite.donnees} />}
      </section>
    </>
  );
}

function TestAB({ c }: { c: Comparaison }) {
  if (!c.test_en_cours) {
    return (
      <p>
        Aucun test en cours.{' '}
        {c.active
          ? `Version active : ${c.active.numero} (${ORIGINES_VERSION[c.active.origine] ?? c.active.origine})${
              c.active.active_le ? `, depuis le ${dateHeure(c.active.active_le)}` : ''
            }.`
          : 'Aucune version active.'}
      </p>
    );
  }
  const lignes: { libelle: string; valeur: (m: Metriques) => string }[] = [
    { libelle: 'Nouvelles livrées', valeur: (m) => nombre(m.livrees) },
    { libelle: 'Ouvertes', valeur: (m) => nombre(m.ouvertes) },
    { libelle: 'Notées', valeur: (m) => nombre(m.notees) },
    { libelle: 'Note moyenne', valeur: (m) => note(m.note_moyenne) },
    { libelle: 'Lecture complète', valeur: (m) => pourcent(m.taux_lecture_complete) },
    { libelle: 'Abandon', valeur: (m) => pourcent(m.taux_abandon) },
    { libelle: 'Export PDF', valeur: (m) => pourcent(m.taux_export) },
    { libelle: 'Signalement', valeur: (m) => pourcent(m.taux_signalement) },
    { libelle: 'Score moyen', valeur: (m) => score(m.score_moyen) },
  ];
  const progression = c.progression_score;
  return (
    <>
      <p>
        Depuis le {dateHeure(c.depuis)}, la version {c.challenger.numero} reçoit {pourcent(c.challenger.part_trafic)} des commandes, la
        version active {c.active.numero} le reste.
      </p>
      <table className="tableau tableau-compact">
        <thead>
          <tr>
            <th scope="col">Indicateur</th>
            <th scope="col" className="nombre">
              Active (version {c.active.numero})
            </th>
            <th scope="col" className="nombre">
              Challenger (version {c.challenger.numero})
            </th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => (
            <tr key={l.libelle}>
              <th scope="row">{l.libelle}</th>
              <td className="nombre">{c.active.metriques ? l.valeur(c.active.metriques) : '–'}</td>
              <td className="nombre">{c.challenger.metriques ? l.valeur(c.challenger.metriques) : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="proprietes">
        <dt>Progression du score</dt>
        <dd>{progression === null ? '–' : `${progression >= 0 ? '+' : '−'}${pourcent(Math.abs(progression))}`}</dd>
        <dt>Test terminé</dt>
        <dd>{c.test_termine ? 'Oui' : 'Non'}</dd>
        <dt>Recommandation</dt>
        <dd>{RECOMMANDATIONS[c.recommandation] ?? c.recommandation}</dd>
      </dl>
      <p className="note">La décision reste manuelle.</p>
    </>
  );
}

function libelleCellule(axe: Axe, m: Metriques): string {
  const parties: string[] = [];
  if (axe.startsWith('version')) parties.push(`Version ${m.version ?? '?'}`);
  if (axe.endsWith('genre')) parties.push(libelleValeur('genre', m.genre ?? ''));
  if (axe.endsWith('duree')) parties.push(libelleValeur('duree', m.duree ?? ''));
  return parties.join(' · ');
}

function Cellules({ q }: { q: DonneesQualite }) {
  if (q.cellules.length === 0) return <p className="vide">Aucune nouvelle écrite dans la période.</p>;
  const croisee = q.axe === 'version_genre' || q.axe === 'version_duree';
  const dimension = q.axe.endsWith('genre') ? 'genre' : 'duree';
  const cle = (m: Metriques) => [m.version, m.genre, m.duree].join('|');
  const versions = ordreValeurs(
    'version',
    q.cellules.map((m) => m.version ?? ''),
  );
  const valeurs = ordreValeurs(
    dimension,
    q.cellules.map((m) => m[dimension] ?? ''),
  );
  const cellules = [...q.cellules].sort(
    (a, b) =>
      versions.indexOf(a.version ?? '') - versions.indexOf(b.version ?? '') ||
      valeurs.indexOf(a[dimension] ?? '') - valeurs.indexOf(b[dimension] ?? ''),
  );
  const note_ = `Grisé : moins de ${q.minimum_interpretable} nouvelles ouvertes, trop peu pour conclure.`;

  let graphique;
  if (croisee) {
    const cases = new Map<string, CaseCarte>();
    for (const m of cellules) cases.set(`${m.version ?? ''}\u0000${m[dimension] ?? ''}`, { valeur: m.score_moyen, effectif: m.ouvertes });
    graphique = (
      <Carte
        titre={`Score moyen par version et ${dimension === 'genre' ? 'genre' : 'durée'}`}
        lignes={versions}
        colonnes={valeurs}
        libelleLigne={(v) => `Version ${v}`}
        libelleColonne={(v) => libelleValeur(dimension, v)}
        titreLignes="Version"
        titreColonnes={dimension === 'genre' ? 'Genre' : 'Durée'}
        cases={cases}
        format={score}
        minimum={q.minimum_interpretable}
        effectif="nouvelles ouvertes"
      />
    );
  } else {
    graphique = (
      <Barres
        titre={`Score moyen par ${LIBELLES_AXES[q.axe].toLowerCase()}`}
        barres={cellules.map((m) => ({
          cle: cle(m),
          libelle: libelleCellule(q.axe, m),
          valeur: m.score_moyen,
          detail: `${nombre(m.ouvertes)} nouvelles ouvertes`,
          attenue: !m.interpretable,
        }))}
        format={score}
        note={note_}
      />
    );
  }

  return (
    <>
      <p className="note">
        Du {jour(q.depuis)} au {jour(q.jusqu)}. Score d’une nouvelle ouverte : 0,5 × note ramenée de 0 à 1, plus 0,4 si elle est lue en
        entier, plus 0,1 si elle est exportée en PDF.
      </p>
      {graphique}
      <div className="defilement">
        <table className="tableau">
          <caption>Indicateurs par {LIBELLES_AXES[q.axe].toLowerCase()}</caption>
          <thead>
            <tr>
              <th scope="col">{LIBELLES_AXES[q.axe]}</th>
              <th scope="col" className="nombre">
                Livrées
              </th>
              <th scope="col" className="nombre">
                Ouvertes
              </th>
              <th scope="col" className="nombre">
                Notées
              </th>
              <th scope="col" className="nombre">
                Note
              </th>
              <th scope="col" className="nombre">
                Lecture complète
              </th>
              <th scope="col" className="nombre">
                Abandon
              </th>
              <th scope="col" className="nombre">
                Export PDF
              </th>
              <th scope="col" className="nombre">
                Signalement
              </th>
              <th scope="col" className="nombre">
                Score
              </th>
            </tr>
          </thead>
          <tbody>
            {cellules.map((m) => (
              <tr key={cle(m)} className={m.interpretable ? undefined : 'ligne-peu-fiable'}>
                <th scope="row">
                  {libelleCellule(q.axe, m)}
                  {!m.interpretable && <span className="mention-peu-fiable"> peu fiable</span>}
                </th>
                <td className="nombre">{nombre(m.livrees)}</td>
                <td className="nombre">{nombre(m.ouvertes)}</td>
                <td className="nombre">{nombre(m.notees)}</td>
                <td className="nombre">{note(m.note_moyenne)}</td>
                <td className="nombre">{pourcent(m.taux_lecture_complete)}</td>
                <td className="nombre">{pourcent(m.taux_abandon)}</td>
                <td className="nombre">{pourcent(m.taux_export)}</td>
                <td className="nombre">{pourcent(m.taux_signalement)}</td>
                <td className="nombre">{score(m.score_moyen)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {croisee && <p className="note">{note_}</p>}
    </>
  );
}
