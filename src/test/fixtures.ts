import type { SetInfo } from '../domain/sets/set-info';

/**
 * Extensions fictives pour les tests. Écrites à la main : aucune donnée Scryfall
 * n'est copiée dans le dépôt.
 */
export function makeSet(overrides: Partial<SetInfo> = {}): SetInfo {
  return {
    code: 'tst',
    name: 'Extension de test',
    releasedAt: '2025-01-10',
    setType: 'expansion',
    cardCount: 250,
    iconSvgUri: 'https://example.test/sets/tst.svg',
    digital: false,
    ...overrides,
  };
}
