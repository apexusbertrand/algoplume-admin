import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { LigneNouvelle, OptionsNouvelles, PageNouvelles } from '../api/nouvelles';
import { clientNouvelles } from '../api/client';
import { Extrait } from '../components/Extrait';
import { Filtres } from '../components/Filtres';
import { Attente, Erreur } from '../components/Message';
import { dateHeure } from '../lib/dates';
import { messageErreur } from '../lib/erreurs';
import {
  ecrireFiltres,
  lireFiltres,
  requeteApi,
  sensParDefaut,
  TAILLE_PAGE,
  triEffectif,
  type EtatFiltres,
  type Tri,
} from '../lib/filtres';
import { LECTURES, libelleGenre, LISTES, parametres, STATUTS } from '../lib/libelles';
import { COMPTE_EFFACE, pseudonyme } from '../lib/pseudonyme';

/** État transmis à la fiche : la liste d'origine et la position, pour « précédente / suivante ». */
export type OrigineListe = { liste: string; position: number };

type Resultat = { cle: string; page: PageNouvelles } | { cle: string; erreur: string };

export function ListeNouvelles() {
  const [params, setParams] = useSearchParams();
  const recherche = params.toString();
  const etat = useMemo(() => lireFiltres(new URLSearchParams(recherche)), [recherche]);
  const requete = requeteApi(etat).toString();
  const [resultat, setResultat] = useState<Resultat | null>(null);
  const [options, setOptions] = useState<OptionsNouvelles>({ modeles: [], versions: [] });

  useEffect(() => {
    let actif = true;
    // Sans les options, les filtres modèle et version restent simplement vides.
    clientNouvelles.options().then(
      (o) => actif && setOptions(o),
      () => undefined,
    );
    return () => {
      actif = false;
    };
  }, []);

  useEffect(() => {
    let actif = true;
    clientNouvelles.lister(new URLSearchParams(requete)).then(
      (page) => actif && setResultat({ cle: requete, page }),
      (erreur: unknown) => actif && setResultat({ cle: requete, erreur: messageErreur(erreur) }),
    );
    return () => {
      actif = false;
    };
  }, [requete]);

  function naviguer(suivant: EtatFiltres) {
    setParams(ecrireFiltres(suivant));
  }

  const courant = resultat?.cle === requete ? resultat : null;
  const page = courant && 'page' in courant ? courant.page : null;
  const pages = page ? Math.max(1, Math.ceil(page.total / TAILLE_PAGE)) : 1;

  return (
    <>
      <h1>Nouvelles</h1>
      <Filtres etat={etat} source={recherche} options={options} appliquer={(e) => naviguer({ ...e, page: 1 })} />
      {!courant && <Attente />}
      {courant && 'erreur' in courant && <Erreur>{courant.erreur}</Erreur>}
      {page && page.items.length === 0 && <p className="vide">Aucune nouvelle ne correspond à ces critères.</p>}
      {page && page.items.length > 0 && (
        <>
          <Tableau page={page} etat={etat} recherche={recherche} trier={(tri, sens) => naviguer({ ...etat, tri, sens, page: 1 })} />
          {pages > 1 && (
            <nav className="pagination" aria-label="Pages">
              <button
                type="button"
                className="bouton-secondaire"
                disabled={etat.page <= 1}
                onClick={() => naviguer({ ...etat, page: etat.page - 1 })}
              >
                Page précédente
              </button>
              <span>
                Page {etat.page} sur {pages}
              </span>
              <button
                type="button"
                className="bouton-secondaire"
                disabled={etat.page >= pages}
                onClick={() => naviguer({ ...etat, page: etat.page + 1 })}
              >
                Page suivante
              </button>
            </nav>
          )}
        </>
      )}
    </>
  );
}

const COLONNES: { tri: Tri | null; libelle: string }[] = [
  { tri: 'date', libelle: 'Générée le' },
  { tri: 'titre', libelle: 'Titre' },
  { tri: 'genre', libelle: 'Genre' },
  { tri: 'duree', libelle: 'Durée' },
  { tri: null, libelle: 'Paramètres' },
  { tri: 'mots', libelle: 'Mots' },
  { tri: 'note', libelle: 'Note' },
  { tri: null, libelle: 'Lecture' },
  { tri: null, libelle: 'Signalement' },
  { tri: 'modele', libelle: 'Modèle' },
  { tri: 'version', libelle: 'Version' },
  { tri: null, libelle: 'Lecteur' },
];

function Tableau({
  page,
  etat,
  recherche,
  trier,
}: {
  page: PageNouvelles;
  etat: EtatFiltres;
  recherche: string;
  trier: (tri: Tri, sens: 'asc' | 'desc') => void;
}) {
  const actuel = triEffectif(etat);
  const premier = (etat.page - 1) * TAILLE_PAGE;

  function cliquer(tri: Tri) {
    if (actuel.tri === tri) trier(tri, actuel.sens === 'asc' ? 'desc' : 'asc');
    else trier(tri, sensParDefaut(tri));
  }

  return (
    <div className="defilement-tableau">
      <table className="tableau tableau-nouvelles">
        <caption>
          {page.total.toLocaleString('fr-FR')} nouvelle{page.total > 1 ? 's' : ''}
          {etat.q.trim() && (
            <>
              {' · '}
              {actuel.tri === 'pertinence' ? (
                'triées par pertinence'
              ) : (
                <button type="button" className="bouton-lien" onClick={() => trier('pertinence', 'desc')}>
                  Trier par pertinence
                </button>
              )}
            </>
          )}
          <span className="legende-hasard" aria-hidden="true">
            {' · '}
            <span className="marque-hasard">✻</span> tiré au hasard
          </span>
        </caption>
        <thead>
          <tr>
            {COLONNES.map((c) => {
              const trie = c.tri !== null && actuel.tri === c.tri;
              return (
                <th key={c.libelle} scope="col" aria-sort={trie ? (actuel.sens === 'asc' ? 'ascending' : 'descending') : undefined}>
                  {c.tri === null ? (
                    c.libelle
                  ) : (
                    <button type="button" className="bouton-tri" onClick={() => cliquer(c.tri as Tri)}>
                      {c.libelle}
                      <span aria-hidden="true">{trie ? (actuel.sens === 'asc' ? ' ▲' : ' ▼') : ''}</span>
                    </button>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {page.items.map((n, i) => (
            <Ligne key={n.id} nouvelle={n} origine={{ liste: recherche, position: premier + i }} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ecart(n: LigneNouvelle): string {
  if (n.target_words <= 0) return '';
  const pct = ((n.word_count - n.target_words) * 100) / n.target_words;
  return `${pct > 0 ? '+' : ''}${pct.toLocaleString('fr-FR', { maximumFractionDigits: 0 })}\u00a0%`;
}

function Ligne({ nouvelle: n, origine }: { nouvelle: LigneNouvelle; origine: OrigineListe }) {
  return (
    <tr className={n.deleted ? 'ligne-supprimee' : undefined}>
      <td className="insecable">{dateHeure(n.created_at)}</td>
      <td className="cellule-titre">
        <Link to={`/nouvelles/${n.id}`} state={origine}>
          {n.title}
        </Link>
        {n.deleted && <span className="pastille">Supprimée par le lecteur</span>}
        {n.hidden && <span className="pastille">Retirée des téléphones</span>}
        {n.extrait && <Extrait texte={n.extrait} />}
      </td>
      <td>
        {libelleGenre(n.genre)}
        {n.drawn?.includes('genre') && <MarqueHasard />}
      </td>
      <td>{n.duration_min} min</td>
      <td>
        <ParametresLigne nouvelle={n} />
      </td>
      <td className="insecable">
        {n.word_count.toLocaleString('fr-FR')}
        <br />
        <span className="secondaire">{ecart(n)}</span>
      </td>
      <td>{n.stars === null ? '–' : `${n.stars} / 5`}</td>
      <td>{n.lecture ? LECTURES[n.lecture] : '–'}</td>
      <td>{n.signalement ? STATUTS[n.signalement] : '–'}</td>
      <td className="insecable">{n.model}</td>
      <td className="insecable">{n.prompt_version}</td>
      <td className="insecable">{n.user_id === null ? COMPTE_EFFACE : pseudonyme(n.user_id)}</td>
    </tr>
  );
}

/**
 * Paramètres de génération d'une ligne, hors genre et durée qui ont leur colonne :
 * niveaux puis listes de style, dans l'ordre de l'écran de création. Ceux tirés au hasard sont marqués.
 */
function ParametresLigne({ nouvelle: n }: { nouvelle: LigneNouvelle }) {
  if (!n.criteria) return <>–</>;
  const lignes = parametres(n.criteria, n.drawn ?? []).filter((p) => p.libelle !== 'Durée' && p.libelle !== LISTES[0]?.libelle);
  if (lignes.length === 0) return <>–</>;
  return (
    <ul className="parametres-ligne">
      {lignes.map((p) => (
        <li key={p.libelle}>
          <span className="secondaire">{p.libelle}&nbsp;:</span> {p.valeur}
          {p.origine === 'hasard' && <MarqueHasard />}
        </li>
      ))}
    </ul>
  );
}

/** Repère d'un paramètre tiré au hasard : ✻ à l'écran (légende sous le titre du tableau), mots pour les lecteurs d'écran. */
function MarqueHasard() {
  return (
    <>
      <span className="marque-hasard" aria-hidden="true">
        {'\u00a0✻'}
      </span>
      <span className="visuellement-cache"> (au hasard)</span>
    </>
  );
}
