import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import type { Card, CardFace, CardImages } from './card';
import {
  canFlip,
  cardTitle,
  hasPrintedBack,
  isArtCard,
  readFaces,
  shownFaces,
  shownImages,
} from './card-faces';

const image = (nom: string): CardImages => ({
  small: `https://cards.example.test/thumb/${nom}.webp`,
  normal: `https://cards.example.test/grid/${nom}.webp`,
});

const face = (name: string, autres: Partial<CardFace> = {}): CardFace => ({
  name,
  typeLine: 'Creature — Bear',
  images: image(name),
  ...autres,
});

/** Une carte à deux faces, chacune avec son image, comme Scryfall décrit un recto verso. */
const deuxFaces = (layout: string, autres: Partial<Card> = {}): Card =>
  makeCard({
    layout,
    name: 'Recto // Verso',
    images: undefined,
    faces: [face('Recto'), face('Verso')],
    ...autres,
  });

/** Une carte d'art fictive, décrite comme Scryfall décrit les siennes. */
const carteArt = (autres: Partial<Card> = {}): Card =>
  makeCard({
    layout: 'art_series',
    name: 'Poneys de test // Poneys de test',
    typeLine: 'Card // Card',
    manaCost: undefined,
    oracleText: undefined,
    power: undefined,
    toughness: undefined,
    keywords: [],
    booster: false,
    images: undefined,
    faces: [
      face('Poneys de test', { typeLine: 'Card', manaCost: '', oracleText: '' }),
      face('Poneys de test', {
        typeLine: 'Card',
        manaCost: '',
        oracleText: '',
        images: image('verso'),
      }),
    ],
    ...autres,
  });

/**
 * Une carte d'art fictive à vrai verso, décrite comme Scryfall décrit les dix de l'extension
 * `aafr` : deux faces de type « Card », sans texte, de noms différents, chacune avec son image.
 */
const carteArtRectoVerso = (verso: Partial<CardFace> = {}): Card =>
  carteArt({
    name: 'Guetteur des brumes // Guetteur',
    faces: [
      face('Guetteur des brumes', { typeLine: 'Card', manaCost: '', oracleText: '' }),
      face('Guetteur', { typeLine: 'Card', manaCost: '', oracleText: '', ...verso }),
    ],
  });

describe('faces d’une carte', () => {
  it('reconnaît une carte d’art à sa seule disposition', () => {
    expect(isArtCard(carteArt())).toBe(true);
    expect(isArtCard(makeCard())).toBe(false);
    // Ni le type « Card » ni deux faces du même nom ne font une carte d'art.
    expect(isArtCard(deuxFaces('double_faced_token', { typeLine: 'Card // Card' }))).toBe(false);
    expect(isArtCard(makeCard({ layout: 'front_card', typeLine: 'Card' }))).toBe(false);
  });

  it('ne montre que la face avant d’une carte d’art, qui ne se retourne pas', () => {
    const carte = carteArt();
    expect(shownFaces(carte)).toEqual([carte.faces?.[0]]);
    expect(canFlip(carte)).toBe(false);
    expect(shownImages(carte)).toEqual([image('Poneys de test')]);
  });

  it('ne montre jamais le verso d’une carte d’art, même seul à avoir une image', () => {
    const sansRecto = carteArt({
      faces: [
        { name: 'Poneys de test', typeLine: 'Card' },
        face('Poneys de test', { typeLine: 'Card', images: image('verso') }),
      ],
    });
    expect(shownFaces(sansRecto)).toEqual([]);
    expect(canFlip(sansRecto)).toBe(false);
    expect(shownImages(sansRecto)).toEqual([]);
    // Une carte d'art pas encore scannée : aucune image, rien à montrer.
    const sansImage = carteArt({
      faces: [
        { name: 'Poneys de test', typeLine: 'Card' },
        { name: 'Poneys de test', typeLine: 'Card' },
      ],
    });
    expect(shownFaces(sansImage)).toEqual([]);
  });

  it('reconnaît le vrai verso d’une carte d’art à ses deux noms différents', () => {
    expect(hasPrintedBack(carteArtRectoVerso())).toBe(true);
    // Le verso de remplacement d'une carte d'art ordinaire reprend le nom du recto.
    expect(hasPrintedBack(carteArt())).toBe(false);
    // La règle ne vaut que pour les cartes d'art, et demande deux faces.
    expect(hasPrintedBack(deuxFaces('transform'))).toBe(false);
    expect(hasPrintedBack(carteArt({ faces: [face('Guetteur des brumes')] }))).toBe(false);
    expect(hasPrintedBack(carteArt({ faces: undefined }))).toBe(false);
  });

  it('retourne une carte d’art à vrai verso, comme une carte recto verso', () => {
    const carte = carteArtRectoVerso();
    expect(shownFaces(carte).map((f) => f.name)).toEqual(['Guetteur des brumes', 'Guetteur']);
    expect(canFlip(carte)).toBe(true);
    expect(shownImages(carte)).toEqual([image('Guetteur des brumes'), image('Guetteur')]);
    // Son titre reste le nom de sa face avant, et elle reste une carte d'art.
    expect(cardTitle(carte)).toBe('Guetteur des brumes');
    expect(isArtCard(carte)).toBe(true);
  });

  it('ne montre le vrai verso d’une carte d’art qu’avec son recto, images comprises', () => {
    // Le verso n'a pas (encore) d'image : la face avant seule, sans bouton.
    const sansVerso = carteArtRectoVerso({ images: undefined });
    expect(shownFaces(sansVerso).map((f) => f.name)).toEqual(['Guetteur des brumes']);
    expect(canFlip(sansVerso)).toBe(false);
    // Le recto n'a pas d'image : rien, plutôt qu'un verso sous le titre du recto.
    const sansRecto = carteArt({
      name: 'Guetteur des brumes // Guetteur',
      faces: [{ name: 'Guetteur des brumes', typeLine: 'Card' }, face('Guetteur')],
    });
    expect(shownFaces(sansRecto)).toEqual([]);
    expect(canFlip(sansRecto)).toBe(false);
  });

  it.each(['transform', 'modal_dfc', 'reversible_card', 'double_faced_token'])(
    'garde les deux faces d’une vraie carte recto verso (%s), qui se retourne',
    (layout) => {
      const carte = deuxFaces(layout);
      expect(shownFaces(carte).map((f) => f.name)).toEqual(['Recto', 'Verso']);
      expect(canFlip(carte)).toBe(true);
      expect(shownImages(carte)).toEqual([image('Recto'), image('Verso')]);
    },
  );

  it('retourne aussi une carte recto verso d’une disposition inconnue de l’appli', () => {
    // La règle ne liste pas les dispositions recto verso : deux faces à image suffisent.
    expect(canFlip(deuxFaces('disposition_de_demain'))).toBe(true);
  });

  it('ne retourne pas une carte dont les moitiés tiennent sur une seule image', () => {
    const moities = [
      { name: 'Feu', typeLine: 'Instant' },
      { name: 'Glace', typeLine: 'Instant' },
    ];
    for (const layout of ['split', 'adventure', 'flip', 'prepare']) {
      const carte = makeCard({ layout, name: 'Feu // Glace', faces: moities });
      expect(shownFaces(carte)).toEqual([]);
      expect(canFlip(carte)).toBe(false);
      expect(shownImages(carte)).toEqual([carte.images]);
    }
    // Carte ordinaire, ou carte de fusion (« meld ») : une image, pas de faces.
    expect(canFlip(makeCard())).toBe(false);
    expect(canFlip(makeCard({ layout: 'meld' }))).toBe(false);
    expect(shownImages(makeCard({ images: undefined }))).toEqual([]);
  });

  it('lit d’un bloc les moitiés d’une carte partagée, et la seule face avant d’une carte d’art', () => {
    const partagee = makeCard({
      layout: 'split',
      faces: [
        { name: 'Feu', typeLine: 'Instant' },
        { name: 'Glace', typeLine: 'Instant' },
      ],
    });
    expect(readFaces(partagee)).toEqual(partagee.faces);
    const ordinaire = makeCard();
    expect(readFaces(ordinaire)).toEqual([ordinaire]);

    const art = carteArt();
    expect(readFaces(art)).toEqual([art.faces?.[0]]);
    // Une carte d'art gardée sans ses faces : la carte elle-même.
    const sansFaces = carteArt({ faces: undefined });
    expect(readFaces(sansFaces)).toEqual([sansFaces]);
  });

  it('titre une carte d’art du nom de sa face avant, une seule fois', () => {
    expect(cardTitle(carteArt())).toBe('Poneys de test');
    // Les rares cartes d'art dont le verso porte un autre nom : toujours la face avant.
    expect(
      cardTitle(
        carteArt({
          name: 'Chef des brigands // Brigand',
          faces: [face('Chef des brigands'), face('Brigand')],
        }),
      ),
    ).toBe('Chef des brigands');
    expect(cardTitle(carteArt({ faces: undefined }))).toBe('Poneys de test // Poneys de test');
    // Les autres cartes gardent leur nom entier, de collection ou imprimé d'abord.
    expect(cardTitle(deuxFaces('transform'))).toBe('Recto // Verso');
    expect(cardTitle(makeCard({ name: 'Test Bear', printedName: 'Ours de test' }))).toBe(
      'Ours de test',
    );
  });

  it('titre en français une carte à plusieurs faces dont seules les faces ont un nom imprimé', () => {
    const carte = makeCard({
      layout: 'transform',
      name: 'Test Day // Test Night',
      faces: [
        { name: 'Test Day', printedName: 'Jour de test', typeLine: 'Creature' },
        { name: 'Test Night', printedName: 'Nuit de test', typeLine: 'Creature' },
      ],
    });
    expect(cardTitle(carte)).toBe('Jour de test // Nuit de test');
  });
});
