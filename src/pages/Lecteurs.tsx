import type { Lecteurs as DonneesLecteurs } from '../api/stats';
import { clientStats } from '../api/client';
import { Barres, Carte, Courbe, Tuile, type CaseCarte } from '../components/Graphiques';
import { Attente, Erreur } from '../components/Message';
import { useCharge } from '../lib/charge';
import { jour, jourCourt, nombre, pourcent, TIRET, variation } from '../lib/stats';

/** Sous ce nombre d'inscrits, une semaine de cohorte est grisée : un ou deux lecteurs font varier la part de 50 points. */
const MINIMUM_COHORTE = 10;
const SEMAINES_COHORTE = ['0', '1', '2', '3', '4', '5', '6', '7'];

const TRANCHES: Record<string, string> = { '1': '1 nouvelle', '2-3': '2 ou 3', '4-10': '4 à 10', '11+': '11 et plus' };

const UNE_DECIMALE = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

function part(n: number, total: number): number | null {
  return total > 0 ? n / total : null;
}

/** « +27,4 % vs les 30 jours d'avant », ou rien s'il n'y a pas de quoi comparer. */
function evolution(actuel: number, avant: number): string {
  const v = variation(actuel, avant, false);
  if (v === null) return '';
  return v === 'stable' ? ', stable sur les 30 jours d’avant' : `, ${v} vs les 30 jours d’avant`;
}

export function Lecteurs() {
  const lecteurs = useCharge('lecteurs', () => clientStats.lecteurs());
  return (
    <>
      <h1>Lecteurs</h1>
      {lecteurs.etat === 'attente' && <Attente />}
      {lecteurs.etat === 'erreur' && <Erreur>{lecteurs.message}</Erreur>}
      {lecteurs.etat === 'pret' && <Detail d={lecteurs.donnees} />}
    </>
  );
}

function Detail({ d }: { d: DonneesLecteurs }) {
  const { lecteurs: l, abonnes: a, nouvelles: n } = d;
  const parActif = l.actifs_30j > 0 ? n.sur_30j / l.actifs_30j : null;
  const avecNouvelle = d.repartition.reduce((s, r) => s + r.lecteurs, 0);

  const cases = new Map<string, CaseCarte>();
  for (const c of d.cohortes) {
    c.semaines.forEach((valeur, k) => {
      if (valeur !== null) cases.set(`${c.semaine}\u0000${k}`, { valeur, effectif: c.inscrits });
    });
  }

  return (
    <>
      <p className="periode-texte">
        Situation au {jour(d.aujourdhui)}, jours de Paris. Comptes fermés et comptes internes ({nombre(l.comptes_internes)} :
        administrateurs et comptes de test) exclus.
      </p>

      <section className="section-stats" aria-label="Chiffres clés">
        <h2>Chiffres clés</h2>
        <div className="tuiles">
          <Tuile
            libelle="Inscrits"
            valeur={nombre(l.inscrits)}
            detail={`+${nombre(l.inscrits_30j)} sur 30 jours${evolution(l.inscrits_30j, l.inscrits_30j_precedents)}`}
          />
          <Tuile
            libelle="Actifs sur 30 jours"
            valeur={nombre(l.actifs_30j)}
            variation={variation(l.actifs_30j, l.actifs_30j_precedents, false)}
            detail={`${pourcent(part(l.actifs_30j, l.inscrits))} des inscrits, ${nombre(l.actifs_7j)} sur 7 jours`}
          />
          <Tuile
            libelle="Abonnés"
            valeur={nombre(a.total)}
            detail={`${pourcent(part(a.total, l.inscrits))} des inscrits, dont ${nombre(a.essai)} en essai`}
          />
          <Tuile
            libelle="Nouvelles"
            valeur={nombre(n.total)}
            detail={`${nombre(n.sur_30j)} sur 30 jours${evolution(n.sur_30j, n.sur_30j_precedents)}`}
          />
        </div>
        <p className="note">
          Actif : au moins une nouvelle livrée sur les 30 derniers jours (fenêtre glissante, pas le mois civil). Abonné : abonnement en
          cours acheté sur un store, période d’essai comprise ; les achats de test (bac à sable) ne comptent pas.
        </p>
      </section>

      <section className="section-stats" aria-label="Nouvelles par jour">
        <h2>Nouvelles par jour, sur 90 jours</h2>
        <Courbe
          titre="Nouvelles livrées par jour"
          points={d.jours.map((j) => ({ x: j.jour, y: j.nouvelles }))}
          format={(v) => nombre(v)}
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
                    Lecteurs actifs
                  </th>
                  <th scope="col" className="nombre">
                    Inscriptions
                  </th>
                </tr>
              </thead>
              <tbody>
                {d.jours.map((j) => (
                  <tr key={j.jour}>
                    <td>{jour(j.jour)}</td>
                    <td className="nombre">{nombre(j.nouvelles)}</td>
                    <td className="nombre">{nombre(j.actifs)}</td>
                    <td className="nombre">{nombre(j.inscriptions)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          }
        />
        <div className="grille-graphiques">
          <Courbe
            titre="Lecteurs actifs par jour (au moins une nouvelle ce jour-là)"
            points={d.jours.map((j) => ({ x: j.jour, y: j.actifs }))}
            format={(v) => nombre(v)}
            libelleX={jour}
            libelleXCourt={jourCourt}
          />
          <Courbe
            titre="Inscriptions par jour"
            points={d.jours.map((j) => ({ x: j.jour, y: j.inscriptions }))}
            format={(v) => nombre(v)}
            libelleX={jour}
            libelleXCourt={jourCourt}
          />
        </div>
      </section>

      <section className="section-stats" aria-label="Engagement">
        <h2>Engagement</h2>
        <div className="tuiles">
          <Tuile
            libelle="Activation en 7 jours"
            valeur={pourcent(l.activation_7j)}
            detail={`première nouvelle dans la semaine de l’inscription, sur ${nombre(l.activation_7j_effectif)} inscrits des 90 derniers jours`}
          />
          <Tuile
            libelle="Nouvelles par actif"
            valeur={parActif === null ? TIRET : UNE_DECIMALE.format(parActif)}
            detail="sur les 30 derniers jours"
          />
          <Tuile
            libelle="Endormis"
            valeur={nombre(l.endormis)}
            detail={`${pourcent(part(l.endormis, l.avec_nouvelle))} des lecteurs qui ont écrit : aucune nouvelle depuis 30 jours`}
          />
          <Tuile libelle="Comptes fermés" valeur={nombre(l.fermetures_90j)} detail="sur 90 jours" />
        </div>
        <div className="grille-graphiques">
          <Barres
            titre="Lecteurs par nombre de nouvelles depuis l’inscription"
            barres={d.repartition.map((r) => ({
              cle: r.tranche,
              libelle: TRANCHES[r.tranche] ?? r.tranche,
              valeur: r.lecteurs,
              detail: `${pourcent(part(r.lecteurs, avecNouvelle))} des lecteurs qui ont écrit au moins une nouvelle`,
            }))}
            format={nombre}
            note={`${nombre(l.inscrits - l.avec_nouvelle)} inscrits n’ont encore écrit aucune nouvelle.`}
          />
          <Barres
            titre="Abonnés par offre"
            barres={a.par_produit.map((p) => ({ cle: p.produit, libelle: p.produit, valeur: p.nombre }))}
            format={nombre}
            note={`Renouvellement coupé : ${nombre(a.sans_renouvellement)}. Problème de paiement : ${nombre(a.probleme_paiement)}.`}
          />
        </div>
      </section>

      <section className="section-stats" aria-label="Fidélité par semaine d’inscription">
        <h2>Fidélité par semaine d’inscription</h2>
        <Carte
          titre="Part des inscrits de la semaine qui écrivent au moins une nouvelle, semaine après semaine"
          lignes={d.cohortes.map((c) => c.semaine)}
          colonnes={SEMAINES_COHORTE}
          libelleLigne={(s) => {
            const c = d.cohortes.find((x) => x.semaine === s);
            return `Du ${jourCourt(s)} (${nombre(c?.inscrits ?? 0)})`;
          }}
          libelleColonne={(k) => (k === '0' ? 'S0' : `S+${k}`)}
          titreLignes="Inscrits"
          titreColonnes="semaine"
          cases={cases}
          format={pourcent}
          minimum={MINIMUM_COHORTE}
          effectif="inscrits"
          vide="semaine pas encore finie ou aucun inscrit"
        />
        <p className="note">
          S0 est la semaine de l’inscription (du lundi au dimanche), S+1 la suivante, etc. Une case reste vide tant que sa semaine n’est pas
          finie. Une ligne qui baisse peu de S0 à S+7 veut dire que les lecteurs de cette semaine-là reviennent.
        </p>
      </section>
    </>
  );
}
