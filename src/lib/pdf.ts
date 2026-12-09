/**
 * PDF d'une nouvelle pour l'administration, construit dans le navigateur (pdf-lib, polices
 * standard du PDF, rien n'est envoyé ailleurs). A4, marges de 2 cm, Times 11 pt, folios.
 * En tête : titre, date, identifiant, paramètres avec leur origine, modèle et version, mention IA.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import type { FicheNouvelle } from '../api/nouvelles';
import { dateHeure } from './dates';
import { parametres } from './libelles';
import { decouper } from './texte';

const A4: [number, number] = [595.28, 841.89];
const MARGE = 56.69; // 2 cm
const TAILLE = 11;
const INTERLIGNE = 15;
const LARGEUR = A4[0] - 2 * MARGE;
const NOIR = rgb(0.1, 0.1, 0.12);
const GRIS = rgb(0.38, 0.38, 0.42);
export const MENTION_IA = 'Texte généré par intelligence artificielle';

/** Caractères que les polices standard (WinAnsi) ne savent pas écrire, remplacés par un équivalent. */
const EQUIVALENTS: Record<string, string> = {
  ' ': ' ',
  ' ': ' ',
  ' ': ' ',
  ' ': ' ',
  '‐': '-',
  '‑': '-',
  '−': '-',
  '′': '’',
  '″': '”',
  '✕': '×',
  '✻': '*',
};

/** Texte écrivable avec la police : équivalents connus, sinon le caractère disparaît. */
export function nettoyer(texte: string, connus: Set<number>): string {
  let resultat = '';
  for (const c of texte.normalize('NFC')) {
    const remplace = EQUIVALENTS[c] ?? c;
    for (const r of remplace) if (connus.has(r.codePointAt(0) ?? -1) || r === '\n') resultat += r;
  }
  return resultat;
}

/** algoplume_AAAA-MM-JJ_titre-court_1a2b3c4d.pdf (date de génération, heure de Paris). */
export function nomFichierPdf(fiche: Pick<FicheNouvelle, 'id' | 'title' | 'created_at'>): string {
  const jour = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(fiche.created_at),
  );
  const mots = fiche.title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  let court = '';
  for (const mot of mots) {
    const suivant = court ? `${court}-${mot}` : mot;
    if (suivant.length > 40) break;
    court = suivant;
  }
  if (!court) court = (mots[0] ?? 'nouvelle').slice(0, 40);
  const id = fiche.id.replace(/-/g, '').slice(0, 8).toLowerCase();
  return `algoplume_${jour}_${court}_${id}.pdf`;
}

/** Mot insécable, en une ou plusieurs parties (« *bonjour*, » : italique puis virgule romaine, sans blanc). */
type Mot = { texte: string; police: PDFFont }[];

const largeurMot = (mot: Mot, taille: number) => mot.reduce((s, p) => s + p.police.widthOfTextAtSize(p.texte, taille), 0);

class Mise {
  private page!: PDFPage;
  private y = 0;
  readonly pages: PDFPage[] = [];

  constructor(
    private readonly doc: PDFDocument,
    private readonly blanc: PDFFont,
  ) {
    this.nouvellePage();
  }

  nouvellePage() {
    this.page = this.doc.addPage(A4);
    this.pages.push(this.page);
    this.y = A4[1] - MARGE;
  }

  /** Réserve la hauteur d'une ligne, en changeant de page si besoin, et renvoie sa ligne de base. */
  ligne(hauteur = INTERLIGNE): { page: PDFPage; y: number } {
    if (this.y - hauteur < MARGE + 20) this.nouvellePage();
    this.y -= hauteur;
    return { page: this.page, y: this.y };
  }

  espace(h: number) {
    this.y -= h;
  }

  /** Paragraphe en drapeau (ou centré), polices mélangées. */
  paragraphe(mots: Mot[], taille = TAILLE, interligne = INTERLIGNE, couleur = NOIR, centre = false) {
    const blanc = this.blanc.widthOfTextAtSize(' ', taille);
    const lignes: Mot[][] = [];
    let courante: Mot[] = [];
    let largeur = 0;
    for (const mot of mots) {
      const l = largeurMot(mot, taille);
      if (courante.length > 0 && largeur + blanc + l > LARGEUR) {
        lignes.push(courante);
        courante = [];
        largeur = 0;
      }
      largeur += (courante.length > 0 ? blanc : 0) + l;
      courante.push(mot);
    }
    if (courante.length > 0) lignes.push(courante);
    for (const l of lignes) {
      const { page, y } = this.ligne(interligne);
      const total = l.reduce((s, mot, i) => s + largeurMot(mot, taille) + (i > 0 ? blanc : 0), 0);
      let x = centre ? MARGE + (LARGEUR - total) / 2 : MARGE;
      for (const [i, mot] of l.entries()) {
        if (i > 0) x += blanc;
        for (const partie of mot) {
          page.drawText(partie.texte, { x, y, size: taille, font: partie.police, color: couleur });
          x += partie.police.widthOfTextAtSize(partie.texte, taille);
        }
      }
    }
  }
}

/** Découpe des segments (romain, italique) en mots. Seul un blanc ordinaire sépare deux mots : l’espace insécable tient. */
export function motsDe(segments: { texte: string; police: PDFFont }[]): Mot[] {
  const resultat: Mot[] = [];
  let courant: Mot = [];
  for (const segment of segments) {
    for (const morceau of segment.texte.split(/([ \t\r\n]+)/)) {
      if (morceau === '') continue;
      if (/^[ \t\r\n]+$/.test(morceau)) {
        if (courant.length > 0) resultat.push(courant);
        courant = [];
      } else {
        courant.push({ texte: morceau, police: segment.police });
      }
    }
  }
  if (courant.length > 0) resultat.push(courant);
  return resultat;
}

const mots = (texte: string, police: PDFFont) => motsDe([{ texte, police }]);

export async function creerPdf(fiche: FicheNouvelle): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const romain = await doc.embedFont(StandardFonts.TimesRoman);
  const italique = await doc.embedFont(StandardFonts.TimesRomanItalic);
  const gras = await doc.embedFont(StandardFonts.TimesRomanBold);
  const connus = new Set(romain.getCharacterSet());
  const n = (t: string) => nettoyer(t, connus);

  doc.setTitle(n(fiche.title));
  doc.setSubject(MENTION_IA);
  doc.setKeywords([MENTION_IA, 'Algoplume']);
  doc.setCreator('Algoplume · Administration');
  doc.setProducer('Algoplume · Administration');
  doc.setCreationDate(new Date());

  const m = new Mise(doc, romain);
  m.paragraphe(mots(n(fiche.title), gras), 18, 24);
  m.espace(4);
  m.paragraphe(mots(n(`Générée le ${dateHeure(fiche.created_at)} · Identifiant ${fiche.id}`), romain), 9.5, 13, GRIS);
  m.paragraphe(mots(n(`Modèle ${fiche.model} · Version de prompt ${fiche.prompt_version}`), romain), 9.5, 13, GRIS);
  m.espace(8);

  // Paramètres : trois colonnes, origine en clair.
  const colonnes = [MARGE, MARGE + 130, MARGE + 330];
  const entete = m.ligne(14);
  ['Paramètre', 'Valeur', 'Origine'].forEach((t, i) =>
    entete.page.drawText(t, { x: colonnes[i] ?? MARGE, y: entete.y, size: 9.5, font: gras, color: NOIR }),
  );
  for (const p of parametres(fiche.criteria, fiche.drawn)) {
    const { page, y } = m.ligne(13);
    const cellules = [p.libelle, p.valeur, p.origine === 'hasard' ? 'Tiré au hasard' : 'Choisi par le lecteur'];
    cellules.forEach((t, i) => page.drawText(n(t), { x: colonnes[i] ?? MARGE, y, size: 9.5, font: romain, color: NOIR }));
  }
  // Thème libre : jusqu'à 100 caractères, trop long pour la colonne Valeur, donc en paragraphe.
  if (fiche.theme?.demande) {
    m.espace(4);
    m.paragraphe(mots(n(`Thème libre demandé par le lecteur : ${fiche.theme.demande}`), romain), 9.5, 13, NOIR);
    if (fiche.theme.retenu && fiche.theme.retenu !== fiche.theme.demande) {
      m.paragraphe(mots(n(`Thème retenu : ${fiche.theme.retenu}`), romain), 9.5, 13, NOIR);
    }
  }
  m.espace(12);
  m.paragraphe(mots(MENTION_IA, italique), 10, 14, GRIS);
  m.espace(10);

  if (fiche.hook.trim()) {
    m.paragraphe(mots(n(fiche.hook), italique));
    m.espace(8);
  }
  for (const bloc of decouper(fiche.body)) {
    if (bloc.type === 'separateur') {
      m.espace(4);
      m.paragraphe(mots('*   *   *', romain), TAILLE, INTERLIGNE, NOIR, true);
      m.espace(4);
      continue;
    }
    m.paragraphe(motsDe(bloc.segments.map((s) => ({ texte: n(s.texte), police: s.italique ? italique : romain }))));
    m.espace(5);
  }

  const total = m.pages.length;
  m.pages.forEach((page, i) => {
    const folio = `${i + 1} / ${total}`;
    page.drawText(folio, {
      x: A4[0] / 2 - romain.widthOfTextAtSize(folio, 9) / 2,
      y: MARGE / 2,
      size: 9,
      font: romain,
      color: GRIS,
    });
  });
  return doc.save();
}

/** Construit le PDF et le propose au téléchargement. */
export async function telechargerPdf(fiche: FicheNouvelle): Promise<void> {
  const octets = await creerPdf(fiche);
  const url = URL.createObjectURL(new Blob([octets.slice().buffer as ArrayBuffer], { type: 'application/pdf' }));
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nomFichierPdf(fiche);
  document.body.append(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
