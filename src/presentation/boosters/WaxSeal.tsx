import { useId } from 'react';
import { SEAL_TOUCHES } from '../../domain/boosters/opening-effects';

/*
 * Le sceau de cire qui ferme le haut d'un booster scellé : un dessin original de l'appli
 * (aucun emblème officiel). Chaque toucher le fissure un peu plus ; trois points s'allument
 * sous lui, un par toucher. Au troisième, il éclate (effet « sceau »).
 */

/** Le contour de la cire : un disque aux bords irréguliers, comme une goutte écrasée. */
function waxOutline(): string {
  const points: string[] = [];
  const count = 18;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2;
    // Bords bosselés : le rayon varie d'un point à l'autre, toujours de la même façon.
    const radius = 25 + ((i * 7) % 5) * 0.8;
    const x = 29 + Math.cos(angle) * radius;
    const y = 29 + Math.sin(angle) * radius;
    points.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return `M${points.join(' L')} Z`;
}

const OUTLINE = waxOutline();

/** Les fissures, une série par toucher, du centre vers les bords. */
const CRACKS: readonly (readonly string[])[] = [
  ['M29 29 L22 20 L19 12', 'M29 29 L37 33 L44 31'],
  ['M29 29 L31 40 L27 48', 'M22 20 L13 22 L7 19', 'M37 33 L41 42'],
  ['M29 29 L36 19 L40 10', 'M29 29 L18 34 L9 38', 'M44 31 L53 27', 'M27 48 L29 56'],
];

export function WaxSeal({ touches }: { touches: number }) {
  const id = useId();
  const gradient = `${id}-cire`;
  return (
    <span className="sachet__sceau" aria-hidden="true">
      <svg className="sachet__sceau-dessin" viewBox="0 0 58 58">
        <defs>
          <radialGradient id={gradient} cx="34%" cy="28%" r="80%">
            <stop offset="0" className="sachet__sceau-clair" />
            <stop offset="0.4" className="sachet__sceau-moyen" />
            <stop offset="1" className="sachet__sceau-sombre" />
          </radialGradient>
        </defs>
        <path d={OUTLINE} fill={`url(#${gradient})`} className="sachet__sceau-cire" />
        <circle cx="29" cy="29" r="18" className="sachet__sceau-anneau" />
        <circle cx="29" cy="29" r="9" className="sachet__sceau-coeur" />
        <circle cx="29" cy="29" r="4" className="sachet__sceau-anneau" />
        {CRACKS.slice(0, Math.min(touches, SEAL_TOUCHES)).map((paths, i) => (
          <g key={String(i)} className="sachet__sceau-fissure">
            {paths.map((d) => (
              <path key={d} d={d} />
            ))}
          </g>
        ))}
      </svg>
      <span className="sachet__sceau-points">
        {Array.from({ length: SEAL_TOUCHES }, (_, i) => (
          <span key={i} className={i < touches ? 'sachet__sceau-point--allume' : undefined} />
        ))}
      </span>
    </span>
  );
}
