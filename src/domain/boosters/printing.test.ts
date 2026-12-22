import { describe, expect, it } from 'vitest';
import type { Card } from '../cards/card';
import { makeCard } from '../../test/fixtures';
import { cardKey, compareCollectorNumbers, printingsOf } from './printing';

/** Impression fictive d'une carte : même `oracle`, même carte. */
function impression(
  id: string,
  oracle: string | undefined,
  numero: string,
  extra: Partial<Card> = {},
) {
  return makeCard({
    id,
    oracleId: oracle,
    name: `Carte ${oracle ?? id}`,
    collectorNumber: numero,
    ...extra,
  });
}

/** Impression de chaque carte, par identifiant, dans un objet facile à comparer. */
const impressions = (cartes: readonly Card[]) => Object.fromEntries(printingsOf(cartes));

describe('impression principale ou variante', () => {
  it('retient le plus petit numéro de collection de chaque carte, dans chaque extension', () => {
    const cartes = [
      impression('ours-hoard', 'ours', '230'),
      impression('ours', 'ours', '12'),
      impression('ours-scene', 'ours', '205', { borderColor: 'borderless' }),
      impression('loup', 'loup', '40'),
      // La même carte dans une autre extension est principale dans la sienne.
      impression('ours-bonus', 'ours', '300', { set: 'bon' }),
    ];
    expect(impressions(cartes)).toEqual({
      'ours-hoard': 'variant',
      ours: 'main',
      'ours-scene': 'variant',
      loup: 'main',
      'ours-bonus': 'main',
    });
  });

  it('compare la partie numérique en tête, puis le numéro complet', () => {
    const cartes = [
      impression('cent-vingt', 'x', '120'),
      impression('douze-a', 'x', '12a'),
      impression('douze', 'x', '12'),
      impression('neuf-etoile', 'y', '9★'),
      impression('dix', 'y', '10'),
      impression('alchimie', 'z', 'A-3'),
      impression('sept', 'z', '7'),
    ];
    expect(impressions(cartes)).toEqual({
      'cent-vingt': 'variant',
      'douze-a': 'variant',
      douze: 'main',
      'neuf-etoile': 'main',
      dix: 'variant',
      alchimie: 'variant',
      sept: 'main',
    });
    const numero = (collectorNumber: string, id = collectorNumber) => ({ collectorNumber, id });
    expect(compareCollectorNumbers(numero('12'), numero('12a'))).toBeLessThan(0);
    expect(compareCollectorNumbers(numero('12a'), numero('12b'))).toBeLessThan(0);
    expect(compareCollectorNumbers(numero('99'), numero('100'))).toBeLessThan(0);
    expect(compareCollectorNumbers(numero('A-1'), numero('B-1'))).toBeLessThan(0);
    expect(compareCollectorNumbers(numero('7', 'b'), numero('7', 'a'))).toBeGreaterThan(0);
  });

  it('ne fait jamais d’un terrain de base une variante', () => {
    const cartes = [
      impression('foret-1', 'foret', '272', { typeLine: 'Basic Land — Forest' }),
      impression('foret-2', 'foret', '273', { typeLine: 'Basic Land — Forest' }),
      impression('foret-integrale', 'foret', '193', {
        typeLine: 'Basic Land — Forest',
        fullArt: true,
      }),
      impression('ile-neigeuse', 'ile', '280', { typeLine: 'Basic Snow Land — Island' }),
      impression('ile-neigeuse-2', 'ile', '281', { typeLine: 'Basic Snow Land — Island' }),
      // Un terrain qui n'est pas de base garde la règle commune.
      impression('dual', 'dual', '260', { typeLine: 'Land — Forest Island' }),
      impression('dual-variante', 'dual', '360', { typeLine: 'Land — Forest Island' }),
    ];
    expect(impressions(cartes)).toEqual({
      'foret-1': 'main',
      'foret-2': 'main',
      'foret-integrale': 'main',
      'ile-neigeuse': 'main',
      'ile-neigeuse-2': 'main',
      dual: 'main',
      'dual-variante': 'variant',
    });
  });

  it('ne dépend pas de l’ordre de chargement des cartes', () => {
    const cartes = [
      impression('a-3', 'a', '301'),
      impression('a-1', 'a', '12'),
      impression('a-2', 'a', '12b'),
      impression('b-2', 'b', '200'),
      impression('b-1', 'b', '20'),
      impression('c-1', undefined, '5', { name: 'Recto // Verso' }),
      impression('c-2', undefined, '250', { name: 'Recto // Verso' }),
    ];
    const attendu = impressions(cartes);
    expect(impressions([...cartes].reverse())).toEqual(attendu);
    for (let decalage = 1; decalage < cartes.length; decalage++) {
      const tournees = [...cartes.slice(decalage), ...cartes.slice(0, decalage)];
      expect(impressions(tournees)).toEqual(attendu);
    }
    // Une carte chargée deux fois garde son impression.
    expect(impressions([...cartes, ...cartes])).toEqual(attendu);
  });

  it('regroupe par nom une carte sans oracleId', () => {
    const cartes = [
      impression('reversible-variante', undefined, '310', { name: 'Recto // Verso' }),
      impression('reversible', undefined, '31', { name: 'Recto // Verso' }),
      impression('autre', undefined, '400', { name: 'Autre carte' }),
    ];
    expect(impressions(cartes)).toEqual({
      'reversible-variante': 'variant',
      reversible: 'main',
      autre: 'main',
    });
    expect(cardKey(cartes[0] ?? makeCard())).toBe(cardKey(cartes[1] ?? makeCard()));
    expect(cardKey({ oracleId: 'o1', name: 'Ours' })).not.toBe(
      cardKey({ oracleId: 'o2', name: 'Ours' }),
    );
  });

  it('regroupe une carte française et ses variantes restées en anglais, marquées ou non', () => {
    // Extension vue en français : la carte de base existe en français, ses variantes seulement
    // en anglais. Ni la langue, ni le nom imprimé, ni la marque « dans les boosters » ne
    // changent le groupe : le texte de règles (oracleId) est le même.
    const cartes = [
      impression('ours-fr', 'ours', '12', { lang: 'fr', printedName: 'Ours', booster: false }),
      impression('ours-scene-en', 'ours', '205', { lang: 'en', borderColor: 'borderless' }),
      impression('ours-hoard-en', 'ours', '230', { lang: 'en', booster: false }),
    ];
    expect(impressions(cartes)).toEqual({
      'ours-fr': 'main',
      'ours-scene-en': 'variant',
      'ours-hoard-en': 'variant',
    });
    expect(impressions([...cartes].reverse())).toEqual(impressions(cartes));
  });

  it('ignore les jetons et cartes d’illustration', () => {
    const cartes = [
      impression('ours', 'ours', '12'),
      impression('jeton', 'ours', '1', { layout: 'token', typeLine: 'Token Creature — Bear' }),
      impression('illustration', 'ours', '2', { layout: 'art_series' }),
    ];
    expect(impressions(cartes)).toEqual({ ours: 'main' });
  });
});
