import { describe, expect, it } from 'vitest';
import type { Card } from '../cards/card';
import { makeCard } from '../../test/fixtures';
import {
  backdropCandidates,
  backdropForCard,
  backdropKey,
  backdropPool,
  cardBackdrop,
  cardCopyright,
  copyrightOf,
  mergeCopyrights,
  UNKNOWN_RIGHTS_HOLDERS,
  drawAnother,
  galleryCards,
  illustrationKey,
  isBackdropKey,
  isEmblematic,
  isUniversesBeyond,
  isUniversesBeyondSet,
  MIN_EMBLEMATIC,
  pickBySeed,
  resolveBackdrop,
  searchCards,
  WIZARDS_COPYRIGHT,
} from './card-backdrop';

/** Une carte fictive, avec son propre numéro (makeCard donne « 1 » à toutes) et ses images. */
function carte(n: number, overrides: Partial<Card> = {}): Card {
  const id = `c${String(n)}`;
  return makeCard({
    id,
    collectorNumber: String(n),
    name: `Carte ${String(n)}`,
    rarity: 'common',
    images: {
      small: `https://cards.example.test/small/${id}.jpg`,
      normal: `https://cards.example.test/normal/${id}.jpg`,
      artCrop: `https://cards.example.test/art_crop/${id}.jpg`,
    },
    ...overrides,
  });
}

const TEST = { code: 'tst', name: 'Extension de test' };
const keys = (cards: readonly Card[] | undefined) => (cards ?? []).map(backdropKey);

describe('fond tiré des cartes : clés et candidates', () => {
  it('donne une clé stable « extension/numéro », la même en français et en anglais', () => {
    const anglaise = carte(12, { id: 'id-anglais', lang: 'en' });
    const francaise = carte(12, { id: 'id-francais', lang: 'fr', printedName: 'Carte douze' });
    expect(backdropKey(anglaise)).toBe('tst/12');
    expect(backdropKey(francaise)).toBe(backdropKey(anglaise));
    expect(isBackdropKey('spm/123')).toBe(true);
    expect(isBackdropKey('mar/12a')).toBe(true);
    // Un identifiant Scryfall, une chaîne trop longue ou abîmée : refusés.
    expect(isBackdropKey('0b1c2d3e-0000-0000-0000-000000000000')).toBe(false);
    expect(isBackdropKey('spm/1234567890123')).toBe(false);
    expect(isBackdropKey('../x')).toBe(false);
  });

  it('reconnaît une carte Universes Beyond à sa marque, ou à son extension', () => {
    expect(isUniversesBeyond({ securityStamp: 'triangle' }, 'Extension de test')).toBe(true);
    expect(isUniversesBeyond({}, 'Marvel’s Spider-Man')).toBe(true);
    expect(isUniversesBeyond({}, 'Star Trek')).toBe(true);
    expect(isUniversesBeyond({ securityStamp: 'oval' }, 'Extension de test')).toBe(false);
    expect(isUniversesBeyondSet([carte(1)], TEST)).toBe(false);
    expect(isUniversesBeyondSet([carte(1, { securityStamp: 'triangle' })], TEST)).toBe(true);
    // Le triangle d'une carte d'une autre extension (feuille bonus) ne suffit pas.
    expect(isUniversesBeyondSet([carte(1, { set: 'bon', securityStamp: 'triangle' })], TEST)).toBe(
      false,
    );
  });

  it('garde les cartes jouables avec image, l’extension avant ses bonus, par numéro', () => {
    const cartes = [
      carte(10),
      carte(2),
      carte(3, { layout: 'token', typeLine: 'Token Creature' }),
      carte(4, { typeLine: 'Basic Land — Forest' }),
      carte(5, { images: undefined }),
      carte(1, { set: 'bon' }),
    ];
    expect(keys(backdropCandidates(cartes, 'tst'))).toEqual(['tst/2', 'tst/10', 'bon/1']);
  });

  it('ne garde qu’une impression par illustration : celle de l’extension, au plus petit numéro', () => {
    const cartes = [
      carte(300, { illustrationId: 'illu-a' }),
      carte(7, { illustrationId: 'illu-a' }),
      carte(1, { set: 'bon', illustrationId: 'illu-a' }),
      // Sans identifiant d'illustration : même nom et même artiste = même œuvre.
      carte(8, { name: 'Héros', artist: 'Artiste Un' }),
      carte(250, { name: 'Héros', artist: 'Artiste Un' }),
      carte(9, { name: 'Héros', artist: 'Artiste Deux' }),
    ];
    expect(keys(backdropCandidates(cartes, 'tst'))).toEqual(['tst/7', 'tst/8', 'tst/9']);
    expect(illustrationKey({ illustrationId: 'x', name: 'A', artist: 'B' })).toBe('x');
    expect(illustrationKey({ name: 'A', artist: undefined })).toBe('A|');
  });
});

describe('fond tiré des cartes : tirage', () => {
  it('reconnaît les emblématiques : rares, mythiques, légendaires, sans bordure ou pleine image', () => {
    const base = { rarity: 'common' as const, typeLine: 'Creature — Bear' };
    expect(isEmblematic(base)).toBe(false);
    expect(isEmblematic({ ...base, rarity: 'rare' })).toBe(true);
    expect(isEmblematic({ ...base, rarity: 'mythic' })).toBe(true);
    expect(isEmblematic({ ...base, typeLine: 'Legendary Creature — Hero' })).toBe(true);
    expect(isEmblematic({ ...base, borderColor: 'borderless' })).toBe(true);
    expect(isEmblematic({ ...base, fullArt: true })).toBe(true);
  });

  it('tire parmi les favorites, sinon les emblématiques s’il y en a assez, sinon toutes', () => {
    const communes = [1, 2, 3, 4].map((n) => carte(n));
    const rares = Array.from({ length: MIN_EMBLEMATIC }, (_, i) =>
      carte(100 + i, { rarity: 'rare' }),
    );
    const bonus = carte(1, { set: 'bon', name: 'Bonus 1', rarity: 'rare' });

    // Trop peu d'emblématiques : toutes les cartes de l'extension, sans la feuille bonus.
    const peu = backdropPool([...communes, rares[0] ?? carte(99), bonus], 'tst');
    expect(peu.kind).toBe('all');
    expect(peu.cards).toHaveLength(5);
    // Assez d'emblématiques de l'extension (jamais celles des bonus) : seulement elles.
    const assez = backdropPool([...communes, ...rares, bonus], 'tst');
    expect(assez).toEqual({ kind: 'emblematic', cards: rares });
    // Des favorites (même d'une feuille bonus) : seulement elles ; une clé inconnue ne compte pas.
    const favorites = backdropPool([...communes, ...rares, bonus], 'tst', [
      'bon/1',
      'tst/2',
      'tst/999',
    ]);
    expect(favorites.kind).toBe('favorites');
    expect(keys(favorites.cards)).toEqual(['tst/2', 'bon/1']);
    // Une extension sans carte propre : toutes les cartes chargées.
    expect(keys(backdropPool([bonus], 'tst').cards)).toEqual(['bon/1']);
  });

  it('donne la même carte pour la même graine, et évite celle de l’autre joueur', () => {
    const pool = [1, 2, 3].map((n) => carte(n));
    expect(backdropKey(pickBySeed(pool, 0) ?? carte(0))).toBe('tst/1');
    expect(backdropKey(pickBySeed(pool, 0.99) ?? carte(0))).toBe('tst/3');
    expect(backdropKey(pickBySeed(pool, 1) ?? carte(0))).toBe('tst/3');
    expect(backdropKey(pickBySeed(pool, 0, 'tst/1') ?? carte(0))).toBe('tst/2');
    expect(backdropKey(pickBySeed(pool, 0.99, 'tst/3') ?? carte(0))).toBe('tst/1');
    // Une seule carte : c'est elle, même à éviter.
    expect(backdropKey(pickBySeed([carte(1)], 0.5, 'tst/1') ?? carte(0))).toBe('tst/1');
    expect(pickBySeed([], 0.5)).toBeUndefined();
  });

  it('« Au hasard » ne redonne jamais la carte affichée, ni celle de l’autre joueur s’il en reste', () => {
    const pool = [1, 2, 3].map((n) => carte(n));
    for (let i = 0; i < 50; i++) {
      const tiree = drawAnother(pool, ['tst/1', 'tst/2'], () => i / 50);
      expect(tiree && backdropKey(tiree)).toBe('tst/3');
      const autre = drawAnother(pool, ['tst/1'], () => i / 50);
      expect(autre && backdropKey(autre)).not.toBe('tst/1');
    }
    // Deux cartes, l'une affichée, l'autre chez l'adversaire : on ne garde que l'exclusion de la
    // carte affichée. Une seule carte : c'est elle.
    const deux = [carte(1), carte(2)];
    expect(backdropKey(drawAnother(deux, ['tst/1', 'tst/2'], () => 0) ?? carte(0))).toBe('tst/2');
    expect(backdropKey(drawAnother([carte(1)], ['tst/1'], () => 0) ?? carte(0))).toBe('tst/1');
    expect(drawAnother([], ['tst/1'], () => 0)).toBeUndefined();
  });

  it('garde la carte retenue même hors du tirage, et retombe sur la graine si elle a disparu', () => {
    const rares = Array.from({ length: MIN_EMBLEMATIC }, (_, i) =>
      carte(100 + i, { rarity: 'rare' }),
    );
    const commune = carte(5);
    const cartes = [commune, ...rares];
    // Le tirage se fait parmi les rares, mais une commune choisie reste en fond.
    expect(resolveBackdrop(cartes, TEST, { seed: 0, card: 'tst/5' })).toMatchObject({
      backdrop: { card: { collectorNumber: '5' } },
      pool: 'emblematic',
    });
    expect(cardBackdrop(cartes, TEST, { seed: 0, card: 'tst/404' })?.card.collectorNumber).toBe(
      '100',
    );
    expect(cardBackdrop(cartes, TEST, { seed: 0, avoid: 'tst/100' })?.card.collectorNumber).toBe(
      '101',
    );
    expect(cardBackdrop([], TEST, { seed: 0 })).toBeUndefined();
  });
});

describe('fond tiré des cartes : illustration et crédit', () => {
  it('montre l’illustration seule d’une carte classique, avec artiste et copyright', () => {
    const ours = carte(1, { artist: 'Artiste Un' });
    expect(cardBackdrop([ours], TEST, { seed: 0 })).toEqual({
      kind: 'illustration',
      card: ours,
      image: 'https://cards.example.test/art_crop/c1.jpg',
      credit: `Illustration : Artiste Un — ${WIZARDS_COPYRIGHT}`,
    });
  });

  it('nomme aussi les ayants droit pour Universes Beyond', () => {
    const ours = carte(1, { artist: 'Artiste Un' });
    expect(cardBackdrop([ours], { code: 'tst', name: 'Star Trek' }, { seed: 0 })).toMatchObject({
      kind: 'illustration',
      credit: `Illustration : Artiste Un — ™ & © CBS Studios Inc., ${WIZARDS_COPYRIGHT}`,
    });
    expect(copyrightOf(true, 'Marvel’s Spider-Man')).toBe(`© MARVEL, ${WIZARDS_COPYRIGHT}`);
    expect(copyrightOf(false, 'Marvel’s Spider-Man')).toBe(WIZARDS_COPYRIGHT);
    // Une rare marquée du triangle suffit : toute l'extension est Universes Beyond. Son
    // ayant droit n'est pas connu ici : l'illustration reste, le crédit le dit sans le nommer.
    const marquee = carte(2, { securityStamp: 'triangle' });
    expect(copyrightOf(true, TEST.name)).toBe(`${WIZARDS_COPYRIGHT}, ${UNKNOWN_RIGHTS_HOLDERS}`);
    expect(cardBackdrop([ours, marquee], TEST, { seed: 0 })).toMatchObject({
      kind: 'illustration',
      credit: `Illustration : Artiste Un — ${WIZARDS_COPYRIGHT}, ${UNKNOWN_RIGHTS_HOLDERS}`,
    });
  });

  it('montre la carte entière, en vedette, quand l’artiste est inconnu', () => {
    const anonyme = carte(1, { artist: undefined });
    expect(backdropForCard(anonyme, TEST.name, false)).toEqual({
      kind: 'vedette',
      card: anonyme,
      image: 'https://cards.example.test/normal/c1.jpg',
    });
    expect(backdropForCard(carte(2, { images: undefined }), TEST.name, false)).toBeUndefined();
  });

  it('tient un nom d’artiste vide pour un artiste inconnu : la carte entière', () => {
    // Certaines fiches françaises de Scryfall portent un nom vide : pas de crédit sans nom.
    const sansNom = carte(1, { artist: '' });
    expect(backdropForCard(sansNom, TEST.name, false)).toMatchObject({ kind: 'vedette' });
  });

  it('montre la carte entière quand Scryfall ne donne pas d’illustration seule', () => {
    const sansIllustration = carte(3, {
      artist: 'Artiste Fictif',
      images: {
        small: 'https://cards.example.test/thumb/c3.webp',
        normal: 'https://cards.example.test/grid/c3.webp',
      },
    });
    expect(backdropForCard(sansIllustration, TEST.name, false)).toEqual({
      kind: 'vedette',
      card: sansIllustration,
      image: 'https://cards.example.test/grid/c3.webp',
    });
  });
});

describe('fond tiré des cartes : copyright de plusieurs illustrations', () => {
  it('donne le copyright d’une carte par son extension, puis par celle ouverte', () => {
    const classique = makeCard({ set: 'tst' });
    expect(cardCopyright(classique, { code: 'tst', name: 'Extension de test' }, false)).toBe(
      WIZARDS_COPYRIGHT,
    );
    // Une carte d'une feuille bonus Marvel, ouverte depuis une extension classique.
    const bonus = makeCard({ set: 'spm', securityStamp: 'triangle' });
    expect(cardCopyright(bonus, { code: 'tst', name: 'Extension de test' }, false)).toBe(
      `© MARVEL, ${WIZARDS_COPYRIGHT}`,
    );
    // Une licence inconnue de l'appli : les ayants droit, sans les nommer.
    expect(cardCopyright(classique, { code: 'zzz', name: 'Licence nouvelle' }, true)).toBe(
      `${WIZARDS_COPYRIGHT}, ${UNKNOWN_RIGHTS_HOLDERS}`,
    );
  });

  it('réunit les ayants droit, chacun une fois, puis Wizards', () => {
    expect(mergeCopyrights([WIZARDS_COPYRIGHT, WIZARDS_COPYRIGHT])).toBe(WIZARDS_COPYRIGHT);
    expect(
      mergeCopyrights([
        `© MARVEL, ${WIZARDS_COPYRIGHT}`,
        WIZARDS_COPYRIGHT,
        `© MARVEL, ${WIZARDS_COPYRIGHT}`,
        `${WIZARDS_COPYRIGHT}, ${UNKNOWN_RIGHTS_HOLDERS}`,
      ]),
    ).toBe(`© MARVEL, ${UNKNOWN_RIGHTS_HOLDERS}, ${WIZARDS_COPYRIGHT}`);
  });
});

describe('fond tiré des cartes : galerie', () => {
  it('met les emblématiques d’abord, puis l’extension avant ses bonus, par numéro', () => {
    const cartes = [
      carte(3),
      carte(20, { rarity: 'rare' }),
      carte(1, { set: 'bon', name: 'Bonus 1' }),
      carte(2, { rarity: 'mythic' }),
      carte(1),
    ];
    expect(keys(galleryCards(cartes, 'tst'))).toEqual([
      'tst/2',
      'tst/20',
      'tst/1',
      'tst/3',
      'bon/1',
    ]);
  });

  it('cherche sans accents ni casse, en français, en anglais ou par nom de collection', () => {
    const cartes = [
      carte(1, { name: 'Web Slinger', printedName: 'Lanceur de toile' }),
      carte(2, { name: 'Lorthos', flavorName: 'Doc Ock, armé et dangereux' }),
      carte(3, { name: 'Bear' }),
    ];
    expect(keys(searchCards(cartes, 'TOILE'))).toEqual(['tst/1']);
    expect(keys(searchCards(cartes, 'slinger'))).toEqual(['tst/1']);
    expect(keys(searchCards(cartes, 'arme'))).toEqual(['tst/2']);
    expect(keys(searchCards(cartes, '  '))).toHaveLength(3);
  });

  it('cherche une carte à plusieurs faces par le nom français de ses faces', () => {
    const cartes = [
      carte(1, {
        name: 'Test Day // Test Night',
        faces: [
          { name: 'Test Day', printedName: 'Jour de test', typeLine: 'Creature' },
          { name: 'Test Night', printedName: 'Nuit de test', typeLine: 'Creature' },
        ],
      }),
      carte(2, { name: 'Bear' }),
    ];
    expect(keys(searchCards(cartes, 'nuit de'))).toEqual(['tst/1']);
    expect(keys(searchCards(cartes, 'test night'))).toEqual(['tst/1']);
  });
});
