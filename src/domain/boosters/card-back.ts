import type { Card } from '../cards/card';

/*
 * Dos des cartes à l'ouverture d'un booster : chaque carte arrive face cachée, puis se
 * retourne. Le dos montré est celui que Scryfall donne pour la carte (le dos imprimé de son
 * extension). Une carte sans dos connu (carte à deux faces, carte gardée avant l'ajout du dos)
 * prend celui d'une autre carte de l'ouverture ; sans aucun dos connu, l'appli dessine le
 * sien, marqué « CC » (Compagnon Cards) : jamais le dos officiel redessiné.
 */

/** Le dos d'une carte : une image de Scryfall, ou le dos dessiné de l'appli. */
export type CardBack = { kind: 'image'; url: string } | { kind: 'dessine' };

/** Le dos dessiné « CC » de l'appli. */
export const DRAWN_BACK: CardBack = { kind: 'dessine' };

/**
 * Les dos d'une ouverture, par identifiant de carte. Une carte sans dos connu prend le dos le
 * plus courant parmi les cartes de l'ouverture (le premier rencontré en cas d'égalité), sinon le
 * dos dessiné.
 */
export function openingBacks(
  cards: readonly Pick<Card, 'id' | 'backImage'>[],
): (cardId: string) => CardBack {
  const counts = new Map<string, number>();
  for (const card of cards) {
    if (card.backImage !== undefined) {
      counts.set(card.backImage, (counts.get(card.backImage) ?? 0) + 1);
    }
  }
  let common: string | undefined;
  let best = 0;
  for (const [url, n] of counts) {
    if (n > best) {
      best = n;
      common = url;
    }
  }
  const fallback: CardBack = common === undefined ? DRAWN_BACK : { kind: 'image', url: common };
  const own = new Map(
    cards.flatMap((c) => (c.backImage === undefined ? [] : [[c.id, c.backImage] as const])),
  );
  return (cardId) => {
    const url = own.get(cardId);
    return url === undefined ? fallback : { kind: 'image', url };
  };
}
