import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import {
  backdropCandidates,
  backdropForCard,
  backdropPool,
  cardBackdrop,
  copyrightOf,
  galleryThumbnail,
  isEmblematic,
  isUniversesBeyondSet,
  MIN_EMBLEMATIC,
  isUniversesBeyond,
  pickBackdropCard,
  WIZARDS_COPYRIGHT,
} from './card-backdrop';

// Cartes fictives, écrites à la main.
const ours = makeCard({ id: 'c1', name: 'Ourse des bois', artist: 'Artiste Un' });
const elfe = makeCard({ id: 'c2', name: 'Elfe guetteuse', artist: 'Artiste Deux' });
const foret = makeCard({ id: 'c3', name: 'Forest', typeLine: 'Basic Land — Forest' });
const jeton = makeCard({
  id: 'c4',
  name: 'Saproling',
  layout: 'token',
  typeLine: 'Token Creature',
});
const sansImage = makeCard({ id: 'c5', images: undefined });
const pleine = makeCard({ id: 'c6', name: 'Héros sans bordure', borderColor: 'borderless' });
const TEST = { code: 'tst', name: 'Extension de test' };

describe('fond tiré des cartes', () => {
  it('reconnaît une carte Universes Beyond à sa marque, ou à son extension', () => {
    expect(isUniversesBeyond({ securityStamp: 'triangle' }, 'Extension de test')).toBe(true);
    expect(isUniversesBeyond({}, 'Marvel’s Spider-Man')).toBe(true);
    expect(isUniversesBeyond({}, 'Star Trek')).toBe(true);
    expect(isUniversesBeyond({ securityStamp: 'oval' }, 'Extension de test')).toBe(false);
  });

  it('ne garde que les cartes jouables avec une image, hors terrains de base', () => {
    const ids = backdropCandidates([jeton, foret, elfe, sansImage, ours]).map((c) => c.id);
    expect(ids).toEqual(['c1', 'c2']);
  });

  it('tire une carte d’après la graine, la même graine donnant la même carte', () => {
    expect(pickBackdropCard([ours, elfe], 0, false)?.id).toBe('c1');
    expect(pickBackdropCard([ours, elfe], 0.99, false)?.id).toBe('c2');
    expect(pickBackdropCard([ours, elfe], 1, false)?.id).toBe('c2');
    expect(pickBackdropCard([foret, jeton], 0.5, false)).toBeUndefined();
    // Carte vedette : une impression sans bordure d'abord, s'il y en a.
    expect(pickBackdropCard([ours, elfe, pleine], 0, true)?.id).toBe('c6');
    expect(pickBackdropCard([ours, elfe], 0, true)?.id).toBe('c1');
  });

  it('montre l’illustration seule d’une extension classique, avec artiste et copyright', () => {
    expect(cardBackdrop([ours, elfe], TEST, 0)).toEqual({
      kind: 'illustration',
      card: ours,
      image: 'https://cards.example.test/art_crop/c001.jpg',
      credit: `Illustration : Artiste Un — ${WIZARDS_COPYRIGHT}`,
    });
  });

  it('montre aussi l’illustration seule pour Universes Beyond, avec ses ayants droit', () => {
    expect(cardBackdrop([ours], { code: 'tst', name: 'Star Trek' }, 0)).toEqual({
      kind: 'illustration',
      card: ours,
      image: 'https://cards.example.test/art_crop/c001.jpg',
      credit: `Illustration : Artiste Un — ™ & © CBS Studios Inc., ${WIZARDS_COPYRIGHT}`,
    });
    expect(cardBackdrop([ours], { code: 'tst', name: 'Marvel’s Spider-Man' }, 0)?.kind).toBe(
      'illustration',
    );
    expect(copyrightOf(true, 'Marvel’s Spider-Man')).toBe(`™ & © Marvel, ${WIZARDS_COPYRIGHT}`);
    // Une rare marquée du triangle suffit : toute l'extension est Universes Beyond.
    const marquee = { ...elfe, securityStamp: 'triangle' };
    expect(cardBackdrop([ours, marquee], TEST, 0)).toMatchObject({
      credit: `Illustration : Artiste Un — ™ & © leurs ayants droit, ${WIZARDS_COPYRIGHT}`,
    });
  });

  it('montre la carte entière, en vedette, quand l’artiste est inconnu', () => {
    expect(cardBackdrop([{ ...ours, artist: undefined }], TEST, 0)).toEqual({
      kind: 'vedette',
      card: { ...ours, artist: undefined },
      image: 'https://cards.example.test/normal/c001.jpg',
    });
    expect(cardBackdrop([], TEST, 0)).toBeUndefined();
  });

  it('tire d’abord parmi les cartes de l’extension elle-même, puis ses feuilles bonus', () => {
    const bonus = { ...ours, id: 'b1', set: 'bon' };
    expect(cardBackdrop([bonus, elfe], TEST, 0)).toMatchObject({ card: { id: 'c2' } });
    expect(cardBackdrop([bonus], TEST, 0)).toMatchObject({
      kind: 'illustration',
      card: { id: 'b1' },
    });
  });

  it('reconnaît les cartes emblématiques : rares, mythiques ou légendaires', () => {
    expect(isEmblematic({ rarity: 'common', typeLine: 'Creature — Bear' })).toBe(false);
    expect(isEmblematic({ rarity: 'rare', typeLine: 'Instant' })).toBe(true);
    expect(isEmblematic({ rarity: 'mythic', typeLine: 'Sorcery' })).toBe(true);
    expect(isEmblematic({ rarity: 'uncommon', typeLine: 'Legendary Creature — Hero' })).toBe(true);
  });

  it('tire parmi les favorites, sinon les emblématiques s’il y en a assez, sinon toutes', () => {
    const communes = Array.from({ length: 4 }, (_, i) =>
      makeCard({ id: `co${String(i)}`, rarity: 'common' }),
    );
    const rares = Array.from({ length: MIN_EMBLEMATIC }, (_, i) =>
      makeCard({ id: `ra${String(i)}`, rarity: 'rare' }),
    );
    const bonus = makeCard({ id: 'bo1', set: 'bon', rarity: 'common' });
    const ids = (cards: { id: string }[]) => cards.map((c) => c.id);

    // Trop peu d'emblématiques : toutes les cartes de l'extension, sans la feuille bonus.
    expect(ids(backdropPool([...communes, rares[0] ?? ours, bonus], 'tst'))).toHaveLength(5);
    // Assez d'emblématiques : seulement elles.
    expect(ids(backdropPool([...communes, ...rares, bonus], 'tst'))).toEqual(ids(rares));
    // Des favorites (même d'une feuille bonus) : seulement elles ; un identifiant inconnu ne compte pas.
    expect(ids(backdropPool([...communes, ...rares, bonus], 'tst', ['bo1', 'co2', 'zzz']))).toEqual(
      ['bo1', 'co2'],
    );
    expect(ids(backdropPool([...communes], 'tst', ['zzz']))).toEqual(ids(communes));
  });

  it('garde la carte choisie à la main, et retombe sur le tirage si elle n’existe plus', () => {
    expect(cardBackdrop([ours, elfe], TEST, 0, { chosen: 'c2' })).toMatchObject({
      card: { id: 'c2' },
    });
    expect(cardBackdrop([ours, elfe], TEST, 0, { chosen: 'disparue' })).toMatchObject({
      card: { id: 'c1' },
    });
    expect(cardBackdrop([ours, elfe], TEST, 0, { favorites: ['c2'] })).toMatchObject({
      card: { id: 'c2' },
    });
  });

  it('donne le fond d’une carte précise, et sa vignette selon les règles des images', () => {
    expect(backdropForCard(ours, 'Extension de test', false)).toMatchObject({
      kind: 'illustration',
      credit: `Illustration : Artiste Un — ${WIZARDS_COPYRIGHT}`,
    });
    expect(backdropForCard(sansImage, 'Extension de test', false)).toBeUndefined();
    expect(isUniversesBeyondSet([ours], TEST)).toBe(false);
    expect(isUniversesBeyondSet([{ ...ours, securityStamp: 'triangle' }], TEST)).toBe(true);
    // Hors fond plein écran : l'illustration seule d'une carte classique, la carte entière sinon.
    expect(galleryThumbnail(ours, false, 'Extension de test')).toEqual({
      kind: 'illustration',
      url: 'https://cards.example.test/art_crop/c001.jpg',
    });
    expect(galleryThumbnail(ours, true, 'Star Trek')).toEqual({
      kind: 'carte',
      url: 'https://cards.example.test/small/c001.jpg',
    });
    expect(galleryThumbnail(sansImage, false, 'Extension de test')).toBeUndefined();
  });
});
