/**
 * Période des pages Qualité et Coûts, portée par l'adresse (`du`, `au`, jours de Paris compris).
 * Sans période dans l'adresse : les 30 derniers jours.
 */
import { useState, type FormEvent } from 'react';
import { aujourdhuiParis, debutPeriode } from '../lib/filtres';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const RACCOURCIS = [7, 30, 90];

export function lirePeriode(params: URLSearchParams, maintenant = new Date()): { du: string; au: string } {
  const au = DATE.test(params.get('au') ?? '') ? (params.get('au') as string) : aujourdhuiParis(maintenant);
  const du = DATE.test(params.get('du') ?? '') ? (params.get('du') as string) : debutPeriode(30, maintenant);
  return du <= au ? { du, au } : { du: au, au: du };
}

export function BarrePeriode({ du, au, changer }: { du: string; au: string; changer: (du: string, au: string) => void }) {
  const [saisie, setSaisie] = useState<{ source: string; du: string; au: string } | null>(null);
  const source = `${du}|${au}`;
  const s = saisie?.source === source ? saisie : { source, du, au };
  const aujourdhui = aujourdhuiParis();

  function envoyer(e: FormEvent) {
    e.preventDefault();
    if (DATE.test(s.du) && DATE.test(s.au)) changer(s.du, s.au);
  }

  return (
    <form className="barre-periode" aria-label="Période" onSubmit={envoyer}>
      {RACCOURCIS.map((j) => {
        const actif = au === aujourdhui && du === debutPeriode(j);
        return (
          <button
            key={j}
            type="button"
            className={actif ? 'filtre filtre-actif' : 'filtre'}
            aria-pressed={actif}
            onClick={() => changer(debutPeriode(j), aujourdhui)}
          >
            {j} jours
          </button>
        );
      })}
      <label>
        Du
        <input type="date" value={s.du} onChange={(e) => setSaisie({ ...s, du: e.target.value })} />
      </label>
      <label>
        Au
        <input type="date" value={s.au} onChange={(e) => setSaisie({ ...s, au: e.target.value })} />
      </label>
      <button type="submit" className="bouton-secondaire">
        Afficher
      </button>
    </form>
  );
}
