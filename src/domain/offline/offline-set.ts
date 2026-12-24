/**
 * Hors ligne : quelles images garder pour une extension, et combien de place prévoir.
 * Fonctions pures, sans navigateur ni réseau.
 */
import type { Card, CardImages } from '../cards/card';
import { shownFaces } from '../cards/card-faces';

/**
 * Images gardées hors ligne : la vignette de la galerie (`small`) et la carte de la fiche
 * (`normal`), au sens de `CardImages`, des images WebP depuis la 0.4.0-beta.2 ; et le dos des
 * cartes (`back`, pour ouvrir des boosters en mode avion ; un ou deux par extension).
 */
export type OfflineImageKind = 'small' | 'normal' | 'back';

export interface OfflineImage {
  url: string;
  kind: OfflineImageKind;
}

/**
 * Poids moyen d'une image WebP de Scryfall, en octets, pour estimer la place avant de
 * télécharger. Ordre de grandeur : environ 60 Ko par carte, soit 18 Mo pour une extension de
 * 300 cartes (mesuré le 22 décembre 2026 sur cinq cartes : vignettes de 7 à 9 Ko, cartes de
 * 39 à 59 Ko ; les JPEG d'avant pesaient environ 100 Ko par carte).
 */
export const ESTIMATED_IMAGE_BYTES: Readonly<Record<OfflineImageKind, number>> = {
  small: 9_000,
  normal: 50_000,
  // Le dos reste une image JPEG, servie par un autre hôte que les cartes.
  back: 85_000,
};

/**
 * Version des adresses d'images gardées hors ligne. 2 : images WebP (`thumb` et `grid`),
 * 22 décembre 2026. Une extension gardée avant (images JPEG `small` et `normal`, que Scryfall
 * retire après le 1er janvier 2027) n'a pas de version : ses images sont à retélécharger.
 */
export const OFFLINE_IMAGE_FORMAT = 2;

/** Extension gardée hors ligne. */
export interface OfflineSet {
  /** Code de l'extension, en minuscules. */
  set: string;
  downloadedAt: Date;
  imageCount: number;
  /** Place occupée par ses images, en octets (mesurée, ou estimée quand le navigateur la cache). */
  bytes: number;
  /** Version des adresses de ses images (`OFFLINE_IMAGE_FORMAT`) ; absente avant la version 2. */
  imageFormat?: number | undefined;
}

/**
 * Vrai si les images gardées pour cette extension datent d'un ancien format d'adresses :
 * elle ne doit plus s'annoncer « gardée hors ligne » tant qu'elles ne sont pas retéléchargées.
 */
export function needsRedownload(set: Pick<OfflineSet, 'imageFormat'>): boolean {
  return set.imageFormat !== OFFLINE_IMAGE_FORMAT;
}

/** Progression d'un téléchargement : `done` images traitées sur `total`. */
export interface OfflineProgress {
  done: number;
  total: number;
}

function imagesOf(images: CardImages | undefined): OfflineImage[] {
  return images
    ? [
        { url: images.small, kind: 'small' },
        { url: images.normal, kind: 'normal' },
      ]
    : [];
}

/**
 * Vignette et carte de toutes les cartes, faces comprises, et leurs dos, sans doublon (un
 * même dos sert à presque toutes les cartes), dans l'ordre des cartes. L'illustration seule
 * et la grande image ne sont jamais gardées, ni le verso de remplacement d'une carte d'art, que
 * l'appli ne montre nulle part (`shownFaces` ; le vrai verso imprimé de quelques-unes, lui, est
 * gardé).
 */
export function offlineImagesOf(cards: readonly Card[]): OfflineImage[] {
  const seen = new Set<string>();
  const result: OfflineImage[] = [];
  for (const card of cards) {
    const all = [
      ...imagesOf(card.images),
      ...shownFaces(card).flatMap((f) => imagesOf(f.images)),
      ...(card.backImage === undefined ? [] : [{ url: card.backImage, kind: 'back' as const }]),
    ];
    for (const image of all) {
      if (!seen.has(image.url)) {
        seen.add(image.url);
        result.push(image);
      }
    }
  }
  return result;
}

/** Place estimée, en octets, pour garder ces cartes hors ligne. */
export function estimateOfflineBytes(cards: readonly Card[]): number {
  return offlineImagesOf(cards).reduce((sum, image) => sum + ESTIMATED_IMAGE_BYTES[image.kind], 0);
}

/** Place totale occupée par les extensions gardées hors ligne. */
export function totalOfflineBytes(sets: readonly Pick<OfflineSet, 'bytes'>[]): number {
  return sets.reduce((sum, s) => sum + s.bytes, 0);
}
