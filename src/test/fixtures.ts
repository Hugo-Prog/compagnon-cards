import type { Card } from '../domain/cards/card';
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

/** Carte fictive pour les tests, écrite à la main. */
export function makeCard(overrides: Partial<Card> = {}): Card {
  return {
    id: '00000000-0000-0000-0000-00000000c001',
    oracleId: '00000000-0000-0000-0000-00000000o001',
    set: 'tst',
    collectorNumber: '1',
    lang: 'en',
    name: 'Test Bear',
    manaCost: '{1}{G}',
    cmc: 2,
    colors: ['G'],
    colorIdentity: ['G'],
    typeLine: 'Creature — Bear',
    oracleText: 'Vigilance',
    power: '2',
    toughness: '2',
    keywords: ['Vigilance'],
    rarity: 'common',
    booster: true,
    artist: 'Artiste Fictif',
    layout: 'normal',
    images: {
      small: 'https://cards.example.test/small/c001.jpg',
      normal: 'https://cards.example.test/normal/c001.jpg',
      large: 'https://cards.example.test/large/c001.jpg',
      artCrop: 'https://cards.example.test/art_crop/c001.jpg',
    },
    ...overrides,
  };
}
