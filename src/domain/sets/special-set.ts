import type { SetInfo } from './set-info';

/*
 * Ce qu'est un « produit spécial » : une extension qui ne se joue pas en limité (`isLimitedSet`),
 * montrée seulement sur demande dans l'écran Extensions. Un mot dit de quoi il s'agit.
 */

/** Les types d'extension de Scryfall, en un mot. Un type absent d'ici n'est pas nommé. */
const KINDS: Readonly<Record<string, string>> = {
  token: 'jetons',
  promo: 'promos',
  commander: 'Commander',
  masterpiece: 'cartes bonus',
  memorabilia: 'collection',
  funny: 'humour',
  starter: 'initiation',
  box: 'coffret',
  minigame: 'mini-jeu',
  duel_deck: 'decks',
  premium_deck: 'decks',
  alchemy: 'numérique',
};

/** « jetons », « promos », « numérique »… ; rien pour un type que l'appli ne sait pas nommer. */
export function specialSetKind(set: Pick<SetInfo, 'setType' | 'digital'>): string | undefined {
  return KINDS[set.setType] ?? (set.digital ? 'numérique' : undefined);
}
