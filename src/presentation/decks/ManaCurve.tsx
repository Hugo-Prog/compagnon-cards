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

/**
 * Histogramme de la courbe de mana, en SVG maison : une barre par coût, de 0 à 6 et plus,
 * le nombre de cartes au-dessus. Une seule série, donc pas de légende ; le détail se lit
 * aussi dans la liste des cartes groupées par coût, et chaque barre a son infobulle.
 */
export function ManaCurve({ curve }: { curve: readonly number[] }) {
  const titleId = useId();
  const max = Math.max(1, ...curve);
  const summary = curve.map((n, i) => barLabel(n, i)).join(', ');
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
