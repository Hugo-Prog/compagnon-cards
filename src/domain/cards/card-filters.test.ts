import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import {
  compareCollectorNumbers,
  matchesFilters,
  NO_FILTERS,
  selectCards,
  type CardFilters,
} from './card-filters';

const filtres = (f: Partial<CardFilters>): CardFilters => ({ ...NO_FILTERS, ...f });

const ours = makeCard({ collectorNumber: '10', name: 'Test Bear', printedName: 'Ours Énervé' });
const eclair = makeCard({
  collectorNumber: '2',
  name: 'Bolt',
  colors: ['R'],
  cmc: 1,
  rarity: 'uncommon',
  typeLine: 'Instant',
});
const golem = makeCard({
  collectorNumber: '9',
  name: 'Golem',
  colors: [],
  cmc: 9,
  typeLine: 'Artifact Creature — Golem',
});
const sphinx = makeCard({
  collectorNumber: '10a',
  name: 'Sphinx',
  colors: ['W', 'U'],
  cmc: 5,
  rarity: 'mythic',
});
const toutes = [ours, eclair, golem, sphinx];

describe('matchesFilters', () => {
  it('laisse tout passer sans filtre', () => {
    expect(toutes.every((c) => matchesFilters(c, NO_FILTERS))).toBe(true);
  });

  it('filtre par couleur, « au moins une de ces couleurs »', () => {
    const codes = (f: CardFilters) => selectCards(toutes, f).map((c) => c.name);
    expect(codes(filtres({ colors: ['R', 'U'] }))).toEqual(['Bolt', 'Sphinx']);
    expect(codes(filtres({ colors: ['colorless'] }))).toEqual(['Golem']);
    expect(codes(filtres({ colors: ['multicolor'] }))).toEqual(['Sphinx']);
  });

  it('filtre par rareté et par type', () => {
    expect(matchesFilters(sphinx, filtres({ rarities: ['mythic'] }))).toBe(true);
    expect(matchesFilters(ours, filtres({ rarities: ['mythic'] }))).toBe(false);
    expect(matchesFilters(golem, filtres({ types: ['Creature'] }))).toBe(true);
    expect(matchesFilters(golem, filtres({ types: ['Artifact'] }))).toBe(true);
    expect(matchesFilters(eclair, filtres({ types: ['Creature', 'Sorcery'] }))).toBe(false);
  });

  it('regroupe les coûts de 7 et plus', () => {
    expect(matchesFilters(golem, filtres({ manaValues: [7] }))).toBe(true);
    expect(matchesFilters(eclair, filtres({ manaValues: [1, 2] }))).toBe(true);
    expect(matchesFilters(sphinx, filtres({ manaValues: [7] }))).toBe(false);
  });

  it('cherche dans le nom français ou anglais, sans accents', () => {
    expect(matchesFilters(ours, filtres({ query: 'enerve' }))).toBe(true);
    expect(matchesFilters(ours, filtres({ query: 'bear' }))).toBe(true);
    expect(matchesFilters(ours, filtres({ query: 'dragon' }))).toBe(false);
  });

  it('cherche aussi dans le nom imprimé des faces', () => {
    const recto = makeCard({
      name: 'Day // Night',
      faces: [
        { name: 'Day', printedName: 'Jour', typeLine: 'Creature' },
        { name: 'Night', typeLine: 'Creature' },
      ],
    });
    expect(matchesFilters(recto, filtres({ query: 'jour' }))).toBe(true);
  });

  it('cherche le titre français entier d’une carte à plusieurs faces', () => {
    const recto = makeCard({
      name: 'Test Day // Test Night',
      faces: [
        { name: 'Test Day', printedName: 'Jour de test', typeLine: 'Creature' },
        { name: 'Test Night', printedName: 'Nuit de test', typeLine: 'Creature' },
      ],
    });
    expect(matchesFilters(recto, filtres({ query: 'jour de test // nuit' }))).toBe(true);
    expect(matchesFilters(recto, filtres({ query: 'test day // test' }))).toBe(true);
  });

  it('combine tous les filtres', () => {
    const f = filtres({ colors: ['W'], rarities: ['mythic'], manaValues: [5], query: 'sphi' });
    expect(selectCards(toutes, f)).toEqual([sphinx]);
  });
});

describe('compareCollectorNumbers', () => {
  it('trie dans l’ordre naturel', () => {
    const tries = ['10a', 'A1', '2', '10', '9', 'B2'].sort(compareCollectorNumbers);
    expect(tries).toEqual(['2', '9', '10', '10a', 'A1', 'B2']);
  });
});

describe('selectCards', () => {
  it('trie par numéro de collection sans modifier la liste reçue', () => {
    const copie = [...toutes];
    expect(selectCards(toutes, NO_FILTERS).map((c) => c.collectorNumber)).toEqual([
      '2',
      '9',
      '10',
      '10a',
    ]);
    expect(toutes).toEqual(copie);
  });

  it('range les cartes bonus après celles de l’extension principale', () => {
    const carte = (set: string, collectorNumber: string) =>
      makeCard({ id: `${set}-${collectorNumber}`, set, collectorNumber });
    const melange = [carte('bbb', '1'), carte('bbx', '1'), carte('bbb', '2'), carte('aab', '1')];
    expect(selectCards(melange, NO_FILTERS, 'bbb').map((c) => c.id)).toEqual([
      'bbb-1',
      'bbb-2',
      'aab-1',
      'bbx-1',
    ]);
  });

  it('sans extension principale : les extensions dans l’ordre de leurs codes, comme Scryfall les envoie', () => {
    const carte = (set: string, collectorNumber: string) =>
      makeCard({ id: `${set}-${collectorNumber}`, set, collectorNumber });
    const melange = [carte('bbb', '2'), carte('bbx', '1'), carte('bbb', '1'), carte('aab', '1')];
    expect(selectCards(melange, NO_FILTERS).map((c) => c.id)).toEqual([
      'aab-1',
      'bbb-1',
      'bbb-2',
      'bbx-1',
    ]);
  });
});
