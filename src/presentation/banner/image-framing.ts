import { MAX_IMAGE_ZOOM, TRIM_MARGIN, type ImageFrame } from './banner-prefs';

/*
 * Le cadrage de « Mon image », en fonctions pures : la forme d'une image, les réglages proposés
 * à l'import selon cette forme, la place que l'image prend dans sa zone (le bandeau, ou tout
 * l'écran), et les phrases qui l'expliquent. L'écran réel et l'aperçu de la fenêtre « Cadrer mon
 * image » passent par les mêmes calculs.
 */

export interface Size {
  width: number;
  height: number;
}

/** Une boîte dans sa zone, en pixels de la zone. */
export interface Box extends Size {
  left: number;
  top: number;
}

/** La forme d'une image : ce qui décide des réglages proposés. */
export type ImageShape = 'hauteur' | 'carree' | 'paysage' | 'large';

/** L'écran où l'on règle : un ordinateur (grand écran) ou un téléphone. */
export type Device = 'ordinateur' | 'telephone';

/** En dessous de ce rapport largeur / hauteur, l'image est « en hauteur ». */
const TALL_BELOW = 0.85;
/** Jusqu'à ce rapport, elle est « presque carrée ». */
const SQUARE_UNTIL = 1.2;
/** À partir de ce rapport, elle est « très large » : elle a la forme d'un bandeau. */
const WIDE_FROM = 2.4;

/** Le rapport largeur / hauteur d'une image, ou undefined si ses dimensions ne valent rien. */
export function ratioOf(size: Size | undefined): number | undefined {
  if (!size) return undefined;
  const ratio = size.width / size.height;
  return Number.isFinite(ratio) && ratio > 0 ? ratio : undefined;
}

export function imageShape(size: Size): ImageShape {
  const ratio = ratioOf(size);
  // Des dimensions inconnues : on fait comme pour une image ordinaire, presque carrée.
  if (ratio === undefined) return 'carree';
  if (ratio < TALL_BELOW) return 'hauteur';
  if (ratio <= SQUARE_UNTIL) return 'carree';
  return ratio < WIDE_FROM ? 'paysage' : 'large';
}

const SHAPE_LABELS: Record<ImageShape, string> = {
  hauteur: 'en hauteur',
  carree: 'presque carrée',
  paysage: 'paysage',
  large: 'très large · paysage',
};

/**
 * La forme de l'image dite en clair, avec ses dimensions (« en hauteur · 600 × 900 »). Une image
 * très large le dit déjà en deux mots : ses dimensions n'y tiendraient plus.
 */
export function shapeLabel(size: Size): string {
  const shape = imageShape(size);
  if (shape === 'large') return SHAPE_LABELS[shape];
  return `${SHAPE_LABELS[shape]} · ${String(size.width)} × ${String(size.height)}`;
}

/**
 * Les réglages proposés à l'import, selon la forme de l'image :
 * - très large : elle a la forme du bandeau, elle le remplit (Bandeau seulement, Remplir, Centre) ;
 * - en hauteur ou presque carrée : rognée dans un bandeau, elle perdrait presque tout ; elle
 *   passe derrière toute la page, entière, à droite du titre sur ordinateur, au centre sur
 *   téléphone (où elle prend toute la largeur) ;
 * - en paysage : comme une image très large sur téléphone (son bandeau a cette forme), comme une
 *   image en hauteur sur ordinateur (son bandeau, très allongé, en couperait la moitié).
 */
export function suggestFrame(shape: ImageShape, device: Device): ImageFrame {
  const base = { zoom: 1, trim: false, name: null };
  if (shape === 'large' || (shape === 'paysage' && device === 'telephone')) {
    return { ...base, format: 'bandeau', fit: 'remplir', x: 50, y: 50 };
  }
  // En haut de la page : plus bas, les cartes la cacheraient.
  return { ...base, format: 'ecran', fit: 'entiere', x: device === 'ordinateur' ? 100 : 50, y: 0 };
}

/**
 * De combien l'affichage grandit pour sortir du cadre la marge rognée, de chaque côté : la
 * partie gardée de l'image prend alors exactement la place de l'image entière.
 */
export const TRIM_SCALE = 1 / (1 - 2 * TRIM_MARGIN);

/**
 * La place de l'image dans sa zone. Entière, elle tient dans la zone ; en Remplir, elle la
 * couvre ; le zoom l'agrandit ensuite. Elle se cale selon `x` et `y` : à 0, son bord gauche (ou
 * haut) touche celui de la zone ; à 100, le droit (ou le bas) ; quand elle déborde, c'est donc la
 * partie de l'image qu'on garde. Avec le rognage des bords, la boîte rendue est celle de la partie
 * gardée de l'image (sa marge sort du cadre).
 */
export function frameBox(frame: ImageFrame, ratio: number, zone: Size): Box {
  const fitted =
    frame.fit === 'remplir'
      ? Math.max(zone.width, zone.height * ratio)
      : Math.min(zone.width, zone.height * ratio);
  const width = fitted * frame.zoom;
  const height = width / ratio;
  // « || 0 » : jamais de zéro négatif quand l'image, plus grande que la zone, est calée à 0.
  return {
    left: ((zone.width - width) * frame.x) / 100 || 0,
    top: ((zone.height - height) * frame.y) / 100 || 0,
    width,
    height,
  };
}

/**
 * Les mêmes calculs, confiés à la feuille de style : les variables de `.image-cadree`
 * (styles.css), qui mesure la zone elle-même (unités `cqw` et `cqh`). Le rendu suit ainsi la
 * taille de l'écran sans rien mesurer ici.
 */
export function frameVariables(frame: ImageFrame, ratio: number): Record<string, string> {
  return {
    '--r': String(ratio),
    '--z': String(frame.zoom),
    '--x': String(frame.x / 100),
    '--y': String(frame.y / 100),
    '--t': String(frame.trim ? TRIM_SCALE : 1),
  };
}

const clampPercent = (v: number) => Math.min(100, Math.max(0, v));

/**
 * Déplace l'image de `dx` et `dy` pixels dans sa zone : elle suit le doigt. Sans marge de
 * manœuvre sur un axe (elle y a juste la taille de la zone), elle n'y bouge pas.
 */
export function moveFrame(
  frame: ImageFrame,
  ratio: number,
  zone: Size,
  dx: number,
  dy: number,
): ImageFrame {
  const box = frameBox(frame, ratio, zone);
  const freeX = zone.width - box.width;
  const freeY = zone.height - box.height;
  return {
    ...frame,
    x: Math.abs(freeX) < 0.5 ? frame.x : clampPercent(frame.x + (dx / freeX) * 100),
    y: Math.abs(freeY) < 0.5 ? frame.y : clampPercent(frame.y + (dy / freeY) * 100),
  };
}

/** La grille de cartes d'une page, mesurée : de quoi savoir combien de cartes la remplissent. */
export interface CardGrid {
  /** Le nombre de cartes par rangée. */
  columns: number;
  /** La hauteur d'une rangée, et l'écart entre deux rangées. */
  rowHeight: number;
  gap: number;
  /** Où commence la grille, depuis le haut de la page. */
  top: number;
}

/** Jamais plus de cartes que cela dans l'aperçu, quelle que soit la mesure. */
const MAX_PREVIEW_CARDS = 600;

/**
 * Combien de cartes il faut pour que la grille descende jusqu'au bas de la page montrée (la
 * dernière rangée peut en dépasser) : autant de rangées que nécessaire, pleines. Une grille qu'on
 * n'a pas pu mesurer ne dit rien (undefined).
 */
export function cardsToFill(grid: CardGrid, pageHeight: number): number | undefined {
  const { columns, rowHeight, gap, top } = grid;
  if (![columns, rowHeight, gap, top, pageHeight].every(Number.isFinite)) return undefined;
  if (columns < 1 || rowHeight <= 0 || gap < 0) return undefined;
  const rows = Math.max(1, Math.ceil((pageHeight - top + gap) / (rowHeight + gap)));
  return Math.min(MAX_PREVIEW_CARDS, Math.round(columns) * rows);
}

/** Le zoom, borné et arrondi au centième. */
export function clampZoom(zoom: number): number {
  return Math.min(MAX_IMAGE_ZOOM, Math.max(1, Math.round(zoom * 100) / 100));
}

/** Les trois positions proposées, et la plus proche d'un cadrage déplacé à la main. */
export const POSITIONS: readonly { label: string; x: number }[] = [
  { label: 'Gauche', x: 0 },
  { label: 'Centre', x: 50 },
  { label: 'Droite', x: 100 },
];

export function positionLabel(x: number): string {
  if (x < 25) return 'Gauche';
  return x > 75 ? 'Droite' : 'Centre';
}

export const FORMAT_LABELS: Record<ImageFrame['format'], string> = {
  bandeau: 'Bandeau seulement',
  ecran: 'Tout l’écran',
};

export const FIT_LABELS: Record<ImageFrame['fit'], string> = {
  entiere: 'Entière',
  remplir: 'Remplir',
};

/** Le cadrage en une ligne, pour le menu du bandeau : « Tout l’écran · Entière · Droite ». */
export function frameSummary(frame: ImageFrame): string {
  const parts = [FORMAT_LABELS[frame.format], FIT_LABELS[frame.fit], positionLabel(frame.x)];
  if (frame.zoom > 1) parts.push(`zoom ${zoomLabel(frame.zoom)}`);
  return parts.join(' · ');
}

/** Le zoom en pourcentage : « 160 % ». */
export function zoomLabel(zoom: number): string {
  return `${String(Math.round(zoom * 100))} %`;
}

/** Ce que fait l'ajustement choisi. */
export function fitSentence(fit: ImageFrame['fit']): string {
  return fit === 'entiere'
    ? 'Entière : toute l’image se voit, le reste prend la couleur de l’extension.'
    : 'Remplir : l’image couvre toute la zone, quitte à être rognée.';
}

const SHAPE_NAMES: Record<ImageShape, string> = {
  hauteur: 'Image en hauteur',
  carree: 'Image presque carrée',
  paysage: 'Image en paysage',
  large: 'Image très large',
};

/** Le conseil de la fenêtre, selon la forme de l'image, l'écran et le format choisi. */
export function framingAdvice(
  shape: ImageShape,
  device: Device,
  format: ImageFrame['format'],
): string {
  const name = SHAPE_NAMES[shape];
  if (format === 'bandeau') {
    // Le bandeau est très allongé sur ordinateur, à peine plus large que haut sur téléphone.
    const fills = device === 'ordinateur' ? shape === 'large' : shape === 'paysage';
    if (fills) {
      return `${name} : elle remplit le bandeau sans presque rien perdre. Sous le bandeau, les cartes restent sur le fond uni de l’extension.`;
    }
    if (shape === 'large') {
      return `${name} : le bandeau n’en garde que le milieu. Fais glisser pour choisir la partie gardée.`;
    }
    if (shape === 'paysage') {
      return `${name} : le bandeau n’en garde qu’une bande. Zoome puis fais glisser pour choisir la partie gardée.`;
    }
    return `${name} : le bandeau n’en garde qu’une bande. Zoome puis fais glisser pour garder l’essentiel (les visages, par exemple).`;
  }
  if (shape === 'hauteur' || shape === 'carree') {
    return device === 'ordinateur'
      ? `${name} : en Entière, elle ne prend qu’une bande de l’écran, le reste garde la couleur de l’extension. Droite la cale à côté du titre (proposé à l’import). Si elle a des bords blancs, zoome un peu ou rogne-les.`
      : `${name} : elle prend toute la largeur, Gauche, Centre et Droite n’agissent qu’après un zoom. Si elle a des bords blancs, ils longent l’écran : rogne-les.`;
  }
  return `${name} : en Entière, elle reste en haut de la page, derrière le titre ; en Remplir, elle couvre toute la page, ses côtés rognés.`;
}
