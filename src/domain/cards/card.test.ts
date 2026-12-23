import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import {
  artistOf,
  collectorLabel,
  displayName,
  frontImages,
  gameName,
  isToken,
  printedNameOf,
} from './card';

describe('Card', () => {
  it('affiche le nom imprimé (français) en priorité', () => {
    expect(displayName({ name: 'Test Bear', printedName: 'Ours de test' })).toBe('Ours de test');
    expect(displayName({ name: 'Test Bear' })).toBe('Test Bear');
  });

  describe('carte à plusieurs faces dont la fiche française ne nomme que les faces', () => {
    // La forme des fiches françaises de Scryfall : aucun nom imprimé à la racine d'une carte à
    // plusieurs faces, un nom imprimé sur chaque face (ou sur la première seulement).
    const jourNuit = (premiere?: string, seconde?: string, racine?: string) =>
      makeCard({
        name: 'Test Day // Test Night',
        printedName: racine,
        faces: [
          { name: 'Test Day', printedName: premiere, typeLine: 'Creature' },
          { name: 'Test Night', printedName: seconde, typeLine: 'Creature' },
        ],
      });

    it('compose le nom à afficher avec les noms imprimés de ses faces', () => {
      expect(displayName(jourNuit('Jour de test', 'Nuit de test'))).toBe(
        'Jour de test // Nuit de test',
      );
      expect(printedNameOf(jourNuit('Jour de test', 'Nuit de test'))).toBe(
        'Jour de test // Nuit de test',
      );
    });

    it('garde le nom anglais de la face qui n’a pas de nom imprimé', () => {
      expect(displayName(jourNuit('Jour de test', undefined))).toBe('Jour de test // Test Night');
      expect(displayName(jourNuit(undefined, 'Nuit de test'))).toBe('Test Day // Nuit de test');
    });

    it('garde le nom de référence quand aucune face n’a de nom imprimé', () => {
      expect(displayName(jourNuit())).toBe('Test Day // Test Night');
      expect(printedNameOf(jourNuit())).toBeUndefined();
      expect(printedNameOf(makeCard())).toBeUndefined();
    });

    it('laisse passer d’abord le nom imprimé à la racine, puis le nom de collection', () => {
      expect(displayName(jourNuit('Jour de test', 'Nuit de test', 'Jour et nuit'))).toBe(
        'Jour et nuit',
      );
      const collection = { ...jourNuit('Jour de test', 'Nuit de test'), flavorName: 'Éclipse' };
      expect(displayName(collection)).toBe('Éclipse');
      expect(gameName(collection)).toBe('Jour de test // Nuit de test');
    });

    it('n’écrit qu’une fois le titre entier que chaque moitié porte déjà', () => {
      // Forme réelle de 16 cartes partagées françaises : chaque face répète le titre complet.
      const entier = 'Jour de test // Nuit de test';
      expect(displayName(jourNuit(entier, entier))).toBe(entier);
      expect(printedNameOf(jourNuit(entier, entier))).toBe(entier);
      // Deux titres entiers différents ne se devinent pas : ils sont joints tels quels.
      expect(displayName(jourNuit(entier, 'Recto de test // Verso de test'))).toBe(
        'Jour de test // Nuit de test // Recto de test // Verso de test',
      );
    });

    describe('face que la fiche française n’a pas traduite', () => {
      // Forme réelle de 8 cartes à aventure : la face a un texte de référence et aucun texte
      // imprimé, et son « nom imprimé » est une ligne de mots-clés ou le nom de l'autre face.
      const aventure = (premiere: string, seconde: string, textePremiere?: string) =>
        makeCard({
          name: 'Test Drake // Test Dive',
          layout: 'adventure',
          faces: [
            {
              name: 'Test Drake',
              printedName: premiere,
              typeLine: 'Creature — Drake',
              oracleText: 'Flying',
              printedText: textePremiere,
            },
            {
              name: 'Test Dive',
              printedName: seconde,
              typeLine: 'Sorcery — Omen',
              oracleText: 'Draw a card.',
            },
          ],
        });

      it('lui garde son nom de référence, pas la ligne de mots-clés saisie à sa place', () => {
        expect(displayName(aventure('Test Drake', 'Vol, célérité', 'Vol'))).toBe(
          'Test Drake // Test Dive',
        );
        expect(displayName(aventure('Drakôn de test', 'Vol', 'Vol'))).toBe(
          'Drakôn de test // Test Dive',
        );
      });

      it('n’a pas de nom imprimé quand aucune de ses faces n’est traduite', () => {
        const carte = aventure('Test Drake', 'Test Drake');
        expect(printedNameOf(carte)).toBeUndefined();
        expect(displayName(carte)).toBe('Test Drake // Test Dive');
      });

      it('garde le nom imprimé d’une face sans texte du tout (rien à traduire)', () => {
        const carte = makeCard({
          name: 'Test Day // Test Night',
          faces: [
            { name: 'Test Day', printedName: 'Jour de test', typeLine: 'Creature' },
            { name: 'Test Night', printedName: 'Nuit de test', typeLine: 'Land', oracleText: '' },
          ],
        });
        expect(displayName(carte)).toBe('Jour de test // Nuit de test');
      });
    });

    it('nomme une face seule par son propre nom imprimé', () => {
      const [premiere] = jourNuit('Jour de test', 'Nuit de test').faces ?? [];
      expect(premiere && displayName(premiere)).toBe('Jour de test');
    });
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
