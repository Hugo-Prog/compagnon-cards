/**
 * Hors ligne : quelles images garder pour une extension, et combien de place prévoir.
 * Fonctions pures, sans navigateur ni réseau.
 */
import type { Card, CardImages } from '../cards/card';

/**
 * Formats d'image gardés hors ligne : la galerie (`small`), la fiche (`normal`) et le dos des
 * cartes (`back`, pour ouvrir des boosters en mode avion ; un ou deux par extension).
 */
export type OfflineImageKind = 'small' | 'normal' | 'back';

export interface OfflineImage {
  url: string;
  kind: OfflineImageKind;
}

/**
 * Poids moyen d'une image Scryfall, en octets, pour estimer la place avant de télécharger.
 * Ordre de grandeur : environ 100 Ko par carte, soit 30 Mo pour une extension de 300 cartes.
 */
export const ESTIMATED_IMAGE_BYTES: Readonly<Record<OfflineImageKind, number>> = {
  small: 15_000,
  normal: 85_000,
  back: 85_000,
};

/** Extension gardée hors ligne. */
export interface OfflineSet {
  /** Code de l'extension, en minuscules. */
  set: string;
  downloadedAt: Date;
  imageCount: number;
  /** Place occupée par ses images, en octets (mesurée, ou estimée quand le navigateur la cache). */
  bytes: number;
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
 * Images `small` et `normal` de toutes les cartes, faces comprises, et leurs dos, sans
 * doublon (un même dos sert à presque toutes les cartes), dans l'ordre des cartes.
 */
export function offlineImagesOf(cards: readonly Card[]): OfflineImage[] {
  const seen = new Set<string>();
  const result: OfflineImage[] = [];
  for (const card of cards) {
    const all = [
      ...imagesOf(card.images),
      ...(card.faces ?? []).flatMap((f) => imagesOf(f.images)),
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
