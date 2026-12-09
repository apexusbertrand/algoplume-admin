import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import type { FicheNouvelle as Fiche, LigneNouvelle, Proche, ThemeNouvelle } from '../api/nouvelles';
import { clientNouvelles } from '../api/client';
import { Attente, Erreur } from '../components/Message';
import { RelectureAuto } from '../components/RelectureAuto';
import { TexteNouvelle } from '../components/TexteNouvelle';
import { dateHeure } from '../lib/dates';
import { messageErreur } from '../lib/erreurs';
import { lireFiltres, requeteApi } from '../lib/filtres';
import {
  ABANDONS,
  DUREES_RESSENTIES,
  libelleEtape,
  libelleGenre,
  libelleMotifsTheme,
  libelleTag,
  MOTIFS,
  parametres,
  STATUTS,
} from '../lib/libelles';
import { COMPTE_EFFACE, pseudonyme } from '../lib/pseudonyme';
import type { OrigineListe } from './ListeNouvelles';

type Etat = { id: string; fiche: Fiche } | { id: string; erreur: string };

function lireOrigine(state: unknown): OrigineListe | null {
  if (typeof state !== 'object' || state === null) return null;
  const { liste, position } = state as Record<string, unknown>;
  return typeof liste === 'string' && typeof position === 'number' && Number.isInteger(position) && position >= 0
    ? { liste, position }
    : null;
}

export function FicheNouvelle() {
  const { id = '' } = useParams();
  const location = useLocation();
  const origine = lireOrigine(location.state);
  const [etat, setEtat] = useState<Etat | null>(null);
  const naviguer = useNavigate();

  useEffect(() => {
    let actif = true;
    clientNouvelles.lire(id).then(
      (fiche) => {
        if (!actif) return;
        setEtat({ id: fiche.id, fiche });
        // Ouverte par l'identifiant de sa génération : l'adresse prend celui de la nouvelle.
        if (fiche.id !== id) void naviguer(`/nouvelles/${fiche.id}`, { replace: true });
      },
      (erreur: unknown) => actif && setEtat({ id, erreur: messageErreur(erreur) }),
    );
    return () => {
      actif = false;
    };
  }, [id, naviguer]);

  const courant = etat?.id === id ? etat : null;
  return (
    <>
      <nav className="navigation-fiche" aria-label="Navigation dans la liste">
        <Link to={origine?.liste ? `/nouvelles?${origine.liste}` : '/nouvelles'}>← Retour à la liste</Link>
        {origine && <Voisines id={id} origine={origine} />}
      </nav>
      {!courant && <Attente />}
      {courant && 'erreur' in courant && <Erreur>{courant.erreur}</Erreur>}
      {courant && 'fiche' in courant && <Contenu fiche={courant.fiche} />}
    </>
  );
}

/** Nouvelles précédente et suivante dans la liste filtrée d'où vient l'administrateur. */
function Voisines({ id, origine }: { id: string; origine: OrigineListe }) {
  const cle = `${origine.liste}#${origine.position}`;
  const [voisines, setVoisines] = useState<{ cle: string; precedente: LigneNouvelle | null; suivante: LigneNouvelle | null } | null>(null);

  useEffect(() => {
    let actif = true;
    const debut = Math.max(origine.position - 1, 0);
    const requete = requeteApi(lireFiltres(new URLSearchParams(origine.liste)), 3, debut);
    clientNouvelles.lister(requete).then(
      (page) => {
        const ici = origine.position - debut;
        // La liste a pu changer depuis : sans la nouvelle à sa place, pas de navigation.
        if (!actif || page.items[ici]?.id !== id) return;
        setVoisines({ cle, precedente: ici > 0 ? (page.items[ici - 1] ?? null) : null, suivante: page.items[ici + 1] ?? null });
      },
      () => undefined,
    );
    return () => {
      actif = false;
    };
  }, [id, cle, origine.liste, origine.position]);

  if (!voisines || voisines.cle !== cle) return null;
  return (
    <span className="voisines">
      {voisines.precedente && (
        <Link
          to={`/nouvelles/${voisines.precedente.id}`}
          state={{ liste: origine.liste, position: origine.position - 1 } satisfies OrigineListe}
          rel="prev"
        >
          ← Précédente
        </Link>
      )}
      {voisines.suivante && (
        <Link
          to={`/nouvelles/${voisines.suivante.id}`}
          state={{ liste: origine.liste, position: origine.position + 1 } satisfies OrigineListe}
          rel="next"
        >
          Suivante →
        </Link>
      )}
    </span>
  );
}

const dollars = (v: number | null) =>
  v === null ? '–' : `${v.toLocaleString('fr-FR', { minimumFractionDigits: 4, maximumFractionDigits: 4 })} $`;
const entier = (v: number | null) => (v === null ? '–' : v.toLocaleString('fr-FR'));

function duree(secondes: number | null): string {
  if (secondes === null) return '–';
  const s = Math.round(secondes);
  if (s < 60) return `${s} s`;
  return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
}

function Contenu({ fiche }: { fiche: Fiche }) {
  const g = fiche.generation;
  const [pdf, setPdf] = useState<'pret' | 'en_cours' | 'erreur'>('pret');
  const lignes = parametres(fiche.criteria, fiche.drawn);
  const choisis = lignes.filter((p) => p.origine === 'choisi');
  if (fiche.theme) choisis.push({ libelle: 'Thème libre', valeur: fiche.theme.demande ?? EFFACE, origine: 'choisi' });
  const tires = lignes.filter((p) => p.origine === 'hasard');

  async function telecharger() {
    setPdf('en_cours');
    try {
      // pdf-lib n'est chargé qu'au premier téléchargement.
      const { telechargerPdf } = await import('../lib/pdf');
      await telechargerPdf(fiche);
      setPdf('pret');
    } catch {
      // Rien dans la console : l'erreur pourrait citer un passage du texte.
      setPdf('erreur');
    }
  }

  return (
    <article className="fiche">
      <h1>{fiche.title}</h1>
      <p className="pastilles">
        {fiche.deleted_at && <span className="pastille">Supprimée par le lecteur le {dateHeure(fiche.deleted_at)}</span>}
        {fiche.hidden && <span className="pastille">Retirée des téléphones</span>}
      </p>
      <div className="actions">
        <button type="button" className="bouton-principal" disabled={pdf === 'en_cours'} onClick={() => void telecharger()}>
          {pdf === 'en_cours' ? 'Préparation du PDF…' : 'Télécharger en PDF'}
        </button>
      </div>
      {pdf === 'erreur' && <Erreur>Le PDF n’a pas pu être créé.</Erreur>}

      <Section id="nouvelle" titre="Nouvelle">
        <dl className="proprietes">
          <dt>Identifiant</dt>
          <dd className="identifiant">{fiche.id}</dd>
          <dt>Générée le</dt>
          <dd>{dateHeure(fiche.created_at)}</dd>
          <dt>Genre</dt>
          <dd>{libelleGenre(fiche.genre)}</dd>
          <dt>Durée demandée</dt>
          <dd>{fiche.duration_min} min</dd>
          <dt>Mots</dt>
          <dd>
            {entier(fiche.word_count)} pour {entier(g.target_words)} visés ({g.ecart_pct > 0 ? '+' : ''}
            {g.ecart_pct.toLocaleString('fr-FR')} %)
          </dd>
          <dt>Modèle</dt>
          <dd>{fiche.model}</dd>
          <dt>Version de prompt</dt>
          <dd>{fiche.prompt_version}</dd>
          <dt>Lecteur</dt>
          <dd>
            {fiche.user_id === null ? (
              COMPTE_EFFACE
            ) : (
              <Link to={`/nouvelles?utilisateur=${pseudonyme(fiche.user_id)}`}>{pseudonyme(fiche.user_id)}</Link>
            )}
          </dd>
          <dt>Accord pour la bibliothèque</dt>
          <dd>{fiche.bibliotheque ? 'Oui' : 'Non'}</dd>
          <dt>Marquée comme lue</dt>
          <dd>{fiche.read_at ? dateHeure(fiche.read_at) : 'Non'}</dd>
        </dl>
      </Section>

      <Section id="parametres" titre="Paramètres">
        <div className="deux-colonnes">
          <ListeParametres titre="Choisis par le lecteur" lignes={choisis} />
          <ListeParametres titre="Tirés au hasard" lignes={tires} />
        </div>
        {fiche.theme && <CadrageTheme theme={fiche.theme} />}
      </Section>

      <Section id="generation" titre="Génération">
        <dl className="proprietes">
          <dt>Demandée le</dt>
          <dd>{dateHeure(g.created_at)}</dd>
          <dt>Durée de génération</dt>
          <dd>{duree(g.duree_s)}</dd>
          <dt>Jetons</dt>
          <dd>
            {entier(g.tokens_in)} en entrée, {entier(g.tokens_out)} en sortie
          </dd>
          <dt>Coût</dt>
          <dd>{dollars(g.cost_usd)}</dd>
          <dt>Ajustements de longueur</dt>
          <dd>{g.adjustments}</dd>
          <dt>Corrections</dt>
          <dd>{g.corrections}</dd>
          <dt>Régénérations</dt>
          <dd>{g.regenerations}</dd>
        </dl>
        {g.appels.length > 0 && (
          <table className="tableau tableau-appels">
            <caption>Appels au modèle</caption>
            <thead>
              <tr>
                <th scope="col">Étape</th>
                <th scope="col">Fournisseur</th>
                <th scope="col">Modèle</th>
                <th scope="col">Statut</th>
                <th scope="col">Jetons entrée</th>
                <th scope="col">Jetons sortie</th>
                <th scope="col">Coût</th>
                <th scope="col">Durée</th>
              </tr>
            </thead>
            <tbody>
              {g.appels.map((a, i) => (
                <tr key={i}>
                  <td>{libelleEtape(a.purpose)}</td>
                  <td>{a.provider}</td>
                  <td>{a.model}</td>
                  <td>{a.status}</td>
                  <td>{entier(a.tokens_in)}</td>
                  <td>{entier(a.tokens_out)}</td>
                  <td>{dollars(a.cost_usd)}</td>
                  <td>{duree(a.duree_s)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <RelectureAuto relecture={g.review} />

      <Section id="avis" titre="Avis et lecture">
        {!fiche.rating && !fiche.reading && !fiche.lecture_debut ? (
          <p>Ni avis ni lecture enregistrés.</p>
        ) : (
          <dl className="proprietes">
            {fiche.lecture_debut && (
              <>
                <dt>Commencée le</dt>
                <dd>{dateHeure(fiche.lecture_debut)}</dd>
              </>
            )}
            {fiche.rating && (
              <>
                <dt>Note</dt>
                <dd>{fiche.rating.stars === null ? 'Non notée' : `${fiche.rating.stars} / 5`}</dd>
                <dt>Tags</dt>
                <dd>{fiche.rating.tags.length === 0 ? 'Aucun' : fiche.rating.tags.map(libelleTag).join(', ')}</dd>
                <dt>Durée ressentie</dt>
                <dd>{fiche.rating.duration_feel ? (DUREES_RESSENTIES[fiche.rating.duration_feel] ?? fiche.rating.duration_feel) : '–'}</dd>
                <dt>Commentaire</dt>
                <dd>{fiche.rating.comment ?? 'Aucun'}</dd>
                {fiche.rating.improvement !== undefined && (
                  <>
                    <dt>Autre point à améliorer</dt>
                    <dd>{fiche.rating.improvement ?? 'Aucun'}</dd>
                  </>
                )}
                {fiche.rating.abandoned_at && (
                  <>
                    <dt>Abandonnée le</dt>
                    <dd>
                      {dateHeure(fiche.rating.abandoned_at)}, à {Math.round(fiche.rating.progress * 100)} %
                    </dd>
                    <dt>Raison de l’abandon</dt>
                    <dd>{fiche.rating.abandon_reason ? (ABANDONS[fiche.rating.abandon_reason] ?? fiche.rating.abandon_reason) : '–'}</dd>
                  </>
                )}
              </>
            )}
            {fiche.reading && (
              <>
                <dt>Lue en entier le</dt>
                <dd>{dateHeure(fiche.reading.completed_at)}</dd>
                <dt>Temps de lecture actif</dt>
                <dd>{duree(fiche.reading.active_seconds)}</dd>
                <dt>Vitesse</dt>
                <dd>{Math.round(fiche.reading.words_per_minute)} mots par minute</dd>
              </>
            )}
          </dl>
        )}
      </Section>

      <Section id="signalements" titre="Signalements">
        {fiche.reports.length === 0 ? (
          <p>Aucun signalement.</p>
        ) : (
          <ul>
            {fiche.reports.map((r) => (
              <li key={r.id}>
                <Link to={`/signalements/${r.id}`}>
                  {dateHeure(r.created_at)} · {MOTIFS[r.reason] ?? r.reason}
                </Link>{' '}
                · {STATUTS[r.status]} · {pseudonyme(r.reporter_id)}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Proches id={fiche.id} />

      <Section id="texte" titre="Texte">
        <p className="mention-ia">Histoire générée par intelligence artificielle</p>
        {fiche.hook && <p className="accroche">{fiche.hook}</p>}
        <TexteNouvelle corps={fiche.body} />
      </Section>
    </article>
  );
}

function Section({ id, titre, children }: { id: string; titre: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`titre-${id}`}>
      <h2 id={`titre-${id}`}>{titre}</h2>
      {children}
    </section>
  );
}

const EFFACE = 'Effacé avec le compte';

/** Ce que le cadrage a gardé du thème libre ; tout reste du texte, jamais du HTML. */
function CadrageTheme({ theme }: { theme: ThemeNouvelle }) {
  return (
    <div className="colonne-parametres cadrage-theme">
      <h3>Cadrage du thème libre</h3>
      <dl className="proprietes proprietes-etroites">
        <div className="paire">
          <dt>Retenu</dt>
          <dd>{theme.retenu ?? (theme.demande === null ? EFFACE : 'Rien')}</dd>
        </div>
        <div className="paire">
          <dt>Écarté</dt>
          <dd>{libelleMotifsTheme(theme.motifs_ecartes)}</dd>
        </div>
        {theme.message !== null && (
          <div className="paire">
            <dt>Message au lecteur</dt>
            <dd>{theme.message}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

function ListeParametres({ titre, lignes }: { titre: string; lignes: ReturnType<typeof parametres> }) {
  return (
    <div className="colonne-parametres">
      <h3>{titre}</h3>
      {lignes.length === 0 ? (
        <p className="secondaire">Aucun.</p>
      ) : (
        <dl className="proprietes proprietes-etroites">
          {lignes.map((p) => (
            <div key={p.libelle} className="paire">
              <dt>{p.libelle}</dt>
              <dd>{p.valeur}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/** Nouvelles les plus proches (signature MinHash du texte), les plus semblables d'abord. */
function Proches({ id }: { id: string }) {
  const [proches, setProches] = useState<{ id: string; items: Proche[] } | { id: string; erreur: string } | null>(null);

  useEffect(() => {
    let actif = true;
    clientNouvelles.proches(id).then(
      (items) => actif && setProches({ id, items }),
      (e: unknown) => actif && setProches({ id, erreur: messageErreur(e) }),
    );
    return () => {
      actif = false;
    };
  }, [id]);

  const courant = proches?.id === id ? proches : null;
  return (
    <Section id="proches" titre="Nouvelles proches">
      {!courant && <Attente />}
      {courant && 'erreur' in courant && <Erreur>{courant.erreur}</Erreur>}
      {courant && 'items' in courant && courant.items.length === 0 && <p>Aucune nouvelle proche.</p>}
      {courant && 'items' in courant && courant.items.length > 0 && (
        <ul className="liste-proches">
          {courant.items.map((p) => (
            <li key={p.id}>
              <Link to={`/nouvelles/${p.id}`}>{p.title}</Link> · {libelleGenre(p.genre)} · {p.duration_min} min · {dateHeure(p.created_at)}{' '}
              · similarité {Math.round(p.similarite * 100)} %{p.deleted && <span className="pastille">Supprimée par le lecteur</span>}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
