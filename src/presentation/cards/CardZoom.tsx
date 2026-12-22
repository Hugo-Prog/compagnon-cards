import { setCardZoom, useCardZoom, useMaxZoom } from './card-zoom';

/**
 * Le zoom des cartes : − et + de part et d'autre d'un curseur. Le curseur s'arrête au dernier
 * cran de l'écran (6 sur ordinateur, 4 sur téléphone).
 */
export function CardZoom() {
  const level = useCardZoom();
  const max = useMaxZoom();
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
        disabled={level >= max}
        onClick={() => {
          setCardZoom(level + 1);
        }}
      >
        +
      </button>
    </div>
  );
}
