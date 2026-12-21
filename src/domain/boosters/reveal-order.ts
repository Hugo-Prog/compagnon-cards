import { frontTypeLine, type Card, type Rarity } from '../cards/card';
import type { OpenedCard } from './open-booster';

/*
 * L'ordre dans lequel les cartes d'un booster se dévoilent, comme quand on ouvre un vrai
 * booster en gardant le meilleur pour la fin : communes, terrain, peu communes, puis le reste
 * par rareté croissante, la carte brillante juste avant la rare ou mythique, qui vient en
 * dernier.
 */

/** Rang de chaque rareté, de la plus courante à la plus rare. */
const RARITY_RANK: Readonly<Record<Rarity, number>> = {
  common: 0,
  uncommon: 1,
  rare: 2,
  special: 3,
  bonus: 3,
  mythic: 4,
};

/** Une carte rare ou mythique : celle qu'on garde pour la fin. */
const isTopRarity = (rarity: Rarity) => rarity === 'rare' || rarity === 'mythic';

type CardInfo = Pick<Card, 'rarity' | 'typeLine' | 'faces'>;

/**
 * Les cartes d'un booster dans l'ordre où elles se dévoilent :
 * 1. les communes (hors terrains), puis le terrain (terrains communs) ;
 * 2. les peu communes ;
 * 3. le reste par rareté croissante (cartes de feuille bonus, rares en plus…) ;
 * 4. la ou les cartes brillantes ;
 * 5. la rare ou mythique la plus rare (non brillante), en dernier.
 * Dans chaque groupe, l'ordre de sortie du booster est gardé. Une carte inconnue (données
 * pas encore chargées) passe avec les communes.
 */
export function revealOrder(
  booster: readonly OpenedCard[],
  cardOf: (cardId: string) => CardInfo | undefined,
): OpenedCard[] {
  const rank = (o: OpenedCard) => RARITY_RANK[cardOf(o.cardId)?.rarity ?? 'common'];
  const isLand = (o: OpenedCard) => {
    const card = cardOf(o.cardId);
    return card !== undefined && /\bLand\b/.test(frontTypeLine(card));
  };
  const plain = booster.filter((o) => !o.foil);
  const foils = booster.filter((o) => o.foil);
  // La carte de la fin : la rare ou mythique non brillante la plus rare (la dernière sortie en
  // cas d'égalité, celle de l'emplacement « rare ou mythique »).
  let finale: OpenedCard | undefined;
  for (const o of plain) {
    const rarity = cardOf(o.cardId)?.rarity;
    if (rarity !== undefined && isTopRarity(rarity) && (!finale || rank(o) >= rank(finale))) {
      finale = o;
    }
  }
  const rest = plain.filter((o) => o !== finale);
  const commons = rest.filter((o) => rank(o) === 0 && !isLand(o));
  const lands = rest.filter((o) => rank(o) === 0 && isLand(o));
  const uncommons = rest.filter((o) => rank(o) === 1);
  // Tri stable : à rareté égale, l'ordre de sortie reste.
  const others = rest.filter((o) => rank(o) > 1).sort((a, b) => rank(a) - rank(b));
  const sortedFoils = [...foils].sort((a, b) => rank(a) - rank(b));
  return [
    ...commons,
    ...lands,
    ...uncommons,
    ...others,
    ...sortedFoils,
    ...(finale ? [finale] : []),
  ];
}
