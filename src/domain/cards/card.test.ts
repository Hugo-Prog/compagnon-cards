import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import { artistOf, collectorLabel, displayName, frontImages, gameName, isToken } from './card';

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

  it('tient un nom d’artiste vide pour une absence', () => {
    expect(artistOf({ artist: 'Artiste Fictif' })).toBe('Artiste Fictif');
    expect(artistOf({ artist: undefined })).toBeUndefined();
    // Certaines fiches françaises de Scryfall portent un nom vide.
    expect(artistOf({ artist: '' })).toBeUndefined();
    expect(artistOf({ artist: '  ' })).toBeUndefined();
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
});
