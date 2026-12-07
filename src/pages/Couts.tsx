import { Link, useSearchParams } from 'react-router';
import type { Couts as DonneesCouts } from '../api/stats';
import { clientStats } from '../api/client';
import { Barres, Courbe, Tuile } from '../components/Graphiques';
import { Attente, Erreur } from '../components/Message';
import { BarrePeriode, lirePeriode } from '../components/Periode';
import { useCharge } from '../lib/charge';
import { dateHeure } from '../lib/dates';
import { COMPTE_EFFACE, pseudonyme } from '../lib/pseudonyme';
import { ALERTES, dollars, jour, jourCourt, libelleValeur, nombre } from '../lib/stats';

export function Couts() {
  const [params, setParams] = useSearchParams();
  const { du, au } = lirePeriode(params);
  const couts = useCharge(`${du}|${au}`, () => clientStats.couts(du, au));

  return (
    <>
      <h1>Coûts</h1>
      <BarrePeriode du={du} au={au} changer={(d, a) => setParams(new URLSearchParams({ du: d, au: a }))} />
      {couts.etat === 'attente' && <Attente />}
      {couts.etat === 'erreur' && <Erreur>{couts.message}</Erreur>}
      {couts.etat === 'pret' && <Detail c={couts.donnees} />}
    </>
  );
}

function Detail({ c }: { c: DonneesCouts }) {
  const jours = c.par_jour.length;
  const nouvelles = c.par_nouvelle.reduce((s, x) => s + x.nouvelles, 0);
  const coutNouvelles = c.par_jour.reduce((s, x) => s + x.nouvelles_usd, 0);
  const coutTaches = c.par_jour.reduce((s, x) => s + x.taches_usd, 0);
  const appels = c.par_jour.reduce((s, x) => s + x.appels, 0);

  return (
    <>
      <p className="periode-texte">
        Du {jour(c.depuis)} au {jour(c.jusqu)}. Montants en dollars, tels que facturés par les fournisseurs.
      </p>
      <section className="section-stats" aria-label="Chiffres clés">
        <h2>Chiffres clés</h2>
        <div className="tuiles">
          <Tuile libelle="Total" valeur={dollars(c.total_usd)} detail={`${nombre(appels)} appels au modèle`} />
          <Tuile libelle="Moyenne par jour" valeur={dollars(jours > 0 ? c.total_usd / jours : null)} />
          <Tuile libelle="Nouvelles" valeur={dollars(coutNouvelles)} detail={`${nombre(nouvelles)} nouvelles livrées`} />
          <Tuile libelle="Tâches" valeur={dollars(coutTaches)} detail="optimiseur et contrôles de sécurité" />
        </div>
        <p className="note">
          Seuils d’alerte : {dollars(c.seuils.jour_usd)} par jour pour le service, {dollars(c.seuils.compte_usd)} par jour pour un compte,{' '}
          {dollars(c.seuils.taches_semaine_usd)} par semaine pour les tâches. Réglés en euros, convertis à {nombre(c.taux_usd_eur)} € pour 1
          $.
        </p>
      </section>

      <section className="section-stats" aria-label="Par jour">
        <h2>Par jour</h2>
        <Courbe
          titre="Coût total par jour"
          points={c.par_jour.map((j) => ({ x: j.jour, y: j.cout_usd }))}
          format={(x) => dollars(x)}
          libelleX={jour}
          libelleXCourt={jourCourt}
          tableau={
            <table className="tableau tableau-compact">
              <thead>
                <tr>
                  <th scope="col">Jour</th>
                  <th scope="col" className="nombre">
                    Nouvelles
                  </th>
                  <th scope="col" className="nombre">
                    Tâches
                  </th>
                  <th scope="col" className="nombre">
                    Total
                  </th>
                  <th scope="col" className="nombre">
                    Appels
                  </th>
                </tr>
              </thead>
              <tbody>
                {c.par_jour.map((j) => (
                  <tr key={j.jour}>
                    <td>{jour(j.jour)}</td>
                    <td className="nombre">{dollars(j.nouvelles_usd)}</td>
                    <td className="nombre">{dollars(j.taches_usd)}</td>
                    <td className="nombre">{dollars(j.cout_usd)}</td>
                    <td className="nombre">{nombre(j.appels)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          }
        />
      </section>

      <section className="section-stats" aria-label="Par durée et par modèle">
        <h2>Par durée et par modèle</h2>
        <div className="grille-graphiques">
          <Barres
            titre="Coût moyen d’une nouvelle, par durée"
            barres={c.par_nouvelle.map((x) => ({
              cle: x.duree,
              libelle: libelleValeur('duree', x.duree),
              valeur: x.cout_moyen_usd,
              detail: `${nombre(x.nouvelles)} nouvelles, la plus chère à ${dollars(x.cout_max_usd)}`,
            }))}
            format={dollars}
          />
          <Barres
            titre="Coût par modèle"
            barres={[...c.par_modele]
              .sort((a, b) => b.cout_usd - a.cout_usd)
              .map((x) => ({ cle: x.modele, libelle: x.modele, valeur: x.cout_usd, detail: `${nombre(x.appels)} appels` }))}
            format={dollars}
          />
        </div>
      </section>

      <section className="section-stats" aria-label="Comptes les plus coûteux">
        <h2>Comptes les plus coûteux</h2>
        {c.par_compte.length === 0 ? (
          <p className="vide">Aucune commande sur la période.</p>
        ) : (
          <table className="tableau tableau-compact">
            <thead>
              <tr>
                <th scope="col">Lecteur</th>
                <th scope="col" className="nombre">
                  Commandes
                </th>
                <th scope="col" className="nombre">
                  Coût
                </th>
              </tr>
            </thead>
            <tbody>
              {c.par_compte.map((x, i) => (
                <tr key={x.user_id ?? `efface-${i}`}>
                  <td>
                    {x.user_id ? (
                      <Link to={`/nouvelles?utilisateur=${pseudonyme(x.user_id)}`}>{pseudonyme(x.user_id)}</Link>
                    ) : (
                      COMPTE_EFFACE
                    )}
                  </td>
                  <td className="nombre">{nombre(x.commandes)}</td>
                  <td className="nombre">{dollars(x.cout_usd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="section-stats" aria-label="Alertes envoyées">
        <h2>Alertes envoyées</h2>
        {c.alertes.length === 0 ? (
          <p className="vide">Aucune alerte sur la période.</p>
        ) : (
          <table className="tableau">
            <thead>
              <tr>
                <th scope="col">Alerte</th>
                <th scope="col">Jour</th>
                <th scope="col">Lecteur</th>
                <th scope="col" className="nombre">
                  Montant
                </th>
                <th scope="col" className="nombre">
                  Seuil
                </th>
                <th scope="col">Envoyée le</th>
              </tr>
            </thead>
            <tbody>
              {c.alertes.map((a, i) => (
                <tr key={`${a.type}|${a.jour}|${a.user_id ?? ''}|${i}`}>
                  <td>{ALERTES[a.type] ?? a.type}</td>
                  <td>{jour(a.jour)}</td>
                  <td>{a.user_id ? pseudonyme(a.user_id) : a.type === 'compte' ? COMPTE_EFFACE : '–'}</td>
                  <td className="nombre">{dollars(a.montant_usd)}</td>
                  <td className="nombre">{dollars(a.seuil_usd)}</td>
                  <td>{a.notifiee_le ? dateHeure(a.notifiee_le) : 'Pas encore'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
