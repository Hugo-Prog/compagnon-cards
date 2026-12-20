import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import {
  backdropCandidates,
  cardBackdrop,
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

  it('montre la carte entière pour Universes Beyond, ou si l’artiste est inconnu', () => {
    const parNom = cardBackdrop([ours], { code: 'tst', name: 'Star Trek' }, 0);
    expect(parNom).toEqual({
      kind: 'vedette',
      card: ours,
      image: 'https://cards.example.test/normal/c001.jpg',
    });
    // Une seule carte marquée du triangle (une rare) suffit : toute l'extension est Universes
    // Beyond, et la carte vedette est de préférence une impression sans bordure.
    const marquee = { ...elfe, securityStamp: 'triangle' };
    expect(cardBackdrop([ours, marquee, pleine], TEST, 0)).toMatchObject({
      kind: 'vedette',
      card: { id: 'c6' },
    });
    expect(cardBackdrop([{ ...ours, artist: undefined }], TEST, 0)?.kind).toBe('vedette');
    expect(cardBackdrop([], TEST, 0)).toBeUndefined();
  });

  it('ne tire une illustration seule que dans l’extension elle-même, pas ses feuilles bonus', () => {
    const bonus = { ...ours, id: 'b1', set: 'bon' };
    // Les cartes de l'extension passent d'abord…
    expect(cardBackdrop([bonus, elfe], TEST, 0)).toMatchObject({ card: { id: 'c2' } });
    // … et une carte d'une feuille bonus n'est montrée qu'entière.
    expect(cardBackdrop([bonus], TEST, 0)?.kind).toBe('vedette');
  });
});
