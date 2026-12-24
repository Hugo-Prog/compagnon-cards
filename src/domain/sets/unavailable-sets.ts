import type { SetInfo } from './set-info';

/**
 * Les extensions que l'appli ne propose pas, parce qu'elle ne sait pas les charger.
 *
 * « The List » (`plst`) : 5 742 cartes, soit 33 pages de recherche chez Scryfall (175 cartes
 * par page), alors que le catalogue des cartes s'arrête à 30 pages par recherche, par
 * garde-fou (`src/infrastructure/scryfall/scryfall-card-catalog.ts`). Elle ne s'est donc jamais
 * chargée : après une quarantaine de secondes et 30 requêtes, l'écran montrait une erreur de
 * réseau qui n'en était pas une. Plutôt que de relever le garde-fou pour une réserve de
 * rééditions sans carte française, qui ne se joue pas en limité, l'appli ne la propose plus.
 * Hugo, le 24 décembre 2026 : « on la retire si elle ne charge jamais, le problème ne vient pas
 * de nous. Ou bien on la laisse mais en grisée, avec un message d'information ? » C'est la
 * première voie, la plus simple ; la seconde (montrée grisée dans l'écran Extensions) reste
 * possible à partir de cette même règle.
 *
 * C'est la seule extension dans ce cas (liste de Scryfall du 22 décembre 2026, 1 070
 * extensions) : la suivante en cartes à charger, « Secret Lair Drop », tient en 17 pages.
 *
 * Pour la proposer de nouveau : retirer sa ligne d'ici, une fois que le catalogue sait la
 * charger. Aucune donnée de l'appareil n'est touchée par cette règle.
 */
export interface UnavailableSet {
  /** Code de l'extension, en minuscules. */
  code: string;
  /** Son nom, pour le message : elle n'est plus dans la liste des extensions. */
  name: string;
}

export const UNAVAILABLE_SETS: readonly UnavailableSet[] = [{ code: 'plst', name: 'The List' }];

/** L'extension non proposée qui porte ce code, s'il y en a une. */
export function unavailableSet(setCode: string): UnavailableSet | undefined {
  const code = setCode.toLowerCase();
  return UNAVAILABLE_SETS.find((set) => set.code === code);
}

/** Vrai si l'appli ne propose pas cette extension. */
export function isUnavailableSet(setCode: string): boolean {
  return unavailableSet(setCode) !== undefined;
}

/** La liste des extensions sans celles que l'appli ne propose pas. Ne modifie pas la liste reçue. */
export function availableSets(sets: readonly SetInfo[]): SetInfo[] {
  return sets.filter((set) => !isUnavailableSet(set.code));
}
