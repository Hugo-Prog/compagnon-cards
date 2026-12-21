import { describe, expect, it } from 'vitest';
import type { Card } from '../cards/card';
import { makeCard } from '../../test/fixtures';
import { artistsOf, bannerCards, landCards, MAX_SCROLLING, representativeCards } from './banner';
import { defaultStyle, styleOf, type SetStyleSheet } from './set-style';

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
    expect(r.cards.map((c) => c.id)).toEqual(['c1', 'c2']);
  });

  it('passe aux terrains sans fiche, et un terrain au hasard selon la graine', () => {
    const r = bannerCards(cartes, 'tst', { source: 'favorites', display: 'one', seed: 0.9 });
    expect(r.source).toBe('lands');
    expect(r.cards.map((c) => c.id)).toEqual(['c11']);
  });

  it('fait défiler tous les terrains quand on le demande', () => {
    const r = bannerCards(cartes, 'tst', { source: 'lands', display: 'scroll', seed: 0 });
    expect(r).toMatchObject({ source: 'lands', scrolling: true, available: 2 });
    expect(r.cards.map((c) => c.id)).toEqual(['c10', 'c11']);
  });

  it('dit combien d’illustrations la source propose, au-delà de ce qui défile', () => {
    const beaucoup = Array.from({ length: MAX_SCROLLING + 6 }, (_, i) => terrain(100 + i));
    const r = bannerCards(beaucoup, 'tst', { source: 'lands', display: 'scroll', seed: 0.5 });
    expect(r.cards).toHaveLength(MAX_SCROLLING);
    expect(r.available).toBe(MAX_SCROLLING + 6);
    // La graine choisit où commence la bande.
    const autre = bannerCards(beaucoup, 'tst', { source: 'lands', display: 'scroll', seed: 0 });
    expect(autre.cards[0]?.id).not.toBe(r.cards[0]?.id);
  });

  it('prend les cartes marquantes, sans terrain de base', () => {
    const r = bannerCards(cartes, 'tst', { source: 'emblematic', display: 'one', seed: 0 });
    expect(r.source).toBe('emblematic');
    expect(r.cards[0]?.typeLine).not.toMatch(/Basic/);
  });

  it('prend les favorites, ou les terrains sans favorite', () => {
    const favorites = bannerCards(
      cartes,
      'tst',
      { source: 'favorites', display: 'one', seed: 0 },
      { favorites: ['tst/2'] },
    );
    expect(favorites.cards.map((c) => c.id)).toEqual(['c2']);
    const none = bannerCards(cartes, 'tst', { source: 'favorites', display: 'one', seed: 0 });
    expect(none.source).toBe('lands');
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
      artistsOf([carte(1), carte(2, { artist: 'Artiste 1' }), carte(3, { artist: undefined })]),
    ).toEqual(['Artiste 1']);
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

  it('teinte le dégradé de la couleur dominante d’une extension sans fiche', () => {
    expect(defaultStyle([['G'], ['G', 'U'], ['R']]).gradient).toEqual([24, 70, 36]);
    expect(defaultStyle([[], []]).gradient).toEqual([44, 48, 64]);
  });
});
