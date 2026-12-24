import type { Card } from '../../domain/cards/card';

/**
 * La clé de chaque tuile d'une grille de cartes, dans l'ordre de la liste. Elle ne change pas
 * quand la carte française prend la place de sa jumelle anglaise (pendant un chargement au fil
 * des pages, les fiches anglaises arrivent d'abord) : c'est l'identifiant de l'anglaise, que la
 * française garde (`englishId`). La tuile reste donc la même à l'écran : elle n'est pas retirée
 * puis remise, son animation d'arrivée ne rejoue pas, et le focus posé dessus y reste.
 *
 * Deux cartes ne partagent jamais une clé : si deux françaises ont la même jumelle (« 177† » et
 * « 177★ » appariées à « 177 »), la seconde prend son propre identifiant.
 */
export function tileKeys(cards: readonly Card[]): string[] {
  const used = new Set<string>();
  return cards.map((card, index) => {
    const candidates = [card.englishId ?? card.id, card.id, `${card.id}#${String(index)}`];
    const key = candidates.find((candidate) => !used.has(candidate)) ?? `#${String(index)}`;
    used.add(key);
    return key;
  });
}
