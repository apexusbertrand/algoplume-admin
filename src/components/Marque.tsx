import icone64 from '../assets/icone-64.webp';
import icone128 from '../assets/icone-128.webp';

/** Icône d'Algoplume (la plume et la main mécanique). Décorative : le nom est toujours écrit à côté. */
export function IconeMarque({ taille }: { taille: number }) {
  return (
    <img
      className="icone-marque"
      src={icone128}
      srcSet={`${icone64} 64w, ${icone128} 128w`}
      sizes={`${taille}px`}
      width={taille}
      height={taille}
      alt=""
    />
  );
}
