import { useId, type ReactNode } from 'react';
import type { AmbianceId } from '../../domain/sets/ambiance';
import { seededRandom } from '../../domain/recommendation/random';

/*
 * Illustrations d'ambiance pour le fond de l'écran de partie, dessinées ici en SVG. Elles
 * servent quand aucune carte de l'extension ne peut orner la moitié (cartes pas encore chargées,
 * carte vedette posée par-dessus). Elles reprennent l'esprit des visuels des extensions (une
 * planche de bande dessinée, l'espace en dessin animé) sans rien en copier : aucun personnage,
 * aucun logo, aucun vaisseau ni costume des œuvres d'origine (Marvel et Paramount ne sont pas
 * couverts par la politique des contenus de fans de Wizards).
 *
 * Les illustrations de cartes, elles, viennent de Scryfall et suivent la règle « Images des
 * cartes » de CLAUDE.md : intactes, sous un dégradé posé par-dessus, artiste et copyright
 * affichés dans la même moitié.
 *
 * Une moitié d'écran est presque carrée sur téléphone, très large sur PC. Le dessin est donc
 * fait de calques : les fonds et les motifs se répètent à leur taille réelle sur toute la
 * largeur ; les éléments principaux sont posés dans leurs coins, dans un carré de 400 × 400 qui
 * suit la hauteur de la moitié, sans être déformés (ce qui dépasse du carré reste visible).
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

/** Un calque étiré sur toute la moitié (pour les nuées floues, que l'agrandissement n'abîme pas). */
function Stretched({ children }: { children: ReactNode }) {
  return (
    <svg
      width="100%"
      height="100%"
      viewBox={`0 0 ${String(BOX)} ${String(BOX)}`}
      preserveAspectRatio="xMidYMid slice"
    >
      {children}
    </svg>
  );
}

const f = (n: number) => n.toFixed(1);

/** Un tracé lissé qui passe par le milieu des segments : un contour organique. */
function smoothClosed(points: [number, number][]): string {
  const mid = (a: [number, number], b: [number, number]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const n = points.length;
  const last = points[n - 1] ?? [0, 0];
  const first = points[0] ?? [0, 0];
  const [sx, sy] = mid(last, first);
  let d = `M${f(sx ?? 0)} ${f(sy ?? 0)}`;
  points.forEach((p, i) => {
    const [mx, my] = mid(p, points[(i + 1) % n] ?? first);
    d += `Q${f(p[0])} ${f(p[1])} ${f(mx ?? 0)} ${f(my ?? 0)}`;
  });
  return `${d}Z`;
}

/** Une étoile à quatre branches, comme on les dessine en dessin animé. */
function sparkle(x: number, y: number, s: number): string {
  const p = (dx: number, dy: number) => `${f(x + dx)} ${f(y + dy)}`;
  const c = p(0, 0);
  return `M${p(0, -s)}Q${c} ${p(s * 0.7, 0)}Q${c} ${p(0, s)}Q${c} ${p(-s * 0.7, 0)}Q${c} ${p(0, -s)}Z`;
}

/* --- Toile et bande dessinée : une planche de cases à l'encre, dans le bleu de la nuit --- */

/** La planche se répète : 520 × 520 pixels, des gouttières de 10 pixels, y compris aux raccords. */
const PAGE = 520;

type Motif = 'ville' | 'toile' | 'eclat' | 'vitesse' | 'toit' | 'trame' | 'bulle' | 'pont';

const PANELS: { x: number; y: number; w: number; h: number; motif: Motif }[] = [
  { x: 5, y: 5, w: 200, h: 160, motif: 'ville' },
  { x: 215, y: 5, w: 145, h: 160, motif: 'toile' },
  { x: 370, y: 5, w: 145, h: 160, motif: 'eclat' },
  { x: 5, y: 175, w: 125, h: 165, motif: 'vitesse' },
  { x: 140, y: 175, w: 240, h: 165, motif: 'toit' },
  { x: 390, y: 175, w: 125, h: 165, motif: 'trame' },
  { x: 5, y: 350, w: 245, h: 165, motif: 'bulle' },
  { x: 260, y: 350, w: 255, h: 165, motif: 'pont' },
];

/** Des immeubles vus d'en bas, avec leurs fenêtres. */
function cityLines(w: number, h: number, seed: string): string {
  const random = seededRandom(seed);
  let d = '';
  let x = -4;
  while (x < w) {
    const bw = 22 + random() * 26;
    const top = h * (0.12 + random() * 0.5);
    d += `M${f(x)} ${f(h)}V${f(top)}H${f(x + bw)}V${f(h)}`;
    for (let wy = top + 8; wy < h - 6; wy += 12) {
      for (let wx = x + 5; wx < x + bw - 8; wx += 9) d += `M${f(wx)} ${f(wy)}h4v6h-4z`;
    }
    x += bw + 4;
  }
  return d;
}

/** Ce que contient une case : des dessins à l'encre, sans personnage. */
function panelInk(motif: Motif, w: number, h: number): ReactNode {
  switch (motif) {
    case 'ville':
      return <path d={cityLines(w, h, 'case-ville')} />;
    case 'toile': {
      const angles = [90, 105, 120, 135, 150, 165, 180].map((a) => (a * Math.PI) / 180);
      const rays = angles.map(
        (a) => `M${f(w)} 0L${f(w + 220 * Math.cos(a))} ${f(220 * Math.sin(a))}`,
      );
      const rings = [24, 46, 72, 102, 136, 172].map((r) =>
        angles
          .slice(1)
          .map((a, i) => {
            const b = angles[i] ?? 0;
            const m = (a + b) / 2;
            return `M${f(w + r * Math.cos(b))} ${f(r * Math.sin(b))}Q${f(w + r * 0.86 * Math.cos(m))} ${f(r * 0.86 * Math.sin(m))} ${f(w + r * Math.cos(a))} ${f(r * Math.sin(a))}`;
          })
          .join(''),
      );
      // Une petite araignée, au bout de son fil.
      const sx = w * 0.3;
      const sy = h * 0.62;
      const legs = [-1, 1]
        .flatMap((side) =>
          [-0.5, -0.15, 0.2, 0.55].map(
            (k) =>
              `M${f(sx)} ${f(sy + k * 8)}l${f(side * 9)} ${f(-6 + k * 10)}l${f(side * 5)} ${f(8 + k * 6)}`,
          ),
        )
        .join('');
      return (
        <>
          <path d={rays.join('') + rings.join('')} />
          <path d={`M${f(sx)} 0V${f(sy - 6)}${legs}`} />
          <ellipse cx={sx} cy={sy} rx="4" ry="6" fill="currentColor" />
        </>
      );
    }
    case 'eclat': {
      const cx = w / 2;
      const cy = h / 2;
      const pts = Array.from({ length: 28 }, (_, i) => {
        const a = (i / 28) * Math.PI * 2;
        const r = (i % 2 ? 0.24 : 0.44) * Math.min(w, h);
        return `${f(cx + r * Math.cos(a))} ${f(cy + r * Math.sin(a))}`;
      });
      const lines = Array.from({ length: 18 }, (_, i) => {
        const a = (i / 18) * Math.PI * 2 + 0.1;
        return `M${f(cx + 0.55 * w * Math.cos(a))} ${f(cy + 0.55 * h * Math.sin(a))}L${f(cx + 1.2 * w * Math.cos(a))} ${f(cy + 1.2 * h * Math.sin(a))}`;
      });
      return <path d={`M${pts.join('L')}Z${lines.join('')}`} strokeWidth="2.2" />;
    }
    case 'vitesse':
      return (
        <path
          d={Array.from(
            { length: 30 },
            (_, i) => `M${f(i * 8 - 60)} ${f(h)}L${f(i * 8 + 60)} 0`,
          ).join('')}
        />
      );
    case 'toit':
      // Un toit, son château d'eau sur pieds, une lune et deux nuages.
      return (
        <>
          <path d={`M0 ${f(h * 0.72)}H${f(w)}M0 ${f(h * 0.78)}H${f(w)}`} strokeWidth="2.4" />
          <path
            d={`M60 ${f(h * 0.72)}l8-40M100 ${f(h * 0.72)}l-8-40M64 ${f(h * 0.58)}h32M54 ${f(h * 0.48)}v-40h52v40zM50 ${f(h * 0.24)}l30-22 30 22z`}
          />
          <path d={`M54 ${f(h * 0.36)}h52M54 ${f(h * 0.42)}h52`} strokeOpacity="0.6" />
          <circle cx={w - 46} cy="44" r="26" />
          <path d={`M${f(w - 130)} 60q10-14 24-6q10-12 24 0q12-2 12 10h-60z`} />
          <path d={`M${f(w - 70)} 110q8-10 18-4q8-8 18 0q10 0 10 8h-46z`} />
        </>
      );
    case 'trame':
      return (
        <g fill="currentColor" stroke="none">
          {Array.from({ length: 13 }, (_, i) =>
            Array.from({ length: 17 }, (_, j) => (
              <circle
                key={`${String(i)}-${String(j)}`}
                cx={i * 10 + (j % 2) * 5}
                cy={j * 10}
                r={Math.max(0.4, 3.4 * (1 - (i * 10) / w))}
              />
            )),
          )}
        </g>
      );
    case 'bulle':
      // Une bulle de dialogue vide et des onomatopées muettes (des éclats, sans texte).
      return (
        <>
          <path
            d="M20 22h118q14 0 14 14v34q0 14-14 14H70l-22 22 4-22H20q-14 0-14-14V36q0-14 14-14z"
            strokeWidth="2.2"
          />
          <path d={cityLines(w, h, 'case-bulle').slice(0, 900)} strokeOpacity="0.7" />
          <path d="M190 40l10 18 18-6-10 16 16 10-20 2 2 20-14-14-12 14 2-20-20-2 16-10-10-16 18 6z" />
        </>
      );
    case 'pont': {
      // Un pont suspendu, ses câbles, et la ville derrière.
      const deck = h * 0.7;
      const cables = Array.from({ length: 16 }, (_, i) => {
        const x = 20 + i * 14;
        const sag = deck - 70 + 60 * Math.abs((x - 130) / 110) ** 2;
        return `M${f(x)} ${f(deck)}V${f(sag)}`;
      }).join('');
      return (
        <>
          <path d={cityLines(w, h * 0.7, 'case-pont')} strokeOpacity="0.5" />
          <path
            d={`M0 ${f(deck)}H${f(w)}M0 ${f(deck + 8)}H${f(w)}M40 ${f(h)}V${f(deck - 80)}M220 ${f(h)}V${f(deck - 80)}M-30 ${f(deck - 10)}Q40 ${f(deck - 90)} 130 ${f(deck - 12)}Q220 ${f(deck - 90)} 290 ${f(deck - 10)}`}
            strokeWidth="2.4"
          />
          <path d={cables} />
        </>
      );
    }
  }
}

/** Le fil lumineux : une ligne nerveuse, avec ses petits crochets. */
const STRAND = (() => {
  const random = seededRandom('fil');
  const pts: [number, number][] = [];
  for (let t = 0; t <= 1.0001; t += 0.05) {
    const x = 250 + t * 230;
    const y = 210 + t * 260 + Math.sin(t * 9) * 10;
    pts.push([x + (random() - 0.5) * 12, y + (random() - 0.5) * 12]);
  }
  return pts.map((p, i) => `${i ? 'L' : 'M'}${f(p[0])} ${f(p[1])}`).join('');
})();

function Toile({ id }: { id: string }) {
  const url = (name: string) => `url(#${id}-${name})`;
  return (
    <>
      <defs>
        <linearGradient id={`${id}-case`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2f78d8" />
          <stop offset="1" stopColor="#1a4fa6" />
        </linearGradient>
        {PANELS.map((p, i) => (
          <clipPath key={i} id={`${id}-case${String(i)}`}>
            <rect width={p.w} height={p.h} />
          </clipPath>
        ))}
        <pattern
          id={`${id}-planche`}
          width={PAGE}
          height={PAGE}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-11)"
        >
          <rect width={PAGE} height={PAGE} fill="#081a40" />
          {PANELS.map((p, i) => (
            <g key={i} transform={`translate(${String(p.x)} ${String(p.y)})`}>
              <rect width={p.w} height={p.h} fill={url('case')} />
              <g
                clipPath={url(`case${String(i)}`)}
                fill="none"
                stroke="currentColor"
                color="#0a2a63"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity="0.8"
              >
                {panelInk(p.motif, p.w, p.h)}
              </g>
              <rect width={p.w} height={p.h} fill="none" stroke="#06122e" strokeWidth="3" />
            </g>
          ))}
        </pattern>
        {/* La nuit qui mange la planche sur le bord, comme une lumière qui vient d'un côté. */}
        <radialGradient id={`${id}-nuit`} cx="8%" cy="35%" r="95%">
          <stop offset="0" stopColor="#030817" stopOpacity="0.95" />
          <stop offset="0.45" stopColor="#040b22" stopOpacity="0.62" />
          <stop offset="1" stopColor="#040b22" stopOpacity="0.1" />
        </radialGradient>
        <radialGradient id={`${id}-lumiere`} cx="78%" cy="60%" r="55%">
          <stop offset="0" stopColor="#4aa3ff" stopOpacity="0.35" />
          <stop offset="1" stopColor="#4aa3ff" stopOpacity="0" />
        </radialGradient>
        <filter id={`${id}-lueur`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
      </defs>

      <rect width="100%" height="100%" fill={url('planche')} />
      <rect width="100%" height="100%" fill={url('lumiere')} />
      <rect width="100%" height="100%" fill={url('nuit')} />

      {/* Un fil de toile lumineux, qui traverse le coin. */}
      <Corner align="xMaxYMax">
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d={STRAND} stroke="#bfe6ff" strokeWidth="16" opacity="0.45" filter={url('lueur')} />
          <path d={STRAND} stroke="#e9f7ff" strokeWidth="4" opacity="0.85" />
          <path d={STRAND} stroke="#ffffff" strokeWidth="1.5" />
        </g>
      </Corner>
    </>
  );
}

/* --- Espace et passerelle : l'espace en dessin animé, violet, rubans roses et astéroïdes --- */

/** Un astéroïde : un rocher irrégulier, ses cratères, toujours le même (graine fixe). */
function asteroid(seed: string, cx: number, cy: number, r: number) {
  const random = seededRandom(seed);
  const n = 8 + Math.floor(random() * 3);
  const pts: [number, number][] = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + random() * 0.3;
    const k = 0.75 + random() * 0.35;
    return [cx + r * k * Math.cos(a), cy + r * 0.82 * k * Math.sin(a)];
  });
  const craters = Array.from({ length: 2 }, () => ({
    x: cx + (random() - 0.4) * r * 0.9,
    y: cy + (random() - 0.4) * r * 0.7,
    r: r * (0.12 + random() * 0.12),
  }));
  return { d: smoothClosed(pts), craters };
}

const ASTEROIDS_TOP = [
  asteroid('a1', 46, 140, 16),
  asteroid('a2', 92, 96, 7),
  asteroid('a3', 210, 38, 11),
  asteroid('a4', 150, 170, 5),
];
const ASTEROIDS_BOTTOM = [
  asteroid('b1', 250, 350, 22),
  asteroid('b2', 330, 282, 9),
  asteroid('b3', 372, 380, 14),
  asteroid('b4', 168, 380, 8),
];

const SPACE_STARS = (() => {
  const random = seededRandom('ciel-violet');
  return Array.from({ length: 70 }, () => ({
    x: random() * 360,
    y: random() * 360,
    r: 0.4 + random() ** 3 * 1.2,
    o: 0.35 + random() * 0.6,
  }));
})();

/** Des étoiles dorées à quatre branches, en grappes comme dans les dessins animés. */
const GOLD_SPARKLES: [number, number, number][] = [
  [300, 64, 14],
  [334, 92, 7],
  [356, 50, 9],
  [278, 104, 5],
  [52, 236, 10],
  [78, 262, 5],
  [168, 128, 6],
];

function Asteroids({
  items,
  url,
}: {
  items: ReturnType<typeof asteroid>[];
  url: (n: string) => string;
}) {
  return (
    <g>
      {items.map((a, i) => (
        <g key={i}>
          <path d={a.d} fill={url('roche')} stroke="#1a1033" strokeWidth="2" />
          {a.craters.map((c, j) => (
            <ellipse
              key={j}
              cx={c.x}
              cy={c.y}
              rx={c.r}
              ry={c.r * 0.7}
              fill="#1f1440"
              opacity="0.55"
            />
          ))}
        </g>
      ))}
    </g>
  );
}

function Cosmos({ id }: { id: string }) {
  const url = (name: string) => `url(#${id}-${name})`;
  return (
    <>
      <defs>
        <linearGradient id={`${id}-ciel`} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#3d2e94" />
          <stop offset="0.6" stopColor="#2d2176" />
          <stop offset="1" stopColor="#1e165a" />
        </linearGradient>
        <filter id={`${id}-flou`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="24" />
        </filter>
        <filter id={`${id}-doux`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
        <pattern id={`${id}-etoiles`} width="360" height="360" patternUnits="userSpaceOnUse">
          <g fill="#ffffff">
            {SPACE_STARS.map((s, i) => (
              <circle key={i} cx={s.x} cy={s.y} r={s.r} opacity={s.o} />
            ))}
          </g>
          <path
            d={sparkle(120, 80, 4) + sparkle(290, 230, 3) + sparkle(40, 300, 3.5)}
            fill="#ffe2a8"
          />
        </pattern>
        <radialGradient id={`${id}-roche`} cx="32%" cy="28%" r="80%">
          <stop offset="0" stopColor="#7a5bb0" />
          <stop offset="0.5" stopColor="#40306f" />
          <stop offset="1" stopColor="#241844" />
        </radialGradient>
        <radialGradient id={`${id}-geante`} cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="#ffd27a" />
          <stop offset="0.55" stopColor="#f39a3d" />
          <stop offset="1" stopColor="#b3542a" />
        </radialGradient>
        <clipPath id={`${id}-disque`}>
          <circle cx="96" cy="318" r="30" />
        </clipPath>
      </defs>

      <rect width="100%" height="100%" fill={url('ciel')} />

      {/* Nuées : une lueur orangée et rose dans un coin, des nuages plus sombres ailleurs. */}
      <Stretched>
        <g filter={url('flou')}>
          <ellipse cx="350" cy="60" rx="120" ry="70" fill="#f08a3c" opacity="0.55" />
          <ellipse cx="300" cy="110" rx="110" ry="50" fill="#c4479a" opacity="0.5" />
          <ellipse cx="60" cy="330" rx="130" ry="60" fill="#1a1250" opacity="0.7" />
          <ellipse cx="180" cy="220" rx="90" ry="40" fill="#5a3fb8" opacity="0.5" />
        </g>
        <g fill="#2a1f6a" opacity="0.45" stroke="#5242a8" strokeOpacity="0.5" strokeWidth="1.5">
          <path d="M-20 260q40-30 90-12t90-8q50-4 70 30t-60 40q-60 6-110-10t-80-40z" />
          <path d="M240 330q30-24 80-10t70 24q20 30-40 40t-90-14q-30-20-20-40z" />
        </g>
      </Stretched>

      <rect width="100%" height="100%" fill={url('etoiles')} />

      {/* Un ruban rose qui traverse le haut, et ses filets clairs. */}
      <Corner align="xMinYMin">
        <g fill="none" strokeLinecap="round">
          <path
            d="M-900 80C-500 10-300 120 -60 60S260-20 420 40S900 120 1500 20"
            stroke="#a8357f"
            strokeWidth="26"
            opacity="0.85"
          />
          <path
            d="M-900 80C-500 10-300 120 -60 60S260-20 420 40S900 120 1500 20"
            stroke="#f27cc0"
            strokeWidth="18"
          />
          <path
            d="M-900 76C-500 6-300 116 -60 56S260-24 420 36S900 116 1500 16"
            stroke="#ffc2e4"
            strokeWidth="3"
            opacity="0.9"
          />
          <path
            d="M-700 128C-400 70-200 150 20 104S300 50 470 94"
            stroke="#f27cc0"
            strokeWidth="5"
            opacity="0.55"
          />
        </g>
        <Asteroids items={ASTEROIDS_TOP} url={url} />
      </Corner>

      {/* Des traînées cyan, comme un passage en vitesse. */}
      <Corner align="xMinYMax">
        <g stroke="#62e6e2" strokeLinecap="round" opacity="0.75">
          <path d="M-40 300L150 230" strokeWidth="2" />
          <path d="M-60 330L130 262" strokeWidth="1.2" />
          <path d="M-20 352L170 284" strokeWidth="2.6" />
          <path d="M10 372L120 332" strokeWidth="1" />
        </g>
        {/* Une petite géante gazeuse, orange et rayée. */}
        <circle cx="96" cy="318" r="36" fill="#ffb15a" opacity="0.35" filter={url('doux')} />
        <circle cx="96" cy="318" r="30" fill={url('geante')} stroke="#6a2a1a" strokeWidth="2" />
        <g clipPath={url('disque')} fill="none" stroke="#a6461f" strokeOpacity="0.55">
          <path d="M60 304q36-10 72 2" strokeWidth="4" />
          <path d="M60 318q36-8 72 4" strokeWidth="2.5" />
          <path d="M60 334q36-8 72 6" strokeWidth="5" />
        </g>
      </Corner>

      {/* Un second ruban, en bas, et d'autres rochers. */}
      <Corner align="xMaxYMax">
        <g fill="none" strokeLinecap="round">
          <path
            d="M1400 330C900 400 700 300 420 352S120 420 -300 330S-900 300 -1400 360"
            stroke="#a8357f"
            strokeWidth="16"
            opacity="0.8"
          />
          <path
            d="M1400 330C900 400 700 300 420 352S120 420 -300 330S-900 300 -1400 360"
            stroke="#f27cc0"
            strokeWidth="10"
          />
          <path
            d="M1400 327C900 397 700 297 420 349S120 417 -300 327"
            stroke="#ffc2e4"
            strokeWidth="2"
            opacity="0.85"
          />
        </g>
        <Asteroids items={ASTEROIDS_BOTTOM} url={url} />
      </Corner>

      {/* Les grandes étoiles dorées. */}
      <Corner align="xMaxYMin">
        <g fill="#ffe2a8">
          {GOLD_SPARKLES.map(([x, y, s]) => (
            <path key={`${String(x)}-${String(y)}`} d={sparkle(x, y, s)} />
          ))}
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
