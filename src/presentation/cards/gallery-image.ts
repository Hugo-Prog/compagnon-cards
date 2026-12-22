import type { CardImages } from '../../domain/cards/card';
import { CARD_SIZES_REM } from './card-zoom';

/*
 * Quelle image de Scryfall charger pour une tuile de la galerie, selon la taille des cartes.
 * L'image n'est jamais modifiée : on choisit seulement, parmi les tailles que Scryfall sert
 * (petite 146 × 204, normale 488 × 680, grande 672 × 936), la plus petite qui reste nette.
 */

export type GalleryImageSize = 'small' | 'normal' | 'large';

/** Ce que le choix regarde de l'écran. */
export interface GalleryScreen {
  /**
   * Vrai à partir de 768 px : la grille range alors autant de cartes que la place le permet,
   * chacune à la largeur de son cran. En dessous (téléphone), les crans fixent le nombre de
   * cartes par rangée : 4, 3, 2, 2 puis 1.
   */
  grid: boolean;
  /** Pixels de l'écran par pixel CSS (1 sur un écran ordinaire, 2 à 3 sur un téléphone). */
  density: number;
  /**
   * Faux hors ligne : la grande image n'est pas gardée hors ligne, on demande d'abord la
   * normale. Ce n'est qu'un indice (`navigator.onLine` dit seulement s'il y a un réseau) :
   * `galleryImageCandidates` donne les tailles à essayer ensuite.
   */
  online: boolean;
}

/** Largeur d'une carte à chaque cran de la grille, en pixels CSS (16 px par rem). */
const CARD_WIDTHS = CARD_SIZES_REM.map((size) => size * 16);
/** Les colonnes de la grille s'étirent pour remplir la rangée : une carte est un peu plus large. */
const STRETCH = 1.25;
/** Largeur de l'image normale, et l'agrandissement qu'on lui tolère avant de la trouver floue. */
const NORMAL_WIDTH = 488;
const TOLERANCE = 1.12;

/**
 * La taille d'image d'un cran :
 * - crans 0 et 1 : la petite, comme avant (débit, et c'est elle que le hors-ligne garde) ;
 * - ensuite la normale, tant qu'elle couvre les pixels de l'écran ;
 * - la grande aux crans 5 et 6 (cartes de 384 à 600 px), et dès qu'un écran dense demande plus
 *   de pixels que la normale n'en a : cran 4 à partir d'une densité de 1,5, cran 3 à partir
 *   de 2 ; sur téléphone, seulement au cran 4 (une carte par rangée).
 */
export function galleryImageSize(zoom: number, screen: GalleryScreen): GalleryImageSize {
  if (zoom <= 1) return 'small';
  if (!screen.online) return 'normal';
  if (!screen.grid) return zoom >= 4 && screen.density >= 1.5 ? 'large' : 'normal';
  if (zoom >= 5) return 'large';
  const width = (CARD_WIDTHS[zoom] ?? 304) * STRETCH;
  return width * screen.density > NORMAL_WIDTH * TOLERANCE ? 'large' : 'normal';
}

/**
 * Les adresses à essayer pour une tuile, dans l'ordre : la taille demandée, puis les autres,
 * de la plus proche à la plus éloignée. Hors ligne, on ne sait pas d'avance laquelle est en
 * cache : la grande si la galerie a été parcourue en grand, la normale et la petite si
 * l'extension est gardée hors ligne. Si l'une ne vient pas, la suivante prend sa place.
 */
export function galleryImageCandidates(images: CardImages, size: GalleryImageSize): string[] {
  const order: Record<GalleryImageSize, readonly GalleryImageSize[]> = {
    small: ['small', 'normal', 'large'],
    normal: ['normal', 'large', 'small'],
    large: ['large', 'normal', 'small'],
  };
  const urls = order[size].map((other) => images[other]);
  // Sans grande image connue (ancien cache), ou deux tailles à la même adresse : une seule fois.
  return [...new Set(urls.filter((url) => url !== undefined))];
}

/** L'écran de cet appareil, tel que le choix le regarde. Sans `matchMedia` : un téléphone. */
export function currentGalleryScreen(): GalleryScreen {
  return {
    grid: typeof matchMedia === 'function' && matchMedia('(min-width: 48rem)').matches,
    density: typeof devicePixelRatio === 'number' && devicePixelRatio > 0 ? devicePixelRatio : 1,
    online: typeof navigator === 'undefined' || navigator.onLine,
  };
}
