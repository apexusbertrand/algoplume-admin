/**
 * Graphiques des statistiques, en SVG et HTML simples : chiffre clé, courbe par jour, barres
 * classées, carte de chaleur. Une seule teinte (l'or) pour une série ; une rampe de cinq ors
 * pour l'intensité. Chaque graphique a sa vue en tableau et une infobulle au survol ou au clavier.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';

/** Rampe validée sur la surface sombre (#1b2347), du plus faible au plus fort. */
export const RAMPE = ['#695948', '#8a6f49', '#ab8649', '#c99b4a', '#e8b04a'];
/** Sur les deux premières marches le texte est clair, sur les trois suivantes il est foncé. */
const TEXTE_RAMPE = ['#f2eadb', '#f2eadb', '#11162e', '#11162e', '#11162e'];

export function Tuile({
  libelle,
  valeur,
  detail,
  variation,
}: {
  libelle: string;
  valeur: string;
  detail?: ReactNode;
  variation?: string | null;
}) {
  return (
    <div className="tuile">
      <p className="tuile-libelle">{libelle}</p>
      <p className="tuile-valeur">{valeur}</p>
      {variation && (
        <p className="tuile-variation">
          {variation === 'stable' ? 'Stable' : variation} <span className="visuellement-cache">par rapport à la </span>
          <span aria-hidden="true">vs </span>période précédente
        </p>
      )}
      {detail && <p className="tuile-detail">{detail}</p>}
    </div>
  );
}

function useLargeur(defaut = 640) {
  const ref = useRef<HTMLDivElement>(null);
  const [largeur, setLargeur] = useState(defaut);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observateur = new ResizeObserver(([entree]) => {
      if (entree) setLargeur(Math.max(240, Math.round(entree.contentRect.width)));
    });
    observateur.observe(element);
    return () => observateur.disconnect();
  }, []);
  return { ref, largeur };
}

/** Maximum « rond » de l'axe et ses graduations (quatre intervalles). */
export function graduations(max: number): number[] {
  if (!(max > 0)) return [0, 1];
  const brut = max / 4;
  const puissance = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 2.5, 5, 10].map((m) => m * puissance).find((p) => p >= brut) ?? brut;
  return [0, 1, 2, 3, 4].map((i) => Number((i * pas).toPrecision(6)));
}

export type Point = { x: string; y: number };

/**
 * Courbe d'une série par jour : trait de 2 px, grille fine, réticule et infobulle au survol
 * (flèches gauche et droite au clavier), tableau des valeurs dessous.
 */
export function Courbe({
  titre,
  points,
  format,
  libelleX,
  libelleXCourt,
  tableau,
}: {
  titre: string;
  points: Point[];
  format: (v: number) => string;
  libelleX: (x: string) => string;
  libelleXCourt: (x: string) => string;
  /** Vue en tableau plus détaillée que jour et valeur. */
  tableau?: ReactNode;
}) {
  const { ref, largeur } = useLargeur();
  const [actif, setActif] = useState<number | null>(null);
  const idTableau = useId();
  const hauteur = 180;
  const marge = { haut: 12, droite: 16, bas: 26, gauche: 64 };
  const l = largeur - marge.gauche - marge.droite;
  const h = hauteur - marge.haut - marge.bas;
  const ticks = graduations(Math.max(0, ...points.map((p) => p.y)));
  const plafond = ticks.at(-1) ?? 1;
  const x = (i: number) => marge.gauche + (points.length <= 1 ? l / 2 : (i * l) / (points.length - 1));
  const y = (v: number) => marge.haut + h - (v / plafond) * h;
  const trace = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join(' ');
  const reperes = points.length <= 1 ? [0] : [0, Math.round((points.length - 1) / 2), points.length - 1];
  const courant = actif === null ? null : points[actif];

  function survoler(e: PointerEvent<SVGRectElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const relatif = ((e.clientX - rect.left) / rect.width) * l;
    const i = points.length <= 1 ? 0 : Math.round((relatif / l) * (points.length - 1));
    setActif(Math.min(points.length - 1, Math.max(0, i)));
  }

  function clavier(e: KeyboardEvent<SVGSVGElement>) {
    if (points.length === 0) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const pas = e.key === 'ArrowRight' ? 1 : -1;
      setActif((a) => Math.min(points.length - 1, Math.max(0, (a ?? (pas > 0 ? -1 : points.length)) + pas)));
    } else if (e.key === 'Escape') setActif(null);
  }

  const total = points.reduce((s, p) => s + p.y, 0);
  const premier = points[0];
  const dernier = points.at(-1);
  const resume =
    premier && dernier
      ? `${titre}, du ${libelleX(premier.x)} au ${libelleX(dernier.x)}. Maximum ${format(Math.max(...points.map((p) => p.y)))}.`
      : titre;

  return (
    <figure className="graphique">
      <figcaption className="graphique-titre">{titre}</figcaption>
      <div className="courbe" ref={ref}>
        <svg
          width={largeur}
          height={hauteur}
          role="img"
          aria-label={resume}
          tabIndex={0}
          onKeyDown={clavier}
          onBlur={() => setActif(null)}
          aria-describedby={idTableau}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line className="grille" x1={marge.gauche} x2={largeur - marge.droite} y1={y(t)} y2={y(t)} />
              <text className="axe" x={marge.gauche - 8} y={y(t)} dy="0.32em" textAnchor="end">
                {format(t)}
              </text>
            </g>
          ))}
          {reperes.map((i) => {
            const p = points[i];
            if (!p) return null;
            const ancre = points.length <= 1 ? 'middle' : i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle';
            return (
              <text key={i} className="axe" x={x(i)} y={hauteur - 6} textAnchor={ancre}>
                {libelleXCourt(p.x)}
              </text>
            );
          })}
          {points.length > 1 && <path className="trait" d={trace} />}
          {points.length === 1 && premier && <circle className="point" cx={x(0)} cy={y(premier.y)} r={4} />}
          {courant && actif !== null && (
            <g aria-hidden="true">
              <line className="reticule" x1={x(actif)} x2={x(actif)} y1={marge.haut} y2={marge.haut + h} />
              <circle className="point" cx={x(actif)} cy={y(courant.y)} r={4} />
            </g>
          )}
          <rect
            className="zone-survol"
            x={marge.gauche}
            y={marge.haut}
            width={l}
            height={h}
            onPointerMove={survoler}
            onPointerLeave={() => setActif(null)}
          />
        </svg>
        {courant && actif !== null && (
          <div
            className="infobulle infobulle-courbe"
            role="status"
            style={{
              left: `${x(actif)}px`,
              top: `${y(courant.y)}px`,
              transform: `translate(${x(actif) > largeur / 2 ? '-110%' : '10%'}, -50%)`,
            }}
          >
            <span className="infobulle-titre">{libelleX(courant.x)}</span>
            <span>{format(courant.y)}</span>
          </div>
        )}
      </div>
      <details className="vue-tableau" id={idTableau}>
        <summary>Voir le tableau</summary>
        {tableau ?? (
          <table className="tableau tableau-compact">
            <thead>
              <tr>
                <th scope="col">Jour</th>
                <th scope="col">{titre}</th>
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.x}>
                  <td>{libelleX(p.x)}</td>
                  <td className="nombre">{format(p.y)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                <td className="nombre">{format(total)}</td>
              </tr>
            </tfoot>
          </table>
        )}
      </details>
    </figure>
  );
}

export type Barre = {
  cle: string;
  libelle: string;
  valeur: number | null;
  /** Texte de l'infobulle (effectif, précisions). */
  detail?: string;
  /** Trop peu de données pour conclure : barre grisée. */
  attenue?: boolean;
};

/** Barres horizontales classées, valeur écrite au bout, infobulle au survol ou au focus. */
export function Barres({
  titre,
  barres,
  format,
  note,
}: {
  titre: string;
  barres: Barre[];
  format: (v: number | null) => string;
  note?: ReactNode;
}) {
  const max = Math.max(0, ...barres.map((b) => b.valeur ?? 0));
  return (
    <figure className="graphique">
      <figcaption className="graphique-titre">{titre}</figcaption>
      {barres.length === 0 ? (
        <p className="vide">Aucune donnée sur la période.</p>
      ) : (
        <ul className="barres">
          {barres.map((b) => {
            const part = max > 0 && b.valeur !== null ? Math.max(0, b.valeur) / max : 0;
            return (
              <li key={b.cle} className={b.attenue ? 'barre barre-attenuee' : 'barre'} tabIndex={b.detail ? 0 : undefined}>
                <span className="barre-libelle">{b.libelle}</span>
                <span className="barre-piste" aria-hidden="true">
                  <span className="barre-remplie" style={{ width: part > 0 ? `max(2px, ${(part * 100).toFixed(2)}%)` : 0 }} />
                </span>
                <span className="barre-valeur">{format(b.valeur)}</span>
                {b.detail && (
                  <span className="infobulle" role="tooltip">
                    {b.detail}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {note && <p className="note">{note}</p>}
    </figure>
  );
}

export type CaseCarte = { valeur: number | null; effectif: number };

/** Marche de la rampe pour une valeur, entre le minimum et le maximum des cases fiables. */
export function marche(valeur: number, min: number, max: number): number {
  if (!(max > min)) return RAMPE.length - 1;
  return Math.min(RAMPE.length - 1, Math.floor(((valeur - min) / (max - min)) * RAMPE.length));
}

/**
 * Carte de chaleur (lignes × colonnes) en tableau HTML : chaque case porte sa valeur écrite, sa
 * teinte vient de la rampe d'or. Sous le minimum interprétable, la case est grisée et hachurée.
 */
export function Carte({
  titre,
  lignes,
  colonnes,
  libelleLigne,
  libelleColonne,
  titreLignes,
  titreColonnes,
  cases,
  format,
  minimum,
  effectif,
  vide = 'aucune nouvelle',
}: {
  titre: string;
  lignes: string[];
  colonnes: string[];
  libelleLigne: (v: string) => string;
  libelleColonne: (v: string) => string;
  titreLignes: string;
  titreColonnes: string;
  cases: Map<string, CaseCarte>;
  format: (v: number | null) => string;
  minimum: number;
  /** Ce que compte l'effectif : « notes », « nouvelles ouvertes »… */
  effectif: string;
  /** Texte lu pour une case sans valeur. */
  vide?: string;
}) {
  const avecSeuil = minimum > 1;
  const fiables = [...cases.values()].filter((c) => c.valeur !== null && c.effectif >= minimum).map((c) => c.valeur as number);
  const min = fiables.length > 0 ? Math.min(...fiables) : 0;
  const max = fiables.length > 0 ? Math.max(...fiables) : 0;
  return (
    <figure className="graphique">
      <figcaption className="graphique-titre">{titre}</figcaption>
      <div className="defilement">
        <table className="carte">
          <thead>
            <tr>
              <th scope="col">
                {titreLignes} <span aria-hidden="true">\</span> <span className="visuellement-cache">en lignes, </span>
                {titreColonnes}
              </th>
              {colonnes.map((c) => (
                <th key={c} scope="col">
                  {libelleColonne(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lignes.map((ligne) => (
              <tr key={ligne}>
                <th scope="row">{libelleLigne(ligne)}</th>
                {colonnes.map((colonne) => {
                  const c = cases.get(`${ligne}\u0000${colonne}`);
                  if (!c) {
                    return (
                      <td key={colonne} className="case case-vide">
                        <span className="visuellement-cache">{vide}</span>
                      </td>
                    );
                  }
                  const fiable = c.valeur !== null && c.effectif >= minimum;
                  const m = fiable ? marche(c.valeur as number, min, max) : -1;
                  const detail = `${libelleLigne(ligne)} · ${libelleColonne(colonne)} : ${format(c.valeur)} (${c.effectif} ${effectif})${
                    fiable ? '' : `, moins de ${minimum} : peu fiable`
                  }`;
                  return (
                    <td
                      key={colonne}
                      className={fiable ? 'case' : 'case case-peu-fiable'}
                      style={fiable ? { background: RAMPE[m], color: TEXTE_RAMPE[m] } : undefined}
                      tabIndex={0}
                    >
                      {format(c.valeur)}
                      {!fiable && <span className="visuellement-cache"> (peu fiable)</span>}
                      <span className="infobulle" role="tooltip">
                        {detail}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="legende-carte" aria-hidden="true">
        <span>{format(fiables.length > 0 ? min : null)}</span>
        {RAMPE.map((couleur) => (
          <span key={couleur} className="legende-marche" style={{ background: couleur }} />
        ))}
        <span>{format(fiables.length > 0 ? max : null)}</span>
        {avecSeuil && (
          <>
            <span className="legende-marche case-peu-fiable" />
            <span>
              moins de {minimum} {effectif} : peu fiable
            </span>
          </>
        )}
      </div>
    </figure>
  );
}
