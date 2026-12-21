import { describe, expect, it } from 'vitest';
import type { Card } from '../cards/card';
import { makeCard } from '../../test/fixtures';
import type { OpenedCard } from './open-booster';
import { revealOrder } from './reveal-order';

const cartes = new Map<string, Card>(
  [
    makeCard({ id: 'rare', rarity: 'rare' }),
    makeCard({ id: 'mythique', rarity: 'mythic' }),
    makeCard({ id: 'c1', rarity: 'common' }),
    makeCard({ id: 'c2', rarity: 'common' }),
    makeCard({ id: 'pc1', rarity: 'uncommon' }),
    makeCard({ id: 'pc2', rarity: 'uncommon' }),
    makeCard({ id: 'terrain', rarity: 'common', typeLine: 'Basic Land — Forest' }),
    makeCard({ id: 'bonus', rarity: 'rare', set: 'bon' }),
    makeCard({ id: 'speciale', rarity: 'special' }),
    makeCard({ id: 'brillante', rarity: 'uncommon' }),
  ].map((c) => [c.id, c]),
);
const ouverte = (cardId: string, foil = false): OpenedCard => ({ cardId, foil, slot: 'x' });
const ids = (list: OpenedCard[]) => list.map((o) => (o.foil ? `${o.cardId}*` : o.cardId));

describe('ordre de révélation d’un booster', () => {
  it('garde la rare ou mythique pour la fin, la brillante juste avant', () => {
    const booster = [
      ouverte('mythique'),
      ouverte('pc1'),
      ouverte('c1'),
      ouverte('terrain'),
      ouverte('brillante', true),
      ouverte('c2'),
      ouverte('pc2'),
    ];
    expect(ids(revealOrder(booster, (id) => cartes.get(id)))).toEqual([
      'c1',
      'c2',
      'terrain',
      'pc1',
      'pc2',
      'brillante*',
      'mythique',
    ]);
  });

  it('range le reste par rareté croissante, avant les brillantes', () => {
    const booster = [
      ouverte('rare'),
      ouverte('speciale'),
      ouverte('mythique'),
      ouverte('c1'),
      ouverte('bonus'),
      ouverte('rare', true),
      ouverte('c2', true),
    ];
    expect(ids(revealOrder(booster, (id) => cartes.get(id)))).toEqual([
      'c1',
      'rare',
      'bonus',
      'speciale',
      'c2*',
      'rare*',
      'mythique',
    ]);
  });

  it('garde toutes les cartes, même inconnues, et s’arrête sans rare', () => {
    const booster = [ouverte('pc1'), ouverte('inconnue'), ouverte('c1')];
    expect(ids(revealOrder(booster, (id) => cartes.get(id)))).toEqual(['inconnue', 'c1', 'pc1']);
    expect(revealOrder([], () => undefined)).toEqual([]);
  });
});
