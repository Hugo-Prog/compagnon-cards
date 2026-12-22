import { setCardZoom, useCardZoom, useMaxZoom, useZoomStep } from './card-zoom';

/**
 * Le zoom des cartes : − et + de part et d'autre d'un curseur. Le curseur s'arrête au dernier
 * cran de l'écran (6 au plus sur ordinateur, 4 sur téléphone). − et + mènent au premier cran qui
 * change le nombre de cartes par rangée ; s'il n'y en a pas, le bouton est éteint.
 */
export function CardZoom() {
  const level = useCardZoom();
  const max = useMaxZoom();
  const smaller = useZoomStep(-1);
  const larger = useZoomStep(1);
  return (
    <div className="zoom-cartes" role="group" aria-label="Taille des cartes">
      <button
        type="button"
        className="zoom-cartes__bouton"
        aria-label="Cartes plus petites"
        disabled={smaller === null}
        onClick={() => {
          if (smaller !== null) setCardZoom(smaller);
        }}
      >
        −
      </button>
      <input
        type="range"
        min={0}
        max={max}
        step={1}
        value={level}
        aria-label="Taille des cartes"
        onChange={(e) => {
          setCardZoom(Number(e.target.value));
        }}
      />
      <button
        type="button"
        className="zoom-cartes__bouton"
        aria-label="Cartes plus grandes"
        disabled={larger === null}
        onClick={() => {
          if (larger !== null) setCardZoom(larger);
        }}
      >
        +
      </button>
    </div>
  );
}
