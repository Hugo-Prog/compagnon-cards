import { MAX_ZOOM, setCardZoom, useCardZoom } from './card-zoom';

/** Le zoom des cartes : − et + de part et d'autre d'un curseur. */
export function CardZoom() {
  const level = useCardZoom();
  return (
    <div className="zoom-cartes" role="group" aria-label="Taille des cartes">
      <button
        type="button"
        className="zoom-cartes__bouton"
        aria-label="Cartes plus petites"
        disabled={level === 0}
        onClick={() => {
          setCardZoom(level - 1);
        }}
      >
        −
      </button>
      <input
        type="range"
        min={0}
        max={MAX_ZOOM}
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
        disabled={level === MAX_ZOOM}
        onClick={() => {
          setCardZoom(level + 1);
        }}
      >
        +
      </button>
    </div>
  );
}
