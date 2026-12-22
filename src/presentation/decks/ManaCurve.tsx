import { useId } from 'react';

const LABELS = ['0', '1', '2', '3', '4', '5', '6+'];
const WIDTH = 296;
const HEIGHT = 150;
const BASELINE = 116;
const TOP = 22;
const STEP = 40;
const BAR = 28;
const RADIUS = 4;

/** « 1 carte à 2 manas », « 3 cartes à 6 manas ou plus ». */
function barLabel(count: number, index: number): string {
  const cards = `${String(count)} carte${count > 1 ? 's' : ''}`;
  if (index === 6) return `${cards} à 6 manas ou plus`;
  return `${cards} à ${String(index)} mana${index > 1 ? 's' : ''}`;
}

/** Barre aux coins du haut arrondis, posée sur la ligne de base. */
function barPath(x: number, height: number): string {
  const r = Math.min(RADIUS, height / 2, BAR / 2);
  const top = BASELINE - height;
  return [
    `M${String(x)},${String(BASELINE)}`,
    `V${String(top + r)}`,
    `Q${String(x)},${String(top)} ${String(x + r)},${String(top)}`,
    `H${String(x + BAR - r)}`,
    `Q${String(x + BAR)},${String(top)} ${String(x + BAR)},${String(top + r)}`,
    `V${String(BASELINE)}`,
    'Z',
  ].join(' ');
}

/** Mesures de la courbe en petit, au bout d'une ligne de deck : sept barres fines. */
const MINI_BAR = 5;
const MINI_STEP = 8;
const MINI_HEIGHT = 26;
const MINI_WIDTH = (LABELS.length - 1) * MINI_STEP + MINI_BAR;

/**
 * Histogramme de la courbe de mana, en SVG maison : une barre par coût, de 0 à 6 et plus,
 * le nombre de cartes au-dessus. Une seule série, donc pas de légende ; le détail se lit
 * aussi dans la liste des cartes groupées par coût, et chaque barre a son infobulle.
 *
 * `compact` : la même courbe en tout petit, pour une ligne de liste. Les barres seules, sans
 * chiffres (illisibles à cette taille) ; le détail reste dans le titre, pour les lecteurs
 * d'écran et l'infobulle.
 */
export function ManaCurve({
  curve,
  compact = false,
}: {
  curve: readonly number[];
  compact?: boolean;
}) {
  const titleId = useId();
  const max = Math.max(1, ...curve);
  const summary = curve.map((n, i) => barLabel(n, i)).join(', ');
  if (compact) {
    return (
      <svg
        className="mana-curve mana-curve--mini"
        viewBox={`0 0 ${String(MINI_WIDTH)} ${String(MINI_HEIGHT)}`}
        width={MINI_WIDTH}
        height={MINI_HEIGHT}
        role="img"
        aria-labelledby={titleId}
      >
        <title id={titleId}>{`Courbe de mana : ${summary}.`}</title>
        {LABELS.map((label, i) => {
          const count = curve[i] ?? 0;
          // Un coût sans carte garde un petit trait : on lit la place des sept coûts.
          const height = count === 0 ? 2 : Math.max(4, (count / max) * MINI_HEIGHT);
          return (
            <rect
              key={label}
              className="mana-curve__bar"
              x={i * MINI_STEP}
              y={MINI_HEIGHT - height}
              width={MINI_BAR}
              height={height}
              rx={1.5}
            />
          );
        })}
      </svg>
    );
  }
  return (
    <svg
      className="mana-curve"
      viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`}
      role="img"
      aria-labelledby={titleId}
    >
      <title id={titleId}>{`Courbe de mana : ${summary}.`}</title>
      <line
        className="mana-curve__axis"
        x1={4}
        x2={WIDTH - 4}
        y1={BASELINE + 0.5}
        y2={BASELINE + 0.5}
      />
      {LABELS.map((label, i) => {
        const count = curve[i] ?? 0;
        const x = 12 + i * STEP;
        const height = (count / max) * (BASELINE - TOP);
        return (
          <g key={label}>
            <title>{barLabel(count, i)}</title>
            {/* Zone de survol plus grande que la barre. */}
            <rect
              x={x - 6}
              y={TOP - 16}
              width={BAR + 12}
              height={BASELINE - TOP + 40}
              fill="transparent"
            />
            {count > 0 && <path className="mana-curve__bar" d={barPath(x, height)} />}
            <text className="mana-curve__value" x={x + BAR / 2} y={BASELINE - height - 6}>
              {count}
            </text>
            <text className="mana-curve__label" x={x + BAR / 2} y={BASELINE + 20}>
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
