import { displayName, type Card, type CardFace, type CardImages } from './card';

/*
 * Les faces d'une carte que l'appli montre : lesquelles se regardent une à une (le bouton
 * « Retourner la carte » de la fiche, « Voir l'autre face » d'un booster ouvert), et lesquelles
 * se lisent ensemble.
 *
 * Cas à part, la carte d'art (extensions « Art Series », disposition `art_series` de Scryfall) :
 * une illustration au recto, et un verso sans intérêt pour jouer. Scryfall décrit ce verso
 * comme une seconde face, presque toujours du même nom que la première (type « Card », texte
 * vide), et sert souvent à sa place une image grise « Reverse face not yet available », que
 * rien dans les données ne distingue d'un vrai verso. Décision de Hugo (décembre 2026) : une carte
 * d'art ne se retourne pas, on n'en montre que la face avant.
 *
 * Ce que la règle laisse de côté (cartes réelles regardées le 23 décembre 2026) : le verso porte
 * la ligne de l'artiste et le copyright, que le recto, illustration nue, n'a pas ; la fiche
 * d'une carte d'art les écrit donc elle-même. Et pour 10 cartes de l'extension `aafr`, le verso
 * est une vraie face imprimée, d'un autre nom : elle n'est plus visible (point ouvert de
 * `docs/versions/v0.5.0.md`).
 */

/** Une face qui a sa propre image. */
export type ImageFace = CardFace & { images: CardImages };

/** Vrai pour une carte d'art : la seule disposition dont le verso ne se montre jamais. */
export function isArtCard(card: Pick<Card, 'layout'>): boolean {
  return card.layout === 'art_series';
}

/**
 * Les faces à montrer une à une : celles qui ont leur propre image (cartes recto verso,
 * réversibles, jetons à deux faces…). Deux faces ou plus : la carte se retourne. Une carte
 * partagée ou à aventure n'en a aucune (ses moitiés sont sur la même image), et une carte d'art
 * n'a que sa face avant.
 */
export function shownFaces(card: Pick<Card, 'layout' | 'faces'>): ImageFace[] {
  const faces = isArtCard(card) ? (card.faces ?? []).slice(0, 1) : (card.faces ?? []);
  return faces.filter((face): face is ImageFace => face.images !== undefined);
}

/** Vrai si la carte se retourne : elle a au moins deux faces à montrer une à une. */
export function canFlip(card: Pick<Card, 'layout' | 'faces'>): boolean {
  return shownFaces(card).length > 1;
}

/**
 * Les images de la carte, une par face à montrer : celle de la carte entière (une carte
 * ordinaire, partagée ou à aventure tient sur une seule image), sinon celles de ses faces.
 */
export function shownImages(card: Pick<Card, 'layout' | 'faces' | 'images'>): CardImages[] {
  return card.images ? [card.images] : shownFaces(card).map((face) => face.images);
}

/**
 * Les faces dont le texte se lit d'un bloc, pour une carte qui ne se retourne pas : les deux
 * moitiés d'une carte partagée ou à aventure, la carte elle-même quand elle n'a pas de faces,
 * et la seule face avant d'une carte d'art (ses deux faces disent la même chose).
 */
export function readFaces(card: Card): (CardFace | Card)[] {
  if (isArtCard(card)) return [card.faces?.[0] ?? card];
  return card.faces ?? [card];
}

/**
 * Le nom d'une carte tel que l'appli le titre (fiche, petite fiche, galerie, cartes voisines) :
 * son nom à afficher. Scryfall nomme une carte d'art par ses deux faces (« Poneys // Poneys ») :
 * on ne garde que le nom de la face avant.
 */
export function cardTitle(card: Card): string {
  const front = isArtCard(card) ? card.faces?.[0] : undefined;
  return front ? displayName(front) : displayName(card);
}
