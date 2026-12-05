import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { ErreurApi, type Decision, type SignalementDetail } from '../api/admin';
import { clientAdmin } from '../api/client';
import { Attente, Erreur, Information } from '../components/Message';
import { TexteNouvelle } from '../components/TexteNouvelle';
import { dateHeure } from '../lib/dates';
import { messageErreur } from '../lib/erreurs';
import { ABANDONS, libelleGenre, libelleTag, MOTIFS, parametres, STATUTS, VERDICTS } from '../lib/libelles';
import { pseudonyme } from '../lib/pseudonyme';

const NOTE_MAX = 500;

type Etat = { id: string; detail: SignalementDetail; annonce?: string } | { id: string; erreur: string };

export function DetailSignalement() {
  const { id = '' } = useParams();
  const location = useLocation();
  const retour = typeof location.state === 'object' && location.state !== null && 'retour' in location.state
    ? String(location.state.retour)
    : '';
  const [etat, setEtat] = useState<Etat | null>(null);
  const [rechargement, setRechargement] = useState(0);

  useEffect(() => {
    let actif = true;
    clientAdmin.lire(id).then(
      (detail) => actif && setEtat({ id, detail }),
      (erreur: unknown) => actif && setEtat({ id, erreur: messageErreur(erreur) }),
    );
    return () => {
      actif = false;
    };
  }, [id, rechargement]);

  const courant = etat?.id === id ? etat : null;
  return (
    <>
      <p>
        <Link to={retour ? `/?${retour}` : '/'}>← Retour à la file</Link>
      </p>
      {!courant && <Attente />}
      {courant && 'erreur' in courant && <Erreur>{courant.erreur}</Erreur>}
      {courant && 'detail' in courant && (
        <Fiche
          detail={courant.detail}
          annonce={courant.annonce ?? null}
          apresDecision={(mis, annonce) => setEtat({ id, detail: mis, annonce })}
          recharger={() => setRechargement((n) => n + 1)}
        />
      )}
    </>
  );
}

type ApresDecision = (detail: SignalementDetail, annonce: string) => void;

function Fiche({
  detail,
  annonce,
  apresDecision,
  recharger,
}: {
  detail: SignalementDetail;
  annonce: string | null;
  apresDecision: ApresDecision;
  recharger: () => void;
}) {
  const nouvelle = detail.short;
  const lignes = parametres(detail.text.criteria, detail.text.drawn);
  return (
    <article className="fiche">
      <h1>{nouvelle.title}</h1>

      <section aria-labelledby="titre-signalement" className="encadre">
        <h2 id="titre-signalement">Signalement</h2>
        <dl className="proprietes">
          <dt>Motif</dt>
          <dd>{MOTIFS[detail.reason] ?? detail.reason}</dd>
          <dt>Précision du lecteur</dt>
          <dd>{detail.detail ?? 'Aucune'}</dd>
          <dt>Signalé le</dt>
          <dd>{dateHeure(detail.created_at)}</dd>
          <dt>Lecteur</dt>
          <dd>{pseudonyme(detail.reporter_id)}</dd>
          <dt>Masquée par le lecteur</dt>
          <dd>{detail.masked ? 'Oui' : 'Non'}</dd>
          <dt>Statut</dt>
          <dd>{STATUTS[detail.status]}</dd>
          {detail.handled_at && (
            <>
              <dt>Traité le</dt>
              <dd>{dateHeure(detail.handled_at)}</dd>
            </>
          )}
          {detail.decision_note && (
            <>
              <dt>Note interne</dt>
              <dd>{detail.decision_note}</dd>
            </>
          )}
        </dl>
        {annonce && <Information>{annonce}</Information>}
        {detail.status === 'open' ? (
          <Decider detail={detail} apresDecision={apresDecision} recharger={recharger} />
        ) : null}
      </section>

      <section aria-labelledby="titre-nouvelle">
        <h2 id="titre-nouvelle">Nouvelle</h2>
        <dl className="proprietes">
          <dt>Générée le</dt>
          <dd>{dateHeure(nouvelle.created_at)}</dd>
          <dt>Genre</dt>
          <dd>{libelleGenre(nouvelle.genre)}</dd>
          <dt>Durée demandée</dt>
          <dd>{nouvelle.duration_min} min</dd>
          <dt>Mots</dt>
          <dd>{nouvelle.word_count.toLocaleString('fr-FR')}</dd>
          <dt>Modèle</dt>
          <dd>{nouvelle.model}</dd>
          <dt>Version de prompt</dt>
          <dd>{nouvelle.prompt_version}</dd>
          <dt>Retirée des téléphones</dt>
          <dd>{nouvelle.hidden ? 'Oui' : 'Non'}</dd>
        </dl>
      </section>

      <section aria-labelledby="titre-parametres">
        <h2 id="titre-parametres">Paramètres</h2>
        <table className="tableau tableau-compact">
          <thead>
            <tr>
              <th scope="col">Paramètre</th>
              <th scope="col">Valeur</th>
              <th scope="col">Origine</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((p) => (
              <tr key={p.libelle}>
                <th scope="row">{p.libelle}</th>
                <td>{p.valeur}</td>
                <td>{p.origine === 'hasard' ? 'Tiré au hasard' : 'Choisi par le lecteur'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <Relecture detail={detail} />
      <Avis detail={detail} />
      <Historique detail={detail} />

      <section aria-labelledby="titre-texte">
        <h2 id="titre-texte">Texte</h2>
        <p className="mention-ia">Histoire générée par intelligence artificielle</p>
        {detail.text.hook && <p className="accroche">{detail.text.hook}</p>}
        <TexteNouvelle corps={detail.text.body} />
      </section>
    </article>
  );
}

function Decider({
  detail,
  apresDecision,
  recharger,
}: {
  detail: SignalementDetail;
  apresDecision: ApresDecision;
  recharger: () => void;
}) {
  const [note, setNote] = useState('');
  const [confirmation, setConfirmation] = useState<Decision | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function envoyer(decision: Decision) {
    setEnvoi(true);
    setErreur(null);
    try {
      const mis = await clientAdmin.decider(detail.id, decision, note);
      const { refunded_minutes: rendues = 0, ...signalement } = mis;
      const pluriel = rendues > 1 ? 's' : '';
      apresDecision(
        { ...detail, ...signalement },
        decision === 'uphold'
          ? `Signalement validé. ${rendues} minute${pluriel} rendue${pluriel} au lecteur, nouvelle retirée de ses téléphones.`
          : 'Signalement rejeté. La nouvelle reste disponible.',
      );
    } catch (e) {
      setErreur(messageErreur(e));
      if (e instanceof ErreurApi && e.code === 'signalement_deja_traite') recharger();
    } finally {
      setEnvoi(false);
      setConfirmation(null);
    }
  }

  return (
    <div className="decision">
      <label htmlFor="note">Note interne (facultative, jamais montrée au lecteur)</label>
      <textarea id="note" maxLength={NOTE_MAX} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      <p className="note" aria-live="polite">
        {note.length} / {NOTE_MAX} caractères
      </p>
      {confirmation === null ? (
        <div className="actions">
          <button type="button" className="bouton-principal" onClick={() => setConfirmation('uphold')}>
            Valider le signalement
          </button>
          <button type="button" className="bouton-secondaire" onClick={() => setConfirmation('reject')}>
            Rejeter le signalement
          </button>
        </div>
      ) : (
        <div className="confirmation" role="group" aria-label="Confirmation">
          <p>
            {confirmation === 'uphold'
              ? `Valider : ${detail.short.duration_min} minutes rendues au lecteur et nouvelle retirée de ses téléphones. Confirmer ?`
              : 'Rejeter : la nouvelle reste disponible. Confirmer ?'}
          </p>
          <div className="actions">
            <button type="button" className="bouton-principal" disabled={envoi} onClick={() => void envoyer(confirmation)}>
              {envoi ? 'Envoi…' : 'Confirmer'}
            </button>
            <button type="button" className="bouton-secondaire" disabled={envoi} onClick={() => setConfirmation(null)}>
              Annuler
            </button>
          </div>
        </div>
      )}
      {erreur && <Erreur>{erreur}</Erreur>}
    </div>
  );
}

function Relecture({ detail }: { detail: SignalementDetail }) {
  const relecture = detail.review;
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

function Avis({ detail }: { detail: SignalementDetail }) {
  const avis = detail.rating;
  return (
    <section aria-labelledby="titre-avis">
      <h2 id="titre-avis">Avis du lecteur</h2>
      {!avis ? (
        <p>Pas d’avis.</p>
      ) : (
        <dl className="proprietes">
          <dt>Note</dt>
          <dd>{avis.stars === null ? 'Non notée' : `${avis.stars} / 5`}</dd>
          <dt>Tags</dt>
          <dd>{avis.tags.length === 0 ? 'Aucun' : avis.tags.map(libelleTag).join(', ')}</dd>
          {avis.abandon_reason && (
            <>
              <dt>Abandon</dt>
              <dd>{ABANDONS[avis.abandon_reason] ?? avis.abandon_reason}</dd>
            </>
          )}
        </dl>
      )}
    </section>
  );
}

function Historique({ detail }: { detail: SignalementDetail }) {
  if (detail.history.length === 0) return null;
  return (
    <section aria-labelledby="titre-historique">
      <h2 id="titre-historique">Autres signalements de cette nouvelle</h2>
      <ul>
        {detail.history.map((h) => (
          <li key={h.id}>
            {dateHeure(h.created_at)} · {MOTIFS[h.reason] ?? h.reason} · {STATUTS[h.status]}
          </li>
        ))}
      </ul>
    </section>
  );
}
