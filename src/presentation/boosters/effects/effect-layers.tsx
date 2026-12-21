import type { CSSProperties } from 'react';

/*
 * Les décors des effets d'ouverture : traits de lumière, éclats, orbes, bulle… Chaque effet a
 * son composant ; l'animation elle-même est en CSS (styles.css, section « Ouverture animée »),
 * réglée sur la durée de l'effet (`--duree`). Ces décors sont tous dessinés par l'appli et
 * posés au-dessus du sachet, jamais sur l'illustration : quand un effet couvre ou brise le corps
 * du sachet, la fenêtre de l'illustration (image, dégradé et crédit ensemble) s'efface d'abord
 * d'un bloc. Rien n'est posé sur une carte face visible : les cartes sortent face cachée.
 */

export interface EffectLayersProps {
  /** Vrai quand un appui long a déjà rempli l'anneau (effet « charge ») : l'effet éclate tout de suite. */
  charged: boolean;
}

/** Des variables CSS sur un élément. */
const vars = (values: Record<string, string | number>) => values as CSSProperties;

/** Le faisceau de lumière qui sort du haut du sachet ouvert. */
function Beam() {
  return <span className="fx-faisceau" />;
}

/** Tirer : le doigt glisse le long du haut, la soudure s'ouvre derrière lui, le haut se rabat. */
export function PullLayers() {
  return (
    <>
      <span className="fx-sillage" />
      <span className="fx-fente" />
      <span className="fx-doigt" />
      <Beam />
    </>
  );
}

/** Couper : un trait net comme une lame, un éclair, le haut s'envole en tournoyant. */
export function CutLayers() {
  return (
    <>
      <span className="fx-lame" />
      <span className="fx-pointe" />
      <span className="fx-eclair" />
      <Beam />
    </>
  );
}

/** Les morceaux du sachet qui éclate (arracher) : leur forme et leur envol. */
const TORN_PIECES = [
  { clip: '50% 45%, 0% 0%, 45% 0%', dx: '-6cqi', dy: '-110cqi', dr: '-50deg' },
  { clip: '50% 45%, 45% 0%, 100% 0%', dx: '45cqi', dy: '-60cqi', dr: '75deg' },
  { clip: '50% 45%, 100% 0%, 100% 40%', dx: '120cqi', dy: '20cqi', dr: '-50deg' },
  { clip: '50% 45%, 100% 40%, 100% 100%', dx: '150cqi', dy: '90cqi', dr: '48deg' },
  { clip: '50% 45%, 100% 100%, 50% 100%', dx: '-4cqi', dy: '200cqi', dr: '-35deg' },
  { clip: '50% 45%, 50% 100%, 0% 100%', dx: '-60cqi', dy: '150cqi', dr: '90deg' },
  { clip: '50% 45%, 0% 100%, 0% 50%', dx: '-140cqi', dy: '80cqi', dr: '-70deg' },
  { clip: '50% 45%, 0% 50%, 0% 0%', dx: '-150cqi', dy: '10cqi', dr: '97deg' },
] as const;

/** Arracher : une déchirure lumineuse en travers, le sachet tremble puis éclate. */
export function TearLayers() {
  return (
    <>
      <svg className="fx-dechirure" viewBox="0 0 210 340" preserveAspectRatio="none">
        <path
          d="M14 70 L52 104 L44 128 L96 162 L88 190 L148 230 L140 254 L198 292"
          pathLength={100}
        />
      </svg>
      <span className="fx-souffle" />
      {TORN_PIECES.map((piece) => (
        <span
          key={piece.clip}
          className="fx-morceau"
          style={vars({
            clipPath: `polygon(${piece.clip})`,
            '--dx': piece.dx,
            '--dy': piece.dy,
            '--dr': piece.dr,
          })}
        />
      ))}
    </>
  );
}

/** Dématérialisation : une ligne de lumière monte, le sachet se dissout derrière elle. */
export function DematerializeLayers() {
  return (
    <>
      <span className="fx-ligne">
        {[12, 30, 47, 63, 81, 94].map((x, i) => (
          <span key={x} className="fx-point" style={vars({ left: `${String(x)}%`, '--t': i })} />
        ))}
      </span>
      <span className="fx-contour" />
      <span className="fx-halo" />
    </>
  );
}

/**
 * La fronde : le sachet est tiré vers le bas, puis file vers le haut ; les cartes retombent.
 * Les traits de vitesse sont derrière le sachet (`.ouverture--fronde::before`).
 */
export function SlingLayers() {
  return (
    <>
      <span className="fx-fleches" />
      <span className="fx-ombre" />
    </>
  );
}

/** Charge : un contour de lumière se remplit, le sachet vibre, puis tout éclate en lumière. */
export function ChargeLayers({ charged }: EffectLayersProps) {
  return (
    <>
      <svg
        className={`fx-anneau${charged ? ' fx-anneau--plein' : ''}`}
        viewBox="0 0 220 350"
        preserveAspectRatio="none"
      >
        <rect x="3" y="3" width="214" height="344" rx="14" pathLength={100} />
      </svg>
      <span className="fx-rayons" />
      <span className="fx-flash" />
    </>
  );
}

/**
 * Les étincelles du sachet secoué : position de départ (de part et d'autre du sachet, jamais
 * sur l'illustration), sens de chute, instant.
 */
const SPARKS = [
  { x: -4, dx: '-14cqi', t: 0.1 },
  { x: 102, dx: '22cqi', t: 0.13 },
  { x: -7, dx: '-20cqi', t: 0.17 },
  { x: 105, dx: '12cqi', t: 0.21 },
  { x: -3, dx: '-24cqi', t: 0.25 },
  { x: 103, dx: '18cqi', t: 0.29 },
  { x: -6, dx: '-12cqi', t: 0.33 },
  { x: 106, dx: '26cqi', t: 0.37 },
] as const;

/** Secouer : le sachet tremble de plus en plus et lâche des étincelles, puis le haut saute. */
export function ShakeLayers() {
  return (
    <>
      {SPARKS.map((spark) => (
        <span
          key={spark.t}
          className="fx-etincelle"
          style={vars({ left: `${String(spark.x)}%`, '--dx': spark.dx, '--t': spark.t })}
        />
      ))}
      <span className="fx-flash fx-flash--haut" />
      <Beam />
    </>
  );
}

/** Les morceaux de cire du sceau brisé : forme et envol. */
const WAX_PIECES = [
  { clip: '50% 50%, 100% 50%, 85% 100%', dx: '60cqi', dy: '-30cqi', dr: '40deg' },
  { clip: '50% 50%, 85% 100%, 15% 100%', dx: '-20cqi', dy: '-70cqi', dr: '-60deg' },
  { clip: '50% 50%, 15% 100%, 0% 50%', dx: '-60cqi', dy: '-20cqi', dr: '35deg' },
  { clip: '50% 50%, 0% 50%, 20% 0%', dx: '-45cqi', dy: '-45cqi', dr: '-120deg' },
  { clip: '50% 50%, 20% 0%, 70% 0%', dx: '12cqi', dy: '-60cqi', dr: '-160deg' },
  { clip: '50% 50%, 70% 0%, 100% 50%', dx: '58cqi', dy: '-12cqi', dr: '110deg' },
] as const;

/** Sceau : le sceau fissuré éclate en morceaux, le haut s'ouvre et les cartes montent. */
export function SealLayers() {
  return (
    <>
      <span className="fx-cire">
        {WAX_PIECES.map((piece) => (
          <span
            key={piece.clip}
            className="fx-cire__morceau"
            style={vars({
              clipPath: `polygon(${piece.clip})`,
              '--dx': piece.dx,
              '--dy': piece.dy,
              '--dr': piece.dr,
            })}
          />
        ))}
      </span>
      <span className="fx-flash fx-flash--sceau" />
      <Beam />
    </>
  );
}

/**
 * Super-héros : une case de bande dessinée, un impact, « CRAC ! », le haut saute. La case et
 * ses traits de vitesse sont derrière le sachet (`.ouverture--bd::before` et `::after`).
 */
export function ComicLayers() {
  return (
    <>
      <span className="fx-choc" />
      <span className="fx-bulle">CRAC&nbsp;!</span>
      <span className="fx-flash fx-flash--haut" />
    </>
  );
}

/** Les poussières d'or du parchemin : position et instant. */
const GOLD_DUST = [
  { x: 14, t: 0.36 },
  { x: 78, t: 0.4 },
  { x: 40, t: 0.44 },
  { x: 90, t: 0.48 },
  { x: 24, t: 0.52 },
  { x: 62, t: 0.55 },
  { x: 6, t: 0.58 },
  { x: 52, t: 0.61 },
] as const;

/** Fantasy héroïque : un sceau doré se fend, le sachet s'enroule comme un parchemin. */
export function ScrollLayers() {
  return (
    <>
      <span className="fx-lueur-or" />
      <span className="fx-sceau-or">
        <svg viewBox="0 0 58 58" className="fx-sceau-or__fissure">
          <path d="M29 4 L26 18 L32 30 L25 42 L29 54" pathLength={100} />
        </svg>
      </span>
      <span className="fx-moitie fx-moitie--g" />
      <span className="fx-moitie fx-moitie--d" />
      <span className="fx-rouleau" />
      {GOLD_DUST.map((dust) => (
        <span
          key={dust.t}
          className="fx-or"
          style={vars({ left: `${String(dust.x)}%`, '--t': dust.t })}
        />
      ))}
      <span className="fx-halo fx-halo--or" />
    </>
  );
}

/** Les facettes de la gaine de cristal : une grille de triangles, du doigt vers les bords. */
const CRYSTAL_COLUMNS = 4;
const CRYSTAL_ROWS = 6;
/** Là où le doigt pose le cristal (en unités du dessin, 210 × 340). */
const CRYSTAL_ORIGIN = { x: 60, y: 110 };

interface Facet {
  points: string;
  /** Instant d'apparition, en part de la durée. */
  t: number;
  dx: number;
  dy: number;
  dr: number;
}

function crystalFacets(): Facet[] {
  const w = 210 / CRYSTAL_COLUMNS;
  const h = 340 / CRYSTAL_ROWS;
  const far = Math.hypot(210, 340);
  const facets: Facet[] = [];
  for (let row = 0; row < CRYSTAL_ROWS; row += 1) {
    for (let col = 0; col < CRYSTAL_COLUMNS; col += 1) {
      const x = col * w;
      const y = row * h;
      // Une diagonale sur deux change de sens : un pavage moins régulier.
      const flip = (row + col) % 2 === 0;
      const halves = flip
        ? [
            [x, y, x + w, y, x, y + h],
            [x + w, y, x + w, y + h, x, y + h],
          ]
        : [
            [x, y, x + w, y, x + w, y + h],
            [x, y, x + w, y + h, x, y + h],
          ];
      halves.forEach((p, half) => {
        const cx = ((p[0] ?? 0) + (p[2] ?? 0) + (p[4] ?? 0)) / 3;
        const cy = ((p[1] ?? 0) + (p[3] ?? 0) + (p[5] ?? 0)) / 3;
        const distance = Math.hypot(cx - CRYSTAL_ORIGIN.x, cy - CRYSTAL_ORIGIN.y) / far;
        // Les éclats s'écartent du centre du sachet.
        const ax = cx - 105;
        const ay = cy - 170;
        const norm = Math.max(1, Math.hypot(ax, ay));
        facets.push({
          points: `${String(p[0])},${String(p[1])} ${String(p[2])},${String(p[3])} ${String(p[4])},${String(p[5])}`,
          t: Math.round((0.1 + distance * 0.3) * 1000) / 1000,
          dx: Math.round((ax / norm) * 160),
          dy: Math.round((ay / norm) * 160),
          dr: (row * CRYSTAL_COLUMNS + col + half) % 2 === 0 ? 40 : -40,
        });
      });
    }
  }
  return facets;
}

const CRYSTAL_FACETS = crystalFacets();

/** Fantasy japonaise : une gaine de cristal couvre le sachet, se fissure et vole en éclats. */
export function CrystalLayers() {
  return (
    <>
      <svg className="fx-cristal" viewBox="0 0 210 340" preserveAspectRatio="none">
        {CRYSTAL_FACETS.map((facet) => (
          <g
            key={facet.points}
            className="fx-cristal__eclat"
            style={vars({
              '--dx': `${String(facet.dx)}px`,
              '--dy': `${String(facet.dy)}px`,
              '--dr': `${String(facet.dr)}deg`,
            })}
          >
            <polygon
              className="fx-cristal__facette"
              points={facet.points}
              style={vars({ '--t': facet.t })}
            />
          </g>
        ))}
        <path
          className="fx-cristal__fissures"
          d="M60 110 L20 40 M60 110 L150 60 M60 110 L190 200 M60 110 L80 300 M60 110 L10 230"
          pathLength={100}
        />
      </svg>
      <span className="fx-halo fx-halo--bleu" />
    </>
  );
}

/** Les cinq couleurs du jeu, dans l'ordre du cercle : blanc, bleu, noir, rouge, vert. */
const MANA = ['blanc', 'bleu', 'noir', 'rouge', 'vert'] as const;

/** Extensions classiques : cinq orbes tournent de plus en plus vite et se rejoignent. */
export function ManaLayers() {
  return (
    <>
      <span className="fx-arc" />
      <span className="fx-orbites">
        {MANA.map((color, i) => (
          <span key={color} className="fx-orbite" style={vars({ '--i': i })}>
            <span className={`fx-orbe fx-orbe--${color}`} />
          </span>
        ))}
      </span>
      <span className="fx-flash fx-flash--centre" />
      <span className="fx-onde" />
    </>
  );
}
