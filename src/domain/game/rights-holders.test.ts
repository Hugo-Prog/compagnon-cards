import { describe, expect, it } from 'vitest';
import { RIGHTS_HOLDERS, rightsHolderOf } from './rights-holders';
import {
  backdropForCard,
  copyrightOf,
  UNKNOWN_RIGHTS_HOLDERS,
  WIZARDS_COPYRIGHT,
} from './card-backdrop';
import { makeCard } from '../../test/fixtures';

describe('ayants droit des licences Universes Beyond', () => {
  it('reconnaît une extension par son code, même sous un nom inattendu', () => {
    expect(rightsHolderOf(['fin'], 'Nom quelconque')?.copyright).toBe('© SQUARE ENIX');
    expect(rightsHolderOf(['FIC'], '')?.copyright).toBe('© SQUARE ENIX');
    expect(rightsHolderOf([undefined, 'trk'], '')?.copyright).toBe('™ & © CBS Studios Inc.');
  });

  it('reconnaît une extension à venir par son nom', () => {
    expect(rightsHolderOf(['zzz'], 'Final Fantasy XX')?.copyright).toBe('© SQUARE ENIX');
    expect(rightsHolderOf([], 'The Hobbit: Second Breakfast')?.copyright).toBe(
      '© Middle-earth Enterprises',
    );
    expect(rightsHolderOf(['abc'], 'Extension de test')).toBeUndefined();
  });

  it('ne donne jamais deux ayants droit au même code', () => {
    const codes = RIGHTS_HOLDERS.flatMap((h) => h.codes);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('nomme l’ayant droit de Final Fantasy sous son illustration', () => {
    const carte = makeCard({ id: 'f1', set: 'fin', artist: 'Artiste Un' });
    expect(backdropForCard(carte, 'Final Fantasy', true, 'fin')).toMatchObject({
      kind: 'illustration',
      credit: `Illustration : Artiste Un — © SQUARE ENIX, ${WIZARDS_COPYRIGHT}`,
    });
  });

  it('prend l’extension de la carte avant celle qui est ouverte (feuille bonus)', () => {
    expect(copyrightOf(true, 'Extension mère', ['fca', 'abc'])).toBe(
      `© SQUARE ENIX, ${WIZARDS_COPYRIGHT}`,
    );
    expect(copyrightOf(true, 'Secret Lair Drop', ['sld'])).toBe(
      `${WIZARDS_COPYRIGHT}, ${UNKNOWN_RIGHTS_HOLDERS}`,
    );
  });
});
