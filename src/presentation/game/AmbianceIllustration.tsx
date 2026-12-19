import { useId, type ReactNode } from 'react';
import type { AmbianceId } from '../../domain/sets/ambiance';
import { seededRandom } from '../../domain/recommendation/random';

/*
 * Illustrations d'ambiance pour le fond de l'écran de partie, dessinées ici en SVG.
 * Elles évoquent l'univers d'une extension sans rien en reprendre : aucun personnage, aucun
 * logo, aucun vaisseau ni costume des œuvres d'origine, et aucune image de carte (les règles
 * de Scryfall interdisent d'assombrir ou de filtrer une illustration de carte).
 *
 * Une moitié d'écran est presque carrée sur téléphone, très large sur PC. Le dessin est donc
 * fait de calques : le ciel, les étoiles et la ville se répètent à leur taille réelle sur toute
 * la largeur ; la lune, la toile, la planète et le cadre sont posés chacun dans leur coin, dans
 * un carré de 400 × 400 qui suit la hauteur de la moitié, sans être déformés.
 */

const BOX = 400;

type Align = 'xMinYMin' | 'xMaxYMin' | 'xMinYMax' | 'xMaxYMax';

/** Un calque carré, posé dans un coin ; ce qui dépasse du carré reste visible. */
function Corner({ align, children }: { align: Align; children: ReactNode }) {
  return (
    <svg
      width="100%"
      height="100%"
      viewBox={`0 0 ${String(BOX)} ${String(BOX)}`}
      preserveAspectRatio={`${align} meet`}
      overflow="visible"
    >
      {children}
    </svg>
  );
}

/** Un calque dont l'origine est le bas de la moitié : ce qu'on y dessine monte en y négatif. */
function Ground({ children }: { children: ReactNode }) {
  return (
    <svg y="100%" width="100%" height="1" overflow="visible">
      {children}
    </svg>
  );
}

/** Des étoiles semées au hasard, mais toujours les mêmes (graine fixe). */
function starField(seed: string, count: number) {
  const random = seededRandom(seed);
  return Array.from({ length: count }, () => ({
    x: random() * BOX,
    y: random() * BOX,
    r: 0.3 + random() ** 3 * 1.5,
    o: 0.3 + random() * 0.7,
  }));
}

/* --- Espace et passerelle --- */

const COSMOS_STARS = starField('cosmos', 150);

/** Les étoiles les plus brillantes, avec leurs quatre branches. */
const SPARKLES: [number, number, number][] = [
  [128, 42, 7],
  [262, 96, 5],
  [36, 236, 5.5],
  [190, 262, 4],
  [372, 186, 4.5],
];

const sparkle = (x: number, y: number, s: number) => {
  const p = (dx: number, dy: number) => `${String(x + dx)} ${String(y + dy)}`;
  const c = p(0, 0);
  return `M${p(0, -s)}Q${c} ${p(s, 0)}Q${c} ${p(0, s)}Q${c} ${p(-s, 0)}Q${c} ${p(0, -s)}Z`;
};

/** Un coin du cadre de l'écran de passerelle, avec ses graduations (coin haut gauche). */
const BRACKET = 'M16 64V16h48M24 40V24h16M76 16h6M90 16h6M104 16h6';

function Cosmos({ id }: { id: string }) {
  const url = (name: string) => `url(#${id}-${name})`;
  return (
    <>
      <defs>
        <radialGradient id={`${id}-ciel`} cx="38%" cy="32%" r="85%">
          <stop offset="0" stopColor="#202457" />
          <stop offset="0.55" stopColor="#0b0d27" />
          <stop offset="1" stopColor="#03040c" />
        </radialGradient>
        <filter id={`${id}-nebuleuse`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="26" />
        </filter>
        <filter id={`${id}-halo`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <pattern id={`${id}-etoiles`} width={BOX} height={BOX} patternUnits="userSpaceOnUse">
          <g fill="#ffffff">
            {COSMOS_STARS.map((s, i) => (
              <circle key={i} cx={s.x} cy={s.y} r={s.r} opacity={s.o} />
            ))}
          </g>
        </pattern>
        <radialGradient id={`${id}-planete`} cx="32%" cy="28%" r="80%">
          <stop offset="0" stopColor="#8fe0d2" />
          <stop offset="0.4" stopColor="#2f8193" />
          <stop offset="1" stopColor="#0b2033" />
        </radialGradient>
        <radialGradient id={`${id}-nuit`} cx="85%" cy="88%" r="85%">
          <stop offset="0.35" stopColor="#03040c" stopOpacity="0" />
          <stop offset="1" stopColor="#03040c" stopOpacity="0.9" />
        </radialGradient>
        <radialGradient id={`${id}-lune`} cx="35%" cy="32%" r="75%">
          <stop offset="0" stopColor="#efe9dc" />
          <stop offset="1" stopColor="#5f5c68" />
        </radialGradient>
        <clipPath id={`${id}-disque`}>
          <circle cx="330" cy="352" r="112" />
        </clipPath>
        <clipPath id={`${id}-devant`}>
          <rect x="80" y="352" width="500" height="120" />
        </clipPath>
      </defs>

      <rect width="100%" height="100%" fill={url('ciel')} />

      {/* Nébuleuse : des nuages de couleur, très flous, étirés sur toute la moitié. */}
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${String(BOX)} ${String(BOX)}`}
        preserveAspectRatio="xMidYMid slice"
      >
        <g filter={url('nebuleuse')} opacity="0.8">
          <ellipse
            cx="120"
            cy="120"
            rx="130"
            ry="55"
            fill="#6a3db6"
            transform="rotate(-22 120 120)"
          />
          <ellipse
            cx="220"
            cy="178"
            rx="105"
            ry="40"
            fill="#c4448a"
            opacity="0.65"
            transform="rotate(-28 220 178)"
          />
          <ellipse cx="62" cy="200" rx="80" ry="42" fill="#2a6dd0" opacity="0.8" />
        </g>
      </svg>

      <rect width="100%" height="100%" fill={url('etoiles')} />
      <Corner align="xMinYMin">
        <g fill="#ffffff" opacity="0.9">
          {SPARKLES.map(([x, y, s]) => (
            <path key={`${String(x)}-${String(y)}`} d={sparkle(x, y, s)} />
          ))}
        </g>
        {/* Une lune, au loin. */}
        <circle cx="74" cy="92" r="17" fill={url('lune')} />
        <g fill="#3f3c48" opacity="0.35">
          <circle cx="70" cy="88" r="3.5" />
          <circle cx="80" cy="99" r="2.5" />
          <circle cx="67" cy="100" r="1.8" />
        </g>
      </Corner>

      {/* Une planète à anneau, dans le coin, et l'orbite d'une sonde. */}
      <Corner align="xMaxYMax">
        <ellipse
          cx="300"
          cy="330"
          rx="200"
          ry="62"
          fill="none"
          stroke="#9fd8ff"
          strokeOpacity="0.28"
          strokeDasharray="2 7"
          transform="rotate(-14 300 330)"
        />
        <ellipse
          cx="330"
          cy="352"
          rx="190"
          ry="30"
          fill="none"
          stroke="#e7c78e"
          strokeOpacity="0.5"
          strokeWidth="6"
          transform="rotate(-16 330 352)"
        />
        <circle
          cx="330"
          cy="352"
          r="116"
          fill="none"
          stroke="#8ff0e6"
          strokeOpacity="0.45"
          strokeWidth="6"
          filter={url('halo')}
        />
        <circle cx="330" cy="352" r="112" fill={url('planete')} />
        <g clipPath={url('disque')} fill="none" stroke="#d9fff6" strokeOpacity="0.12">
          <path d="M200 300q130-40 260 10" strokeWidth="10" />
          <path d="M200 340q130-36 260 12" strokeWidth="6" />
          <path d="M200 390q130-30 260 14" strokeWidth="12" />
        </g>
        <circle cx="330" cy="352" r="112" fill={url('nuit')} />
        <g transform="rotate(-16 330 352)" clipPath={url('devant')}>
          <ellipse
            cx="330"
            cy="352"
            rx="190"
            ry="30"
            fill="none"
            stroke="#f1d6a2"
            strokeOpacity="0.75"
            strokeWidth="6"
          />
        </g>
      </Corner>

      {/* Le cadre de l'écran de passerelle, un coin dans chaque angle. */}
      <g fill="none" stroke="#9fd8ff" strokeOpacity="0.4" strokeWidth="1.5">
        <Corner align="xMinYMin">
          <path d={BRACKET} />
        </Corner>
        <Corner align="xMaxYMin">
          <path d={BRACKET} transform="translate(400 0) scale(-1 1)" />
        </Corner>
        <Corner align="xMinYMax">
          <path d={BRACKET} transform="translate(0 400) scale(1 -1)" />
        </Corner>
        <Corner align="xMaxYMax">
          <path d={BRACKET} transform="translate(400 400) scale(-1 -1)" />
        </Corner>
      </g>
    </>
  );
}

/* --- Toile et bande dessinée --- */

/** Hauteur de la bande de ville, en pixels : la même sur téléphone et sur PC. */
const CITY_HEIGHT = 230;

interface Building {
  x: number;
  w: number;
  h: number;
  windows: { x: number; y: number; o: number }[];
}

/** Une rangée d'immeubles sur 400 pixels de large, avec quelques fenêtres allumées. */
function skyline(seed: string, minH: number, maxH: number, lit: number): Building[] {
  const random = seededRandom(seed);
  const buildings: Building[] = [];
  let x = 0;
  while (x < BOX) {
    const w = Math.min(26 + random() * 38, BOX - x);
    const h = minH + random() * (maxH - minH);
    const windows: Building['windows'] = [];
    for (let wy = CITY_HEIGHT - h + 10; wy < CITY_HEIGHT - 8; wy += 11) {
      for (let wx = x + 5; wx < x + w - 7; wx += 8) {
        if (random() < lit) windows.push({ x: wx, y: wy, o: 0.45 + random() * 0.55 });
      }
    }
    buildings.push({ x, w, h, windows });
    x += w + 2;
  }
  return buildings;
}

const FAR_CITY = skyline('ville-loin', 110, 210, 0);
const NEAR_CITY = skyline('ville-pres', 60, 150, 0.18);

/** Les fils d'une toile tendue dans le coin : rayons, puis spirale qui pend entre eux. */
const WEB_ANGLES = [4, 18, 32, 46, 60, 74, 88].map((d) => (d * Math.PI) / 180);
const WEB_RINGS = [30, 56, 86, 120, 158, 198];
const webPoint = (r: number, a: number) => [r * Math.cos(a), r * Math.sin(a)] as const;
const WEB_SPIRAL = WEB_RINGS.map((r) =>
  WEB_ANGLES.slice(1)
    .map((a, i) => {
      const prev = WEB_ANGLES[i] ?? 0;
      const [x1, y1] = webPoint(r, prev);
      const [x2, y2] = webPoint(r, a);
      // Le fil pend un peu vers le coin, entre deux rayons.
      const [cx, cy] = webPoint(r * 0.86, (prev + a) / 2);
      return `M${x1.toFixed(1)} ${y1.toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    })
    .join(''),
).join('');

/** La lune de bande dessinée, dans le coin opposé à la toile. */
const MOON = { x: 336, y: 74, r: 46 };

/** Les traits de vitesse, qui partent de la lune jusqu'au bout d'un écran large. */
const RAYS = Array.from({ length: 30 }, (_, i) => {
  const a = (i / 30) * Math.PI * 2 + 0.06;
  const spread = 0.03;
  const far = 1800;
  const p = (angle: number) =>
    `${(MOON.x + far * Math.cos(angle)).toFixed(0)} ${(MOON.y + far * Math.sin(angle)).toFixed(0)}`;
  return `M${String(MOON.x)} ${String(MOON.y)}L${p(a - spread)}L${p(a + spread)}Z`;
}).join('');

function Toile({ id }: { id: string }) {
  const url = (name: string) => `url(#${id}-${name})`;
  return (
    <>
      <defs>
        <linearGradient id={`${id}-ciel`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#101b52" />
          <stop offset="0.5" stopColor="#3a1d5c" />
          <stop offset="0.85" stopColor="#a9253f" />
          <stop offset="1" stopColor="#d2473d" />
        </linearGradient>
        <pattern id={`${id}-trame`} width="9" height="9" patternUnits="userSpaceOnUse">
          <circle cx="4.5" cy="4.5" r="1.7" fill="#ffffff" />
        </pattern>
        <radialGradient id={`${id}-fondu`} cx="85%" cy="15%" r="65%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#000000" />
        </radialGradient>
        <mask id={`${id}-masque`}>
          <rect width="100%" height="100%" fill={url('fondu')} />
        </mask>
        <radialGradient id={`${id}-lune`} cx="40%" cy="38%" r="70%">
          <stop offset="0" stopColor="#fff6dc" />
          <stop offset="1" stopColor="#f0c977" />
        </radialGradient>
        <pattern
          id={`${id}-loin`}
          y={-CITY_HEIGHT}
          width={BOX}
          height={CITY_HEIGHT}
          patternUnits="userSpaceOnUse"
        >
          <g fill="#2a1a4e">
            {FAR_CITY.map((b, i) => (
              <rect key={i} x={b.x} y={CITY_HEIGHT - b.h} width={b.w} height={b.h} />
            ))}
          </g>
        </pattern>
        <pattern
          id={`${id}-pres`}
          y={-CITY_HEIGHT}
          width={BOX}
          height={CITY_HEIGHT}
          patternUnits="userSpaceOnUse"
        >
          <g fill="#0b0f2b">
            {NEAR_CITY.map((b, i) => (
              <rect key={i} x={b.x} y={CITY_HEIGHT - b.h} width={b.w} height={b.h} />
            ))}
          </g>
          <g fill="#ffd36b">
            {NEAR_CITY.flatMap((b, i) =>
              b.windows.map((w, j) => (
                <rect
                  key={`${String(i)}-${String(j)}`}
                  x={w.x}
                  y={w.y}
                  width="3.5"
                  height="5"
                  opacity={w.o}
                />
              )),
            )}
          </g>
        </pattern>
      </defs>

      <rect width="100%" height="100%" fill={url('ciel')} />
      <Corner align="xMaxYMin">
        <path d={RAYS} fill="#ffd9a6" opacity="0.13" />
      </Corner>
      <rect width="100%" height="100%" fill={url('trame')} mask={url('masque')} opacity="0.2" />

      {/* Une grosse lune de bande dessinée, cernée d'un trait d'encre. */}
      <Corner align="xMaxYMin">
        <circle
          cx={MOON.x}
          cy={MOON.y}
          r={MOON.r}
          fill={url('lune')}
          stroke="#1b1033"
          strokeWidth="4"
        />
        <g fill="#e3b562" opacity="0.6">
          <circle cx={MOON.x - 17} cy={MOON.y - 13} r="7.5" />
          <circle cx={MOON.x + 16} cy={MOON.y + 15} r="5.5" />
          <circle cx={MOON.x + 9} cy={MOON.y - 20} r="3.5" />
        </g>
      </Corner>

      {/* La ville, posée sur le bas : une rangée lointaine, puis la plus proche et ses fenêtres. */}
      <Ground>
        <rect y={-CITY_HEIGHT} width="100%" height={CITY_HEIGHT} fill={url('loin')} />
        <rect y={-CITY_HEIGHT} width="100%" height={CITY_HEIGHT} fill={url('pres')} />
      </Ground>

      {/* Une toile tendue dans le coin, à l'encre blanche. */}
      <Corner align="xMinYMin">
        <g fill="none" stroke="#f5f2ff" strokeOpacity="0.6" strokeWidth="1.3" strokeLinecap="round">
          {WEB_ANGLES.map((a) => {
            const [x, y] = webPoint(230, a);
            return <path key={a} d={`M0 0L${x.toFixed(1)} ${y.toFixed(1)}`} />;
          })}
          <path d={WEB_SPIRAL} />
        </g>
      </Corner>
    </>
  );
}

/** L'illustration de fond d'une ambiance d'extension, à la taille de sa moitié d'écran. */
export function AmbianceIllustration({ ambiance }: { ambiance: AmbianceId }) {
  // Deux moitiés peuvent montrer la même illustration : chaque dessin a ses propres identifiants.
  const id = `illu${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <svg width="100%" height="100%" aria-hidden="true" focusable="false">
      {ambiance === 'cosmos' ? <Cosmos id={id} /> : <Toile id={id} />}
    </svg>
  );
}
