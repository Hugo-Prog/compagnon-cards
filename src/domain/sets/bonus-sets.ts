import type { SetInfo } from './set-info';

/**
 * Types des extensions rattachées dont les cartes sortent des boosters de l'extension
 * parente : feuilles bonus (« Marvel Universe » pour Spider-Man, « The Big Score »…),
 * cartes de collection, etc. Les promos, jetons, decks Commander et extensions
 * numériques sont écartés : ils ne sortent pas des boosters.
 */
export const BONUS_SET_TYPES: readonly string[] = [
  'masterpiece',
  'expansion',
  'eternal',
  'draft_innovation',
];

/**
 * Codes des extensions bonus d'une extension : celles qui lui sont rattachées, en
 * cartes physiques, et d'un type qu'on trouve dans ses boosters. Triés par code.
 */
export function bonusSetCodes(setCode: string, sets: readonly SetInfo[]): string[] {
  const parent = setCode.toLowerCase();
  return sets
    .filter(
      (set) =>
        set.parentSetCode?.toLowerCase() === parent &&
        set.code.toLowerCase() !== parent &&
        !set.digital &&
        BONUS_SET_TYPES.includes(set.setType),
    )
    .map((set) => set.code.toLowerCase())
    .sort();
}
