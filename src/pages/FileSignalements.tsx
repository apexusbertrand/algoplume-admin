import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { FiltreStatut, PageSignalements } from '../api/admin';
import { clientAdmin } from '../api/client';
import { Attente, Erreur } from '../components/Message';
import { dateHeure } from '../lib/dates';
import { messageErreur } from '../lib/erreurs';
import { libelleGenre, MOTIFS, STATUTS } from '../lib/libelles';
import { pseudonyme } from '../lib/pseudonyme';

const PAR_PAGE = 50;
const FILTRES: FiltreStatut[] = ['open', 'upheld', 'rejected', 'all'];

function lireStatut(valeur: string | null): FiltreStatut {
  return FILTRES.find((f) => f === valeur) ?? 'open';
}

function lirePage(valeur: string | null): number {
  const n = Number(valeur);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

type Etat = { cle: string; page: PageSignalements } | { cle: string; erreur: string };

export function FileSignalements() {
  const [params, setParams] = useSearchParams();
  const statut = lireStatut(params.get('statut'));
  const page = lirePage(params.get('page'));
  const cle = `${statut}:${page}`;
  const [etat, setEtat] = useState<Etat | null>(null);

  useEffect(() => {
    let actif = true;
    clientAdmin.lister(statut, PAR_PAGE, (page - 1) * PAR_PAGE).then(
      (resultat) => actif && setEtat({ cle, page: resultat }),
      (erreur: unknown) => actif && setEtat({ cle, erreur: messageErreur(erreur) }),
    );
    return () => {
      actif = false;
    };
  }, [statut, page, cle]);

  function changer(nouveauStatut: FiltreStatut, nouvellePage: number) {
    const suivants = new URLSearchParams();
    if (nouveauStatut !== 'open') suivants.set('statut', nouveauStatut);
    if (nouvellePage > 1) suivants.set('page', String(nouvellePage));
    setParams(suivants);
  }

  const courant = etat?.cle === cle ? etat : null;
  const pages = courant && 'page' in courant ? Math.max(1, Math.ceil(courant.page.total / PAR_PAGE)) : 1;

  return (
    <>
      <h1>Signalements</h1>
      <div className="filtres" role="group" aria-label="Statut des signalements">
        {FILTRES.map((f) => (
          <button
            key={f}
            type="button"
            className={f === statut ? 'filtre filtre-actif' : 'filtre'}
            aria-pressed={f === statut}
            onClick={() => changer(f, 1)}
          >
            {STATUTS[f]}
          </button>
        ))}
      </div>
      {!courant && <Attente />}
      {courant && 'erreur' in courant && <Erreur>{courant.erreur}</Erreur>}
      {courant && 'page' in courant && courant.page.items.length === 0 && (
        <p className="vide">{statut === 'open' ? 'Aucun signalement en attente.' : 'Aucun signalement.'}</p>
      )}
      {courant && 'page' in courant && courant.page.items.length > 0 && (
        <>
          <table className="tableau">
            <caption>
              {courant.page.total} signalement{courant.page.total > 1 ? 's' : ''}
            </caption>
            <thead>
              <tr>
                <th scope="col">Signalé le</th>
                <th scope="col">Motif</th>
                <th scope="col">Nouvelle</th>
                <th scope="col">Genre</th>
                <th scope="col">Durée</th>
                <th scope="col">Lecteur</th>
                <th scope="col">Masquée</th>
                <th scope="col">Statut</th>
              </tr>
            </thead>
            <tbody>
              {courant.page.items.map((s) => (
                <tr key={s.id}>
                  <td>{dateHeure(s.created_at)}</td>
                  <td>{MOTIFS[s.reason] ?? s.reason}</td>
                  <td>
                    <Link to={`/signalements/${s.id}`} state={{ retour: params.toString() }}>
                      {s.short.title}
                    </Link>
                  </td>
                  <td>{libelleGenre(s.short.genre)}</td>
                  <td>{s.short.duration_min} min</td>
                  <td>{pseudonyme(s.reporter_id)}</td>
                  <td>{s.masked ? 'Oui' : 'Non'}</td>
                  <td>{STATUTS[s.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {pages > 1 && (
            <nav className="pagination" aria-label="Pages">
              <button type="button" className="bouton-secondaire" disabled={page <= 1} onClick={() => changer(statut, page - 1)}>
                Page précédente
              </button>
              <span>
                Page {page} sur {pages}
              </span>
              <button
                type="button"
                className="bouton-secondaire"
                disabled={page >= pages}
                onClick={() => changer(statut, page + 1)}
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
