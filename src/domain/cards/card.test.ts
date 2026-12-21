import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import {
  allFaceImages,
  collectorLabel,
  displayName,
  frontImages,
  gameName,
  isToken,
  lacksStoryInfo,
  storyCards,
} from './card';

describe('Card', () => {
  it('affiche le nom imprimé (français) en priorité', () => {
    expect(displayName({ name: 'Test Bear', printedName: 'Ours de test' })).toBe('Ours de test');
    expect(displayName({ name: 'Test Bear' })).toBe('Test Bear');
  });

  it('prend les images de la première face pour une carte recto verso', () => {
    const recto = makeCard().images;
    const carte = makeCard({
      images: undefined,
      faces: [
        { name: 'Recto', typeLine: 'Creature', images: recto },
        { name: 'Verso', typeLine: 'Creature' },
      ],
    });
    expect(frontImages(carte)).toBe(recto);
    expect(frontImages(makeCard({ images: undefined }))).toBeUndefined();
  });

  it('préfixe le numéro d’une carte bonus par le code de son extension', () => {
    const carte = makeCard({ set: 'bon', collectorNumber: '7' });
    expect(collectorLabel(carte, 'bon')).toBe('7');
    expect(collectorLabel(carte, 'tst')).toBe('BON 7');
  });

  it('affiche le nom de collection et garde le nom de jeu à part', () => {
    const carte = makeCard({
      name: 'Tide Lord',
      printedName: 'Seigneur des marées',
      flavorName: 'Pieuvre armée',
    });
    expect(displayName(carte)).toBe('Pieuvre armée');
    expect(gameName(carte)).toBe('Seigneur des marées');
    expect(gameName(makeCard({ printedName: 'Ours' }))).toBeUndefined();
  });

  it('reconnaît les jetons et autres cartes annexes', () => {
    expect(isToken(makeCard({ layout: 'token', typeLine: 'Token Creature — Spider' }))).toBe(true);
    expect(isToken(makeCard({ layout: 'double_faced_token', typeLine: 'Token // Token' }))).toBe(
      true,
    );
    expect(isToken(makeCard({ layout: 'emblem', typeLine: 'Emblem — Ajani' }))).toBe(true);
    expect(isToken(makeCard({ layout: 'art_series', typeLine: 'Card // Card' }))).toBe(true);
    // Une mise en page ordinaire, mais une ligne de type de jeton.
    expect(isToken(makeCard({ layout: 'normal', typeLine: 'Token Artifact — Treasure' }))).toBe(
      true,
    );
    expect(isToken(makeCard({ layout: 'normal', typeLine: 'Creature — Bear' }))).toBe(false);
  });

  it('garde les cartes marquées comme moments de l’histoire, dans leur ordre', () => {
    const cartes = [
      makeCard({ id: 'a', storySpotlight: true }),
      makeCard({ id: 'b', storySpotlight: false }),
      makeCard({ id: 'c' }),
      makeCard({ id: 'd', storySpotlight: true }),
    ];
    expect(storyCards(cartes).map((c) => c.id)).toEqual(['a', 'd']);
  });

  it('repère des cartes gardées avant le marquage des moments de l’histoire', () => {
    expect(lacksStoryInfo([makeCard(), makeCard({ id: 'b' })])).toBe(true);
    expect(
      lacksStoryInfo([
        makeCard({ storySpotlight: true }),
        makeCard({ id: 'b', storySpotlight: false }),
      ]),
    ).toBe(false);
    // Cache mélangé : l'extension bonus (« bbx ») renouvelée, l'extension principale non.
    expect(
      lacksStoryInfo([
        makeCard({ set: 'bbb' }),
        makeCard({ id: 'b', set: 'bbx', storySpotlight: false }),
      ]),
    ).toBe(true);
    // Aucune carte : rien à dire.
    expect(lacksStoryInfo([])).toBe(false);
  });

  it('donne l’image de chaque face d’une carte recto verso', () => {
    const recto = makeCard().images;
    const verso = makeCard({ images: { small: 's', normal: 'n', artCrop: 'a' } }).images;
    expect(allFaceImages(makeCard())).toEqual([recto]);
    const carte = makeCard({
      images: undefined,
      faces: [
        { name: 'Recto', typeLine: 'Creature', images: recto },
        { name: 'Verso', typeLine: 'Creature', images: verso },
        { name: 'Sans image', typeLine: 'Creature' },
      ],
    });
    expect(allFaceImages(carte)).toEqual([recto, verso]);
    expect(allFaceImages(makeCard({ images: undefined }))).toEqual([]);
  });
});
