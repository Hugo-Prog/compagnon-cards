import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import type { SetStyleSheet } from '../../domain/sets/set-style';
import { mosaicCopyright } from './MosaicBanner';
import { bannerVariables, setLook } from './set-look';

const fiche: SetStyleSheet = {
  set: 'spm',
  version: 1,
  representatives: ['spm/2'],
  styles: [
    {
      id: 'comics',
      label: 'Comics',
      tone: 'sombre',
      gradient: [10, 19, 64],
      background: '#070b24',
      title: '#ffffff',
      accent: '#ff5a5a',
      font: 'bangers',
      uppercase: true,
      shape: 'comics',
    },
  ],
};
const cartes = [
  makeCard({ id: 'a', set: 'spm', collectorNumber: '1', artist: 'Peintre Un' }),
  makeCard({ id: 'b', set: 'spm', collectorNumber: '2', artist: 'Peintre Deux' }),
];
const context = { sheet: fiche, prefs: {}, representatives: {}, favorites: {} };

describe('allure d’une extension hors de son écran', () => {
  it('prend le style de la fiche et l’illustration de son bandeau, crédit compris', () => {
    const look = setLook({ code: 'spm', name: 'Marvel’s Spider-Man', cards: cartes }, context);
    expect(look.style.id).toBe('comics');
    expect(look.shown).toMatchObject({
      artist: 'Peintre Deux',
      copyright: '© MARVEL, ™ & © Wizards of the Coast',
    });
    expect(look.shown?.card.id).toBe('b');
  });

  it('préfère les représentatives choisies dans la galerie', () => {
    const look = setLook(
      { code: 'spm', name: 'Marvel’s Spider-Man', cards: cartes },
      { ...context, representatives: { spm: ['spm/1'] } },
    );
    expect(look.shown?.card.id).toBe('a');
  });

  it('garde sa couleur seule sans cartes, ou sans artiste connu', () => {
    expect(setLook({ code: 'spm', name: 'X', cards: undefined }, context).shown).toBeUndefined();
    const sansArtiste = [
      makeCard({ id: 'c', set: 'spm', collectorNumber: '2', artist: undefined }),
    ];
    expect(setLook({ code: 'spm', name: 'X', cards: sansArtiste }, context).shown).toBeUndefined();
    // Sans fiche : la couleur dominante des cartes.
    const sansFiche = setLook(
      { code: 'zzz', name: 'Z', cards: [] },
      { ...context, sheet: undefined },
    );
    expect(sansFiche.style.title).toBe('#f4f1ea');
  });

  it('donne les variables du bandeau, police de la fiche comprise', () => {
    expect(bannerVariables(fiche.styles[0] ?? defaultStyleMissing())).toMatchObject({
      '--bandeau-rgb': '10 19 64',
      '--bandeau-police': "'Bangers', Impact, sans-serif",
    });
  });
});

describe('crédit du bandeau des écrans réunis', () => {
  it('cite chaque ayant droit une fois, puis Wizards', () => {
    const shown = (copyright: string) => ({
      card: cartes[0] ?? makeCard(),
      image: 'x',
      artist: 'A',
      copyright,
    });
    expect(
      mosaicCopyright([
        shown('© MARVEL, ™ & © Wizards of the Coast'),
        shown('™ & © Wizards of the Coast'),
        shown('© MARVEL, ™ & © Wizards of the Coast'),
        shown('™ & © Wizards of the Coast, © leurs ayants droit respectifs'),
      ]),
    ).toBe('© MARVEL, © leurs ayants droit respectifs, ™ & © Wizards of the Coast');
  });
});

function defaultStyleMissing(): never {
  throw new Error('fiche sans style');
}
