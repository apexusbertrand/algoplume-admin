import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { OptionsNouvelles } from '../api/nouvelles';
import { INDICATEURS, type Croise, type Indicateur, type TableauBord } from '../api/stats';
import { clientNouvelles, clientStats } from '../api/client';
import { Filtres } from '../components/Filtres';
import { Barres, Carte, Courbe, Tuile, type CaseCarte } from '../components/Graphiques';
import { Attente, Erreur } from '../components/Message';
import { useCharge, type Charge } from '../lib/charge';
import { debutPeriode, ecrireFiltres, lireFiltres, type EtatFiltres } from '../lib/filtres';
import { libelleGenre, libelleTag, MOTIFS, TIRABLES } from '../lib/libelles';
import {
  DIMENSIONS_STATS,
  dollars,
  ecart,
  INDICATEURS_LIBELLES,
  jour,
  jourCourt,
  libelleDimension,
  libelleMotifGeneration,
  libelleValeur,
  nombre,
  note,
  ordreValeurs,
  pourcent,
  secondes,
  STATUTS_GENERATION,
  variation,
} from '../lib/stats';

/** Choix du tableau croisé, portés par l'adresse avec les filtres. */
type Choix = { indicateur: Indicateur; lignes: string; colonnes: string | null };
const CLES_DIMENSIONS = DIMENSIONS_STATS.map((d) => d.cle);

function lireChoix(params: URLSearchParams): Choix {
  const indicateur = params.get('indicateur');
  const lignes = params.get('lignes');
  const colonnes = params.get('colonnes');
  const l = lignes && CLES_DIMENSIONS.includes(lignes) ? lignes : 'genre';
  return {
    indicateur: INDICATEURS.includes(indicateur as Indicateur) ? (indicateur as Indicateur) : 'taux_lecture_complete',
    lignes: l,
    colonnes: colonnes && CLES_DIMENSIONS.includes(colonnes) && colonnes !== l ? colonnes : null,
  };
}

function adresse(etat: EtatFiltres, choix: Choix): URLSearchParams {
  const params = ecrireFiltres({ ...etat, tri: null, sens: null, page: 1 });
  if (choix.indicateur !== 'taux_lecture_complete') params.set('indicateur', choix.indicateur);
  if (choix.lignes !== 'genre') params.set('lignes', choix.lignes);
  if (choix.colonnes) params.set('colonnes', choix.colonnes);
  return params;
}

const PERIODES = [
  { jours: 7, libelle: '7 jours' },
  { jours: 30, libelle: '30 jours' },
  { jours: 90, libelle: '90 jours' },
  { jours: 365, libelle: '12 mois' },
];

export function Statistiques() {
  const [params, setParams] = useSearchParams();
  const recherche = params.toString();
  const etat = useMemo(() => lireFiltres(new URLSearchParams(recherche)), [recherche]);
  const choix = useMemo(() => lireChoix(new URLSearchParams(recherche)), [recherche]);
  const filtres = ecrireFiltres({ ...etat, tri: null, sens: null, page: 1 }).toString();
  const [options, setOptions] = useState<OptionsNouvelles>({ modeles: [], versions: [] });

  useEffect(() => {
    let actif = true;
    clientNouvelles.options().then(
      (o) => actif && setOptions(o),
      () => undefined,
    );
    return () => {
      actif = false;
    };
  }, []);

  const tableau = useCharge(filtres, () => clientStats.tableau(new URLSearchParams(filtres)));
  const carteNotes = useCharge(filtres, () => clientStats.croise(new URLSearchParams(filtres), 'note_moyenne', 'genre', 'duree'));
  const cleCroise = `${filtres}|${choix.indicateur}|${choix.lignes}|${choix.colonnes ?? ''}`;
  const croise = useCharge(cleCroise, () =>
    clientStats.croise(new URLSearchParams(filtres), choix.indicateur, choix.lignes, choix.colonnes),
  );

  const naviguer = (e: EtatFiltres, c: Choix = choix) => setParams(adresse(e, c));
  const periodeActive = (j: number) => (j === 30 && !etat.du && !etat.au) || (etat.du === debutPeriode(j) && !etat.au);

  return (
    <>
      <h1>Statistiques</h1>
      <div className="barre-periode" role="group" aria-label="Période">
        {PERIODES.map((p) => (
          <button
            key={p.jours}
            type="button"
            className={periodeActive(p.jours) ? 'filtre filtre-actif' : 'filtre'}
            aria-pressed={periodeActive(p.jours)}
            onClick={() => naviguer({ ...etat, du: p.jours === 30 ? '' : debutPeriode(p.jours), au: '' })}
          >
            {p.libelle}
          </button>
        ))}
        {tableau.etat === 'pret' && (
          <p className="periode-texte">
            Du {jour(tableau.donnees.periode.du)} au {jour(tableau.donnees.periode.au)}, comparé au {jour(tableau.donnees.precedente.du)} –{' '}
            {jour(tableau.donnees.precedente.au)}
          </p>
        )}
      </div>
      <Filtres etat={etat} source={recherche} options={options} appliquer={(e) => naviguer(e)} />
      <p className="note">
        Les filtres portent sur les nouvelles générées dans la période.{' '}
        <Link to={`/nouvelles?${filtres}`}>Voir ces nouvelles dans la liste</Link>
      </p>

      {tableau.etat === 'attente' && <Attente />}
      {tableau.etat === 'erreur' && <Erreur>{tableau.message}</Erreur>}
      {tableau.etat === 'pret' && <Tableau t={tableau.donnees} />}

      <Section titre="Note moyenne par genre et durée">
        <CroiseVue resultat={carteNotes} />
      </Section>

      <Section titre="Tableau croisé">
        <form className="choix-croise" onSubmit={(e) => e.preventDefault()}>
          <label>
            Indicateur
            <select value={choix.indicateur} onChange={(e) => naviguer(etat, { ...choix, indicateur: e.target.value as Indicateur })}>
              {INDICATEURS.map((i) => (
                <option key={i} value={i}>
                  {INDICATEURS_LIBELLES[i].libelle}
                </option>
              ))}
            </select>
          </label>
          <label>
            En lignes
            <select
              value={choix.lignes}
              onChange={(e) =>
                naviguer(etat, { ...choix, lignes: e.target.value, colonnes: choix.colonnes === e.target.value ? null : choix.colonnes })
              }
            >
              {DIMENSIONS_STATS.map((d) => (
                <option key={d.cle} value={d.cle}>
                  {d.libelle}
                </option>
              ))}
            </select>
          </label>
          <label>
            En colonnes
            <select value={choix.colonnes ?? ''} onChange={(e) => naviguer(etat, { ...choix, colonnes: e.target.value || null })}>
              <option value="">Aucune (barres)</option>
              {DIMENSIONS_STATS.filter((d) => d.cle !== choix.lignes).map((d) => (
                <option key={d.cle} value={d.cle}>
                  {d.libelle}
                </option>
              ))}
            </select>
          </label>
        </form>
        <CroiseVue resultat={croise} />
      </Section>
    </>
  );
}

function Section({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="section-stats" aria-label={titre}>
      <h2>{titre}</h2>
      {children}
    </section>
  );
}

function Tableau({ t }: { t: TableauBord }) {
  const c = t.chiffres;
  const a = t.chiffres_precedents;
  const v = (cle: keyof typeof c, enPoints = false) => variation(c[cle], a[cle], enPoints);
  const g = t.generations;
  const s = t.signalements;

  return (
    <>
      <Section titre="Chiffres clés">
        <div className="tuiles">
          <Tuile
            libelle="Nouvelles générées"
            valeur={nombre(c.nouvelles)}
            variation={v('nouvelles')}
            detail={`${nombre(c.ouvertes)} ouvertes`}
          />
          <Tuile libelle="Utilisateurs actifs" valeur={nombre(c.utilisateurs_actifs)} variation={v('utilisateurs_actifs')} />
          <Tuile
            libelle="Lecture complète"
            valeur={pourcent(c.taux_lecture_complete)}
            variation={v('taux_lecture_complete', true)}
            detail="des nouvelles ouvertes"
          />
          <Tuile
            libelle="Abandon"
            valeur={pourcent(c.taux_abandon)}
            variation={v('taux_abandon', true)}
            detail="« Pas pour moi » avant 30 %"
          />
          <Tuile libelle="Note moyenne" valeur={note(c.note_moyenne)} variation={v('note_moyenne')} detail={`${nombre(c.notes)} notes`} />
          <Tuile
            libelle="Coût"
            valeur={dollars(c.cout_usd)}
            variation={v('cout_usd')}
            detail={`${dollars(c.cout_par_nouvelle_usd)} par nouvelle`}
          />
          <Tuile
            libelle="Coût par minute"
            valeur={dollars(c.cout_par_minute_usd)}
            variation={v('cout_par_minute_usd')}
            detail="par minute de lecture demandée"
          />
          <Tuile
            libelle="Écart médian à la longueur"
            valeur={ecart(c.ecart_median_pct)}
            detail={`${pourcent(c.hors_tolerance)} à plus de 10 %`}
          />
          <Tuile
            libelle="Temps de génération"
            valeur={secondes(c.generation_mediane_s)}
            variation={v('generation_mediane_s')}
            detail={`médiane, 95 % en moins de ${secondes(c.generation_p95_s)}`}
          />
          <Tuile libelle="Signalements" valeur={nombre(c.signalements)} variation={v('signalements')} />
        </div>
      </Section>

      <Section titre="Par jour">
        <div className="grille-graphiques">
          <Courbe
            titre="Nouvelles générées"
            points={t.jours.map((j) => ({ x: j.jour, y: j.nouvelles }))}
            format={(x) => nombre(x)}
            libelleX={jour}
            libelleXCourt={jourCourt}
          />
          <Courbe
            titre="Coût (dollars)"
            points={t.jours.map((j) => ({ x: j.jour, y: j.cout_usd }))}
            format={(x) => dollars(x)}
            libelleX={jour}
            libelleXCourt={jourCourt}
          />
          <Courbe
            titre="Utilisateurs actifs"
            points={t.jours.map((j) => ({ x: j.jour, y: j.utilisateurs_actifs }))}
            format={(x) => nombre(x)}
            libelleX={jour}
            libelleXCourt={jourCourt}
          />
        </div>
      </Section>

      <Section titre="Étiquettes des avis">
        <div className="grille-graphiques">
          <Barres
            titre="Étiquettes les plus données"
            barres={t.tags.slice(0, 12).map((x) => ({ cle: x.tag, libelle: libelleTag(x.tag), valeur: x.nombre }))}
            format={nombre}
          />
          <TagsParGenre t={t} />
        </div>
      </Section>

      <Section titre="Paramètres des nouvelles">
        <Parametres t={t} />
      </Section>

      <Section titre="Signalements">
        <div className="tuiles">
          <Tuile libelle="Reçus" valeur={nombre(s.total)} />
          <Tuile libelle="En attente" valeur={nombre(s.en_attente)} />
          <Tuile libelle="Validés" valeur={nombre(s.valides)} />
          <Tuile libelle="Rejetés" valeur={nombre(s.rejetes)} />
          <Tuile libelle="Part validée" valeur={pourcent(s.part_validee)} detail="des signalements traités" />
        </div>
        <Barres
          titre="Motifs"
          barres={s.motifs.map((m) => ({ cle: m.motif, libelle: MOTIFS[m.motif] ?? m.motif, valeur: m.nombre }))}
          format={nombre}
        />
      </Section>

      <Section titre="Générations">
        <div className="tuiles">
          <Tuile libelle="Lancées" valeur={nombre(g.lancees)} />
          <Tuile libelle="Livrées" valeur={nombre(g.livrees)} />
          <Tuile libelle="Bloquées" valeur={nombre(g.bloquees)} />
          <Tuile libelle="Échecs" valeur={nombre(g.echecs)} />
          <Tuile libelle="Annulées" valeur={nombre(g.annulees)} detail={g.en_cours > 0 ? `${nombre(g.en_cours)} en cours` : undefined} />
          <Tuile libelle="Bloquées ou en échec" valeur={pourcent(g.taux_blocage_echec)} />
          <Tuile libelle="Coût sans nouvelle livrée" valeur={dollars(g.cout_sans_nouvelle_usd)} />
        </div>
        <p className="note">
          Toutes les générations lancées dans la période. Seuls les filtres durée, genre, version et lecteur s’y appliquent.
        </p>
        {g.motifs.length > 0 && (
          <table className="tableau tableau-compact">
            <caption>Motifs des blocages et des échecs</caption>
            <thead>
              <tr>
                <th scope="col">Issue</th>
                <th scope="col">Motif</th>
                <th scope="col" className="nombre">
                  Générations
                </th>
              </tr>
            </thead>
            <tbody>
              {g.motifs.map((m) => (
                <tr key={`${m.statut}|${m.motif ?? ''}`}>
                  <td>{STATUTS_GENERATION[m.statut] ?? m.statut}</td>
                  <td>{libelleMotifGeneration(m.motif)}</td>
                  <td className="nombre">{nombre(m.nombre)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>
    </>
  );
}

function TagsParGenre({ t }: { t: TableauBord }) {
  if (t.tags_par_genre.length === 0) return null;
  const tags = t.tags.slice(0, 8).map((x) => x.tag);
  const genres = ordreValeurs(
    'genre',
    t.tags_par_genre.map((x) => x.genre),
  );
  const cases = new Map<string, CaseCarte>();
  for (const x of t.tags_par_genre) cases.set(`${x.genre}\u0000${x.tag}`, { valeur: x.nombre, effectif: x.nombre });
  return (
    <Carte
      titre="Étiquettes par genre"
      lignes={genres}
      colonnes={tags}
      libelleLigne={libelleGenre}
      libelleColonne={libelleTag}
      titreLignes="Genre"
      titreColonnes="Étiquette"
      cases={cases}
      format={nombre}
      minimum={1}
      effectif="avis"
    />
  );
}

function Parametres({ t }: { t: TableauBord }) {
  const groupes = TIRABLES.map((p) => ({
    ...p,
    valeurs: t.parametres.filter((x) => x.parametre === p.cle && x.valeur !== null),
  })).filter((g) => g.valeurs.length > 0);
  if (groupes.length === 0) return <p className="vide">Aucune nouvelle sur la période.</p>;
  return (
    <>
      <p className="note">Nombre de nouvelles par valeur ; l’infobulle dit combien l’ont reçue au hasard.</p>
      <div className="grille-parametres">
        {groupes.map((g) => {
          const ordre = ordreValeurs(
            g.cle,
            g.valeurs.map((x) => x.valeur ?? ''),
          );
          return (
            <Barres
              key={g.cle}
              titre={g.libelle}
              barres={ordre.map((valeur) => {
                const x = g.valeurs.find((y) => y.valeur === valeur);
                const n = x?.nouvelles ?? 0;
                const hasard = x?.hasard ?? 0;
                return {
                  cle: valeur,
                  libelle: libelleValeur(g.cle, valeur),
                  valeur: n,
                  detail: `${nombre(n)} nouvelles, dont ${nombre(hasard)} au hasard (${pourcent(n > 0 ? hasard / n : null)})`,
                };
              })}
              format={nombre}
            />
          );
        })}
      </div>
    </>
  );
}

function CroiseVue({ resultat }: { resultat: Charge<Croise> }) {
  if (resultat.etat === 'attente') return <Attente />;
  if (resultat.etat === 'erreur') return <Erreur>{resultat.message}</Erreur>;
  const r = resultat.donnees;
  const ind = INDICATEURS_LIBELLES[r.indicateur];
  if (r.cellules.length === 0) return <p className="vide">Aucune nouvelle sur la période.</p>;
  const lignes = ordreValeurs(
    r.lignes,
    r.cellules.map((c) => c.ligne),
  );
  const note = `Grisé : moins de ${r.minimum_interpretable} ${ind.effectif}, trop peu pour conclure.`;
  if (!r.colonnes) {
    return (
      <Barres
        titre={`${ind.libelle} par ${libelleDimension(r.lignes).toLowerCase()}`}
        barres={lignes.map((ligne) => {
          const c = r.cellules.find((x) => x.ligne === ligne);
          return {
            cle: ligne,
            libelle: libelleValeur(r.lignes, ligne),
            valeur: c?.valeur ?? null,
            detail: `${nombre(c?.effectif ?? 0)} ${ind.effectif}`,
            attenue: (c?.effectif ?? 0) < r.minimum_interpretable,
          };
        })}
        format={ind.format}
        note={note}
      />
    );
  }
  const colonnes = ordreValeurs(
    r.colonnes,
    r.cellules.map((c) => c.colonne ?? ''),
  );
  const cases = new Map<string, CaseCarte>();
  for (const c of r.cellules) cases.set(`${c.ligne}\u0000${c.colonne ?? ''}`, { valeur: c.valeur, effectif: c.effectif });
  const dimColonnes = r.colonnes;
  return (
    <Carte
      titre={`${ind.libelle} par ${libelleDimension(r.lignes).toLowerCase()} et ${libelleDimension(dimColonnes).toLowerCase()}`}
      lignes={lignes}
      colonnes={colonnes}
      libelleLigne={(v) => libelleValeur(r.lignes, v)}
      libelleColonne={(v) => libelleValeur(dimColonnes, v)}
      titreLignes={libelleDimension(r.lignes)}
      titreColonnes={libelleDimension(dimColonnes)}
      cases={cases}
      format={ind.format}
      minimum={r.minimum_interpretable}
      effectif={ind.effectif}
    />
  );
}
