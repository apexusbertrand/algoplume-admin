import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import type { LigneNouvelle, OptionsNouvelles, PageNouvelles } from '../api/nouvelles';
import { clientNouvelles } from '../api/client';
import { Extrait } from '../components/Extrait';
import { Attente, Erreur } from '../components/Message';
import { dateHeure } from '../lib/dates';
import { messageErreur } from '../lib/erreurs';
import {
  debutPeriode,
  DUREE_MAX,
  DUREE_MIN,
  ecrireFiltres,
  filtresVides,
  lireFiltres,
  NIVEAU_MAX,
  nombreFiltres,
  requeteApi,
  sensParDefaut,
  TAILLE_PAGE,
  triEffectif,
  type EtatFiltres,
  type OuiNon,
  type Plage,
  type Tri,
} from '../lib/filtres';
import { DIMENSIONS, LECTURES, libelleGenre, LISTES, parametres, STATUTS, TIRABLES } from '../lib/libelles';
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

const SIGNALEMENTS: Record<string, string> = {
  aucun: 'Aucun',
  open: STATUTS.open ?? 'En attente',
  upheld: STATUTS.upheld ?? 'Validé',
  rejected: STATUTS.rejected ?? 'Rejeté',
};

/**
 * Recherche et filtres. Les choix restent un brouillon jusqu'à « Appliquer » (ou Entrée dans un
 * champ) : l'adresse, donc la liste, ne change qu'à ce moment. Les raccourcis de période s'appliquent tout de suite.
 */
function Filtres({
  etat,
  source,
  options,
  appliquer,
}: {
  etat: EtatFiltres;
  source: string;
  options: OptionsNouvelles;
  appliquer: (etat: EtatFiltres) => void;
}) {
  // Brouillon lié à l'adresse qui l'a vu naître : une nouvelle adresse le remplace.
  const [brouillon, setBrouillon] = useState<{ source: string; etat: EtatFiltres } | null>(null);
  const b = brouillon?.source === source ? brouillon.etat : etat;
  const modifier = (m: Partial<EtatFiltres>) => setBrouillon({ source, etat: { ...b, ...m } });
  const actifs = nombreFiltres(etat);

  const naviguer = useNavigate();

  function envoyer(e: FormEvent) {
    e.preventDefault();
    // Un identifiant de nouvelle ou de génération ouvre la fiche ; un identifiant de lecteur filtre ses nouvelles.
    const saisie = b.q.trim();
    if (UUID.test(saisie)) {
      void naviguer(`/nouvelles/${saisie.toLowerCase()}`);
      return;
    }
    if (LECTEUR.test(saisie)) {
      appliquer({ ...b, q: '', utilisateur: saisie });
      return;
    }
    appliquer(b);
  }

  const reinitialiser = () => appliquer({ ...filtresVides(), tri: etat.tri === 'pertinence' ? null : etat.tri, sens: etat.sens });

  return (
    <form className="panneau-filtres" role="search" aria-label="Recherche et filtres des nouvelles" onSubmit={envoyer}>
      <div className="barre-recherche">
        <label htmlFor="q">Rechercher dans les titres et les textes</label>
        <p id="aide-q" className="note">
          Ou saisir l’identifiant d’une nouvelle ou de sa génération pour l’ouvrir, ou celui d’un lecteur (U-XXXXXXXX).
        </p>
        <div className="ligne-recherche">
          <input
            id="q"
            type="search"
            aria-describedby="aide-q"
            maxLength={200}
            value={b.q}
            onChange={(e) => modifier({ q: e.target.value })}
          />
          <button type="submit" className="bouton-principal">
            Rechercher
          </button>
        </div>
      </div>

      <details className="details-filtres" open={actifs > 0 || undefined}>
        <summary>Filtres{actifs > 0 ? ` (${actifs} actif${actifs > 1 ? 's' : ''})` : ''}</summary>
        <div className="grille-filtres">
          <Groupe titre="Période (heure de Paris)">
            <div className="deux-champs">
              <Champ id="du" libelle="Du">
                <input id="du" type="date" value={b.du} onChange={(e) => modifier({ du: e.target.value })} />
              </Champ>
              <Champ id="au" libelle="Au">
                <input id="au" type="date" value={b.au} onChange={(e) => modifier({ au: e.target.value })} />
              </Champ>
            </div>
            <div className="raccourcis">
              {[7, 30, 90].map((j) => (
                <button key={j} type="button" className="filtre" onClick={() => appliquer({ ...b, du: debutPeriode(j), au: '' })}>
                  {j} derniers jours
                </button>
              ))}
            </div>
          </Groupe>

          <Groupe titre="Durée demandée (minutes)">
            <div className="deux-champs">
              <Champ id="duree-min" libelle="De">
                <input
                  id="duree-min"
                  type="number"
                  min={DUREE_MIN}
                  max={DUREE_MAX}
                  value={b.duree?.[0] ?? ''}
                  onChange={(e) => modifier({ duree: borne(b.duree, 0, e.target.value, [DUREE_MIN, DUREE_MAX]) })}
                />
              </Champ>
              <Champ id="duree-max" libelle="À">
                <input
                  id="duree-max"
                  type="number"
                  min={DUREE_MIN}
                  max={DUREE_MAX}
                  value={b.duree?.[1] ?? ''}
                  onChange={(e) => modifier({ duree: borne(b.duree, 1, e.target.value, [DUREE_MIN, DUREE_MAX]) })}
                />
              </Champ>
            </div>
          </Groupe>

          <Groupe titre="Genre">
            <Cases nom="genre" valeurs={LISTES[0]?.valeurs ?? {}} cochees={b.genre} changer={(genre) => modifier({ genre })} />
          </Groupe>

          <Groupe titre="Intensités">
            {DIMENSIONS.map((d) => {
              const p = b.intensites[d.cle];
              const changer = (i: 0 | 1, v: string) => {
                const suivante = borne(p ?? null, i, v, [0, NIVEAU_MAX]);
                const autres = Object.entries(b.intensites).filter(([cle]) => cle !== d.cle);
                modifier({ intensites: Object.fromEntries(suivante ? [...autres, [d.cle, suivante]] : autres) });
              };
              return (
                <div key={d.cle} className="ligne-intensite">
                  <span id={`intensite-${d.cle}`}>{d.libelle}</span>
                  <select aria-label={`${d.libelle}, de`} value={p?.[0] ?? ''} onChange={(e) => changer(0, e.target.value)}>
                    <option value="">de…</option>
                    {d.niveaux.map((n, i) => (
                      <option key={i} value={i}>
                        {n}
                      </option>
                    ))}
                  </select>
                  <select aria-label={`${d.libelle}, à`} value={p?.[1] ?? ''} onChange={(e) => changer(1, e.target.value)}>
                    <option value="">à…</option>
                    {d.niveaux.map((n, i) => (
                      <option key={i} value={i}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </Groupe>

          <Groupe titre="Style">
            {LISTES.slice(1).map((l) => (
              <fieldset key={l.cle} className="sous-groupe">
                <legend>{l.libelle}</legend>
                <Cases
                  nom={l.cle}
                  valeurs={l.valeurs}
                  cochees={b.listes[l.cle] ?? []}
                  changer={(v) => modifier({ listes: { ...b.listes, [l.cle]: v } })}
                />
              </fieldset>
            ))}
          </Groupe>

          <Groupe titre="Origine des paramètres">
            <label className="case">
              <input type="checkbox" checked={b.toutHasard} onChange={(e) => modifier({ toutHasard: e.target.checked })} />
              Tous les paramètres tirés au hasard
            </label>
            {TIRABLES.map((t) => {
              const valeur = b.hasard.includes(t.cle) ? 'hasard' : b.choisi.includes(t.cle) ? 'choisi' : '';
              const changer = (v: string) => {
                const hasard = b.hasard.filter((c) => c !== t.cle);
                const choisi = b.choisi.filter((c) => c !== t.cle);
                if (v === 'hasard') hasard.push(t.cle);
                if (v === 'choisi') choisi.push(t.cle);
                modifier({ hasard, choisi });
              };
              return (
                <div key={t.cle} className="ligne-origine">
                  <label htmlFor={`origine-${t.cle}`}>{t.libelle}</label>
                  <select id={`origine-${t.cle}`} value={valeur} onChange={(e) => changer(e.target.value)}>
                    <option value="">Indifférent</option>
                    <option value="choisi">Choisi par le lecteur</option>
                    <option value="hasard">Tiré au hasard</option>
                  </select>
                </div>
              );
            })}
          </Groupe>

          <Groupe titre="Avis et lecture">
            <div className="deux-champs">
              {([0, 1] as const).map((i) => (
                <Champ key={i} id={`note-${i}`} libelle={i === 0 ? 'Note de' : 'à'}>
                  <select
                    id={`note-${i}`}
                    value={b.note?.[i] ?? ''}
                    onChange={(e) => modifier({ note: borne(b.note, i, e.target.value, [1, 5]) })}
                  >
                    <option value="">–</option>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} / 5
                      </option>
                    ))}
                  </select>
                </Champ>
              ))}
            </div>
            <label className="case">
              <input type="checkbox" checked={b.nonNotee} onChange={(e) => modifier({ nonNotee: e.target.checked })} />
              Non notée
            </label>
            <fieldset className="sous-groupe">
              <legend>Lecture</legend>
              <Cases nom="lecture" valeurs={LECTURES} cochees={b.lecture} changer={(lecture) => modifier({ lecture })} />
            </fieldset>
          </Groupe>

          <Groupe titre="Signalement">
            <Cases nom="signalement" valeurs={SIGNALEMENTS} cochees={b.signalement} changer={(signalement) => modifier({ signalement })} />
          </Groupe>

          <Groupe titre="Génération">
            <fieldset className="sous-groupe">
              <legend>Modèle</legend>
              {options.modeles.length === 0 ? (
                <p className="secondaire">Aucun modèle connu.</p>
              ) : (
                <Cases nom="modele" valeurs={identite(options.modeles)} cochees={b.modele} changer={(modele) => modifier({ modele })} />
              )}
            </fieldset>
            <fieldset className="sous-groupe">
              <legend>Version de prompt</legend>
              {options.versions.length === 0 ? (
                <p className="secondaire">Aucune version connue.</p>
              ) : (
                <Cases
                  nom="version"
                  valeurs={identite(options.versions)}
                  cochees={b.version}
                  changer={(version) => modifier({ version })}
                />
              )}
            </fieldset>
            <fieldset className="sous-groupe">
              <legend>Écart aux mots visés (%)</legend>
              <div className="deux-champs">
                <Champ id="ecart-min" libelle="De">
                  <input
                    id="ecart-min"
                    type="number"
                    min={-100}
                    max={1000}
                    step="any"
                    value={b.ecartMin}
                    onChange={(e) => modifier({ ecartMin: e.target.value })}
                  />
                </Champ>
                <Champ id="ecart-max" libelle="À">
                  <input
                    id="ecart-max"
                    type="number"
                    min={-100}
                    max={1000}
                    step="any"
                    value={b.ecartMax}
                    onChange={(e) => modifier({ ecartMax: e.target.value })}
                  />
                </Champ>
              </div>
            </fieldset>
          </Groupe>

          <Groupe titre="Lecteur">
            <Champ id="utilisateur" libelle="Identifiant (U-XXXXXXXX)">
              <input
                id="utilisateur"
                type="text"
                maxLength={10}
                spellCheck={false}
                autoComplete="off"
                value={b.utilisateur}
                onChange={(e) => modifier({ utilisateur: e.target.value })}
              />
            </Champ>
            <ChoixOuiNon
              id="bibliotheque"
              libelle="A donné son accord pour la bibliothèque"
              valeur={b.bibliotheque}
              changer={(bibliotheque) => modifier({ bibliotheque })}
            />
            <ChoixOuiNon
              id="supprimee"
              libelle="Supprimée par le lecteur"
              valeur={b.supprimee}
              changer={(supprimee) => modifier({ supprimee })}
            />
          </Groupe>
        </div>
        <div className="actions">
          <button type="submit" className="bouton-principal">
            Appliquer les filtres
          </button>
          <button type="button" className="bouton-secondaire" onClick={reinitialiser}>
            Réinitialiser
          </button>
        </div>
      </details>
    </form>
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LECTEUR = /^U-[0-9a-f]{8}$/i;

/** Nouvelle plage quand une borne change ; l'autre borne vide prend la valeur extrême. */
function borne(p: Plage | null, index: 0 | 1, valeur: string, limites: Plage): Plage | null {
  const autre = p?.[index === 0 ? 1 : 0];
  if (valeur === '') {
    if (autre === undefined) return null;
    return index === 0 ? [limites[0], autre] : [autre, limites[1]];
  }
  const n = Math.min(limites[1], Math.max(limites[0], Math.trunc(Number(valeur))));
  if (Number.isNaN(n)) return p;
  return index === 0 ? [n, autre ?? limites[1]] : [autre ?? limites[0], n];
}

const identite = (valeurs: string[]) => Object.fromEntries(valeurs.map((v) => [v, v]));

function Groupe({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <fieldset className="groupe-filtres">
      <legend>{titre}</legend>
      {children}
    </fieldset>
  );
}

function Champ({ id, libelle, children }: { id: string; libelle: string; children: ReactNode }) {
  return (
    <div className="champ">
      <label htmlFor={id}>{libelle}</label>
      {children}
    </div>
  );
}

function Cases({
  nom,
  valeurs,
  cochees,
  changer,
}: {
  nom: string;
  valeurs: Record<string, string>;
  cochees: string[];
  changer: (valeurs: string[]) => void;
}) {
  return (
    <div className="cases">
      {Object.entries(valeurs).map(([code, libelle]) => (
        <label key={code} className="case">
          <input
            type="checkbox"
            name={nom}
            value={code}
            checked={cochees.includes(code)}
            onChange={(e) => changer(e.target.checked ? [...cochees, code] : cochees.filter((c) => c !== code))}
          />
          {libelle}
        </label>
      ))}
    </div>
  );
}

function ChoixOuiNon({ id, libelle, valeur, changer }: { id: string; libelle: string; valeur: OuiNon; changer: (v: OuiNon) => void }) {
  return (
    <Champ id={id} libelle={libelle}>
      <select id={id} value={valeur} onChange={(e) => changer(e.target.value as OuiNon)}>
        <option value="">Indifférent</option>
        <option value="oui">Oui</option>
        <option value="non">Non</option>
      </select>
    </Champ>
  );
}
