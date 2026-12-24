import { describe, expect, it } from 'vitest';
import type { Card } from '../cards/card';
import { makeCard } from '../../test/fixtures';
import {
  artistsOf,
  bannerCards,
  conveyorAdvance,
  conveyorOrder,
  conveyorWindow,
  KEYWORD_WEIGHT,
  keywordCards,
  landCards,
  nextOnConveyor,
  pickWeightedBySeed,
  representativeCards,
} from './banner';
import { defaultStyle, nightStyle, styleOf, type SetStyleSheet } from './set-style';

const carte = (n: number, overrides: Partial<Card> = {}): Card =>
  makeCard({
    id: `c${String(n)}`,
    oracleId: `oracle-${String(n)}`,
    set: 'tst',
    collectorNumber: String(n),
    name: `Carte ${String(n)}`,
    artist: `Artiste ${String(n)}`,
    illustrationId: `art-${String(n)}`,
    ...overrides,
  });

const terrain = (n: number, overrides: Partial<Card> = {}) =>
  carte(n, { typeLine: 'Basic Land — Forest', name: `Forêt ${String(n)}`, ...overrides });

describe('bandeau : les terrains de l’extension', () => {
  it('prend les terrains de l’extension elle-même, une fois par œuvre, par numéro', () => {
    const cartes = [
      terrain(12),
      terrain(3),
      carte(5),
      terrain(9, { illustrationId: 'art-3' }),
      terrain(20, { set: 'bonus' }),
      terrain(21, { layout: 'token', typeLine: 'Token Land' }),
      terrain(22, { images: undefined }),
      carte(30, { typeLine: 'Land — Gate' }),
    ];
    expect(landCards(cartes, 'tst').map((c) => c.collectorNumber)).toEqual(['3', '12', '30']);
  });
});

describe('bandeau : les cartes représentatives', () => {
  it('suit l’ordre de la fiche et ignore les clés inconnues', () => {
    const cartes = [carte(1), carte(2), carte(3)];
    expect(representativeCards(cartes, ['tst/3', 'tst/99', 'tst/1']).map((c) => c.id)).toEqual([
      'c3',
      'c1',
    ]);
  });
});

describe('bandeau : le choix des illustrations', () => {
  const cartes = [terrain(10), terrain(11), carte(1, { rarity: 'rare' }), carte(2)];

  it('donne les favorites étoilées, sinon les représentatives de la fiche', () => {
    const etoilees = bannerCards(
      cartes,
      'tst',
      { source: 'favorites', display: 'one', seed: 0 },
      { favorites: ['tst/1'], representatives: ['tst/2'] },
    );
    expect(etoilees).toMatchObject({ source: 'favorites', scrolling: false });
    expect(etoilees.cards.map((c) => c.id)).toEqual(['c1']);
    const fiche = bannerCards(
      cartes,
      'tst',
      { source: 'favorites', display: 'one', seed: 0 },
      { representatives: ['tst/2'] },
    );
    expect(fiche.cards.map((c) => c.id)).toEqual(['c2']);
  });

  it('garde la carte choisie, toujours la même, sinon les favorites en attendant', () => {
    const choisie = bannerCards(
      cartes,
      'tst',
      { source: 'chosen', display: 'scroll', seed: 0.9 },
      { chosen: 'tst/2', favorites: ['tst/1'] },
    );
    expect(choisie).toMatchObject({ source: 'chosen', scrolling: false });
    expect(choisie.cards.map((c) => c.id)).toEqual(['c2']);
    const attente = bannerCards(
      cartes,
      'tst',
      { source: 'chosen', display: 'one', seed: 0 },
      { chosen: null, favorites: ['tst/1'] },
    );
    expect(attente).toMatchObject({ source: 'favorites' });
  });

  it('tire parmi toutes les cartes, une fois par œuvre', () => {
    const r = bannerCards(cartes, 'tst', { source: 'all', display: 'scroll', seed: 0 });
    expect(r).toMatchObject({ source: 'all', scrolling: true });
    // Comme la galerie des fonds : sans les terrains de base.
    expect(r.cards.map((c) => c.id).sort()).toEqual(['c1', 'c2']);
  });

  it('passe aux marquantes sans étoile ni fiche, une au hasard selon la graine', () => {
    // Décision de Hugo (21 décembre 2026) : plus les terrains, les cartes marquantes.
    const r = bannerCards(cartes, 'tst', { source: 'favorites', display: 'one', seed: 0.9 });
    expect(r.source).toBe('emblematic');
    // Moins de six marquantes : toutes les cartes de l'extension, sans terrain de base.
    expect(r.cards.map((c) => c.id)).toEqual(['c2']);
    const debut = bannerCards(cartes, 'tst', { source: 'favorites', display: 'one', seed: 0 });
    expect(debut.cards.map((c) => c.id)).toEqual(['c1']);
  });

  it('fait défiler toutes les marquantes sans étoile, et les terrains s’il n’y en a aucune', () => {
    const rares = Array.from({ length: 8 }, (_, i) => carte(i + 1, { rarity: 'rare' }));
    const r = bannerCards([...rares, carte(50), terrain(60)], 'tst', {
      source: 'favorites',
      display: 'scroll',
      seed: 0.3,
    });
    expect(r).toMatchObject({ source: 'emblematic', scrolling: true, available: 8 });
    expect(r.cards.map((c) => c.id).sort()).toEqual(rares.map((c) => c.id).sort());
    // Rien que des terrains de base (jamais marquants) : les terrains.
    const terrains = bannerCards([terrain(10), terrain(11)], 'tst', {
      source: 'favorites',
      display: 'one',
      seed: 0,
    });
    expect(terrains.source).toBe('lands');
    // « Choisie », sans carte choisie ni étoile : le même repli.
    const choisie = bannerCards(
      cartes,
      'tst',
      { source: 'chosen', display: 'one', seed: 0 },
      { chosen: null },
    );
    expect(choisie.source).toBe('emblematic');
  });

  it('fait défiler tous les terrains quand on le demande', () => {
    const r = bannerCards(cartes, 'tst', { source: 'lands', display: 'scroll', seed: 0 });
    expect(r).toMatchObject({ source: 'lands', scrolling: true, available: 2 });
    expect(r.cards.map((c) => c.id).sort()).toEqual(['c10', 'c11']);
  });

  it('met toute la source sur le tapis, dans un ordre que mélange la graine', () => {
    const beaucoup = Array.from({ length: 30 }, (_, i) => terrain(100 + i));
    const r = bannerCards(beaucoup, 'tst', { source: 'lands', display: 'scroll', seed: 0.5 });
    // Toutes, chacune une fois : le tapis finit par les montrer toutes.
    expect(r.cards).toHaveLength(30);
    expect(r.available).toBe(30);
    expect(new Set(r.cards.map((c) => c.id)).size).toBe(30);
    // La même graine redonne le même ordre ; une autre graine, un autre ordre.
    const encore = bannerCards(beaucoup, 'tst', { source: 'lands', display: 'scroll', seed: 0.5 });
    expect(encore.cards.map((c) => c.id)).toEqual(r.cards.map((c) => c.id));
    const autre = bannerCards(beaucoup, 'tst', { source: 'lands', display: 'scroll', seed: 0.1 });
    expect(autre.cards.map((c) => c.id)).not.toEqual(r.cards.map((c) => c.id));
  });

  it('prend les cartes marquantes, sans terrain de base', () => {
    const r = bannerCards(cartes, 'tst', { source: 'emblematic', display: 'one', seed: 0 });
    expect(r.source).toBe('emblematic');
    expect(r.cards[0]?.typeLine).not.toMatch(/Basic/);
  });

  it('prend les favorites, ou les marquantes sans favorite', () => {
    const favorites = bannerCards(
      cartes,
      'tst',
      { source: 'favorites', display: 'one', seed: 0 },
      { favorites: ['tst/2'] },
    );
    expect(favorites.cards.map((c) => c.id)).toEqual(['c2']);
    const none = bannerCards(cartes, 'tst', { source: 'favorites', display: 'one', seed: 0 });
    expect(none.source).toBe('emblematic');
  });

  it('se rabat sur les cartes marquantes dans une extension sans terrain', () => {
    const one = bannerCards([carte(1), carte(2)], 'tst', {
      source: 'lands',
      display: 'one',
      seed: 0,
    });
    expect(one).toMatchObject({ source: 'emblematic', scrolling: false });
    expect(one.cards).toHaveLength(1);
    // Le défilement vaut pour toutes les sources, la carte de repli comprise.
    const scroll = bannerCards([carte(1), carte(2)], 'tst', {
      source: 'lands',
      display: 'scroll',
      seed: 0,
    });
    expect(scroll).toMatchObject({ source: 'emblematic', scrolling: true });
    expect(scroll.cards).toHaveLength(2);
  });

  it('ne fait pas défiler une source d’une seule carte', () => {
    const r = bannerCards(
      cartes,
      'tst',
      {
        source: 'favorites',
        display: 'scroll',
        seed: 0,
      },
      { representatives: ['tst/2'] },
    );
    expect(r).toMatchObject({ source: 'favorites', scrolling: false });
    expect(r.cards).toHaveLength(1);
  });

  it('montre les terrains derrière « Mon image », en attendant l’image', () => {
    expect(bannerCards(cartes, 'tst', { source: 'image', display: 'one', seed: 0 }).source).toBe(
      'lands',
    );
  });

  it('liste chaque artiste une fois', () => {
    expect(
      artistsOf([
        carte(1),
        carte(2, { artist: 'Artiste 1' }),
        carte(3, { artist: undefined }),
        // Un nom vide vaut absence.
        carte(4, { artist: '' }),
      ]),
    ).toEqual(['Artiste 1']);
  });
});

describe('bandeau : le tapis roulant', () => {
  it('mélange l’ordre selon la graine, sans perdre ni doubler une illustration', () => {
    const lettres = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const ordre = conveyorOrder(lettres, 0.42);
    expect([...ordre].sort()).toEqual(lettres);
    expect(conveyorOrder(lettres, 0.42)).toEqual(ordre);
    expect(conveyorOrder(lettres, 0.43)).not.toEqual(ordre);
    // Le tableau d'origine n'est pas touché.
    expect(lettres).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
  });

  it('passe à l’illustration suivante, puis revient à la première après la dernière', () => {
    expect(nextOnConveyor(0, 3)).toBe(1);
    expect(nextOnConveyor(2, 3)).toBe(0);
    expect(nextOnConveyor(0, 0)).toBe(0);
  });

  /** Les illustrations posées, dans l'ordre de la fenêtre. */
  const posees = (...args: Parameters<typeof conveyorWindow>) =>
    conveyorWindow(...args).map((p) => p.index);

  it('donne la fenêtre visible et préchargée, qui avance d’une place à chaque sortie', () => {
    expect(posees(0, 4, 10)).toEqual([0, 1, 2, 3]);
    // Une illustration sortie : la suivante de l'ordre entre au bout.
    expect(posees(1, 4, 10)).toEqual([1, 2, 3, 4]);
    // Après la dernière, on revient au début, sans fin.
    expect(posees(8, 4, 10)).toEqual([8, 9, 0, 1]);
    expect(posees(23, 3, 10)).toEqual([3, 4, 5]);
    // Chaque place garde sa position sur le tapis, qui ne revient jamais en arrière.
    expect(conveyorWindow(8, 4, 10).map((p) => p.position)).toEqual([8, 9, 10, 11]);
  });

  it('répète une source plus courte que la fenêtre, et ne donne rien sans illustration', () => {
    expect(posees(0, 5, 2)).toEqual([0, 1, 0, 1, 0]);
    expect(posees(1, 3, 1)).toEqual([0, 0, 0]);
    expect(posees(4, 3, 0)).toEqual([]);
    expect(posees(0, 0, 5)).toEqual([]);
  });

  it('passe une illustration écartée sans déplacer celles posées avant elle', () => {
    // Au deuxième tour (position 23), l'illustration 5 casse : 3 et 4 restent à leur place.
    const avant = conveyorWindow(23, 4, 10);
    const apres = conveyorWindow(23, 4, 10, new Set([5]));
    expect(apres.slice(0, 2)).toEqual(avant.slice(0, 2));
    expect(apres.map((p) => p.index)).toEqual([3, 4, 6, 7]);
    expect(apres.map((p) => p.position)).toEqual([23, 24, 26, 27]);
    // Écartée hors de la fenêtre : rien ne change à ce qu'on voit.
    expect(conveyorWindow(23, 4, 10, new Set([9]))).toEqual(avant);
    // Une écartée en tête est passée ; toutes écartées : plus rien.
    expect(posees(3, 2, 10, new Set([3]))).toEqual([4, 5]);
    expect(posees(0, 3, 2, new Set([0, 1]))).toEqual([]);
    expect(posees(0, 3, 3, new Set([1]))).toEqual([0, 2, 0]);
  });

  it('avance la tête jusqu’à l’illustration gardée suivante', () => {
    expect(conveyorAdvance(0, 10)).toBe(1);
    expect(conveyorAdvance(9, 10)).toBe(10);
    expect(conveyorAdvance(23, 10, new Set([4, 5]))).toBe(26);
    // La tête elle-même écartée : on part de la première gardée.
    expect(conveyorAdvance(3, 10, new Set([3]))).toBe(5);
    expect(conveyorAdvance(0, 1)).toBe(1);
    expect(conveyorAdvance(2, 0)).toBe(3);
  });
});

describe('fiche de style', () => {
  const fiche: SetStyleSheet = {
    set: 'tst',
    version: 1,
    representatives: [],
    styles: [
      {
        id: 'clair',
        label: 'Clair',
        tone: 'clair',
        gradient: [255, 255, 255],
        background: '#fff',
        title: '#000',
        accent: '#1d5fa8',
      },
      {
        id: 'menu',
        label: 'Menu',
        tone: 'sombre',
        gradient: [20, 40, 120],
        background: '#050a24',
        title: '#fff',
        accent: '#fff',
      },
    ],
  };

  it('donne le style demandé, sinon le premier', () => {
    expect(styleOf(fiche, 'menu')?.id).toBe('menu');
    expect(styleOf(fiche, 'inconnu')?.id).toBe('clair');
    expect(styleOf(undefined, 'menu')).toBeUndefined();
  });

  it('donne aux blocs de la liste des extensions un style toujours sombre', () => {
    // Le style choisi est clair, ou aucun ne l'est : le style sombre de la fiche.
    expect(nightStyle(fiche, 'clair')?.id).toBe('menu');
    expect(nightStyle(fiche, undefined)?.id).toBe('menu');
    expect(nightStyle(fiche, 'menu')?.id).toBe('menu');
    expect(nightStyle(undefined, 'menu')).toBeUndefined();
  });

  it('retourne une fiche qui n’a qu’un style clair : l’encre en fond, le papier en titre', () => {
    const [clair] = fiche.styles;
    if (!clair) throw new Error('style absent');
    const papier = { ...clair, title: '#2b1d10', background: '#f6ead2' };
    expect(nightStyle({ ...fiche, styles: [papier] }, null)).toMatchObject({
      tone: 'sombre',
      gradient: [43, 29, 16],
      title: '#f6ead2',
      accent: '#f6ead2',
    });
    // Une encre qui n'est pas écrite « #rrggbb » : les couleurs de l'appli.
    expect(nightStyle({ ...fiche, styles: [clair] }, null)).toBeUndefined();
  });

  it('teinte le dégradé de la couleur dominante d’une extension sans fiche', () => {
    expect(defaultStyle([['G'], ['G', 'U'], ['R']]).gradient).toEqual([24, 70, 36]);
    expect(defaultStyle([[], []]).gradient).toEqual([44, 48, 64]);
  });
});

describe('bandeau : les marquantes qui portent un mot-clé', () => {
  // Six mythiques marquantes, dont une seule porte un mot-clé de l'extension.
  const marquantes = [
    carte(1, { rarity: 'mythic', name: 'Spider-Man, Héros du quartier' }),
    ...[2, 3, 4, 5, 6].map((n) => carte(n, { rarity: 'mythic' })),
  ];
  const tirages = Array.from({ length: 700 }, (_, i) => (i + 0.5) / 700);
  const frequence = (keywords: readonly string[] | undefined) =>
    tirages.filter(
      (seed) =>
        bannerCards(marquantes, 'tst', { source: 'emblematic', display: 'one', seed }, { keywords })
          .cards[0]?.id === 'c1',
    ).length / tirages.length;

  it('sort trois fois plus souvent qu’une autre marquante', () => {
    // Sans mot-clé : 1 chance sur 6. Avec : 3 parts sur 3 + 5 = 8.
    expect(frequence(undefined)).toBeCloseTo(1 / 6, 2);
    expect(frequence(['Spider-Man'])).toBeCloseTo(KEYWORD_WEIGHT / (KEYWORD_WEIGHT + 5), 2);
    // Un mot-clé qu'aucune carte ne porte ne change rien.
    expect(frequence(['Kirk'])).toBeCloseTo(1 / 6, 2);
  });

  it('la met plus souvent en tête du tapis roulant, sans retirer aucune marquante', () => {
    const defile = (seed: number, keywords?: readonly string[]) =>
      bannerCards(
        marquantes,
        'tst',
        { source: 'emblematic', display: 'scroll', seed },
        { keywords },
      );
    const r = defile(0.5, ['Spider-Man']);
    expect(r).toMatchObject({ source: 'emblematic', scrolling: true, available: 6 });
    expect(r.cards.map((c) => c.id).sort()).toEqual(['c1', 'c2', 'c3', 'c4', 'c5', 'c6']);
    // La même graine redonne le même ordre.
    expect(defile(0.5, ['Spider-Man']).cards).toEqual(r.cards);
    const enTete = (keywords?: readonly string[]) =>
      tirages.filter((seed) => defile(seed, keywords).cards[0]?.id === 'c1').length /
      tirages.length;
    expect(enTete(['Spider-Man'])).toBeCloseTo(KEYWORD_WEIGHT / (KEYWORD_WEIGHT + 5), 1);
    expect(enTete(undefined)).toBeCloseTo(1 / 6, 1);
    // Un mot-clé qu'aucune carte ne porte : le même tapis que sans mot-clé.
    expect(defile(0.5, ['Kirk']).cards).toEqual(defile(0.5).cards);
  });

  it('pèse aussi dans le repli des favorites et des terrains sur les marquantes', () => {
    const enTete = (source: 'favorites' | 'lands', display: 'one' | 'scroll') =>
      tirages.filter((seed) => {
        const r = bannerCards(
          marquantes,
          'tst',
          { source, display, seed },
          { keywords: ['Spider-Man'] },
        );
        expect(r.source).toBe('emblematic');
        return r.cards[0]?.id === 'c1';
      }).length / tirages.length;
    const attendu = KEYWORD_WEIGHT / (KEYWORD_WEIGHT + 5);
    expect(enTete('favorites', 'one')).toBeCloseTo(attendu, 2);
    expect(enTete('favorites', 'scroll')).toBeCloseTo(attendu, 1);
    expect(enTete('lands', 'one')).toBeCloseTo(attendu, 2);
  });

  it('ne change rien aux autres sources', () => {
    const toutes = bannerCards(
      marquantes,
      'tst',
      { source: 'all', display: 'one', seed: 0.1 },
      { keywords: ['Spider-Man'] },
    );
    expect(toutes.cards[0]?.id).toBe('c1');
    expect(
      bannerCards(marquantes, 'tst', { source: 'all', display: 'one', seed: 0.2 }, {}).cards[0]?.id,
    ).toBe('c2');
  });

  it('tire au prorata des poids, et comme sans poids si tous sont nuls', () => {
    const [a, b] = [carte(1), carte(2)];
    const poids = (c: Card) => (c.id === 'c1' ? 3 : 1);
    expect(pickWeightedBySeed([a, b], 0.7, poids)?.id).toBe('c1');
    expect(pickWeightedBySeed([a, b], 0.8, poids)?.id).toBe('c2');
    expect(pickWeightedBySeed([a, b], 0.99, () => 0)?.id).toBe('c2');
    expect(pickWeightedBySeed([], 0.5, poids)).toBeUndefined();
  });

  it('ordonne le tapis au prorata des poids, déterministe, sans perdre de carte', () => {
    const lettres = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const poids = (l: string) => (l === 'h' ? 4 : 1);
    const ordre = conveyorOrder(lettres, 0.42, poids);
    expect([...ordre].sort()).toEqual(lettres);
    expect(conveyorOrder(lettres, 0.42, poids)).toEqual(ordre);
    expect(lettres).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
    // « h » (poids 4) passe en tête 4 fois sur 4 + 7 = 11.
    const graines = Array.from({ length: 2000 }, (_, i) => (i + 0.5) / 2000);
    const enTete =
      graines.filter((g) => conveyorOrder(lettres, g, poids)[0] === 'h').length / graines.length;
    expect(enTete).toBeCloseTo(4 / 11, 1);
    // Des poids tous égaux : le même mélange que sans poids.
    expect(conveyorOrder(lettres, 0.42, () => 2)).toEqual(conveyorOrder(lettres, 0.42));
    // Des poids nuls passent après les autres, dans l'ordre reçu.
    const nuls = conveyorOrder(lettres, 0.42, (l) => (l === 'a' || l === 'b' ? 1 : 0));
    expect([...nuls.slice(0, 2)].sort()).toEqual(['a', 'b']);
    expect(nuls.slice(2)).toEqual(['c', 'd', 'e', 'f', 'g', 'h']);
  });
});

describe('cartes qui évoquent une extension', () => {
  it('garde celles dont le nom contient un mot-clé, les marquantes d’abord, par numéro', () => {
    const cartes = [
      carte(1, { name: 'Web Shooter' }),
      carte(2, { name: 'Spider-Man, Web-Slinger' }),
      carte(3, { name: 'Miles Morales, Hero', rarity: 'mythic' }),
      carte(4, { name: 'Daily Bugle', printedName: 'Le journal de Spider-Man', rarity: 'rare' }),
      carte(5, { name: 'Spider-Man Token', layout: 'token', typeLine: 'Token Creature' }),
      carte(6, { name: 'Spider-Man’s Forest', typeLine: 'Basic Land — Forest' }),
    ];
    expect(keywordCards(cartes, 'tst', ['Spider-Man', 'Miles Morales']).map((c) => c.id)).toEqual([
      'c3',
      'c4',
      'c2',
    ]);
  });

  it('ne garde qu’une impression par illustration, et rien sans mot-clé', () => {
    const cartes = [
      carte(1, { name: 'Venom, Lethal Protector' }),
      carte(40, { name: 'Venom, Lethal Protector', illustrationId: 'art-1' }),
      carte(41, { name: 'Venom, Lethal Protector', illustrationId: 'art-41' }),
    ];
    expect(keywordCards(cartes, 'tst', ['Venom']).map((c) => c.id)).toEqual(['c1', 'c41']);
    expect(keywordCards(cartes, 'tst', [])).toEqual([]);
  });

  it('range les cartes de l’extension avant celles de ses feuilles bonus', () => {
    const cartes = [
      carte(1, { name: 'Venom Unleashed', set: 'bonus' }),
      carte(9, { name: 'Venom Rises' }),
    ];
    expect(keywordCards(cartes, 'tst', ['Venom']).map((c) => c.id)).toEqual(['c9', 'c1']);
  });
});
